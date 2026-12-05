/**
 * Écoute des saisies et formulaires : filtres, journal des échanges, pièces jointes (bouton ou glisser-déposer),
 * recherche par distance, ajout de projets.
 */
import { importMovinmotion } from './views/employees.js';
import { render } from './app.js';
import { insert, save, sb, syncLinks, uploadFiles } from './data.js';
import { geocode } from './geo.js';
import { attachMailLinks, findMail, setSuiviPlace } from './prospection.js';
import { byId, linksOfContact, projIds } from './selectors.js';
import { S, localSet, setProjects, touch } from './state.js';
import { MAIL_MSG, fieldError, mailOk, parseCSV, toast, today } from './utils.js';
import { setLogDraft } from './views/suivi.js';
import { clearDraft } from './ui/drafts.js';
import { fileDrag, takeDropped, textOnlyDrag } from './ui/dropfiles.js';

// + Projet sur un suivi / une tâche
document.addEventListener('change', async e => {
  const pid = e.target.dataset?.addproj; if (!pid || !e.target.value) return;
  const tb = e.target.dataset.table || 'prospects', r = byId(tb, pid); const ids = [...new Set([...projIds(r), e.target.value])];
  await save(tb, pid, {project_ids: ids, project_id: ids[0]});
});

// Préférences personnelles › Notifications (v1.82, Priorité 15) : enregistrées tout de suite pour le compte connecté
document.addEventListener('change', async e => {
  const cat = e.target.dataset?.notifCat; if (!cat) return;
  const {setNotifCategorie} = await import('./notif-prefs.js'); await setNotifCategorie(cat, e.target.checked);
});
// (chantier v2, §83) canal d'une catégorie, fréquence / heure / jour du récapitulatif
document.addEventListener('change', async e => {
  const c = e.target.dataset?.notifCanal, r = e.target.dataset?.notifRecap; if (!c && !r) return;
  const {setNotifCanal} = await import('./notif-prefs.js');
  await setNotifCanal(c ? {canal: [c, e.target.value]} : {recap: {[r]: r === 'frequence' ? e.target.value : Number(e.target.value)}});
});

// Structures : filtre « configuration des lieux » (chantier v2, §40)
document.addEventListener('change', async e => { if (!e.target.matches?.('[data-struct-config]')) return;
  S.structConfig = e.target.value || null; (await import('./app.js')).render(); });

// Recherche « autour de » une ville (Structures)
document.addEventListener('submit', async e => {
  if (e.target.id !== 'near-form') return; e.preventDefault();
  const q = e.target.elements.autour.value.trim(), km = Number(e.target.elements.km.value);
  S.search.structures = e.target.elements.recherche.value;
  if (!q){ S.near = null; return render(); }
  toast('Recherche de la ville…');
  const g = await geocode(q);
  if (!g) return toast(`Ville introuvable : ${q}`, true);
  S.near = {label:q, lat:g.lat, lng:g.lng, km}; render();
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('[data-struct-tag]')){ S.structTag = t.value; render(); return; }
  if (t.form?.id === 'near-form' && t.name === 'km' && S.near){ S.near.km = Number(t.value); render(); return; }
  const k = t.dataset?.suiviFilter;
  if (k==='project'){ setProjects(t.value.split(',')); render(); }
  else if (k==='status'){ S.suiviStatus = t.value; render(); }
  else if (t.dataset?.todoDept !== undefined){ S.todoDept = t.value; render(); }
  else if (t.dataset?.todoSel === 'f'){ S.todoFilter = t.value; render(); }
  else if (t.dataset?.todoSel === 'who'){ S.todoWho = t.value; localSet('todoWho', S.todoWho); render(); }
  else if (t.dataset?.todoSel === 'dept'){ S.todoDept = t.value; render(); }
});

// Journal des échanges d'un suivi
document.addEventListener('submit', async e => {
  const pid = e.target.dataset?.logform; if (!pid) return; e.preventDefault();
  const f = e.target.elements;
  if (!f.body.value.trim() && !f.who.value.trim()) return toast("Écris au moins une note ou l'interlocuteur", true);
  const date = f.date.value || today();
  const row = await insert('prospect_logs', {prospect_id:pid, date, kind:f.kind.value, contact_name:f.who.value.trim()||null, body:f.body.value.trim()||null, author:S.user.email});
  if (row){ setLogDraft(pid, {}); const p=byId('prospects',pid); if (row.date && (!p.last_contact || row.date>p.last_contact)) await save('prospects', pid, {last_contact:row.date}, {rerender:false}); render(); toast('Ajouté au journal'); }
});

// Journal des échanges d'un projet
document.addEventListener('submit', async e => {
  const pid = e.target.dataset?.projlog; if (!pid) return; e.preventDefault();
  const f = e.target.elements;
  const body = f.body.value.trim(), link = f.url?.value.trim();
  const files = [...(f.files?.files || [])];
  if (!body && !link && !files.length) return toast('Écris une note, colle un lien ou ajoute un fichier', true);
  const row = await insert('project_logs', {project_id:pid, date:f.date.value || today(), kind:f.kind.value, body:body||null, url:link||null, author:S.user.email});
  if (!row) return;
  if (files.length) await uploadFiles({project_id:pid, project_log_id:row.id}, files);
  clearDraft('projlog.' + pid); e.target.reset();
  render(); toast('Ajouté aux échanges');
});

// Pièces jointes : bouton « Ajouter un fichier »
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset?.filelist){ keepPicked(t); showPicked(t); return; }
  if (!t.dataset?.uploadOwner) return;
  const files = [...t.files]; if (!files.length) return;
  await uploadFiles(JSON.parse(t.dataset.uploadOwner), files);
  render();
});

// Pièces jointes : glisser-déposer
const zoneOf = e => e.target.closest?.('[data-drop],[data-drop-form]');
// (v1.60.2) même lecture que la fenêtre des mails : glisser depuis Mail (Mac) accepté même sans « Files » annoncé,
// fichiers lus aussi dans les éléments du dépôt, et un message quand rien n'est exploitable au lieu de ne rien faire
['dragenter','dragover'].forEach(ev => document.addEventListener(ev, e => {
  const z = zoneOf(e); if (!z || !(fileDrag(e) || textOnlyDrag(e))) return;   // (v1.66.2) texte seul : accepté pour dire quoi faire au dépôt
  e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; z.classList.add('over');
}));
document.addEventListener('dragleave', e => { const z = zoneOf(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
document.addEventListener('drop', async e => {
  const z = zoneOf(e); if (!z) { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); return; }   // hors zone : message et diagnostic dans ui/dropfiles.js (v1.65)
  e.preventDefault(); z.classList.remove('over');
  // (v1.60.3) lecture et copie en mémoire DANS l'événement : un message glissé depuis Apple Mail est un .eml temporaire
  // que Mail efface ou réécrit ensuite (l'envoi répondait alors « Failed to fetch ») ; message clair si rien n'est lisible
  // (v1.60.4, v1.60.7) pièces jointes d'un suivi : un message d'Apple Mail arrivé sans fichier (seul le lien « message:%3C<Message-ID>%3E »)
  // est cherché dans les boîtes Google, puis toute sa conversation est importée dans CE suivi, sans question (prospection.js attachMailLinks)
  let owner = null; try { owner = z.dataset.drop ? JSON.parse(z.dataset.drop) : null; } catch { owner = null; }
  const {files, msgIds, noRef, hint} = await takeDropped(e, {mailLinks: !!owner?.prospect_id});
  if (!files.length){
    if (msgIds?.length && owner?.prospect_id) await attachMailLinks(owner.prospect_id, msgIds);
    // (v1.66.5) texte seul (objet du mail depuis la liste d'Apple Mail, ligne d'une conversation) : retrouver le mail dans la messagerie
    else if (noRef && owner?.prospect_id) await findMail(owner.prospect_id, hint, 'Safari n’a transmis que du texte (l’objet du mail), pas le mail lui-même : rien n’a été joint.');
    return;
  }
  if (z.dataset.dropForm){
    // dans un formulaire : on ajoute les fichiers au champ, envoyés à l'enregistrement
    const input = z.querySelector('input[type=file]'); const dt = new DataTransfer();
    [...(input.files||[]), ...files].forEach(f => dt.items.add(f)); input.files = dt.files;
    input.dispatchEvent(new Event('change', {bubbles:true}));
    return;
  }
  await uploadFiles(JSON.parse(z.dataset.drop), files);
  render();
});
// Un fichier lâché hors d'une zone ne doit pas ouvrir le fichier dans l'onglet
document.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });

// Liens d'un projet (YouTube, Spotify… / dossiers Drive) : liste enregistrée dans le projet
document.addEventListener('change', async e => {
  const t = e.target; if (!t.dataset?.plink) return;
  const p = byId('projects', t.dataset.pid), f = t.dataset.plink, list = (p[f]||[]).map(x=>({...x}));
  list[Number(t.dataset.i)][t.dataset.k] = t.value.trim();
  await save('projects', p.id, {[f]: list});
});

// Rattacher un contact existant à une structure (v1.54) : un lien de plus, sans déplacer ni copier le contact
document.addEventListener('change', async e => {
  const t = e.target; if (!t.dataset?.attachContact || !t.value) return;
  const sid = t.dataset.attachContact, cid = t.value, c = byId('contacts', cid); t.value = '';
  if (!c) return;
  if (S.db.contact_structures.some(l => l.contact_id === cid && l.structure_id === sid)){ toast(`${c.display_name} est déjà rattaché(e) à cette structure`); return render(); }
  const ids = [...new Set([...linksOfContact(cid).map(x => x.id), sid])];
  await syncLinks('contact', cid, ids);
  const others = linksOfContact(cid).filter(x => x.id !== sid);
  toast(`${c.display_name} rattaché(e)${others.length ? ` (reste aussi lié(e) à ${others.map(x => x.name).join(', ')})` : ''}`);
  render();
});
// Fonction d'un contact dans une structure (contact_structures.role, v1.54 ; corrections du 05/11/2026) : enregistrement EXPLICITE
// seulement (bouton « Enregistrer » ou Entrée) ; la perte du focus n'enregistre jamais rien (Tab vers « Annuler », geste interrompu…) ;
// Échap annule. Aucun état caché : l'édition se termine par Enregistrer ou Annuler, rien d'autre.
document.addEventListener('keydown', e => {
  const t = e.target; if (!t.dataset?.linkRole) return;
  if (e.key === 'Enter'){ e.preventDefault();
    // juste après un avertissement « modifiée ailleurs » : une Entrée réflexe (ou maintenue) ne remplace pas la valeur de l'autre poste
    if (e.repeat || (S.editRoleWarn && Date.now() - S.editRoleWarn < 1500)) return;
    t.closest('.role-edit')?.querySelector('[data-act=saveLinkRole]')?.click(); }
  else if (e.key === 'Escape'){ e.preventDefault(); S.editRole = null; S.editRoleDraft = null; S.editRoleBase = null; S.editRoleWarn = false; render(); }
});
// saisie en cours gardée en mémoire (jamais enregistrée) : un réaffichage automatique (temps réel, autre action) ne la perd pas
document.addEventListener('input', e => { if (e.target.dataset?.linkRole) S.editRoleDraft = e.target.value; });

// Coordonnées administratives d'une structure (champ JSON « admin »)
document.addEventListener('change', async e => {
  const t = e.target; if (!t.dataset?.admin) return;
  const st = byId('structures', t.dataset.sid);
  // mail au mauvais format : message sous le champ, rien n'est enregistré (Q23, comme les cases des tableaux)
  if (/(^|_)email(_\d)?$/.test(t.dataset.admin)){ if (!mailOk(t.value)){ fieldError(t, MAIL_MSG); t.focus(); return; } fieldError(t, ''); }
  await save('structures', st.id, {admin: {...(st.admin||{}), [t.dataset.admin]: t.value.trim()}}, {rerender:false});
  toast('Enregistré');
});

// Espace de prospection : date en négociation
document.addEventListener('change', e => {
  if (e.target.dataset?.wsTarget === undefined) return;
  S.wsTarget = e.target.value || null; render();
});

// Import des membres d'un projet depuis un export Movinmotion : crée / met à jour les salariés et les relie au projet
const importMembers = (projectId, file) => importMovinmotion(file, projectId);
document.addEventListener('change', e => { const pid = e.target.dataset?.membersImport; if (pid && e.target.files[0]) importMembers(pid, e.target.files[0]); });
document.addEventListener('drop', e => { const z = e.target.closest?.('[data-members-drop]'); if (!z) return; e.preventDefault(); z.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) importMembers(z.dataset.membersDrop, f); });
document.addEventListener('dragover', e => { const z = e.target.closest?.('[data-members-drop]'); if (z){ e.preventDefault(); z.classList.add('over'); } });



// Espace de prospection : rayon (curseur) et rattachement d'une date existante au suivi
document.addEventListener('input', e => { if (e.target.dataset?.wsRadius){ const v = document.getElementById('ws-radius-v'); if (v) v.textContent = e.target.value + ' km'; } });
document.addEventListener('change', e => { if (e.target.dataset?.wsRadius){ S.wsRadius = Number(e.target.value); render(); } });
document.addEventListener('change', async e => {
  const pid = e.target.dataset?.linkShow; if (!pid || !e.target.value) return;
  await save('shows', e.target.value, {prospect_id: pid});
  toast('Date rattachée au suivi');
});

// Lieu d'un suivi (v1.60.2 ; v1.77, point 12) : SEUL un choix dans la liste modifie le lieu — salle ou festival de la structure,
// lieu connu, ville ou adresse (recherche élargie) → lieu complet (adresse, code postal, ville, département, coordonnées), jamais les
// coordonnées de l'organisateur ; « Garder … comme nom du lieu » → nom seul, sans coordonnées inventées. Quitter le champ sans choisir,
// ne modifie rien ; le lieu se retire par « Retirer le lieu ».
document.addEventListener('ac-chosen', e => { const v = e.target.querySelector?.('.ac-val[data-suivi-lieu]'); if (v) v._chosen = e.detail; });
document.addEventListener('change', async e => {
  const pid = e.target.dataset?.suiviLieu; if (!pid) return;
  const el = e.target;
  await Promise.resolve();   // le choix dans la liste (ac-chosen) est signalé juste après le « change »
  const it = el._chosen; el._chosen = null;
  if (!it) return;
  await setSuiviPlace(pid, {venue: it.venue ?? null, address: it.street || null, postal_code: it.postcode || null, city: it.city || null,
    department: it.department_code || (it.country && !/^france$/i.test(it.country) ? (it.country_code || it.country) : null), lat: it.lat ?? null, lng: it.lng ?? null});
});

/** Fichiers choisis en plusieurs fois (bouton puis bouton, ou bouton puis glisser) : les premiers sont gardés, sans doublon (v1.53) */
const fileKey = f => `${f.name}|${f.size}|${f.lastModified}`;
function keepPicked(input){
  const seen = new Set(), all = [...(input._kept || []), ...input.files].filter(f => { const k = fileKey(f); if (seen.has(k)) return false; seen.add(k); return true; });
  const dt = new DataTransfer(); all.forEach(f => dt.items.add(f)); input.files = dt.files; input._kept = all;
}
/** Fichiers choisis dans un formulaire (pas encore envoyés) : liste avec ✕ pour en retirer un */
function showPicked(input){
  const el = document.getElementById('fl-'+input.dataset.filelist); if (!el) return;
  el.innerHTML = [...input.files].map((f,i)=>`<div class="file-row"><span class="file-ico" aria-hidden="true">📎</span><span>${f.name.replace(/</g,'&lt;')}</span>
    <button type="button" class="btn icon sm ghost danger" data-rmpick="${input.dataset.filelist}" data-i="${i}" aria-label="Retirer ${f.name.replace(/"/g,'')}">✕</button></div>`).join('');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rmpick]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const input = document.querySelector(`input[data-filelist="${b.dataset.rmpick}"]`); if (!input) return;
  const dt = new DataTransfer(); [...input.files].forEach((f,i) => { if (i !== Number(b.dataset.i)) dt.items.add(f); });
  input.files = dt.files; input._kept = [...input.files]; showPicked(input);
}, true);

// Brouillon des notes d'échange : enregistré à chaque frappe
const saveDraft = e => { const f = e.target.closest?.('form[data-logform]'); if (!f) return;
  const el = f.elements; setLogDraft(f.dataset.logform, {date: el.date?.value || '', kind: el.kind.value, who: el.who.value, body: el.body.value}); };
document.addEventListener('input', saveDraft);
document.addEventListener('change', saveDraft);

// Menu « Types » des structures : se ferme quand on clique ailleurs ou avec Échap
document.addEventListener('toggle', e => { if (e.target.matches?.('.tag-dd')) S.tagDdOpen = e.target.open; }, true);
const closeTagDd = () => document.querySelectorAll('.tag-dd[open]').forEach(d => { d.open = false; });
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('.tag-dd')) { S.tagDdOpen = false; closeTagDd(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.tag-dd[open]')) { S.tagDdOpen = false; closeTagDd(); } });

// Barres de recherche : un clic dedans sélectionne tout le texte (on retape directement une nouvelle recherche).
// Pas sur téléphone / tablette (la sélection y ouvre le menu copier-coller).
const SEARCH_INPUT = 'input[type=search], input.search, input.pp-q, input.pm-q';
let searchFocusAt = 0;
document.addEventListener('focusin', e => {
  const t = e.target; if (!t.matches?.(SEARCH_INPUT) || matchMedia('(pointer:coarse)').matches || !t.value) return;
  searchFocusAt = Date.now(); t.select();
});
// le clic qui donne le focus ne doit pas annuler la sélection ; un clic suivant place le curseur normalement
document.addEventListener('mouseup', e => {
  const t = e.target; if (!t.matches?.(SEARCH_INPUT) || Date.now() - searchFocusAt > 400) return;
  if (t.selectionStart === t.selectionEnd) t.select();
});

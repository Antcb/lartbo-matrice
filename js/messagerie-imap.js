/**
 * ✉️ Comptes IMAP / SMTP — compléments du 04/12/2026 (cahier des charges R33, R36, R37, R39 ; serveur : fonction mail-imap ;
 * base : migration v2_17). Rien n'est effacé sur le serveur de messagerie : déplacement seulement, dossier supprimé seulement vide.
 *   - R33 : dossiers du compte (personnalisés compris) : liste, création, renommage, suppression d'un dossier VIDE ; dossiers suivis
 *           par la synchronisation ; sélection multiple et actions groupées (lu / non lu, étoile, déplacer, rattacher) ;
 *   - R36 : envoi programmé (date et heure de Paris), annulable jusqu'à l'heure d'envoi ; liste des envois programmés ;
 *   - R37 : recherche sur le serveur (tout l'historique du dossier), conversations importées à la demande ;
 *   - R39 : contenu complet d'une conversation (texte, HTML, pièces jointes listées), relu sur le serveur à l'ouverture.
 */
import { S, touch } from './state.js';
import { insert, sb } from './data.js';
import { M } from './mailbox.js';
import { openModal } from './ui/modal.js';
import { askText, confirmAsk } from './ui/dialog.js';
import { esc, fmtDate, toast } from './utils.js';
import { render } from './app.js';

export const D = {dossiers: {}, selection: new Set(), envois: null};   // dossiers par compte, conversations cochées, envois programmés
const compteId = mb => String(mb || '').startsWith('compte:') ? String(mb).slice(7) : null;
export const compteImap = () => { const id = compteId(M.compte); return id ? (S.db.mail_comptes || []).find(c => c.id === id && c.fournisseur === 'imap') || null : null; };
const invoque = async (action, compte_id, extra = {}) => { const {data, error} = await sb.functions.invoke('mail-imap', {body: {action, compte_id, ...extra}});
  return data || {ok: false, error: error?.message || 'Fonction mail-imap indisponible (non déployée)'}; };
const rafraichir = async id => { const {refreshFor} = await import('./data.js'); await refreshFor('mail_threads', 'mailbox', ['compte:' + id]).catch(() => {}); };
/** UID et dossier des messages d'une conversation, par dossier (actions groupées) */
const parDossier = rows => { const out = new Map();
  for (const r of rows) for (const x of r.imap_messages || []) out.set(x.dossier, [...(out.get(x.dossier) || []), x.uid]); return out; };

/** Heure de Paris « jj/mm/aaaa » + « HH:MM » → instant ISO (null si invalide) ; décalage de Paris calculé pour CETTE date (heure d'été) */
export function instantParis(jour, heure){
  const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(jour || '').trim()), h = /^(\d{1,2})[:h](\d{2})$/.exec(String(heure || '').trim());
  if (!d || !h || +h[1] > 23 || +h[2] > 59) return null;
  const utc = Date.UTC(+d[3], +d[2] - 1, +d[1], +h[1], +h[2]); if (new Date(utc).getUTCDate() !== +d[1]) return null;
  const parties = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'})
    .formatToParts(new Date(utc)).map(p => [p.type, p.value]));
  const vuParis = Date.UTC(+parties.year, +parties.month - 1, +parties.day, +parties.hour, +parties.minute);
  return new Date(utc - (vuParis - utc)).toISOString();
}

/** Barre latérale : dossiers du compte IMAP choisi (R33) */
export function dossiersHTML(){
  const c = compteImap(); if (!c) return '';
  const ds = D.dossiers[c.id], suivis = new Set(c.dossiers?.suivis || []);
  return `<div class="mail-dossiers" data-dossiers="${c.id}"><b class="small">Dossiers de ${esc(c.nom || c.adresse)}</b>
    ${ds ? ds.map(d => `<div class="small mail-dossier" data-drop-dossier="${esc(d.nom)}" data-c="${c.id}" title="Glisse des conversations ici pour les déplacer">${esc(d.nom)}${d.special ? ` <span class="muted">(${esc(d.special.replace(/\\/g, ''))})</span>` : ''}
      ${d.special || /^inbox$/i.test(d.nom) ? '' : `<label class="check"><input type="checkbox" data-change="imapSuivi" data-c="${c.id}" data-d="${esc(d.nom)}" ${suivis.has(d.nom) ? 'checked' : ''}> synchronisé</label>
        <button class="btn sm ghost" data-act="imapDossierRenommer" data-c="${c.id}" data-d="${esc(d.nom)}">Renommer</button><button class="btn sm ghost" data-act="imapDossierSupprimer" data-c="${c.id}" data-d="${esc(d.nom)}">Supprimer</button>`}</div>`).join('')
      : `<button class="btn sm ghost" data-act="imapDossiers" data-c="${c.id}">Afficher les dossiers</button>`}
    <button class="btn sm ghost" data-act="imapDossierCreer" data-c="${c.id}">Nouveau dossier</button></div>`;
}
/** Barre d'actions groupées et recherche serveur au-dessus de la liste (compte IMAP choisi) */
export function barreGroupeeHTML(){
  const c = compteImap(); if (!c) return '';
  const n = D.selection.size;
  return `<div class="mail-groupe vh-actions" data-groupe="${c.id}">
    <button class="btn sm" data-act="imapChercher" data-c="${c.id}" title="Recherche dans tout l’historique du dossier sur le serveur (objet, expéditeur, destinataire, texte)">Chercher sur le serveur</button>
    ${n ? `<span class="small"><b>${n}</b> sélectionnée${n > 1 ? 's' : ''}</span>
      <button class="btn sm" data-act="imapGroupe" data-op="lu">Marquer lu</button><button class="btn sm" data-act="imapGroupe" data-op="non_lu">Marquer non lu</button>
      <button class="btn sm" data-act="imapGroupe" data-op="etoile">Étoile</button><button class="btn sm" data-act="imapGroupe" data-op="deplacer">Déplacer…</button>
      <button class="btn sm" data-act="imapGroupe" data-op="rattacher">Rattacher…</button><button class="btn sm ghost" data-act="imapSelectionVider">Tout désélectionner</button>` : '<span class="small muted">Coche des conversations pour les traiter ensemble.</span>'}</div>`;
}
export const caseSelection = t => compteImap() && t.mailbox === M.compte
  ? `<input type="checkbox" class="mail-coche" data-change="imapCoche" data-id="${t.id}" aria-label="Sélectionner « ${esc(t.subject || 'sans objet')} »" ${D.selection.has(t.id) ? 'checked' : ''}>` : '';

/** Envois programmés de la personne (R36) */
export function envoisProgrammesHTML(){
  if (D.envois == null){ chargerEnvois().then(render); return ''; }
  const xs = D.envois.filter(e => e.envoi_etat === 'programme' || e.envoi_etat === 'erreur');
  if (!xs.length) return '';
  return `<div class="panel pad mail-envois" data-envois><b>Envois programmés</b>${xs.map(e => `<p class="m0 small" data-envoi="${e.id}">${esc(e.contenu?.subject || '(sans objet)')} → ${esc((e.contenu?.to || []).join(', '))}
    · ${e.envoi_etat === 'erreur' ? `<span class="warn-txt">non parti : ${esc(e.envoi_erreur || '')}</span>` : `le ${esc(fmtDate(e.envoyer_le))} à ${esc(new Date(e.envoyer_le).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris'}))}`}
    ${e.envoi_etat === 'programme' ? `<button class="btn sm ghost" data-act="imapEnvoiAnnuler" data-id="${e.id}">Annuler l’envoi</button>` : ''}</p>`).join('')}</div>`;
}
export async function chargerEnvois(){
  const {data, error} = await sb.from('mail_brouillons').select('id, contenu, envoyer_le, envoi_etat, envoi_erreur, version, compte_id').not('envoi_etat', 'is', null).order('envoyer_le');
  D.envois = error ? [] : (data || []);
}
/** Programme un envoi (compose, identité d'un compte IMAP) ; renvoie true si enregistré */
export async function programmer(ident, m, quand){
  if (!ident?.compte_id) { toast('Envoi programmé : seulement depuis un compte IMAP / SMTP (pour Gmail, utiliser « Programmer l’envoi » de Gmail)', true); return false; }
  if (!quand || new Date(quand).getTime() < Date.now() + 60_000) { toast('Indique une date et une heure d’envoi (heure de Paris) au moins une minute à l’avance', true); return false; }
  const row = await insert('mail_brouillons', {cle: 'programme:' + crypto.randomUUID(), compte_id: ident.compte_id, envoyer_le: quand, envoi_etat: 'programme', contenu: m});
  if (!row) return false;
  D.envois = null; toast(`Envoi programmé le ${fmtDate(quand)} à ${new Date(quand).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris'})} (annulable jusque-là)`); return true;
}

/** Ouvre une conversation d'un compte IMAP : contenu relu sur le serveur (R39), marquée lue */
export async function ouvrirImap(row){
  M.open = row.id; M.thread = null; M.loading = true; M.error = ''; render();
  const r = await invoque('conversation', compteId(row.mailbox), {thread_id: row.id});
  if (!r.ok) M.error = r.error || 'Lecture impossible'; else M.thread = r.thread;
  M.loading = false; render();
  if (r.ok && row.unread){ const inbox = (row.imap_messages || []).filter(x => x.dossier === 'INBOX').map(x => x.uid);
    if (inbox.length){ const x = await invoque('drapeaux', compteId(row.mailbox), {dossier: 'INBOX', uids: inbox, lu: true}); if (x.ok){ row.unread = false; touch('mail_threads'); render(); } } }
}

export const IMAP_ACTIONS = {
  imapCoche: el => { if (el.checked) D.selection.add(el.dataset.id); else D.selection.delete(el.dataset.id); render(); },
  imapSelectionVider: () => { D.selection.clear(); render(); },
  imapDossiers: async t => { const r = await invoque('dossiers', t.dataset.c); if (!r.ok) return toast(r.error, true); D.dossiers[t.dataset.c] = r.dossiers; render(); },
  imapDossierCreer: async t => { const nom = await askText({title: 'Nouveau dossier', label: 'Nom du dossier', ok: 'Créer'}); if (!nom) return;
    const r = await invoque('creer_dossier', t.dataset.c, {nom}); if (!r.ok) return toast(r.error, true); D.dossiers[t.dataset.c] = r.dossiers; toast('Dossier créé sur le serveur'); render(); },
  imapDossierRenommer: async t => { const nom = await askText({title: `Renommer « ${t.dataset.d} »`, label: 'Nouveau nom', value: t.dataset.d, ok: 'Renommer'}); if (!nom || nom === t.dataset.d) return;
    const r = await invoque('renommer_dossier', t.dataset.c, {dossier: t.dataset.d, nom}); if (!r.ok) return toast(r.error, true); D.dossiers[t.dataset.c] = r.dossiers;
    const c = (S.db.mail_comptes || []).find(x => x.id === t.dataset.c), s = c?.dossiers?.suivis || [];
    if (s.includes(t.dataset.d)) await majSuivis(c, s.map(x => x === t.dataset.d ? nom : x));
    toast('Dossier renommé'); render(); },
  imapDossierSupprimer: async t => {
    if (!(await confirmAsk('Supprimer le dossier ?', `« ${t.dataset.d} » est supprimé du serveur seulement s’il est VIDE (aucun message, aucun sous-dossier). Aucun message n’est jamais effacé.`, 'Supprimer le dossier vide', {danger: true}))) return;
    const r = await invoque('supprimer_dossier', t.dataset.c, {dossier: t.dataset.d}); if (!r.ok) return toast(r.error, true); D.dossiers[t.dataset.c] = r.dossiers; toast('Dossier vide supprimé'); render(); },
  imapSuivi: async el => { const c = (S.db.mail_comptes || []).find(x => x.id === el.dataset.c); if (!c) return;
    const s = new Set(c.dossiers?.suivis || []); if (el.checked) s.add(el.dataset.d); else s.delete(el.dataset.d); await majSuivis(c, [...s]); },
  imapChercher: async t => { const texte = await askText({title: 'Chercher sur le serveur', label: 'Mots cherchés (objet, expéditeur, destinataire, texte)', value: S.search.mails || '', ok: 'Chercher'});
    if (!texte) return; const c = (S.db.mail_comptes || []).find(x => x.id === t.dataset.c);
    const dossier = (D.dossiers[t.dataset.c] ? await choisirDossier(t.dataset.c, 'Dossier où chercher', 'INBOX') : 'INBOX'); if (!dossier) return;
    const r = await invoque('rechercher', t.dataset.c, {dossier, texte}); if (!r.ok) return toast(r.error, true);
    await rafraichir(t.dataset.c); M.search = r.fils || []; M.filter = r.fils?.length ? 'search' : M.filter;
    toast(r.trouves ? `${r.trouves} message(s) trouvé(s) sur le serveur${r.trouves > 100 ? ' (100 plus récents importés)' : ''}` : `Aucun message trouvé dans « ${dossier} » de ${c?.adresse || 'ce compte'}`, !r.trouves); render(); },
  imapGroupe: async t => {
    const rows = (S.db.mail_threads || []).filter(r => D.selection.has(r.id)); if (!rows.length) return;
    const id = compteId(rows[0].mailbox), op = t.dataset.op;
    if (rows.some(r => compteId(r.mailbox) !== id)) return toast('Sélection sur plusieurs comptes : traite un compte à la fois', true);
    if (op === 'rattacher') return rattacherGroupe(rows);
    let vers = null; if (op === 'deplacer'){ vers = await choisirDossier(id, `Déplacer ${rows.length} conversation(s) vers`); if (!vers) return; return deplacerVers(rows, id, vers); }
    let n = 0, ko = '';
    for (const [dossier, uids] of parDossier(rows)){ if (op === 'deplacer' && dossier === vers) continue;
      const r = op === 'deplacer' ? await invoque('deplacer', id, {dossier, uids, vers})
        : await invoque('drapeaux', id, {dossier, uids, ...(op === 'etoile' ? {etoile: true} : {lu: op === 'lu'})});
      if (r.ok) n += uids.length; else ko = r.error; }
    if (op === 'lu' || op === 'non_lu') rows.forEach(r => { r.unread = op === 'non_lu'; });
    if (op === 'etoile') rows.forEach(r => { r.labels = [...new Set([...(r.labels || []), 'STARRED'])]; });
    touch('mail_threads'); if (op === 'deplacer') await rafraichir(id);
    D.selection.clear(); toast(ko ? `${n} message(s) traité(s) ; erreur : ${ko}` : `${n} message(s) traité(s) sur le serveur`, !!ko); render(); },
  imapEnvoiAnnuler: async t => { const e = (D.envois || []).find(x => x.id === t.dataset.id); if (!e) return;
    if (!(await confirmAsk('Annuler l’envoi programmé ?', `« ${e.contenu?.subject || 'sans objet'} » ne partira pas. Le texte reste dans tes brouillons de MATRICE.`, 'Annuler l’envoi'))) return;
    const {error} = await sb.from('mail_brouillons').update({envoi_etat: 'annule', version: (e.version || 1) + 1}).eq('id', e.id);
    if (error) return toast('Annulation impossible : ' + error.message, true); D.envois = null; toast('Envoi annulé'); render(); },
};
/** Déplacement sur le serveur (bouton « Déplacer… » ou glisser-déposer sur un dossier) : jamais d'effacement */
async function deplacerVers(rows, id, vers){
  let n = 0, ko = '';
  for (const [dossier, uids] of parDossier(rows)){ if (dossier === vers) continue;
    const r = await invoque('deplacer', id, {dossier, uids, vers}); if (r.ok) n += uids.length; else ko = r.error; }
  await rafraichir(id); D.selection.clear();
  toast(ko ? `${n} message(s) déplacé(s) ; erreur : ${ko}` : `${n} message(s) déplacé(s) vers « ${vers} »`, !!ko); render();
}
// (05/12/2026, §7) glisser-déposer d'une conversation (ou de la sélection) sur un dossier du compte ; « Déplacer… » reste l'équivalent au clavier
document.addEventListener('dragstart', e => { const el = e.target.closest?.('[data-drag-mail]'); if (!el) return;
  const ids = D.selection.has(el.dataset.dragMail) ? [...D.selection] : [el.dataset.dragMail];
  e.dataTransfer.setData('text/x-matrice-mail', JSON.stringify(ids)); e.dataTransfer.effectAllowed = 'move'; });
document.addEventListener('dragover', e => { const z = e.target.closest?.('[data-drop-dossier]'); if (!z || !e.dataTransfer?.types?.includes('text/x-matrice-mail')) return; e.preventDefault(); z.classList.add('drop-ok'); });
document.addEventListener('dragleave', e => e.target.closest?.('[data-drop-dossier]')?.classList.remove('drop-ok'));
document.addEventListener('drop', async e => { const z = e.target.closest?.('[data-drop-dossier]'); if (!z) return; z.classList.remove('drop-ok');
  let ids = []; try { ids = JSON.parse(e.dataTransfer.getData('text/x-matrice-mail') || '[]'); } catch { return; } if (!ids.length) return; e.preventDefault();
  const rows = (S.db.mail_threads || []).filter(r => ids.includes(r.id) && compteId(r.mailbox) === z.dataset.c);
  if (rows.length !== ids.length) return toast('Seules les conversations de ce compte se déplacent dans ses dossiers', true);
  await deplacerVers(rows, z.dataset.c, z.dataset.dropDossier); });
async function majSuivis(c, suivis){
  const dossiers = {...(c.dossiers || {}), suivis};
  const {error} = await sb.from('mail_comptes').update({dossiers}).eq('id', c.id); if (error) return toast('Réglage non enregistré : ' + error.message, true);
  c.dossiers = dossiers; touch('mail_comptes'); toast('Dossiers synchronisés mis à jour (prochaine synchronisation)'); render();
}
async function choisirDossier(id, titre, defaut = ''){
  let ds = D.dossiers[id]; if (!ds){ const r = await invoque('dossiers', id); if (!r.ok) { toast(r.error, true); return null; } ds = D.dossiers[id] = r.dossiers; }
  let choix = null;
  await openModal({title: titre, values: {dossier: defaut}, fields: [{k: 'dossier', label: 'Dossier', type: 'select', blank: false, options: ds.map(d => [d.nom, d.nom])}],
    onSave: v => { choix = v.dossier; return true; }});
  return choix;
}
async function rattacherGroupe(rows){
  await openModal({title: `Rattacher ${rows.length} conversation(s)`, fields: [{k: 'type', label: 'Type', type: 'select', blank: false, options: [['prospect', 'Suivi'], ['structure', 'Structure'], ['project', 'Projet']]},
      {k: 'prospect', label: 'Suivi', type: 'select', options: (S.db.prospects || []).slice(0, 400).map(p => [p.id, p.name || 'Suivi'])}, {k: 'structure', label: 'Structure', type: 'ac', kind: 'structures'}, {k: 'project', label: 'Projet', type: 'project'}],
    onSave: async v => { const id = v[v.type]; if (!id) return toast('Choisis la fiche', true), false; let n = 0;
      for (const r of rows){ if ((S.db.mail_rattachements || []).some(x => x.thread_id === r.id && x[v.type + '_id'] === id)) continue;
        if (await insert('mail_rattachements', {thread_id: r.id, [v.type + '_id']: id, origine: 'manuel', created_by: String(S.user?.email || '').toLowerCase()})) n++; }
      D.selection.clear(); toast(`${n} rattachement(s) ajouté(s)`); render(); return true; }});
}

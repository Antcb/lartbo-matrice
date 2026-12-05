/**
 * 📣 Campagnes Brevo dans Communication (chantier v2, §41 à §47 ; règles : js/campagnes-regles.js ; fonction : brevo-campagnes).
 * Campagnes existantes et statistiques, modèles marketing Brevo (copiés, jamais modifiés), lettres par blocs, destinataires
 * (sélections enregistrées, décompte, exclusions expliquées), expéditeurs Brevo, test, programmation, annulation, envoi après validation.
 * Séparé de la prospection individuelle : une campagne ne crée aucun suivi ni action de prospection.
 */
import { S } from './state.js';
import { insert, save, sb } from './data.js';
import { projName } from './selectors.js';
import { BLOCS, STATUTS_CAMPAGNE, actionsPermises, deplacer, destinataires, indicateurs, lettreHTML, variable } from './campagnes-regles.js';
import { LIEU_CONFIGS } from './constants.js';
import { openModal } from './ui/modal.js';
import { askText, confirmAsk } from './ui/dialog.js';
import { tabsBar, curTab } from './ui/bits.js';
import { TZ, downloadCSV, esc, fmtDate, pct, safeHtml, toast } from './utils.js';
import { instant } from './tournees-regles.js';
import { render } from './app.js';
import { frameDoc } from './views/mails.js';

let APERCU = '';
/** Aperçus de la lettre (après l'affichage) : contenu nettoyé (aucun script) dans un espace isolé (Shadow DOM) — styles de la lettre sans effet sur MATRICE */
export function attachApercus(){
  document.querySelectorAll('[data-apercu]').forEach(el => { const r = el.shadowRoot || el.attachShadow({mode: 'open'});
    r.innerHTML = safeHtml(APERCU.replace(/^[\s\S]*?<body[^>]*>|<\/body>[\s\S]*$/g, '')); });
}
export const C = {campagnes: null, modeles: null, expediteurs: null, listes: null, erreur: '', lettre: null, criteres: {}, essai: false};
async function brevo(action, extra = {}){
  const {data, error} = await sb.functions.invoke('brevo-campagnes', {body: {action, ...extra}});
  const r = data || {ok: false, error: error?.message || 'Fonction brevo-campagnes indisponible (non déployée)'}; if (!r.ok) throw new Error(r.error); return r;
}
const charger = async () => { try { const [c, m, e, l] = await Promise.all([brevo('campagnes'), brevo('modeles'), brevo('expediteurs'), brevo('listes')]);
  Object.assign(C, {campagnes: c.campaigns || [], modeles: m.templates || [], expediteurs: e.senders || [], listes: l.lists || [], erreur: ''}); }
  catch (err) { Object.assign(C, {campagnes: [], modeles: [], expediteurs: [], listes: [], erreur: err.message}); } render(); };
const donnees = () => ({contacts: S.db.contacts || [], structures: S.db.structures || [], liens: S.db.contact_structures || [], prospects: (S.db.prospects || []).map(p => ({...p, project_ids: p.project_ids || [p.project_id]})),
  salles: S.db.structure_events || []});

export function campagnesHTML(){
  if (C.campagnes === null){ charger(); return '<div class="empty panel">Lecture des campagnes dans Brevo…</div>'; }
  const tab = curTab('camp', 'campagnes');
  const corps = {campagnes: listeHTML, destinataires: destinatairesHTML, lettres: lettresHTML, modeles: modelesHTML}[tab]();
  return `${C.erreur ? `<p class="warn-txt" role="alert">Brevo : ${esc(C.erreur)}</p>` : ''}${tabsBar('camp', [['campagnes', 'Campagnes'], ['modeles', 'Modèles Brevo'], ['lettres', 'Lettres'], ['destinataires', 'Destinataires']])}${corps}
    <p class="help">Brevo reste le seul moteur de diffusion. Désabonnés : jamais servis par Brevo. Suivi des ouvertures : actif selon le réglage du compte Brevo (l’API ne permet pas de le désactiver campagne par campagne). Aucune campagne ne crée de suivi de prospection.</p>`;
}
function listeHTML(){
  return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="campCreer">Nouvelle campagne</button><button class="btn sm ghost" data-act="campRecharger">Actualiser</button><button class="btn sm ghost" data-act="campHistorique">Historique d’un contact</button></div>
    ${(C.campagnes || []).length ? `<div class="tbl-wrap"><table data-campagnes><thead><tr><th>Campagne</th><th>Statut</th><th>Date</th><th class="num">Envoyés</th><th class="num">Ouvertures</th><th class="num">Clics</th><th></th></tr></thead><tbody>${C.campagnes.map(c => { const k = indicateurs(c.statistics?.globalStats), a = actionsPermises(c.status, {essai: C.essai});
      return `<tr data-campagne="${c.id}"><td><b>${esc(c.name)}</b><br><span class="small">${esc(c.subject || '')}</span></td><td>${esc(STATUTS_CAMPAGNE[c.status] || c.status)}</td><td class="small">${c.scheduledAt ? fmtDate(c.scheduledAt) : c.sentDate ? fmtDate(c.sentDate) : ''}</td>
        <td class="num">${k.envoyes || ''}</td><td class="num">${k.tauxOuverture == null ? '' : pct(k.tauxOuverture)}</td><td class="num">${k.tauxClic == null ? '' : pct(k.tauxClic)}</td>
        <td class="nowrap"><button class="btn sm ghost" data-act="campStats" data-id="${c.id}">Statistiques</button>${a.test ? `<button class="btn sm ghost" data-act="campTest" data-id="${c.id}">Test</button>` : ''}
          ${a.programmer ? `<button class="btn sm ghost" data-act="campProgrammer" data-id="${c.id}">Programmer</button>` : ''}${a.annuler ? `<button class="btn sm ghost" data-act="campAnnuler" data-id="${c.id}">Annuler la programmation</button>` : ''}
          <button class="btn sm ghost" data-act="campDupliquer" data-id="${c.id}">Dupliquer</button>${a.envoyer ? `<button class="btn sm" data-act="campEnvoyer" data-id="${c.id}">Envoyer…</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Aucune campagne lue.</p>'}`;
}
function modelesHTML(){
  return (C.modeles || []).map(m => `<p class="m0" data-modele="${m.id}"><b>${esc(m.name)}</b> <span class="small">${esc(m.subject || '')}</span>
    <button class="btn sm ghost" data-act="campApercuModele" data-id="${m.id}">Aperçu</button><button class="btn sm" data-act="campCreer" data-modele="${m.id}">Campagne à partir de ce modèle</button></p>`).join('')
    + '<p class="help">Le modèle est copié tel quel dans la nouvelle campagne : l’original n’est jamais modifié. La mise en forme se retouche dans l’éditeur de Brevo (aucune intégration officielle de cet éditeur hors de Brevo), ou sur la copie HTML.</p>';
}
function lettresHTML(){
  const ls = S.db.campagnes_lettres || [], l = C.lettre && ls.find(x => x.id === C.lettre);
  if (!l) return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="campLettre">Nouvelle lettre</button></div>${ls.map(x => `<p class="m0"><button class="link-btn" data-act="campLettreOuvrir" data-id="${x.id}">${esc(x.nom)}</button> · ${(x.blocs || []).length} bloc(s)</p>`).join('') || '<p class="muted">Aucune lettre.</p>'}`;
  APERCU = lettreHTML(l.blocs);
  return `<div class="vh-actions mb-sm"><button class="btn sm ghost" data-act="campLettreFermer">← Lettres</button>${BLOCS.map(([k, t]) => `<button class="btn sm" data-act="campBloc" data-type="${k}">+ ${esc(t)}</button>`).join('')}<button class="btn sm primary" data-act="campCreer" data-lettre="${l.id}">Créer la campagne dans Brevo</button></div>
    <div class="camp-editeur"><ol class="camp-blocs" data-blocs>${(l.blocs || []).map((b, i) => `<li data-bloc="${i}">${esc(BLOCS.find(x => x[0] === b.type)?.[1] || b.type)} <span class="small muted">${esc(String(b.texte || b.alt || texteDe(b.html || '')).slice(0, 50))}</span>
      <button class="btn sm ghost" data-act="campBlocEdit" data-i="${i}">Modifier</button><button class="btn sm ghost" data-act="campBlocMove" data-i="${i}" data-s="-1" aria-label="Monter">↑</button><button class="btn sm ghost" data-act="campBlocMove" data-i="${i}" data-s="1" aria-label="Descendre">↓</button><button class="btn sm ghost danger" data-act="campBlocSuppr" data-i="${i}" aria-label="Supprimer le bloc">✕</button></li>`).join('')}</ol>
    <div class="camp-apercus"><figure><figcaption>Ordinateur</figcaption><div class="camp-ordi" data-apercu></div></figure><figure><figcaption>Téléphone</figcaption><div class="camp-tel" data-apercu></div></figure></div></div>`;
}
/** Texte brut d'un bloc (aperçu de la liste) : lu par le navigateur sans exécution ni insertion, puis échappé à l'affichage */
const texteDe = html => new DOMParser().parseFromString(String(html), 'text/html').body.textContent || '';
function destinatairesHTML(){
  const r = destinataires(C.criteres, donnees()), sels = S.db.campagnes_selections || [], tags = [...new Set((S.db.structures || []).flatMap(s => s.tags || []))].sort();
  const roles = [...new Set((S.db.contacts || []).flatMap(c => c.roles || []))].sort();
  return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="campCriteres">Critères</button><button class="btn sm" data-act="campSelectionSave">Enregistrer la sélection</button><button class="btn sm" data-act="campSelectionCsv">Exporter (CSV)</button><button class="btn sm" data-act="campSelectionListe">Créer une liste Brevo</button>${sels.map(s => `<button class="btn sm ghost" data-act="campSelectionLoad" data-id="${s.id}">${esc(s.nom)}${s.dynamique ? '' : ' (fixe)'}</button>`).join('')}</div>
    <p data-decompte><b>${r.total}</b> adresse(s) retenue(s) · ${r.exclus.length} exclue(s)${Object.entries(r.motifs).map(([m, n]) => ` · ${esc(m)} : ${n}`).join('')}</p>
    <p class="small muted">Critères : ${esc(JSON.stringify(C.criteres))}</p><p class="help">Fonctions disponibles : ${roles.slice(0, 20).map(esc).join(', ')} · types de structures : ${tags.slice(0, 20).map(esc).join(', ')}</p>`;
}

const lettre = () => (S.db.campagnes_lettres || []).find(x => x.id === C.lettre);
const majBlocs = async blocs => { const l = lettre(); if (l) await save('campagnes_lettres', l.id, {blocs}); };
const champsBloc = t => ({texte: [{k: 'html', label: 'Texte (HTML simple ; variables : {{ contact.PRENOM }})', type: 'textarea', rows: 5, full: true}],
  image: [{k: 'src', label: 'Adresse de l’image (https)'}, {k: 'alt', label: 'Texte de remplacement'}, {k: 'lien', label: 'Lien'}], logo: [{k: 'src', label: 'Adresse du logo (https)'}, {k: 'largeur', label: 'Largeur (px)', type: 'number'}],
  bouton: [{k: 'texte', label: 'Texte du bouton'}, {k: 'lien', label: 'Lien'}, {k: 'couleur', label: 'Couleur (#RRGGBB)'}], separateur: [],
  colonnes: [{k: 'gauche', label: 'Colonne gauche (HTML simple)', type: 'textarea', rows: 3, full: true}, {k: 'droite', label: 'Colonne droite', type: 'textarea', rows: 3, full: true}],
  reseaux: [{k: 'liens_txt', label: 'Réseaux (un par ligne : nom ; adresse)', type: 'textarea', rows: 3, full: true}]})[t] || [];

export const CAMP_ACTIONS = {
  campRecharger: () => { C.campagnes = null; render(); },
  campLettre: async () => { const nom = await askText({title: 'Nouvelle lettre', label: 'Nom'}); if (!nom) return; const l = await insert('campagnes_lettres', {nom, blocs: [{type: 'texte', html: `<p>Bonjour ${variable('PRENOM')},</p>`}]}); if (l){ C.lettre = l.id; render(); } },
  campLettreOuvrir: t => { C.lettre = t.dataset.id; render(); },
  campLettreFermer: () => { C.lettre = null; render(); },
  campBloc: async t => { const l = lettre(); if (l) await majBlocs([...(l.blocs || []), {type: t.dataset.type, ...(t.dataset.type === 'texte' ? {html: '<p>Texte</p>'} : {})}]); },
  campBlocMove: async t => { const l = lettre(); if (l) await majBlocs(deplacer(l.blocs || [], Number(t.dataset.i), Number(t.dataset.s))); },
  campBlocSuppr: async t => { const l = lettre(); if (l && await confirmAsk('Supprimer ce bloc ?', '', 'Supprimer')) await majBlocs((l.blocs || []).filter((_, i) => i !== Number(t.dataset.i))); },
  campBlocEdit: async t => { const l = lettre(); if (!l) return; const i = Number(t.dataset.i), b = l.blocs[i];
    await openModal({title: 'Modifier le bloc', values: {...b, liens_txt: (b.liens || []).map(x => `${x.nom} ; ${x.url}`).join('\n')}, fields: champsBloc(b.type),
      onSave: async v => { const nb = {...b, ...v}; if (b.type === 'reseaux') nb.liens = String(v.liens_txt || '').split('\n').map(x => x.split(';').map(y => y.trim())).filter(x => x[0]).map(([nom, url]) => ({nom, url}));
        delete nb.liens_txt; await majBlocs(l.blocs.map((x, j) => j === i ? nb : x)); return true; }}); },
  campCriteres: async () => { const k = C.criteres;
    await openModal({title: 'Destinataires : critères', wide: true, values: {fonctions: k.fonctions || [], tags: k.tags || [], departements: (k.departements || []).join(', '), jaugeMin: k.jaugeMin ?? '', jaugeMax: k.jaugeMax ?? '', configurations: k.configurations || [], projets: k.projets || []},
      fields: [{k: 'fonctions', label: 'Fonctions', type: 'checks', full: true, options: [...new Set((S.db.contacts || []).flatMap(c => c.roles || []))].sort().map(r => [r, r])},
        {k: 'tags', label: 'Types de structures', type: 'checks', full: true, options: [...new Set((S.db.structures || []).flatMap(s => s.tags || []))].sort().map(r => [r, r])},
        {k: 'departements', label: 'Départements (codes, séparés par des virgules)'}, {k: 'jaugeMin', label: 'Jauge minimale', type: 'number'}, {k: 'jaugeMax', label: 'Jauge maximale', type: 'number'},
        {k: 'configurations', label: 'Configuration des lieux', type: 'checks', full: true, options: LIEU_CONFIGS}, {k: 'projets', label: 'Projets (suivis)', type: 'checks', full: true, options: (S.db.projects || []).filter(p => p.active !== false).map(p => [p.id, p.name])}],
      onSave: async v => { C.criteres = {...C.criteres, fonctions: v.fonctions, tags: v.tags, departements: String(v.departements || '').split(/[,\s]+/).filter(Boolean), jaugeMin: v.jaugeMin, jaugeMax: v.jaugeMax, configurations: v.configurations, projets: v.projets}; render(); return true; }}); },
  // §10 (05/12/2026, A27) : la sélection vers Brevo — export CSV (aucun transfert) ou liste de campagne créée par le serveur, seulement si
  // le réglage brevo_listes_campagnes l'autorise (sinon refus expliqué : ajouter des contacts existants à une liste modifie Brevo)
  campSelectionCsv: () => { const r = destinataires(C.criteres, donnees());
    downloadCSV('Sélection MATRICE', [['Adresse', 'Prénom', 'Nom'], ...r.retenus.map(x => [x.email, x.prenom, x.nom])]); },
  campSelectionListe: async () => { const r = destinataires(C.criteres, donnees()); if (!r.total) return toast('Aucune adresse retenue', true);
    const nom = await askText({title: 'Créer une liste Brevo', text: `${r.total} adresse(s) seront ajoutées à une NOUVELLE liste Brevo (les contacts déjà présents dans Brevo y sont ajoutés, jamais modifiés ni retirés des autres listes).`, label: 'Nom de la liste', ok: 'Créer la liste'});
    if (!nom) return;
    try { const x = await brevo('liste_depuis_selection', {nom, emails: r.retenus.map(y => y.email)}); toast(`Liste créée dans Brevo (${x.ajoutes} adresse(s))`); C.campagnes = null; render(); }
    catch (e) { toast(e.message, true); } },
  campSelectionSave: async () => { const nom = await askText({title: 'Enregistrer la sélection', label: 'Nom'}); if (!nom) return;
    const fixe = await confirmAsk('Liste fixe ou dynamique ?', 'Dynamique : les critères sont relus à chaque usage. Fixe : les adresses d’aujourd’hui sont figées.', 'Figer les adresses');
    await insert('campagnes_selections', {nom, dynamique: !fixe, criteres: C.criteres, adresses: fixe ? destinataires(C.criteres, donnees()).retenus.map(x => x.email) : []}); },
  campSelectionLoad: t => { const s = (S.db.campagnes_selections || []).find(x => x.id === t.dataset.id); if (s){ C.criteres = s.criteres || {}; render(); } },
  campCreer: async t => { if (C.expediteurs === null) await charger();
    const l = t.dataset.lettre && (S.db.campagnes_lettres || []).find(x => x.id === t.dataset.lettre);
    await openModal({title: 'Nouvelle campagne Brevo', wide: true, values: {modele: t.dataset.modele || '', nom: l?.nom || ''},
      fields: [{k: 'nom', label: 'Nom de la campagne'}, {k: 'objet', label: 'Objet'}, {k: 'apercu', label: 'Texte d’aperçu'},
        {k: 'expediteur', label: 'Expéditeur (identités autorisées dans Brevo)', type: 'select', blank: false, options: (C.expediteurs || []).filter(x => x.active !== false).map(x => [x.id, `${x.name} <${x.email}>`])},
        {k: 'reponse', label: 'Adresse de réponse', type: 'email'}, {k: 'listes', label: 'Listes Brevo', type: 'checks', full: true, options: (C.listes || []).map(x => [String(x.id), `${x.name} (${x.uniqueSubscribers ?? x.totalSubscribers ?? '?'})`])},
        {k: 'exclusions', label: 'Listes exclues', type: 'checks', full: true, options: (C.listes || []).map(x => [String(x.id), x.name])},
        ...(l ? [] : [{k: 'modele', label: 'Modèle Brevo (copié, jamais modifié)', type: 'select', options: (C.modeles || []).map(m => [String(m.id), m.name])}])],
      onSave: async v => { if (!v.nom || !v.objet || !v.expediteur || !(v.listes || []).length) return toast('Nom, objet, expéditeur et au moins une liste', true), false;
        if (!l && !v.modele) return toast('Choisis un modèle ou crée la campagne depuis une lettre', true), false;
        try { const r = await brevo('creer', {nom: v.nom, objet: v.objet, apercu: v.apercu, expediteur: {id: Number(v.expediteur)}, reponse: v.reponse || null, listes: v.listes.map(Number), exclusions: (v.exclusions || []).map(Number),
            ...(l ? {html: lettreHTML(l.blocs)} : {modele_id: Number(v.modele)})});
          if (l) await save('campagnes_lettres', l.id, {brevo_campagne_id: r.id}); toast('Campagne créée dans Brevo (brouillon)'); C.campagnes = null; render(); return true; }
        catch (e) { toast(e.message, true); return false; } }}); },
  campStats: async t => { try { const r = await brevo('campagne', {id: t.dataset.id}), c = r.campagne, k = indicateurs(c.statistics?.globalStats || c.statistics?.campaignStats?.[0]);
    const liens = Object.entries(c.statistics?.linksStats || {}).map(([u, n]) => `${u} : ${n}`).slice(0, 15).join('\n');
    await confirmAsk(`Statistiques · ${c.name}`, `Envoyés ${k.envoyes} · délivrés ${k.delivres} (${pct(k.delivrabilite)})\nOuvertures ${k.ouvertures} (${pct(k.tauxOuverture)}) · clics ${k.clics} (${pct(k.tauxClic)})\nDésabonnements ${k.desabonnements} · erreurs de distribution ${k.erreurs} · plaintes ${k.plaintes}\n\nLiens :\n${liens || '—'}\n\nSuivi des ouvertures : actif (réglage du compte Brevo).`, 'Fermer'); }
    catch (e) { toast(e.message, true); } },
  campTest: async t => { const a = await askText({title: 'Envoyer un test', label: 'Adresses (séparées par des virgules)'}); if (!a) return;
    try { await brevo('test', {id: t.dataset.id, adresses: a.split(/[,\s]+/).filter(Boolean)}); toast('Test envoyé par Brevo'); } catch (e) { toast(e.message, true); } },
  campProgrammer: async t => { await openModal({title: 'Programmer l’envoi', fields: [{k: 'jour', label: 'Jour', type: 'date'}, {k: 'heure', label: 'Heure (HH:MM, heure de Paris)'}],
    onSave: async v => { if (!v.jour || !/^\d{1,2}:\d{2}$/.test(v.heure || '')) return toast('Jour et heure', true), false;
      const [hh, mm] = v.heure.split(':').map(Number), ms = instant(v.jour, hh * 60 + mm, TZ);   // heure de Paris, quel que soit le fuseau de l'appareil
      if (ms == null || hh > 23 || mm > 59) return toast('Heure invalide', true), false;
      const mot = await askText({title: 'Programmer l’envoi', text: `Brevo enverra la campagne à ses listes le ${fmtDate(v.jour)} à ${v.heure} (heure de Paris). Pour confirmer, écris ENVOYER.`, label: 'Confirmation', check: x => x === 'ENVOYER' ? '' : 'Écris ENVOYER'});
      if (mot !== 'ENVOYER') return false;
      try { await brevo('programmer', {id: t.dataset.id, quand: new Date(ms).toISOString(), confirmation: 'ENVOYER'}); C.campagnes = null; render(); return true; } catch (e) { toast(e.message, true); return false; } }}); },
  campAnnuler: async t => { if (!(await confirmAsk('Annuler la programmation ?', 'La campagne repasse en suspens dans Brevo.', 'Annuler la programmation'))) return;
    try { await brevo('annuler', {id: t.dataset.id}); C.campagnes = null; render(); } catch (e) { toast(e.message, true); } },
  campDupliquer: async t => { try { await brevo('dupliquer', {id: t.dataset.id}); toast('Copie créée (brouillon)'); C.campagnes = null; render(); } catch (e) { toast(e.message, true); } },
  campEnvoyer: async t => { const c = (C.campagnes || []).find(x => String(x.id) === t.dataset.id);
    const mot = await askText({title: 'Envoyer la campagne maintenant', text: `« ${c?.name || ''} » part tout de suite par Brevo à ses listes. Pour confirmer, écris ENVOYER.`, label: 'Confirmation', check: v => v === 'ENVOYER' ? '' : 'Écris ENVOYER'});
    if (mot !== 'ENVOYER') return; try { await brevo('envoyer', {id: t.dataset.id, confirmation: 'ENVOYER'}); toast('Campagne envoyée par Brevo'); C.campagnes = null; render(); } catch (e) { toast(e.message, true); } },
  campApercuModele: async t => { try { const r = await brevo('modele', {id: t.dataset.id}); const w = window.open('', '_blank'); if (!w) return toast('Fenêtre bloquée', true);
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(r.modele.name)}</title><iframe sandbox="allow-popups" referrerpolicy="no-referrer" style="width:100%;height:96vh;border:0" srcdoc="${esc(frameDoc(r.modele.htmlContent || '', true))}"></iframe>`); w.document.close(); } catch (e) { toast(e.message, true); } },
  campHistorique: async () => { const email = await askText({title: 'Historique marketing d’un contact', label: 'Adresse'}); if (!email) return;
    try { const r = await brevo('historique', {email}); const l = [...(r.messagesSent || []).map(x => `envoyé : campagne ${x.campaignId} (${fmtDate(x.eventTime)})`), ...(r.opened || []).map(x => `ouvert : campagne ${x.campaignId}`), ...(r.clicked || []).map(x => `clic : campagne ${x.campaignId}`), ...(r.unsubscriptions?.userUnsubscription || []).map(x => `désabonné : campagne ${x.campaignId}`)];
      await confirmAsk(`Historique · ${email}`, l.join('\n') || 'Aucune campagne.', 'Fermer'); } catch (e) { toast(e.message, true); } },
};
export { projName };

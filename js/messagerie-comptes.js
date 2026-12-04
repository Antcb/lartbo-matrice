/**
 * ✉️ Messagerie multicomptes — écrans (chantier v2, §30 à §39 ; règles : js/messagerie-multi.js ; base : migration v2_12 ;
 * connecteur IMAP / SMTP : fonction mail-imap). Barre latérale (boîte unifiée, comptes, dossiers, filtres), comptes et identités
 * (Réglages › Messagerie), rattachements multiples d'une conversation, ordre des messages (préférence individuelle).
 */
import { S, touch } from './state.js';
import { insert, remove, sb } from './data.js';
import { byId, projName, prospectTitle, showLabel, structName } from './selectors.js';
import { M, MAIL_ACTIONS } from './mailbox.js';
import { dossiersHTML } from './messagerie-imap.js';
const ACTIONS_MAIL = () => MAIL_ACTIONS;
import { FOURNISSEURS } from './messagerie-multi.js';
import { openModal } from './ui/modal.js';
import { confirmAsk } from './ui/dialog.js';
import { MAIL_RE, esc, toast } from './utils.js';
import { render } from './app.js';

const moi = () => String(S.user?.email || '').toLowerCase();
export const comptesVisibles = () => (S.db.mail_comptes || []).filter(c => c.actif !== false);
export const prefsMessagerie = () => (S.db.user_preferences || []).find(p => p.email === moi())?.messagerie || {};
export async function majPrefs(patch){
  const value = {...prefsMessagerie(), ...patch}, row = (S.db.user_preferences || []).find(p => p.email === moi());
  if (row) row.messagerie = value; else (S.db.user_preferences ||= []).push({email: moi(), messagerie: value}); touch('user_preferences');
  const {error} = await sb.from('user_preferences').upsert({email: moi(), messagerie: value}, {onConflict: 'email'}); if (error) toast('Préférence gardée pour cette session seulement : ' + error.message, true);
  render();
}

/** Barre latérale : boîte unifiée, chaque compte, filtres (non lus, étoilés, à rattacher), gestion des comptes */
export function barreMessagerie(owner){
  const th = S.db.mail_threads || [], n = mb => th.filter(t => (!mb || (t.mailbox || 'anthony') === mb) && (t.labels || []).includes('INBOX') && t.unread).length;
  const btn = (k, l, c) => `<button type="button" class="mail-cpt" data-act="mailCompte" data-c="${esc(k)}" aria-current="${(M.compte || '') === k}">${l}${c ? ` <span class="count">${c}</span>` : ''}</button>`;
  const f = (k, l) => `<button type="button" class="mail-cpt" data-act="mailFiltre" data-f="${k}" aria-current="${M.filter === k}">${l}</button>`;
  return `<nav class="panel pad mail-barre" aria-label="Comptes et dossiers">${btn('', 'Toutes les boîtes', n(''))}
    ${owner ? btn('anthony', 'anthony@', n('anthony')) : ''}${comptesVisibles().map(c => btn('compte:' + c.id, esc(c.nom || c.adresse), n('compte:' + c.id))).join('')}
    ${dossiersHTML()}
    <hr>${f('inbox', 'Boîte de réception')}${f('unread', 'Non lus')}${f('starred', 'Étoilés')}${f('link', 'À rattacher')}
    <hr><button type="button" class="btn sm ghost" data-act="mailComptes">Comptes de messagerie…</button></nav>`;
}
/** Rattachements d'une conversation (plusieurs suivis, structures, projets, dates ; une seule référence du message) */
export function rattachementsHTML(row){
  const rs = (S.db.mail_rattachements || []).filter(r => r.thread_id === row.id);
  const lib = r => r.prospect_id ? ['Suivi', prospectTitle(byId('prospects', r.prospect_id) || {}), 'openSuivi', r.prospect_id] : r.structure_id ? ['Structure', structName(r.structure_id), 'openStructure', r.structure_id]
    : r.project_id ? ['Projet', projName(r.project_id), 'openProject', r.project_id] : ['Date', showLabel(byId('shows', r.show_id)), 'openShowProd', r.show_id];
  return `<div class="mail-rattachements" data-rattachements="${row.id}"><b>Rattachements</b> ${rs.map(r => { const [k, l, act, id] = lib(r);
      return `<span class="att-chip">${esc(k)} : <button class="link-btn" data-act="${act}" data-id="${esc(id)}">${esc(l || '—')}</button> <button class="btn sm ghost" data-act="mailRattRetirer" data-id="${r.id}" aria-label="Retirer ce rattachement">✕</button></span>`; }).join(' ') || '<span class="muted">aucun autre</span>'}
    <button class="btn sm" data-act="mailRattAjouter" data-id="${row.id}">Ajouter un rattachement</button></div>`;
}

export function messageriePanel(){
  const cs = S.db.mail_comptes || [];
  return `<div class="panel pad" id="messagerie-panel"><h3 class="panel-title">Messagerie : comptes et identités</h3>
    ${cs.map(c => `<p class="m0" data-mail-compte="${c.id}"><b>${esc(c.nom || c.adresse)}</b> · ${esc(c.adresse)} · ${esc(FOURNISSEURS[c.fournisseur === 'imap' ? (c.imap?.hote === 'ssl0.ovh.net' ? 'ovh' : 'autre') : c.fournisseur === 'microsoft' ? 'microsoft' : 'gmail']?.nom || c.fournisseur)}
      ${(c.partage_avec || []).length ? ' · partagée' : ' · personnelle'}${c.derniere_erreur ? ` <span class="warn-txt">${esc(c.derniere_erreur)}</span>` : ''}
      <button class="btn sm ghost" data-act="mailCompteEdit" data-id="${c.id}">Modifier</button>${c.fournisseur === 'imap' && c.titulaire === moi() ? `<button class="btn sm ghost" data-act="mailCompteSecret" data-id="${c.id}">Mot de passe</button>` : ''}
      ${c.fournisseur === 'imap' ? `<button class="btn sm ghost" data-act="mailCompteTester" data-id="${c.id}">Tester</button><button class="btn sm ghost" data-act="mailCompteSync" data-id="${c.id}">Synchroniser</button>` : ''}</p>`).join('') || '<p class="muted">Seule la boîte anthony@ (Gmail) est reliée.</p>'}
    <button class="btn sm" data-act="mailCompteEdit">Ajouter un compte</button>
    <p class="help">OVH et fournisseurs standards : IMAP / SMTP (mot de passe rangé dans le coffre du serveur, jamais affiché). Gmail : script dédié par boîte. Microsoft 365 / Outlook : connexion OAuth à autoriser (inscription d’une application Microsoft, A26). Les messages personnels non rattachés restent privés.</p></div>`;
}

const invoque = async (action, compte_id, extra = {}) => { const {data, error} = await sb.functions.invoke('mail-imap', {body: {action, compte_id, ...extra}});
  return data || {ok: false, error: error?.message || 'Fonction mail-imap indisponible (non déployée)'}; };
export const MESS_ACTIONS = {
  mailFiltre: t => ACTIONS_MAIL().mailFilter(t),   // filtres de la barre latérale = mêmes filtres que les onglets
  mailCompte: async t => { M.compte = t.dataset.c || null; M.open = null; (await import('./messagerie-imap.js')).D.selection.clear(); render(); },
  mailOrdre: () => majPrefs({ordre: prefsMessagerie().ordre === 'ancien' ? 'recent' : 'ancien'}),
  mailBarre: () => majPrefs({barre: prefsMessagerie().barre === 'masquee' ? 'visible' : 'masquee'}),
  mailComptes: () => { S.view = 'settings'; render(); setTimeout(() => document.getElementById('messagerie-panel')?.scrollIntoView(), 50); },
  mailCompteEdit: async t => { const c = t.dataset.id ? (S.db.mail_comptes || []).find(x => x.id === t.dataset.id) : null;
    await openModal({title: c ? 'Compte de messagerie' : 'Ajouter un compte de messagerie', wide: true,
      values: {fournisseur: c ? (c.fournisseur === 'imap' ? (c.imap?.hote === 'ssl0.ovh.net' ? 'ovh' : 'autre') : c.fournisseur === 'microsoft' ? 'microsoft' : 'gmail') : 'ovh', adresse: c?.adresse || '', nom: c?.nom || '',
        imap_hote: c?.imap?.hote || '', imap_port: c?.imap?.port || '', smtp_hote: c?.smtp?.hote || '', smtp_port: c?.smtp?.port || '', utilisateur: c?.imap?.utilisateur || '',
        partage: (c?.partage_avec || []).join(', '), identites: (c?.identites || []).map(i => `${i.adresse} ; ${i.nom || ''}`).join('\n'), signature: (c?.identites || [])[0]?.signature_html || ''},
      fields: [{k: 'fournisseur', label: 'Fournisseur', type: 'select', blank: false, options: Object.entries(FOURNISSEURS).map(([k, f]) => [k, f.nom])}, {k: 'adresse', label: 'Adresse', type: 'email'}, {k: 'nom', label: 'Nom affiché'},
        {k: 'utilisateur', label: 'Identifiant de connexion (vide = adresse)'}, {k: 'imap_hote', label: 'Serveur IMAP (vide = réglage du fournisseur)'}, {k: 'imap_port', label: 'Port IMAP', type: 'number'},
        {k: 'smtp_hote', label: 'Serveur SMTP'}, {k: 'smtp_port', label: 'Port SMTP', type: 'number'}, {k: 'partage', label: 'Boîte partagée avec (adresses de l’équipe)', full: true},
        {k: 'identites', label: 'Identités d’expédition (une par ligne : adresse ; nom)', type: 'textarea', rows: 2, full: true}, {k: 'signature', label: 'Signature (HTML simple)', type: 'textarea', rows: 3, full: true}],
      onSave: async v => { const f = FOURNISSEURS[v.fournisseur], adresse = String(v.adresse || '').trim().toLowerCase();
        if (!MAIL_RE.test(adresse)) return toast('Adresse invalide', true), false;
        if (f.oauth) return toast('Microsoft 365 / Outlook : connexion OAuth à autoriser d’abord (inscription d’une application Microsoft, A26)', true), false;
        if (f.script) return toast('Gmail : une boîte Gmail se relie par son propre script (même installation que la boîte anthony@), à prévoir à l’installation', true), false;
        const identites = String(v.identites || '').split('\n').map(l => l.split(';').map(x => x.trim())).filter(x => MAIL_RE.test(x[0] || ''))
          .map(([a, nom], i) => ({adresse: a.toLowerCase(), nom: nom || v.nom || '', defaut: i === 0, signature_html: v.signature || ''}));
        const row = {fournisseur: 'imap', adresse, nom: v.nom || null, titulaire: c?.titulaire || moi(), partage_avec: String(v.partage || '').split(/[,\s]+/).map(x => x.toLowerCase()).filter(x => MAIL_RE.test(x)),
          imap: {hote: v.imap_hote || f.imap?.hote, port: Number(v.imap_port) || f.imap?.port || 993, securite: 'ssl', utilisateur: v.utilisateur || adresse},
          smtp: {hote: v.smtp_hote || f.smtp?.hote, port: Number(v.smtp_port) || f.smtp?.port || 465, securite: 'ssl', utilisateur: v.utilisateur || adresse},
          identites: identites.length ? identites : [{adresse, nom: v.nom || '', defaut: true, signature_html: v.signature || ''}]};
        if (!row.imap.hote || !row.smtp.hote) return toast('Serveurs IMAP et SMTP à indiquer', true), false;
        if (c){ const {error} = await sb.from('mail_comptes').update(row).eq('id', c.id); if (error) return toast(error.message, true), false; Object.assign(c, row); touch('mail_comptes'); render(); return true; }
        return !!(await insert('mail_comptes', {...row, actif: true})); }});
  },
  mailCompteSecret: async t => { await openModal({title: 'Mot de passe du compte', saveLabel: 'Ranger dans le coffre', fields: [{k: 'mdp', label: 'Mot de passe (ou mot de passe d’application)', type: 'password'},
      {k: '_i', type: 'html', full: true, html: '<p class="help m0">Envoyé une seule fois au serveur, rangé dans son coffre ; jamais affiché ni gardé dans le navigateur.</p>'}],
    onSave: async v => { if (!v.mdp) return false; const r = await invoque('secret', t.dataset.id, {mot_de_passe: v.mdp}); toast(r.ok ? 'Mot de passe enregistré' : r.error, !r.ok); return r.ok; }}); },
  mailCompteTester: async t => { const r = await invoque('tester', t.dataset.id); toast(r.ok ? `Connexion réussie : ${r.dossiers.length} dossier(s)` : r.error, !r.ok); },
  mailCompteSync: async t => { const r = await invoque('synchroniser', t.dataset.id); if (!r.ok) return toast(r.error, true);
    toast(`Synchronisé : ${Object.values(r.bilan || {}).reduce((a, b) => a + b, 0)} message(s)`); const {refreshFor} = await import('./data.js'); await refreshFor('mail_threads', 'mailbox', ['compte:' + t.dataset.id]).catch(() => {}); render(); },
  mailRattAjouter: async t => { const row = byId('mail_threads', t.dataset.id); if (!row) return;
    await openModal({title: 'Ajouter un rattachement', fields: [{k: 'type', label: 'Type', type: 'select', blank: false, options: [['prospect', 'Suivi'], ['structure', 'Structure'], ['project', 'Projet'], ['show', 'Date']]},
      {k: 'prospect', label: 'Suivi', type: 'select', options: (S.db.prospects || []).slice(0, 400).map(p => [p.id, prospectTitle(p)])}, {k: 'structure', label: 'Structure', type: 'ac', kind: 'structures'},
      {k: 'project', label: 'Projet', type: 'project'}, {k: 'show', label: 'Date', type: 'select', options: (S.db.shows || []).filter(s => s.date && !s.archived_at).slice(-300).map(s => [s.id, showLabel(s)])}],
      onSave: async v => { const id = v[v.type]; if (!id) return toast('Choisis la fiche', true), false;
        if ((S.db.mail_rattachements || []).some(r => r.thread_id === row.id && r[v.type + '_id'] === id)) return toast('Déjà rattaché à cette fiche', true), false;
        return !!(await insert('mail_rattachements', {thread_id: row.id, [v.type + '_id']: id, origine: 'manuel', created_by: moi()})); }});
  },
  mailRattRetirer: async t => { if (await confirmAsk('Retirer ce rattachement ?', 'Le mail n’est pas supprimé ; il n’apparaît simplement plus sur cette fiche.', 'Retirer')) await remove('mail_rattachements', t.dataset.id); },
};

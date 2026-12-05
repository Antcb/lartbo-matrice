/**
 * ✉️ Messagerie multicomptes — chantier v2, §30 à §39 (module pur : tests/static/messagerie-multi.mjs).
 * Comptes (Gmail par le script existant, IMAP / SMTP pour OVH et les fournisseurs standards), identités d'expédition et signatures,
 * réponse depuis une autre adresse dans le même fil, conversation unifiée entre comptes, rôles des dossiers (dossiers IMAP ≠ libellés
 * Gmail), ordre chronologique réglable, historique cité repliable, recherche et filtres, absence de doublons.
 */
const low = s => String(s || '').trim().toLowerCase();
const adr = s => (String(s || '').match(/<([^<>]+)>\s*$/) || [, s])[1].trim().toLowerCase();

/** Réglages connus des fournisseurs (pages d'aide publiques) ; Microsoft 365 / Outlook : OAuth obligatoire (A26) */
export const FOURNISSEURS = {
  ovh: {nom: 'OVH (MX Plan / Email Pro)', imap: {hote: 'ssl0.ovh.net', port: 993, securite: 'ssl'}, smtp: {hote: 'ssl0.ovh.net', port: 465, securite: 'ssl'}},
  gmail: {nom: 'Gmail / Google Workspace', script: true},
  microsoft: {nom: 'Microsoft 365 / Outlook', oauth: true, imap: {hote: 'outlook.office365.com', port: 993, securite: 'ssl'}, smtp: {hote: 'smtp.office365.com', port: 587, securite: 'starttls'}},
  autre: {nom: 'Autre fournisseur (IMAP / SMTP)'}};

/** Identités utilisables par une personne : celles des comptes dont elle est titulaire ou qui lui sont partagés */
export function identitesDisponibles(comptes, moi){
  const out = [];
  for (const c of comptes || []){
    if (!c.actif || !(low(c.titulaire) === low(moi) || (c.partage_avec || []).map(low).includes(low(moi)))) continue;
    const ids = (c.identites || []).length ? c.identites : [{adresse: c.adresse, nom: c.nom, defaut: true}];
    for (const i of ids) out.push({adresse: low(i.adresse), nom: i.nom || c.nom || '', signature_html: i.signature_html || '', compte_id: c.id,
      transport: c.fournisseur === 'imap' ? 'smtp' : c.fournisseur === 'gmail_script' ? 'gmail' : 'oauth', defaut: !!i.defaut});
  }
  return out;
}
/** Identité proposée pour répondre : l'adresse qui a reçu le message (destinataire ou copie), sinon l'identité par défaut */
export function identiteParDefaut(message, identites){
  const recues = [...(message?.to || []), ...(message?.cc || [])].map(x => adr(x?.email || x));
  return (identites || []).find(i => recues.includes(i.adresse)) || (identites || []).find(i => i.defaut) || (identites || [])[0] || null;
}
/** En-têtes d'une réponse : le fil continue quel que soit le compte qui envoie (In-Reply-To, References), objet « Re: » une seule fois */
export function enTetesReponse(m){
  // (05/12/2026, §7) Message-ID du message : champ message_id, sinon son identifiant s'il en a la forme (<…@…>, messages IMAP)
  // messages Gmail : rfc_id et refs (liste) ; messages IMAP : message_id et references (texte)
  const mid = m?.message_id || m?.rfc_id || (/^<[^<>\s]+@[^<>\s]+>$/.test(String(m?.id || '')) ? m.id : null);
  const refs = [...(Array.isArray(m?.refs) ? m.refs : String(m?.references || '').split(/\s+/)).filter(Boolean), ...(mid ? [mid] : [])];
  return {in_reply_to: mid || null, references: [...new Set(refs)].join(' ') || null, subject: /^re\s*:/i.test(m?.subject || '') ? m.subject : 'Re: ' + (m?.subject || '')};
}
/** Clé de conversation commune à tous les comptes : premier Message-ID de la chaîne des références */
export const cleConversation = m => String(m?.references || '').split(/\s+/).filter(Boolean)[0] || m?.in_reply_to || m?.message_id || null;
/** Regroupe des messages de plusieurs comptes en conversations (aucun doublon : un Message-ID compte une fois) */
export function conversations(messages){
  const vus = new Set(), par = new Map();
  for (const m of [...(messages || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)))){
    const id = m.message_id || m.id; if (vus.has(id)) continue; vus.add(id);
    let cle = cleConversation(m); if (cle && !par.has(cle)){ const k = [...par.keys()].find(k => par.get(k).some(x => x.message_id === m.in_reply_to)); if (k) cle = k; }
    (par.get(cle) || par.set(cle, []).get(cle)).push(m);
  }
  return [...par.entries()].map(([cle, ms]) => ({cle, messages: ms, dernier: ms[ms.length - 1].date, comptes: [...new Set(ms.map(x => x.compte_id).filter(Boolean))]}))
    .sort((a, b) => String(b.dernier).localeCompare(String(a.dernier)));
}
/** Ordre des messages d'une conversation (préférence individuelle : plus récents en haut par défaut) */
export const ordonner = (messages, recentEnHaut = true) => [...(messages || [])].sort((a, b) => recentEnHaut ? String(b.date).localeCompare(String(a.date)) : String(a.date).localeCompare(String(b.date)));
/** Historique cité, repliable (fermé par défaut), sous la réponse */
export function citation(m, esc){
  const qui = m?.from?.name || m?.from?.email || '', quand = m?.date ? new Date(m.date).toLocaleString('fr-FR', {timeZone: 'Europe/Paris'}) : '';
  return `<details class="mail-cite"><summary>Historique : message de ${esc(qui)} du ${esc(quand)}</summary><blockquote type="cite">${m?.html || esc(m?.text || '')}</blockquote></details>`;
}
/** Rôle d'un dossier : attribut spécial IMAP (RFC 6154) d'abord, puis nom usuel ; libellés système Gmail */
export function roleDossier(nom, special = ''){
  const s = low(special), n = low(nom).replace(/^inbox[./]/, '');
  const par = {'\\sent': 'sent', '\\drafts': 'drafts', '\\archive': 'archive', '\\junk': 'junk', '\\trash': 'trash', '\\flagged': 'starred'};
  if (par[s]) return par[s]; if (low(nom) === 'inbox') return 'inbox';
  const g = {sent: 'sent', starred: 'starred', important: 'important', trash: 'trash', spam: 'junk', draft: 'drafts', inbox: 'inbox'}; if (g[n]) return g[n];
  if (/(corbeille|trash|deleted|supprim)/.test(n)) return 'trash'; if (/(envoy|sent)/.test(n)) return 'sent'; if (/(brouillon|draft)/.test(n)) return 'drafts';
  if (/archive/.test(n)) return 'archive'; if (/(ind[eé]sirable|spam|junk|pourriel)/.test(n)) return 'junk';
  return null;
}
/** Filtres et recherche (expéditeur, destinataire, objet, contenu, pièce jointe, structure, projet, rattachement) */
export function filtrer(threads, {q = '', nonLus = false, etoiles = false, nonRattaches = false, compte = null, du = null, au = null, noms = {}} = {}){
  const mots = low(q).normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).filter(Boolean);
  return (threads || []).filter(t => (!nonLus || t.unread) && (!etoiles || (t.labels || []).includes('STARRED') || t.etoile)
    && (!nonRattaches || !(t.rattachements || []).length && !t.prospect_id && !t.structure_id) && (!compte || t.mailbox === compte)
    && (!du || String(t.last_message_at || '') >= du) && (!au || String(t.last_message_at || '').slice(0, 10) <= au)
    && (!mots.length || (() => { const h = low([t.subject, t.snippet, ...(t.participants || []).map(p => `${p.name || ''} ${p.email || ''}`), ...(t.pieces || []), noms[t.structure_id] || '', noms[t.project_id] || ''].join(' '))
      .normalize('NFD').replace(/[̀-ͯ]/g, ''); return mots.every(w => h.includes(w)); })()));
}
/** Brouillon : la version locale plus récente n'est jamais remplacée par la version du serveur (et inversement) */
export const brouillonGagnant = (local, serveur) => !serveur ? local : !local ? serveur : (Number(local.version) || 0) >= (Number(serveur.version) || 0) ? local : serveur;

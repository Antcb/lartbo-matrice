// Connecteur IMAP / SMTP (OVH et fournisseurs standards) — parties sans réseau, testées par tests/static/mail-imap.mjs.
// Aucune bibliothèque ajoutée (CLAUDE.md §7) : protocole écrit ici (RFC 3501 / 9051 pour IMAP, RFC 5321 / 5322 / 2047 / 6154).

/** Chaîne IMAP entre guillemets (barres obliques inverses et guillemets protégés) ; refus des retours à la ligne (injection) */
export function q(s: string): string { const v = String(s ?? ''); if (/[\r\n]/.test(v)) throw new Error('valeur IMAP invalide'); return '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }
/** Mots encodés des en-têtes (=?UTF-8?B?…?= / Q) */
export function decoderMots(s: string): string {
  return String(s || '').replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=\s*(?==\?)/g, '=?$1?$2?$3?=').replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (_, cs, enc, txt) => {
    try {
      const bytes = enc.toUpperCase() === 'B' ? Uint8Array.from(atob(txt), c => c.charCodeAt(0))
        : Uint8Array.from(txt.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (_m: string, h: string) => String.fromCharCode(parseInt(h, 16))), (c: string) => c.charCodeAt(0));
      return new TextDecoder(/^utf-?8$/i.test(cs) ? 'utf-8' : cs.toLowerCase()).decode(bytes);
    } catch { return txt; }
  });
}
/** En-têtes d'un bloc (lignes repliées dépliées) → objet en minuscules */
export function entetes(bloc: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of String(bloc || '').replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const m = l.match(/^([\w-]+):\s*(.*)$/); if (m) out[m[1].toLowerCase()] = decoderMots(m[2].trim()); }
  return out;
}
/** Adresses d'un en-tête From / To / Cc */
export function adresses(v: string): { name: string; email: string }[] {
  return String(v || '').split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(x => x.trim()).filter(Boolean).map(x => {
    const m = x.match(/^(.*)<([^<>]+)>$/); return m ? { name: m[1].trim().replace(/^"|"$/g, ''), email: m[2].trim().toLowerCase() } : { name: '', email: x.toLowerCase() };
  }).filter(a => /@/.test(a.email));
}
/** Réponse LIST : dossiers et attribut spécial (\Sent, \Trash…) */
export function dossiers(lignes: string[]): { nom: string; special: string }[] {
  const out = [];
  for (const l of lignes) { const m = l.match(/^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (.+)$/i); if (!m) continue;
    const nom = utf7Decoder(m[2].replace(/^"|"$/g, '').replace(/\\"/g, '"')); if (/\\Noselect/i.test(m[1])) continue;   // nom lisible (UTF-7 modifié décodé)
    out.push({ nom, special: (m[1].match(/\\(Sent|Drafts|Trash|Junk|Archive|Flagged|All)/i) || [''])[0] }); }
  return out;
}
/** Réponses FETCH (UID, FLAGS, taille, en-têtes) */
export function fetchs(texte: string) {
  const out = [], re = /\* \d+ FETCH \((.*?)BODY\[HEADER\.FIELDS[^\]]*\] \{(\d+)\}\r?\n/gs; let m: RegExpExecArray | null;
  while ((m = re.exec(texte))) {
    const tete = m[1], n = Number(m[2]), corps = texte.slice(re.lastIndex, re.lastIndex + n);
    const uid = Number((tete.match(/UID (\d+)/) || [])[1]), flags = ((tete.match(/FLAGS \(([^)]*)\)/) || [])[1] || '').split(/\s+/).filter(Boolean);
    const h = entetes(corps);
    out.push({ uid, flags, taille: Number((tete.match(/RFC822\.SIZE (\d+)/) || [])[1]) || null, message_id: h['message-id'] || null, in_reply_to: h['in-reply-to'] || null,
      references: h['references'] || null, subject: h['subject'] || '', date: h['date'] ? new Date(h['date']).toISOString() : null,
      from: adresses(h['from'])[0] || null, to: adresses(h['to'] || ''), cc: adresses(h['cc'] || '') });
    re.lastIndex += n;
  }
  return out;
}
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
export const motEncode = (s: string) => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`;
const ligne76 = (s: string) => s.replace(/.{1,76}/g, '$&\r\n');
/** Pièce jointe d'un envoi : nom, type MIME, contenu en octets */
export type PieceEnvoi = { nom: string; type?: string; octets: Uint8Array };
const b64o = (o: Uint8Array) => { let t = ''; for (let i = 0; i < o.length; i += 8192) t += String.fromCharCode(...o.subarray(i, i + 8192)); return btoa(t); };
/** Nom de fichier d'une pièce : sans retour à la ligne, guillemet ni barre oblique ; non ASCII encodé (RFC 2231) */
export function enTetePiece(nom: string, type = 'application/octet-stream'): string {
  const n = String(nom || 'piece-jointe').replace(/[\r\n"\\/]/g, '_').slice(0, 150) || 'piece-jointe', t = /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : 'application/octet-stream';
  const ascii = /^[\x20-\x7e]*$/.test(n);
  return `Content-Type: ${t}; name="${ascii ? n : motEncode(n)}"\r\nContent-Disposition: attachment; ${ascii ? `filename="${n}"` : `filename*=UTF-8''${encodeURIComponent(n)}`}\r\nContent-Transfer-Encoding: base64`;
}
/** Message RFC 5322 (HTML en UTF-8 base64) ; réponse dans le fil : In-Reply-To / References conservés ; pièces jointes (05/12/2026, §7) :
 *  multipart/mixed, chaque pièce en base64 ; brouillon : en-tête X-Matrice-Brouillon (repérage du brouillon remplacé) */
export function construireMessage(m: { from: { nom?: string; adresse: string }; to: string[]; cc?: string[]; subject: string; html: string; in_reply_to?: string | null; references?: string | null; message_id: string; date?: Date; pieces?: PieceEnvoi[] }) {
  for (const v of [m.from.adresse, ...m.to, ...(m.cc || []), m.subject, m.in_reply_to || '', m.references || '']) if (/[\r\n]/.test(v)) throw new Error('en-tête invalide');
  const h = [`From: ${m.from.nom ? `${motEncode(m.from.nom)} <${m.from.adresse}>` : m.from.adresse}`, ...(m.to.length ? [`To: ${m.to.join(', ')}`] : []), ...(m.cc?.length ? [`Cc: ${m.cc.join(', ')}`] : []),
    `Subject: ${motEncode(m.subject)}`, `Date: ${(m.date || new Date()).toUTCString().replace('GMT', '+0000')}`, `Message-ID: ${m.message_id}`,
    ...(m.in_reply_to ? [`In-Reply-To: ${m.in_reply_to}`] : []), ...(m.references ? [`References: ${m.references}`] : []), 'MIME-Version: 1.0'];
  const corpsHtml = 'Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' + ligne76(b64(m.html));
  if (!m.pieces?.length) return h.join('\r\n') + '\r\n' + corpsHtml;
  const fr = '=_matrice_' + crypto.randomUUID().replace(/-/g, '');
  return h.join('\r\n') + `\r\nContent-Type: multipart/mixed; boundary="${fr}"\r\n\r\nCe message est au format MIME.\r\n--${fr}\r\n` + corpsHtml
    + m.pieces.map(p => `\r\n--${fr}\r\n${enTetePiece(p.nom, p.type)}\r\n\r\n${ligne76(b64o(p.octets))}`).join('') + `\r\n--${fr}--\r\n`;
}
/** Points en début de ligne doublés (SMTP, RFC 5321 §4.5.2) */
/** Adresse utilisable dans MAIL FROM / RCPT TO : une seule adresse, sans espace, chevron, retour à la ligne ni séparateur (relecture :
 *  une copie cachée « x@y>\r\nRCPT TO:<z@w » ajoutait une commande SMTP) — sinon refus de tout l'envoi */
export function adresseSmtp(v: unknown): string {
  const s = String(v ?? '').trim();
  if (!/^[^\s<>()\[\]",;:\\@]+@[^\s<>()\[\]",;:\\@]+\.[^\s<>()\[\]",;:\\@]+$/.test(s)) throw new Error('adresse invalide : ' + s.replace(/[\r\n]/g, ' ').slice(0, 80));
  return s;
}
export const pointsSmtp = (s: string) => s.replace(/(^|\r\n)\./g, '$1..');

// ── Chantier v2, R33 / R37 / R39 (04/12/2026) : dossiers, actions groupées, recherche serveur, contenu des messages ──
/** Ensemble d'UID pour les actions groupées : entiers positifs, sans doublon, 500 au plus (sinon refus) */
export function uidSet(uids: unknown): string {
  const xs = [...new Set((Array.isArray(uids) ? uids : [uids]).map(Number))];
  if (!xs.length || xs.length > 500 || xs.some(x => !Number.isInteger(x) || x <= 0)) throw new Error('liste de messages invalide');
  return xs.sort((a, b) => a - b).join(',');
}
/** Nom de dossier créable / renommable : non vide, 100 caractères au plus, sans caractère de contrôle ni joker IMAP ; INBOX réservé */
export function nomDossier(v: unknown): string {
  const s = String(v ?? '').trim();
  if (!s || s.length > 100 || /[\x00-\x1f\x7f*%]/.test(s) || /^inbox$/i.test(s)) throw new Error('nom de dossier invalide');
  return s;
}
/** Dossiers qu'on ne renomme ni ne supprime : boîte de réception et dossiers à rôle (Envoyés, Brouillons, Corbeille, Indésirables, Archives) */
export const dossierProtege = (nom: string, liste: { nom: string; special: string }[]) => /^inbox$/i.test(nom) || !!liste.find(d => d.nom === nom)?.special;
/** Chaîne de recherche IMAP : ASCII entre guillemets, sinon littéral non bloquant {n+} (LITERAL+, RFC 7888) */
export function chaineRecherche(s: string): string {
  const v = String(s ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  if (!v) throw new Error('recherche vide');
  return /^[\x20-\x7e]*$/.test(v) ? q(v) : `{${new TextEncoder().encode(v).length}+}\r\n${v}`;
}
/** Critère SEARCH : objet, expéditeur, destinataire ou corps (le corps couvre les noms de pièces jointes indiqués dans les en-têtes MIME
 *  sur la plupart des serveurs — limite à vérifier sur le serveur réel) ; OR est binaire en IMAP, d'où l'imbrication */
export function critereRecherche(texte: string): string {
  const c = chaineRecherche(texte);
  return `CHARSET UTF-8 OR SUBJECT ${c} OR FROM ${c} OR TO ${c} BODY ${c}`;
}
/** Réponse « * SEARCH 1 2 3 » → UID (les plus récents d'abord, 100 au plus) */
export const resultatsRecherche = (t: string) => [...new Set((String(t).match(/^\* SEARCH([\d ]*)$/m)?.[1] || '').trim().split(/\s+/).filter(Boolean).map(Number))].sort((a, b) => b - a).slice(0, 100);
/** Contenu d'une réponse FETCH BODY[] (littéral {n}) */
export function corpsFetch(reponse: Uint8Array | string): string | null {
  const brut = typeof reponse === 'string' ? binaire(new TextEncoder().encode(reponse)) : binaire(reponse);   // un caractère par octet
  const m = /BODY\[\] \{(\d+)\}\r\n/.exec(brut); if (!m) return null;
  const debut = m.index + m[0].length;
  return brut.slice(debut, debut + Number(m[1]));   // octets bruts conservés (décodés ensuite selon le jeu de caractères de chaque partie)
}
const versOctets = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
/** Octets → chaîne « binaire » (un caractère par octet, 0–255), sans perte */
export function binaire(o: Uint8Array): string { let s = ''; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return s; }
function decoderPartie(corps: string, cte: string, charset: string): string {
  let o: Uint8Array;
  if (/base64/i.test(cte)) { try { o = versOctets(atob(corps.replace(/[^A-Za-z0-9+/=]/g, ''))); } catch { o = versOctets(corps); } }
  else if (/quoted-printable/i.test(cte)) o = versOctets(corps.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
  else o = versOctets(corps);
  try { return new TextDecoder(/^(utf-?8|)$/i.test(charset || '') ? 'utf-8' : charset.toLowerCase()).decode(o); } catch { return new TextDecoder('utf-8').decode(o); }
}
/** Octets d'une partie (pièce jointe) selon son encodage de transfert */
function octetsPartie(corps: string, cte: string): Uint8Array {
  if (/base64/i.test(cte)) { try { return versOctets(atob(corps.replace(/[^A-Za-z0-9+/=]/g, ''))); } catch { return versOctets(corps); } }
  if (/quoted-printable/i.test(cte)) return versOctets(corps.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
  return versOctets(corps);
}
const param = (v: string, nom: string) => { const m = new RegExp(`${nom}\\*?=(?:"([^"]*)"|([^;\\s]+))`, 'i').exec(v || ''); const x = m ? (m[1] ?? m[2]) : '';
  return /^utf-8''/i.test(x) ? decodeURIComponent(x.replace(/^utf-8''/i, '')) : decoderMots(x); };
/** Message MIME brut → texte, HTML, pièces jointes (nom, type, taille) ; parties imbriquées (multipart/*), 50 parties au plus */
export function analyserMime(brut: string, { contenus = false } = {}) {
  const out = { texte: '', html: '', pieces: [] as { nom: string; type: string; taille: number; inline: boolean; octets?: Uint8Array }[] };
  let n = 0;
  const partie = (bloc: string) => {
    if (++n > 50) return;
    const i = bloc.search(/\r?\n\r?\n/), tete = i < 0 ? bloc : bloc.slice(0, i), corps = i < 0 ? '' : bloc.slice(i).replace(/^\r?\n\r?\n/, '');
    const h = entetes(tete), ct = h['content-type'] || 'text/plain', type = ct.split(';')[0].trim().toLowerCase(), disp = h['content-disposition'] || '';
    if (type.startsWith('multipart/')) {
      const fr = param(ct, 'boundary'); if (!fr) return;
      for (const p of corps.split('--' + fr).slice(1)) { if (/^--/.test(p)) break; partie(p.replace(/^\r?\n/, '').replace(/\r?\n$/, '')); }   // le saut de ligne qui précède une frontière lui appartient (RFC 2046)
      return;
    }
    const nom = param(disp, 'filename') || param(ct, 'name');
    if (nom || /attachment/i.test(disp)) { const b = decoderPartie(corps, h['content-transfer-encoding'] || '', 'latin1');
      out.pieces.push({ nom: nom || 'pièce jointe', type, taille: /base64/i.test(h['content-transfer-encoding'] || '') ? Math.floor(corps.replace(/\s/g, '').length * 3 / 4) : b.length, inline: /inline/i.test(disp) && !!h['content-id'],
        ...(contenus ? { octets: octetsPartie(corps, h['content-transfer-encoding'] || '') } : {}) }); return; }
    const txt = decoderPartie(corps, h['content-transfer-encoding'] || '', param(ct, 'charset'));
    if (type === 'text/html' && !out.html) out.html = txt; else if (type === 'text/plain' && !out.texte) out.texte = txt;
  };
  partie(String(brut || ''));
  return out;
}
/** HTML affichable d'un message : son HTML, sinon son texte échappé (le navigateur l'assainit ensuite comme un mail Gmail) */
export const htmlMessage = (m: { texte: string; html: string }) => m.html || `<pre style="white-space:pre-wrap;font:inherit">${String(m.texte || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' } as Record<string, string>)[c])}</pre>`;
/** Index des messages d'une conversation (pour relire leur contenu) : un par Message-ID, 200 au plus, plus récents gardés */
export function indexMessages(avant: unknown, ajouts: { dossier: string; uid: number; validite: string; message_id: string; date: string | null }[]) {
  const m = new Map<string, any>(); for (const x of [...(Array.isArray(avant) ? avant : []), ...ajouts]) if (x?.message_id) m.set(x.message_id, x);
  return [...m.values()].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).slice(-200);
}

// ── 05/12/2026, §7 : noms de dossiers non ASCII (UTF-7 modifié, RFC 3501 §5.1.3), copie des brouillons, pièces jointes ──
/** Nom de dossier lisible → nom envoyé au serveur (« Été » → « &AMk-t&AOk- ») ; « & » → « &- » */
export function utf7Encoder(nom: string): string {
  let out = '', i = 0; const s = String(nom ?? '');
  while (i < s.length) {
    const c = s.charCodeAt(i);
    if (c >= 0x20 && c <= 0x7e) { out += s[i] === '&' ? '&-' : s[i]; i++; continue; }
    let j = i; while (j < s.length && !(s.charCodeAt(j) >= 0x20 && s.charCodeAt(j) <= 0x7e)) j++;
    const u = s.slice(i, j), o = new Uint8Array(u.length * 2); for (let k = 0; k < u.length; k++) { o[2 * k] = u.charCodeAt(k) >> 8; o[2 * k + 1] = u.charCodeAt(k) & 255; }
    out += '&' + b64o(o).replace(/=+$/, '').replace(/\//g, ',') + '-'; i = j;
  }
  return out;
}
/** Nom reçu du serveur → nom lisible (inverse de utf7Encoder) ; un nom mal formé est rendu tel quel */
export function utf7Decoder(nom: string): string {
  return String(nom ?? '').replace(/&([A-Za-z0-9+,]*)-/g, (m, x) => {
    if (!x) return '&';
    try { const bin = atob(x.replace(/,/g, '/') + '==='.slice((x.length + 3) % 4)); let t = ''; for (let k = 0; k + 1 < bin.length; k += 2) t += String.fromCharCode((bin.charCodeAt(k) << 8) | bin.charCodeAt(k + 1)); return t; }
    catch { return m; }
  });
}
/** Nom de dossier entre guillemets, encodé pour le serveur */
export const qd = (nom: string) => q(utf7Encoder(nom));
/** Réponse APPEND avec UIDPLUS : « [APPENDUID validité uid] » → uid (null sans UIDPLUS) */
export const uidAjoute = (t: string) => { const m = /\[APPENDUID (\d+) (\d+)\]/i.exec(String(t)); return m ? { validite: m[1], uid: Number(m[2]) } : null; };
/** Pièces d'un envoi : 20 Mo au plus en tout, 30 pièces au plus (sinon refus de TOUT l'envoi : rien ne part sans ses pièces) */
export function controlePieces(pieces: { nom: string; octets: Uint8Array }[]): void {
  if (pieces.length > 30) throw new Error('Pièces jointes : 30 au plus par mail');
  const total = pieces.reduce((a, p) => a + p.octets.length, 0);
  if (total * 4 / 3 > 25 * 1048576) throw new Error(`Pièces jointes trop lourdes : ${(total / 1048576).toFixed(1).replace('.', ',')} Mo (25 Mo encodés au plus). Rien n’est parti.`);
}

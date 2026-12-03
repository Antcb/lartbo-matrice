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
    const nom = m[2].replace(/^"|"$/g, '').replace(/\\"/g, '"'); if (/\\Noselect/i.test(m[1])) continue;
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
/** Message RFC 5322 (HTML en UTF-8 base64) ; réponse dans le fil : In-Reply-To / References conservés */
export function construireMessage(m: { from: { nom?: string; adresse: string }; to: string[]; cc?: string[]; subject: string; html: string; in_reply_to?: string | null; references?: string | null; message_id: string; date?: Date }) {
  for (const v of [m.from.adresse, ...m.to, ...(m.cc || []), m.subject, m.in_reply_to || '', m.references || '']) if (/[\r\n]/.test(v)) throw new Error('en-tête invalide');
  const h = [`From: ${m.from.nom ? `${motEncode(m.from.nom)} <${m.from.adresse}>` : m.from.adresse}`, `To: ${m.to.join(', ')}`, ...(m.cc?.length ? [`Cc: ${m.cc.join(', ')}`] : []),
    `Subject: ${motEncode(m.subject)}`, `Date: ${(m.date || new Date()).toUTCString().replace('GMT', '+0000')}`, `Message-ID: ${m.message_id}`,
    ...(m.in_reply_to ? [`In-Reply-To: ${m.in_reply_to}`] : []), ...(m.references ? [`References: ${m.references}`] : []),
    'MIME-Version: 1.0', 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64'];
  return h.join('\r\n') + '\r\n\r\n' + ligne76(b64(m.html));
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

// Comptes de messagerie IMAP / SMTP (OVH et fournisseurs standards) — chantier v2, §31 à §39. Protocole : regles.ts (aucune bibliothèque).
// Appel par l'équipe connectée (titulaire du compte ou personne avec qui il est partagé, vérifié par la base) :
//   { action: 'secret', compte_id, mot_de_passe }   → mot de passe rangé dans le coffre (jamais renvoyé, jamais dans une table lisible) ;
//   { action: 'tester', compte_id }                 → connexion IMAP, liste des dossiers et de leurs rôles ;
//   { action: 'synchroniser', compte_id }           → nouveaux messages (boîte de réception et envoyés) depuis le dernier passage,
//                                                     drapeaux lu / étoilé ; conversations « compte:<id> » sans doublon (Message-ID) ;
//   { action: 'drapeaux', compte_id, dossier, uid, lu?, etoile? } ; { action: 'deplacer', compte_id, dossier, uid, vers } (jamais d'effacement définitif) ;
//   { action: 'envoyer', compte_id, identite, to, cc, subject, html, in_reply_to, references } → SMTP, copie dans « Envoyés ».
// ⚠ Non déployée, non essayée avec un vrai serveur (A26) : les ports 993 / 465 doivent être joignables depuis les fonctions Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { adresseSmtp, construireMessage, dossiers, fetchs, pointsSmtp, q } from './regles.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const enc = new TextEncoder(), dec = new TextDecoder();

class Imap {
  c!: Deno.TlsConn; n = 0; tampon = '';
  async ouvrir(h: string, p: number) { this.c = await Deno.connectTls({ hostname: h, port: p }); await this.lire(null); }
  async lire(tag: string | null): Promise<string> {
    const buf = new Uint8Array(65536);
    for (let i = 0; i < 2000; i++) {
      const fin = tag ? new RegExp(`(^|\\r\\n)${tag} (OK|NO|BAD)[^\\r\\n]*\\r\\n$`) : /^\* (OK|PREAUTH)[^\r\n]*\r\n/;
      if (fin.test(this.tampon)) { const t = this.tampon; this.tampon = ''; if (tag && new RegExp(`${tag} (NO|BAD)`).test(t)) throw new Error('IMAP : ' + t.split('\r\n').slice(-2)[0].slice(0, 200)); return t; }
      const k = await this.c.read(buf); if (k === null) throw new Error('IMAP : connexion fermée'); this.tampon += dec.decode(buf.subarray(0, k));
    }
    throw new Error('IMAP : réponse trop longue');
  }
  async cmd(c: string) { const tag = 'A' + (++this.n); await this.c.write(enc.encode(`${tag} ${c}\r\n`)); return this.lire(tag); }
  async append(dossier: string, data: string) {
    const octets = enc.encode(data).length, tag = 'A' + (++this.n);
    await this.c.write(enc.encode(`${tag} APPEND ${q(dossier)} (\\Seen) {${octets}}\r\n`));
    const buf = new Uint8Array(4096); let t = '';
    while (!/(^|\r\n)\+[^\r\n]*\r\n$/.test(t)) { const k = await this.c.read(buf); if (k === null) throw new Error('IMAP : connexion fermée'); t += dec.decode(buf.subarray(0, k)); if (new RegExp(`${tag} (NO|BAD)`).test(t)) throw new Error('IMAP : copie dans Envoyés refusée'); }
    await this.c.write(enc.encode(data + '\r\n')); return this.lire(tag);
  }
  fermer() { try { this.c.write(enc.encode('Z LOGOUT\r\n')); this.c.close(); } catch { /* déjà fermée */ } }
}
async function smtp(h: string, p: number, user: string, pass: string, from: string, rcpt: string[], data: string) {
  const c = await Deno.connectTls({ hostname: h, port: p }), buf = new Uint8Array(8192);
  const lire = async (attendu: string) => { let t = ''; for (;;) { const k = await c.read(buf); if (k === null) throw new Error('SMTP : connexion fermée'); t += dec.decode(buf.subarray(0, k)); if (/(^|\r\n)\d{3} [^\r\n]*\r\n$/.test(t)) break; }
    if (!t.split('\r\n').filter(Boolean).pop()!.startsWith(attendu)) throw new Error('SMTP : ' + t.trim().split('\r\n').pop()!.slice(0, 200)); };
  const dire = async (l: string, attendu: string) => { await c.write(enc.encode(l + '\r\n')); await lire(attendu); };
  try {
    await lire('220'); await dire('EHLO matrice', '250'); await dire('AUTH LOGIN', '334'); await dire(btoa(user), '334'); await dire(btoa(pass), '235');
    await dire(`MAIL FROM:<${from}>`, '250'); for (const r of rcpt) await dire(`RCPT TO:<${r}>`, '250');
    await dire('DATA', '354'); await dire(pointsSmtp(data) + '\r\n.', '250'); await dire('QUIT', '221');
  } finally { try { c.close(); } catch { /* fermée */ } }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'méthode refusée' }, 405);
  let imap: Imap | null = null;
  try {
    const moi = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
    const b = await req.json().catch(() => ({}));
    // le compte n'est lisible (règles de la base) que par son titulaire ou une personne avec qui il est partagé
    const { data: compte } = await moi.from('mail_comptes').select('*').eq('id', String(b.compte_id || '')).maybeSingle();
    if (!compte || compte.fournisseur !== 'imap') return json({ ok: false, error: 'Compte introuvable ou non autorisé' }, 403);
    const cle = 'mail_compte:' + compte.id;
    if (b.action === 'secret') {
      const { data: titulaire } = await moi.rpc('is_team'); const { data: u } = await moi.auth.getUser();
      if (titulaire !== true || String(u?.user?.email || '').toLowerCase() !== compte.titulaire) return json({ ok: false, error: 'Réservé au titulaire du compte' }, 403);
      const { error } = await admin.schema('private').from('import_secrets').upsert({ key: cle, value: String(b.mot_de_passe || '') });
      return json(error ? { ok: false, error: 'Mot de passe non enregistré' } : { ok: true });
    }
    const { data: pass } = await admin.rpc('import_secret', { k: cle }); if (!pass) return json({ ok: false, error: 'Mot de passe du compte à enregistrer (Réglages › Messagerie)' });
    const user = compte.imap?.utilisateur || compte.adresse;
    if (b.action === 'envoyer') {
      const ident = (compte.identites || []).find((i: any) => i.adresse === b.identite) || { adresse: compte.adresse, nom: compte.nom };
      const mid = `<${crypto.randomUUID()}@matrice.${String(compte.adresse).split('@')[1]}>`;
      const data = construireMessage({ from: { nom: ident.nom, adresse: ident.adresse }, to: b.to || [], cc: b.cc || [], subject: String(b.subject || ''), html: String(b.html || ''), in_reply_to: b.in_reply_to, references: b.references, message_id: mid });
      await smtp(compte.smtp?.hote, Number(compte.smtp?.port || 465), compte.smtp?.utilisateur || user, String(pass), adresseSmtp(ident.adresse), [...(b.to || []), ...(b.cc || []), ...(b.bcc || [])].map(adresseSmtp), data);
      imap = new Imap(); await imap.ouvrir(compte.imap.hote, Number(compte.imap.port || 993)); await imap.cmd(`LOGIN ${q(user)} ${q(String(pass))}`);
      const envoyes = compte.dossiers?.sent || 'Sent';   // apparition immédiate dans « Envoyés » (copie IMAP, comme Apple Mail)
      await imap.append(envoyes, data);
      return json({ ok: true, message_id: mid });
    }
    imap = new Imap(); await imap.ouvrir(compte.imap.hote, Number(compte.imap.port || 993)); await imap.cmd(`LOGIN ${q(user)} ${q(String(pass))}`);
    if (b.action === 'tester') { const l = await imap.cmd('LIST "" "*"'); return json({ ok: true, dossiers: dossiers(l.split('\r\n')) }); }
    if (b.action === 'drapeaux') { await imap.cmd(`SELECT ${q(b.dossier || 'INBOX')}`);
      for (const [k, f] of [['lu', '\\Seen'], ['etoile', '\\Flagged']] as const) if (b[k] != null) await imap.cmd(`UID STORE ${Number(b.uid)} ${b[k] ? '+' : '-'}FLAGS (${f})`);
      return json({ ok: true }); }
    if (b.action === 'deplacer') { await imap.cmd(`SELECT ${q(b.dossier || 'INBOX')}`);
      try { await imap.cmd(`UID MOVE ${Number(b.uid)} ${q(String(b.vers))}`); } catch { await imap.cmd(`UID COPY ${Number(b.uid)} ${q(String(b.vers))}`); await imap.cmd(`UID STORE ${Number(b.uid)} +FLAGS (\\Deleted)`); }   // jamais EXPUNGE global
      return json({ ok: true }); }
    if (b.action === 'synchroniser') {
      const etat = compte.uid_validity || {}, bilan: Record<string, number> = {};
      for (const dossier of ['INBOX', compte.dossiers?.sent || 'Sent']) {
        const sel = await imap.cmd(`SELECT ${q(dossier)}`).catch(() => null); if (!sel) continue;
        const validite = (sel.match(/UIDVALIDITY (\d+)/) || [])[1], prec = etat[dossier] || {};
        const depuis = prec.validite === validite ? Number(prec.dernier || 0) + 1 : 1;   // reprise après interruption ; validité changée : relu
        const t = await imap.cmd(`UID FETCH ${depuis}:* (UID FLAGS RFC822.SIZE BODY.PEEK[HEADER.FIELDS (MESSAGE-ID IN-REPLY-TO REFERENCES SUBJECT FROM TO CC DATE)])`);
        const ms = fetchs(t).filter(m => m.uid >= depuis).slice(-500); let dernier = Number(prec.dernier || 0);
        for (const m of ms) {
          dernier = Math.max(dernier, m.uid); if (!m.message_id) continue;
          const cleFil = String(m.references || '').split(/\s+/).filter(Boolean)[0] || m.in_reply_to || m.message_id;
          await admin.from('mail_threads').upsert({ mailbox: 'compte:' + compte.id, gmail_thread_id: cleFil, subject: m.subject, last_message_at: m.date,
            unread: dossier === 'INBOX' && !m.flags.includes('\\Seen'), labels: [dossier === 'INBOX' ? 'INBOX' : 'SENT', ...(m.flags.includes('\\Flagged') ? ['STARRED'] : [])],
            participants: [...new Set([m.from, ...m.to, ...m.cc].filter(Boolean).map((a: any) => a.email).filter((e: string) => e !== String(compte.adresse).toLowerCase()))] },
            { onConflict: 'mailbox,gmail_thread_id' });
        }
        etat[dossier] = { validite, dernier }; bilan[dossier] = ms.length;
      }
      await admin.from('mail_comptes').update({ uid_validity: etat, dernier_passage: new Date().toISOString(), derniere_erreur: null }).eq('id', compte.id);
      return json({ ok: true, bilan });
    }
    return json({ ok: false, error: 'action inconnue' }, 400);
  } catch (err) {
    const m = String((err as Error)?.message || 'erreur').slice(0, 200);
    if (/^(IMAP|SMTP)/.test(m)) { try { await admin.from('mail_comptes').update({ derniere_erreur: m }).eq('id', String((await req.clone().json().catch(() => ({})))?.compte_id || '')); } catch { /* journal seul */ } }
    console.error('mail-imap', m);
    return json({ ok: false, error: /^(IMAP|SMTP)/.test(m) ? m : 'Connexion au serveur de messagerie impossible' }, 502);
  } finally { imap?.fermer(); }
});

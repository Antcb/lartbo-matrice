// Comptes de messagerie IMAP / SMTP (OVH et fournisseurs standards) — chantier v2, §31 à §39. Protocole : regles.ts (aucune bibliothèque).
// Appel par l'équipe connectée (titulaire du compte ou personne avec qui il est partagé, vérifié par la base) :
//   { action: 'secret', compte_id, mot_de_passe }   → mot de passe rangé dans le coffre (jamais renvoyé, jamais dans une table lisible) ;
//   { action: 'tester', compte_id }                 → connexion IMAP, liste des dossiers et de leurs rôles ;
//   { action: 'synchroniser', compte_id }           → nouveaux messages (boîte de réception et envoyés) depuis le dernier passage,
//                                                     drapeaux lu / étoilé ; conversations « compte:<id> » sans doublon (Message-ID) ;
//   { action: 'drapeaux', compte_id, dossier, uid, lu?, etoile? } ; { action: 'deplacer', compte_id, dossier, uid, vers } (jamais d'effacement définitif) ;
//   { action: 'envoyer', compte_id, identite, to, cc, subject, html, in_reply_to, references } → SMTP, copie dans « Envoyés ».
// Chantier v2, R33 / R37 / R39 (04/12/2026) :
//   { action: 'dossiers' } ; { action: 'creer_dossier', nom } ; { action: 'renommer_dossier', dossier, nom } ;
//   { action: 'supprimer_dossier', dossier } → seulement un dossier VIDE, sans sous-dossier, sans rôle (jamais de message effacé) ;
//   'drapeaux' et 'deplacer' acceptent uids: [..] (actions groupées, 500 au plus) ;
//   { action: 'rechercher', dossier?, texte } → UID SEARCH sur le serveur (tout l'historique), conversations importées à la demande ;
//   { action: 'conversation', thread_id } → contenu complet des messages (texte, HTML, pièces jointes listées), relu sur le serveur.
// 05/12/2026 (§7) : 'envoyer' accepte pieces: [{bucket, path, name, type}] (stockage, lu avec les droits de la personne) et
//   originaux: {thread_id, message_id} (pièces d'origine d'un transfert) ; { action: 'brouillon', … } → copie dans « Brouillons » ;
//   { action: 'piece', thread_id, message_id, index } → contenu d'une pièce jointe ; noms de dossiers non ASCII en UTF-7 modifié.
// R36 : tâche planifiée (chaque minute, en-tête x-hook-secret = secret serveur « mail_envoi_hook ») : { action: 'envoyer_programmes' } →
//   envois programmés dus (pris une seule fois par mail_envois_dus), envoyés comme un envoi direct ; état « envoye » ou « erreur » (motif).
// ⚠ Non déployée, non essayée avec un vrai serveur (A26) : les ports 993 / 465 doivent être joignables depuis les fonctions Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { adresseSmtp, analyserMime, construireMessage, controlePieces, corpsFetch, critereRecherche, dossierProtege, dossiers, entetes, fetchs, htmlMessage, indexMessages, nomDossier, pointsSmtp, q, qd, resultatsRecherche, uidAjoute, uidSet, type PieceEnvoi } from './regles.ts';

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
  /** Commande dont la réponse est gardée en OCTETS (contenu d'un message : aucun décodage avant l'analyse MIME) ; 8 Mo au plus */
  async cmdOctets(c: string): Promise<Uint8Array> {
    const tag = 'A' + (++this.n); await this.c.write(enc.encode(`${tag} ${c}\r\n`));
    const buf = new Uint8Array(65536), parts: Uint8Array[] = []; let total = 0, fin = '';
    for (;;) { const k = await this.c.read(buf); if (k === null) throw new Error('IMAP : connexion fermée'); const b = buf.slice(0, k); parts.push(b); total += k;
      if (total > 8_000_000) throw new Error('IMAP : message trop volumineux pour être affiché');
      fin = (fin + dec.decode(b)).slice(-300); if (new RegExp(`(^|\r\n)${tag} (OK|NO|BAD)[^\r\n]*\r\n$`).test(fin)) break; }
    if (new RegExp(`${tag} (NO|BAD)`).test(fin)) throw new Error('IMAP : lecture du message refusée');
    const o = new Uint8Array(total); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o;
  }
  async append(dossier: string, data: string, drapeaux = '\\Seen') {
    const octets = enc.encode(data).length, tag = 'A' + (++this.n);
    await this.c.write(enc.encode(`${tag} APPEND ${qd(dossier)} (${drapeaux}) {${octets}}\r\n`));
    const buf = new Uint8Array(4096); let t = '';
    while (!/(^|\r\n)\+[^\r\n]*\r\n$/.test(t)) { const k = await this.c.read(buf); if (k === null) throw new Error('IMAP : connexion fermée'); t += dec.decode(buf.subarray(0, k)); if (new RegExp(`${tag} (NO|BAD)`).test(t)) throw new Error('IMAP : copie dans Envoyés refusée'); }
    await this.c.write(enc.encode(data + '\r\n')); return this.lire(tag);
  }
  // (05/12/2026, essai Dovecot) écriture NON attendue : son échec (connexion déjà rompue) ne doit jamais faire tomber la fonction
  fermer() { try { this.c?.write(enc.encode('Z LOGOUT\r\n')).catch(() => {}).finally(() => { try { this.c.close(); } catch { /* déjà fermée */ } }); } catch { /* jamais ouverte */ } }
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

/** Pièces jointes d'un envoi (05/12/2026, §7) : fichiers du stockage lus AVEC LES DROITS DE LA PERSONNE (lecteur = client de l'appel ;
 *  envoi programmé : stockages de l'équipe « suivi » / « artiste » seulement, lus par le serveur), puis pièces d'origine d'un message
 *  IMAP (transfert). Une pièce illisible arrête TOUT l'envoi. */
async function lirePieces(lecteur: any, liste: any[]): Promise<PieceEnvoi[]> {
  const out: PieceEnvoi[] = [];
  for (const f of (Array.isArray(liste) ? liste : []).slice(0, 30)) {
    const bucket = String(f?.bucket || 'suivi'), path = String(f?.path || '');
    if (!['suivi', 'artiste'].includes(bucket) || !path || path.includes('..')) throw new Error('Pièce jointe refusée : ' + String(f?.name || path).slice(0, 80));
    const { data, error } = await lecteur.storage.from(bucket).download(path);
    if (error || !data) throw new Error('Pièce jointe illisible : ' + String(f?.name || path).slice(0, 80) + '. Rien n’est parti.');
    out.push({ nom: String(f?.name || path.split('/').pop()), type: String(f?.type || data.type || 'application/octet-stream'), octets: new Uint8Array(await data.arrayBuffer()) });
  }
  return out;
}
/** Pièces d'origine d'un message (transfert depuis un compte IMAP) : relues sur le serveur, jamais d'image intégrée */
async function piecesOrigine(imap: Imap, fil: any, messageId: string): Promise<PieceEnvoi[]> {
  const x = (fil?.imap_messages || []).find((m: any) => m.message_id === messageId); if (!x) throw new Error('Message d’origine introuvable : pièces d’origine non jointes. Rien n’est parti.');
  await imap.cmd(`EXAMINE ${qd(x.dossier)}`);
  const brut = corpsFetch(await imap.cmdOctets(`UID FETCH ${Number(x.uid)} (BODY.PEEK[])`)); if (!brut) throw new Error('Message d’origine illisible. Rien n’est parti.');
  return analyserMime(brut, { contenus: true }).pieces.filter(p => !p.inline && p.octets).map(p => ({ nom: p.nom, type: p.type, octets: p.octets! }));
}
/** Envoi SMTP + copie dans « Envoyés » depuis un compte (mot de passe lu dans le coffre) — envoi direct et envoi programmé */
async function envoyerDepuis(compte: any, b: any, pieces: PieceEnvoi[] = []): Promise<string> {
  const { data: pass } = await admin.rpc('import_secret', { k: 'mail_compte:' + compte.id }); if (!pass) throw new Error('SMTP : mot de passe du compte à enregistrer (Réglages › Messagerie)');
  const user = compte.imap?.utilisateur || compte.adresse;
  const ident = (compte.identites || []).find((i: any) => i.adresse === b.identite) || { adresse: compte.adresse, nom: compte.nom };
  controlePieces(pieces);
  const mid = `<${crypto.randomUUID()}@matrice.${String(compte.adresse).split('@')[1]}>`;
  const data = construireMessage({ from: { nom: ident.nom, adresse: ident.adresse }, to: b.to || [], cc: b.cc || [], subject: String(b.subject || ''), html: String(b.html || ''), in_reply_to: b.in_reply_to, references: b.references, message_id: mid, pieces });
  await smtp(compte.smtp?.hote, Number(compte.smtp?.port || 465), compte.smtp?.utilisateur || user, String(pass), adresseSmtp(ident.adresse), [...(b.to || []), ...(b.cc || []), ...(b.bcc || [])].map(adresseSmtp), data);
  const imap = new Imap();
  try { await imap.ouvrir(compte.imap.hote, Number(compte.imap.port || 993)); await imap.cmd(`LOGIN ${q(user)} ${q(String(pass))}`);
    await imap.append(compte.dossiers?.sent || 'Sent', data);   // apparition immédiate dans « Envoyés » (copie IMAP, comme Apple Mail)
    if (b.brouillon_uid){   // (relecture du 05/12) dossier Brouillons réglé, sinon reconnu par son rôle (comme l'action « brouillon »)
      const drafts = compte.dossiers?.drafts || dossiers((await imap.cmd('LIST "" "*"')).split('\r\n')).find(d => /drafts/i.test(d.special))?.nom || null;
      if (drafts) await retirerBrouillon(imap, drafts, Number(b.brouillon_uid)).catch(() => {}); } }   // brouillon serveur remplacé par l'envoi
  finally { imap.fermer(); }
  return mid;
}
/** Ancienne version d'un brouillon (copiée par MATRICE) : marquée effacée puis retirée SEULE (UID EXPUNGE, extension UIDPLUS) ;
 *  sans UIDPLUS, elle reste marquée « effacée » (jamais d'EXPUNGE global : aucun autre message n'est touché) */
async function retirerBrouillon(imap: Imap, dossier: string, uid: number) {
  if (!Number.isInteger(uid) || uid <= 0) return;
  const cap = await imap.cmd('CAPABILITY'); await imap.cmd(`SELECT ${qd(dossier)}`);
  const h = await imap.cmd(`UID FETCH ${uid} (BODY.PEEK[HEADER.FIELDS (X-MATRICE-BROUILLON)])`);
  if (!/X-Matrice-Brouillon:/i.test(h)) return;   // seulement un brouillon écrit par MATRICE (jamais un brouillon d'Apple Mail ou de Gmail)
  await imap.cmd(`UID STORE ${uid} +FLAGS (\\Deleted)`);
  if (/UIDPLUS/i.test(cap)) await imap.cmd(`UID EXPUNGE ${uid}`);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'méthode refusée' }, 405);
  let imap: Imap | null = null, compteId = '';   // compte de l'appel : erreur de connexion notée sur ce compte
  try {
    const moi = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
    const b = await req.json().catch(() => ({}));
    // R36 : envois programmés, appel de la tâche planifiée seulement (secret serveur dédié, comparé en entier)
    if (b.action === 'envoyer_programmes') {
      const { data: sec } = await admin.rpc('import_secret', { k: 'mail_envoi_hook' }); const recu = req.headers.get('x-hook-secret') || '';
      if (!sec || recu.length !== String(sec).length || recu !== String(sec)) return json({ ok: false, error: 'non autorisé' }, 401);
      const { data: dus, error } = await admin.rpc('mail_envois_dus', { p_max: 20 }); if (error) throw new Error('lecture des envois programmés impossible');
      let envoyes = 0;
      for (const d of dus || []) {
        try {
          const { data: cpt } = await admin.from('mail_comptes').select('*').eq('id', d.compte_id).maybeSingle();
          if (!cpt || !cpt.actif || cpt.fournisseur !== 'imap' || !(cpt.titulaire === d.proprietaire || (cpt.partage_avec || []).includes(d.proprietaire))) throw new Error('compte de messagerie indisponible ou plus autorisé');
          const mid = await envoyerDepuis(cpt, d.contenu || {}, await lirePieces(admin, d.contenu?.pieces));
          await admin.from('mail_brouillons').update({ envoi_etat: 'envoye', envoye_le: new Date().toISOString(), envoi_erreur: null, contenu: { ...(d.contenu || {}), message_id: mid } }).eq('id', d.id); envoyes++;
        } catch (e) {
          await admin.from('mail_brouillons').update({ envoi_etat: 'erreur', envoi_erreur: String((e as Error)?.message || 'erreur').slice(0, 200) }).eq('id', d.id);
          await admin.rpc('notifier', { p_kind: 'mail', p_cle: 'envoi_programme:' + d.id, p_titre: 'Envoi programmé non parti', p_texte: `${String(d.contenu?.subject || '(sans objet)').slice(0, 120)} — ${String((e as Error)?.message || '').slice(0, 200)}` }).then(() => {}, () => {});
        }
      }
      return json({ ok: true, envoyes, total: (dus || []).length });
    }
    // le compte n'est lisible (règles de la base) que par son titulaire ou une personne avec qui il est partagé
    const { data: compte } = await moi.from('mail_comptes').select('*').eq('id', String(b.compte_id || '')).maybeSingle();
    if (!compte || compte.fournisseur !== 'imap') return json({ ok: false, error: 'Compte introuvable ou non autorisé' }, 403);
    compteId = compte.id;
    // (relecture du 04/12) droits du profil : Messagerie › consulter ; écrire / envoyer / ranger : Messagerie › modifier (mot de passe : titulaire seul, plus bas)
    const besoin = ['tester', 'dossiers', 'synchroniser', 'rechercher', 'conversation', 'piece'].includes(b.action) ? 'consultation' : 'modification';
    if (b.action !== 'secret') { const { data: ok } = await moi.rpc('droit', { p_module: 'mails', p_action: besoin }); if (ok !== true) return json({ ok: false, error: 'Droit « Messagerie » insuffisant' }, 403); }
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
      const pieces = await lirePieces(moi, b.pieces);
      if (b.originaux?.thread_id && b.originaux?.message_id) {   // transfert : pièces d'origine relues sur le serveur du compte qui a reçu le message
        const { data: fil } = await moi.from('mail_threads').select('id, mailbox, imap_messages').eq('id', String(b.originaux.thread_id)).maybeSingle();
        if (!fil || !String(fil.mailbox).startsWith('compte:')) return json({ ok: false, error: 'Message d’origine non autorisé : rien n’est parti.' }, 403);
        const { data: src } = await moi.from('mail_comptes').select('*').eq('id', String(fil.mailbox).slice(7)).maybeSingle();
        const { data: ps } = src ? await admin.rpc('import_secret', { k: 'mail_compte:' + src.id }) : { data: null };
        if (!src || !ps) return json({ ok: false, error: 'Compte du message d’origine indisponible : rien n’est parti.' }, 403);
        const im = new Imap(); try { await im.ouvrir(src.imap.hote, Number(src.imap.port || 993)); await im.cmd(`LOGIN ${q(src.imap?.utilisateur || src.adresse)} ${q(String(ps))}`);
          pieces.push(...await piecesOrigine(im, fil, String(b.originaux.message_id))); } finally { im.fermer(); }
      }
      return json({ ok: true, message_id: await envoyerDepuis(compte, b, pieces), pieces: pieces.length });
    }
    imap = new Imap(); await imap.ouvrir(compte.imap.hote, Number(compte.imap.port || 993)); await imap.cmd(`LOGIN ${q(user)} ${q(String(pass))}`);
    if (b.action === 'tester') { const l = await imap.cmd('LIST "" "*"'); return json({ ok: true, dossiers: dossiers(l.split('\r\n')) }); }
    if (b.action === 'drapeaux') { await imap.cmd(`SELECT ${qd(b.dossier || 'INBOX')}`);
      const ens = uidSet(b.uids ?? b.uid);   // un message ou une sélection (actions groupées, R33)
      for (const [k, f] of [['lu', '\\Seen'], ['etoile', '\\Flagged']] as const) if (b[k] != null) await imap.cmd(`UID STORE ${ens} ${b[k] ? '+' : '-'}FLAGS (${f})`);
      return json({ ok: true }); }
    if (b.action === 'deplacer') { await imap.cmd(`SELECT ${qd(b.dossier || 'INBOX')}`);
      const ens = uidSet(b.uids ?? b.uid);
      try { await imap.cmd(`UID MOVE ${ens} ${qd(String(b.vers))}`); } catch { await imap.cmd(`UID COPY ${ens} ${qd(String(b.vers))}`); await imap.cmd(`UID STORE ${ens} +FLAGS (\\Deleted)`); }   // jamais EXPUNGE global
      return json({ ok: true }); }
    const liste = async () => dossiers((await imap!.cmd('LIST "" "*"')).split('\r\n'));
    // (05/12/2026, §7) brouillon copié dans le dossier Brouillons du serveur (visible dans Apple Mail, Thunderbird…) ; la version
    // précédente écrite par MATRICE est remplacée ; aucune autre suppression
    if (b.action === 'brouillon') {
      const l = await liste(), drafts = compte.dossiers?.drafts || l.find(d => /drafts/i.test(d.special))?.nom || null;
      if (!drafts) return json({ ok: false, error: 'Dossier « Brouillons » introuvable sur le serveur : brouillon gardé dans MATRICE seulement' });
      const ident = (compte.identites || []).find((i: any) => i.adresse === b.identite) || { adresse: compte.adresse, nom: compte.nom };
      const mid = `<${crypto.randomUUID()}@matrice.${String(compte.adresse).split('@')[1]}>`;
      const brut = construireMessage({ from: { nom: ident.nom, adresse: ident.adresse }, to: b.to || [], cc: b.cc || [], subject: String(b.subject || ''), html: String(b.html || ''),
        in_reply_to: b.in_reply_to, references: b.references, message_id: mid });
      const data = 'X-Matrice-Brouillon: 1\r\n' + brut;   // (relecture du 05/12) marqueur en PREMIÈRE ligne d'en-tête : jamais inséré dans l'objet
      const r = await imap.append(drafts, data, '\\Draft \\Seen'), nouv = uidAjoute(r);
      if (b.brouillon_uid) await retirerBrouillon(imap, drafts, Number(b.brouillon_uid)).catch(() => {});
      return json({ ok: true, uid: nouv?.uid ?? null, dossier: drafts });
    }
    // pièce jointe d'un message (aperçu, téléchargement, « Conserver dans le projet ») : relue sur le serveur, 20 Mo au plus
    if (b.action === 'piece') {
      const { data: fil } = await moi.from('mail_threads').select('id, mailbox, imap_messages').eq('id', String(b.thread_id || '')).maybeSingle();
      if (!fil || fil.mailbox !== 'compte:' + compte.id) return json({ ok: false, error: 'Conversation introuvable ou non autorisée' }, 403);
      const x = (fil.imap_messages || []).find((m: any) => m.message_id === b.message_id); if (!x) return json({ ok: false, error: 'Message introuvable' }, 404);
      await imap.cmd(`EXAMINE ${qd(x.dossier)}`);
      const brut = corpsFetch(await imap.cmdOctets(`UID FETCH ${Number(x.uid)} (BODY.PEEK[])`)); if (!brut) return json({ ok: false, error: 'Message illisible' });
      const p = analyserMime(brut, { contenus: true }).pieces[Number(b.index)]; if (!p?.octets) return json({ ok: false, error: 'Pièce jointe introuvable' }, 404);
      if (p.octets.length > 20 * 1048576) return json({ ok: false, error: 'Pièce jointe trop lourde pour être reprise ici (plus de 20 Mo)' });
      let t = ''; for (let i = 0; i < p.octets.length; i += 8192) t += String.fromCharCode(...p.octets.subarray(i, i + 8192));
      return json({ ok: true, name: p.nom, mimeType: p.type, size: p.octets.length, data: btoa(t) });
    }
    if (b.action === 'dossiers') return json({ ok: true, dossiers: await liste() });
    if (b.action === 'creer_dossier') { await imap.cmd(`CREATE ${qd(nomDossier(b.nom))}`); return json({ ok: true, dossiers: await liste() }); }
    if (b.action === 'renommer_dossier') { const l = await liste(), de = String(b.dossier || '');
      if (!l.some(d => d.nom === de) || dossierProtege(de, l)) return json({ ok: false, error: 'Ce dossier ne se renomme pas (boîte de réception ou dossier à rôle)' });
      await imap.cmd(`RENAME ${qd(de)} ${qd(nomDossier(b.nom))}`); return json({ ok: true, dossiers: await liste() }); }
    if (b.action === 'supprimer_dossier') { const l = await liste(), de = String(b.dossier || '');
      if (!l.some(d => d.nom === de) || dossierProtege(de, l)) return json({ ok: false, error: 'Ce dossier ne se supprime pas (boîte de réception ou dossier à rôle)' });
      if (l.some(d => d.nom !== de && (d.nom.startsWith(de + '/') || d.nom.startsWith(de + '.')))) return json({ ok: false, error: 'Dossier non vide : il contient des sous-dossiers' });
      const st = await imap.cmd(`STATUS ${qd(de)} (MESSAGES)`), nb = Number((st.match(/MESSAGES (\d+)/) || [])[1] ?? -1);
      if (nb !== 0) return json({ ok: false, error: `Dossier non vide (${nb < 0 ? '?' : nb} message(s)) : déplace d'abord ses messages ; aucun message n'est jamais effacé` });
      await imap.cmd(`DELETE ${qd(de)}`); return json({ ok: true, dossiers: await liste() }); }
    // index des messages d'une conversation et mise à jour de la conversation (synchronisation et recherche)
    const enregistrer = async (dossier: string, validite: string, ms: ReturnType<typeof fetchs>) => {
      const parFil = new Map<string, typeof ms>();
      for (const m of ms) { if (!m.message_id) continue; const cleFil = String(m.references || '').split(/\s+/).filter(Boolean)[0] || m.in_reply_to || m.message_id;
        parFil.set(cleFil, [...(parFil.get(cleFil) || []), m]); }
      for (const [cleFil, liste_] of parFil) {
        const der = liste_[liste_.length - 1];
        const { data: avant } = await admin.from('mail_threads').select('imap_messages').eq('mailbox', 'compte:' + compte.id).eq('gmail_thread_id', cleFil).maybeSingle();
        await admin.from('mail_threads').upsert({ mailbox: 'compte:' + compte.id, gmail_thread_id: cleFil, subject: der.subject, last_message_at: der.date,
          unread: dossier === 'INBOX' && liste_.some(m => !m.flags.includes('\\Seen')), labels: [dossier === 'INBOX' ? 'INBOX' : dossier === (compte.dossiers?.sent || 'Sent') ? 'SENT' : 'DOSSIER:' + dossier, ...(liste_.some(m => m.flags.includes('\\Flagged')) ? ['STARRED'] : [])],
          participants: [...new Set(liste_.flatMap(m => [m.from, ...m.to, ...m.cc]).filter(Boolean).map((a: any) => a.email).filter((e: string) => e !== String(compte.adresse).toLowerCase()))],
          imap_messages: indexMessages(avant?.imap_messages, liste_.map(m => ({ dossier, uid: m.uid, validite, message_id: m.message_id!, date: m.date }))) },
          { onConflict: 'mailbox,gmail_thread_id' });
      }
    };
    const ENTETES = 'UID FLAGS RFC822.SIZE BODY.PEEK[HEADER.FIELDS (MESSAGE-ID IN-REPLY-TO REFERENCES SUBJECT FROM TO CC DATE)]';
    if (b.action === 'rechercher') {
      const dossier = String(b.dossier || 'INBOX'), sel = await imap.cmd(`SELECT ${qd(dossier)}`), validite = (sel.match(/UIDVALIDITY (\d+)/) || [])[1] || '';
      const uids = resultatsRecherche(await imap.cmd(`UID SEARCH ${critereRecherche(String(b.texte || ''))}`));
      if (!uids.length) return json({ ok: true, trouves: 0, fils: [] });
      const ms = fetchs(await imap.cmd(`UID FETCH ${uidSet(uids)} (${ENTETES})`));
      await enregistrer(dossier, validite, ms);
      const fils = [...new Set(ms.map(m => String(m.references || '').split(/\s+/).filter(Boolean)[0] || m.in_reply_to || m.message_id).filter(Boolean))];
      return json({ ok: true, trouves: uids.length, fils });
    }
    if (b.action === 'conversation') {
      // la conversation n'est lisible que si la base l'autorise à la personne (même client que l'appel : règles de la base)
      const { data: fil } = await moi.from('mail_threads').select('id, mailbox, imap_messages').eq('id', String(b.thread_id || '')).maybeSingle();
      if (!fil || fil.mailbox !== 'compte:' + compte.id) return json({ ok: false, error: 'Conversation introuvable ou non autorisée' }, 403);
      const messages = [], parDossier = new Map<string, any[]>();
      for (const x of (fil.imap_messages || []).slice(-30)) parDossier.set(x.dossier, [...(parDossier.get(x.dossier) || []), x]);
      for (const [dossier, xs] of parDossier) {
        const sel = await imap.cmd(`EXAMINE ${qd(dossier)}`).catch(() => null); if (!sel) continue;   // lecture seule : aucun drapeau changé
        const validite = (sel.match(/UIDVALIDITY (\d+)/) || [])[1] || '';
        for (const x of xs) {
          if (x.validite && x.validite !== validite) { messages.push({ id: x.message_id, perdu: true, date: x.date, html: '<p>Message déplacé ou dossier réorganisé sur le serveur : relancer la synchronisation.</p>' }); continue; }
          const brut = corpsFetch(await imap.cmdOctets(`UID FETCH ${Number(x.uid)} (BODY.PEEK[])`)); if (!brut) continue;
          const i = brut.search(/\r?\n\r?\n/), h = entetes(new TextDecoder().decode(Uint8Array.from(brut.slice(0, i < 0 ? brut.length : i), c => c.charCodeAt(0))));
          const mm = analyserMime(brut), adr = (v: string) => (v || '').split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(t => t.trim()).filter(Boolean).map(t => { const m = t.match(/^(.*)<([^<>]+)>$/); return m ? { name: m[1].trim().replace(/^"|"$/g, ''), email: m[2].trim().toLowerCase() } : { name: '', email: t.toLowerCase() }; });
          messages.push({ id: x.message_id, message_id: x.message_id, uid: x.uid, dossier, date: h['date'] ? new Date(h['date']).toISOString() : x.date, subject: h['subject'] || '', from: adr(h['from'])[0] || null, to: adr(h['to']), cc: adr(h['cc']),
            html: htmlMessage(mm), attachments: mm.pieces.map((p, index) => ({ name: p.nom, mimeType: p.type, size: p.taille, inline: p.inline, index })), in_reply_to: h['in-reply-to'] || null, references: h['references'] || null });
        }
      }
      return json({ ok: true, thread: { id: fil.id, messages: messages.sort((a: any, c: any) => String(a.date || '').localeCompare(String(c.date || ''))) } });
    }
    if (b.action === 'synchroniser') {
      const etat = compte.uid_validity || {}, bilan: Record<string, number> = {};
      for (const dossier of [...new Set(['INBOX', compte.dossiers?.sent || 'Sent', ...((compte.dossiers?.suivis || []) as string[])])]) {   // R39 : dossiers personnalisés choisis
        const sel = await imap.cmd(`SELECT ${qd(dossier)}`).catch(() => null); if (!sel) continue;
        const validite = (sel.match(/UIDVALIDITY (\d+)/) || [])[1], prec = etat[dossier] || {};
        const depuis = prec.validite === validite ? Number(prec.dernier || 0) + 1 : 1;   // reprise après interruption ; validité changée : relu
        const t = await imap.cmd(`UID FETCH ${depuis}:* (${ENTETES})`);
        const ms = fetchs(t).filter(m => m.uid >= depuis).slice(-500); let dernier = Number(prec.dernier || 0);
        for (const m of ms) dernier = Math.max(dernier, m.uid);
        await enregistrer(dossier, validite || '', ms);
        etat[dossier] = { validite, dernier }; bilan[dossier] = ms.length;
      }
      await admin.from('mail_comptes').update({ uid_validity: etat, dernier_passage: new Date().toISOString(), derniere_erreur: null }).eq('id', compte.id);
      return json({ ok: true, bilan });
    }
    return json({ ok: false, error: 'action inconnue' }, 400);
  } catch (err) {
    const m = String((err as Error)?.message || 'erreur').slice(0, 200);
    if (/^(IMAP|SMTP)/.test(m)) { try { await admin.from('mail_comptes').update({ derniere_erreur: m }).eq('id', compteId); } catch { /* journal seul */ } }
    console.error('mail-imap', m);
    // (05/12/2026) refus expliqués (pièce jointe, adresse, dossier…) rendus tels quels ; tout le reste : message générique
    const lisible = /^(IMAP|SMTP|Pièce|Pièces|Message d|Document|adresse invalide|en-tête invalide|liste de messages invalide|nom de dossier invalide|recherche vide|valeur IMAP invalide)/.test(m);
    return json({ ok: false, error: lisible ? m : 'Connexion au serveur de messagerie impossible' }, /^(IMAP|SMTP)/.test(m) ? 502 : lisible ? 400 : 502);
  } finally { imap?.fermer(); }
});

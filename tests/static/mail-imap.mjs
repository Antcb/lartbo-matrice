// Chantier v2, §31 : connecteur IMAP / SMTP sans bibliothèque (supabase/functions/mail-imap/regles.ts). Données FICTIVES, aucun réseau.
import assert from 'node:assert/strict';
const R = await import('../../supabase/functions/mail-imap/regles.ts');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
eq(R.q('Dossier "A"\\B'), '"Dossier \\"A\\"\\\\B"', 'chaîne IMAP protégée');
assert.throws(() => R.q('a\r\nA1 LOGOUT')); n++;
eq(R.decoderMots('=?UTF-8?B?w4l0w6kgMjAyNw==?= =?UTF-8?Q?_=C3=A0_Paris?='), 'Été 2027 à Paris', 'mots encodés B et Q, espaces entre mots supprimés');
eq(R.adresses('"Prog, Festival" <prog@festival.invalid>, autre@exemple.invalid'), [{name: 'Prog, Festival', email: 'prog@festival.invalid'}, {name: '', email: 'autre@exemple.invalid'}], 'adresses');
eq(R.dossiers(['* LIST (\\HasNoChildren) "." INBOX', '* LIST (\\HasNoChildren \\Sent) "." "INBOX.Sent"', '* LIST (\\Noselect) "." "[Gmail]"']), [{nom: 'INBOX', special: ''}, {nom: 'INBOX.Sent', special: '\\Sent'}], 'dossiers et attribut spécial');
const h = 'Message-ID: <m2@ovh>\r\nIn-Reply-To: <m1@x>\r\nSubject: =?UTF-8?B?UsOpcG9uc2U=?=\r\nFrom: Prog <prog@festival.invalid>\r\nTo: contact@pyrprod-fictif.invalid\r\nDate: Tue, 02 Mar 2027 10:00:00 +0100\r\n\r\n';
const f = R.fetchs(`* 3 FETCH (UID 42 FLAGS (\\Seen \\Flagged) RFC822.SIZE 2048 BODY[HEADER.FIELDS (MESSAGE-ID)] {${new TextEncoder().encode(h).length}}\r\n${h})\r\nA5 OK FETCH\r\n`);
eq([f[0].uid, f[0].flags, f[0].subject, f[0].from.email, f[0].in_reply_to, f[0].date], [42, ['\\Seen', '\\Flagged'], 'Réponse', 'prog@festival.invalid', '<m1@x>', '2027-03-02T09:00:00.000Z'], 'réponse FETCH');
const msg = R.construireMessage({from: {nom: 'Anthony', adresse: 'anthony@lartboristerie.com'}, to: ['prog@festival.invalid'], subject: 'Re: Été', html: '<p>Bonjour</p>', in_reply_to: '<m2@ovh>', references: '<m1@x> <m2@ovh>', message_id: '<n@matrice>'});
eq([/In-Reply-To: <m2@ovh>/.test(msg), /References: <m1@x> <m2@ovh>/.test(msg), /Subject: =\?UTF-8\?B\?/.test(msg)], [true, true, true], 'réponse depuis une autre adresse : fil conservé, objet encodé');
assert.throws(() => R.construireMessage({from: {adresse: 'a@b.invalid'}, to: ['x@y.invalid\r\nBcc: z@w.invalid'], subject: 's', html: '', message_id: '<m>'})); n++;
eq(R.pointsSmtp('a\r\n.b'), 'a\r\n..b', 'points SMTP');
// (relecture B5) copie cachée : aucune commande SMTP ajoutée ; adresse simple acceptée
assert.throws(() => R.adresseSmtp('x@y.invalid>\r\nRCPT TO:<z@w.invalid')); n++;
assert.throws(() => R.adresseSmtp('x@y.invalid> NOTIFY=SUCCESS')); n++;
assert.throws(() => R.adresseSmtp('')); n++;
eq(R.adresseSmtp(' prog@festival.invalid '), 'prog@festival.invalid', 'adresse SMTP simple');
// R33 / R37 / R39 (04/12/2026) : actions groupées, dossiers, recherche serveur, contenu MIME
eq(R.uidSet([5, '3', 5, 12]), '3,5,12', 'UID triés sans doublon');
assert.throws(() => R.uidSet([1, 'x'])); n++; assert.throws(() => R.uidSet([])); n++; assert.throws(() => R.uidSet(Array.from({length: 501}, (_, i) => i + 1))); n++;
assert.throws(() => R.uidSet(['1:*'])); n++;   // aucune plage « tout » injectable
eq(R.nomDossier('  Festivals 2027 '), 'Festivals 2027', 'nom de dossier');
for (const bad of ['', 'INBOX', 'a*', 'b%', 'x\r\nA1 DELETE INBOX', 'z'.repeat(101)]) { assert.throws(() => R.nomDossier(bad)); n++; }
const L = [{nom: 'INBOX', special: ''}, {nom: 'Sent', special: '\\Sent'}, {nom: 'Festivals', special: ''}];
eq([R.dossierProtege('INBOX', L), R.dossierProtege('Sent', L), R.dossierProtege('Festivals', L)], [true, true, false], 'dossiers protégés');
eq(R.critereRecherche('festival'), 'CHARSET UTF-8 OR SUBJECT "festival" OR FROM "festival" OR TO "festival" BODY "festival"', 'recherche ASCII');
eq(R.chaineRecherche('Été'), '{5+}\r\nÉté', 'recherche accentuée : littéral non bloquant (octets UTF-8)');
eq(R.chaineRecherche('a\r\nA9 LOGOUT'), '"a A9 LOGOUT"', 'retours à la ligne neutralisés');
assert.throws(() => R.chaineRecherche('  ')); n++;
eq(R.resultatsRecherche('* SEARCH 4 19 7\r\nA3 OK SEARCH completed\r\n'), [19, 7, 4], 'résultats, plus récents d’abord');
eq(R.resultatsRecherche('* SEARCH\r\nA3 OK\r\n'), [], 'aucun résultat');
const mime = ['Content-Type: multipart/mixed; boundary="B1"', '', '--B1', 'Content-Type: multipart/alternative; boundary="B2"', '', '--B2',
  'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable', '', 'Bonjour, voici la fiche =C3=A9t=C3=A9.=', '', '--B2',
  'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', Buffer.from('<p>Bonjour <b>été</b></p>').toString('base64'), '--B2--', '--B1',
  'Content-Type: application/pdf; name="Fiche technique.pdf"', 'Content-Disposition: attachment; filename*=utf-8\'\'Fiche%20technique%20%C3%A9t%C3%A9.pdf', 'Content-Transfer-Encoding: base64', '',
  'JVBERi0xLjQKJcfsj6IK', '--B1--', ''].join('\r\n');
const am = R.analyserMime(mime);
eq([am.texte, am.html, am.pieces.map(p => [p.nom, p.type, p.inline])], ['Bonjour, voici la fiche été.', '<p>Bonjour <b>été</b></p>', [['Fiche technique été.pdf', 'application/pdf', false]]], 'MIME : texte QP, HTML base64, pièce nommée en UTF-8');
eq(R.analyserMime('Subject: x\r\nContent-Type: text/plain; charset=iso-8859-1\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nCaf=E9').texte, 'Café', 'jeu de caractères latin-1');
eq(R.htmlMessage({texte: '<script>x</script> & co', html: ''}), '<pre style="white-space:pre-wrap;font:inherit">&lt;script&gt;x&lt;/script&gt; &amp; co</pre>', 'texte seul échappé');
const enc = new TextEncoder(), corps = 'Subject: é\r\n\r\nok';
eq(R.corpsFetch(new Uint8Array([...enc.encode(`* 1 FETCH (UID 7 BODY[] {${enc.encode(corps).length}}\r\n`), ...enc.encode(corps), ...enc.encode(')\r\nA4 OK\r\n')])), 'Subject: Ã©\r\n\r\nok', 'corps FETCH : octets exacts (UTF-8 non décodé)');
eq(R.analyserMime(R.corpsFetch(enc.encode(`* 1 FETCH (BODY[] {${enc.encode('Content-Type: text/plain; charset=utf-8\r\n\r\nété').length}}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nété)`))).texte, 'été', 'corps 8 bits UTF-8 relu');
eq(R.indexMessages([{message_id: '<a>', uid: 1, date: '2027-01-01'}], [{dossier: 'INBOX', uid: 2, validite: '9', message_id: '<b>', date: '2027-01-02'}, {dossier: 'Sent', uid: 3, validite: '9', message_id: '<a>', date: '2027-01-01'}]).map(x => [x.message_id, x.uid]),
  [['<a>', 3], ['<b>', 2]], 'index des messages : un par Message-ID');
// §7 (05/12/2026) : noms de dossiers non ASCII, pièces jointes, brouillons
eq(R.utf7Encoder('Été 2027'), '&AMk-t&AOk- 2027', 'M7-3 : nom de dossier accentué encodé (UTF-7 modifié ; avant : envoyé brut en UTF-8)');
eq(R.utf7Decoder('&AMk-t&AOk- 2027'), 'Été 2027', 'M7-4 : nom relu lisible');
eq([R.utf7Encoder('A&B'), R.utf7Decoder('A&-B'), R.utf7Decoder(R.utf7Encoder('日本 / Ñandú'))], ['A&-B', 'A&B', '日本 / Ñandú'], 'M7-5 : « & », écritures non latines, aller-retour');
eq(R.dossiers(['* LIST (\\HasNoChildren) "/" "&AMk-t&AOk- 2027"']).map(d => d.nom), ['Été 2027'], 'M7-6 : liste du serveur décodée');
{ const msg = R.construireMessage({from: {nom: 'L’ArtBoristerie', adresse: 'artbo@exemple.invalid'}, to: ['orga@exemple.invalid'], subject: 'Re: Contrat', html: '<p>Devis</p>', in_reply_to: '<o1@x>', references: '<o1@x>', message_id: '<m@x>',
    pieces: [{nom: 'Devis été.pdf', type: 'application/pdf', octets: new TextEncoder().encode('PDF fictif')}]});
  eq([/multipart\/mixed; boundary="=_matrice_/.test(msg), /filename\*=UTF-8''Devis%20%C3%A9t%C3%A9\.pdf/.test(msg), msg.includes(btoa('PDF fictif')), /\r\nIn-Reply-To: <o1@x>\r\n/.test(msg)], [true, true, true, true],
    'M7-7 : pièce jointe en multipart/mixed, nom accentué (RFC 2231), fil gardé (avant : pièce refusée)'); }
eq(R.construireMessage({from: {adresse: 'a@x.invalid'}, to: [], subject: 's', html: 'h', message_id: '<m@x>'}).includes('To:'), false, 'M7-8 : brouillon sans destinataire : pas d’en-tête To vide');
eq([R.uidAjoute('A9 OK [APPENDUID 1733 41] APPEND completed'), R.uidAjoute('A9 OK APPEND completed')], [{validite: '1733', uid: 41}, null], 'M7-9 : uid du brouillon copié (UIDPLUS), sinon aucun');
assert.throws(() => R.controlePieces([{nom: 'gros', octets: new Uint8Array(20 * 1048576)}]), /trop lourdes/); n++;
eq(R.analyserMime('Content-Type: multipart/mixed; boundary="b"\r\n\r\n--b\r\nContent-Type: text/plain\r\n\r\nx\r\n--b\r\nContent-Type: application/pdf; name="a.pdf"\r\nContent-Disposition: attachment; filename="a.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n' + btoa('abc') + '\r\n--b--\r\n', {contenus: true}).pieces[0].octets, new Uint8Array([97, 98, 99]), 'M7-10 : contenu d’une pièce relu à l’octet près');
console.log(`mail-imap : ${n}/${n} essais passés`);

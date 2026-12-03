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
console.log(`mail-imap : ${n}/${n} essais passés`);

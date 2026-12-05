// Parcours §7 contre Dovecot (voir messagerie-imap-reel.sh) : appels de la fonction mail-imap comme le ferait MATRICE. Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const R = process.env.R, F = 'http://127.0.0.1:8000';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓ ' + m); };
const appel = async (corps, qui = 'anthony@essai.invalid') => (await fetch(F, { method: 'POST', headers: { Authorization: 'Bearer ' + qui, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })).json();
const etat = () => JSON.parse(readFileSync(R + '/etat.json', 'utf8'));
const smtp = () => JSON.parse(readFileSync(R + '/smtp.json', 'utf8'));
const maildir = (u, d) => { const base = `${R}/mail/${u}/Maildir/${d ? '.' + d : ''}`; return ['cur', 'new'].flatMap(x => existsSync(base + '/' + x) ? readdirSync(base + '/' + x).map(f => readFileSync(`${base}/${x}/${f}`, 'latin1')) : []); };

// 1. réception sur la boîte Pyrprod : synchronisation → conversation dans MATRICE
let r = await appel({ action: 'synchroniser', compte_id: 'c-pyr' });
ok(r.ok && r.bilan.INBOX === 1, 'P1 : synchronisation de la boîte Pyrprod : 1 message reçu');
const fil = etat().tables.mail_threads.find(t => t.mailbox === 'compte:c-pyr');
ok(fil && fil.subject === 'Contrat Été 2027' && fil.gmail_thread_id === '<orig-1@festival.invalid>', 'P2 : conversation créée, objet accentué décodé, clé = Message-ID');
// 2. lecture complète : Message-ID du message et pièce jointe indexée
r = await appel({ action: 'conversation', compte_id: 'c-pyr', thread_id: fil.id });
const m = r.thread.messages[0];
ok(m.message_id === '<orig-1@festival.invalid>' && m.attachments[0]?.name === 'contrat.pdf' && m.attachments[0].index === 0, 'P3 : message lu sur le serveur : Message-ID, pièce « contrat.pdf » (index 0)');
r = await appel({ action: 'piece', compte_id: 'c-pyr', thread_id: fil.id, message_id: m.message_id, index: 0 });
ok(r.ok && Buffer.from(r.data, 'base64').toString().startsWith('%PDF-1.4 contrat fictif'), 'P4 : pièce jointe téléchargée à l’identique');
// 3. Répondre, expéditeur L'ArtBoristerie (autre compte), pièce jointe ajoutée, fil gardé
r = await appel({ action: 'envoyer', compte_id: 'c-art', identite: 'artbo@essai.invalid', to: ['orga@festival.invalid'], cc: [], bcc: [], subject: 'Re: Contrat Été 2027',
  html: '<p>Bonjour, voici notre devis.</p>', in_reply_to: m.message_id, references: m.message_id, pieces: [{ bucket: 'suivi', path: 'mails/messagerie/devis.pdf', name: 'devis.pdf' }] });
ok(r.ok && r.pieces === 1, 'P5 : réponse envoyée depuis L’ArtBoristerie avec 1 pièce jointe');
const env = smtp().at(-1);
ok(env.from === 'artbo@essai.invalid' && env.rcpt.join() === 'orga@festival.invalid', 'P6 : expéditeur SMTP = adresse L’ArtBoristerie choisie');
ok(/\r\nIn-Reply-To: <orig-1@festival\.invalid>\r\n/.test(env.data) && /\r\nReferences: <orig-1@festival\.invalid>\r\n/.test(env.data), 'P7 : continuité du fil : In-Reply-To et References du message reçu');
ok(/multipart\/mixed/.test(env.data) && /filename="devis\.pdf"/.test(env.data) && env.data.includes(Buffer.from('devis fictif L ArtBoristerie').toString('base64')), 'P8 : pièce jointe dans le message (multipart/mixed, contenu exact)');
ok(/From: =\?UTF-8\?B\?[^?]+\?= <artbo@essai\.invalid>/.test(env.data) && /Subject: =\?UTF-8\?B\?/.test(env.data), 'P9 : nom et objet accentués encodés (RFC 2047)');
ok(maildir('artbo@essai.invalid', 'Sent').some(x => x.includes('In-Reply-To: <orig-1@festival.invalid>')), 'P10 : copie dans « Envoyés » de L’ArtBoristerie (IMAP APPEND)');
r = await appel({ action: 'synchroniser', compte_id: 'c-art' });
const filArt = etat().tables.mail_threads.find(t => t.mailbox === 'compte:c-art');
ok(r.ok && filArt?.gmail_thread_id === fil.gmail_thread_id && filArt.labels.includes('SENT'), 'P10b : réponse retrouvée dans la MÊME conversation (même clé de fil) côté L’ArtBoristerie');
// 4. transfert avec les pièces d'origine (relues sur le serveur Pyrprod)
r = await appel({ action: 'envoyer', compte_id: 'c-art', identite: 'artbo@essai.invalid', to: ['regie@essai.invalid'], subject: 'Tr : Contrat Été 2027', html: '<p>Pour info</p>',
  originaux: { thread_id: fil.id, message_id: m.message_id } });
ok(r.ok && r.pieces === 1 && /filename="contrat\.pdf"/.test(smtp().at(-1).data), 'P11 : transfert : pièce d’origine « contrat.pdf » jointe');
// 5. pièce illisible → RIEN ne part
const avant = smtp().length;
r = await appel({ action: 'envoyer', compte_id: 'c-art', identite: 'artbo@essai.invalid', to: ['x@essai.invalid'], subject: 's', html: 'h', pieces: [{ bucket: 'suivi', path: 'interdit.pdf', name: 'interdit.pdf' }] });
ok(!r.ok && /illisible/.test(r.error) && smtp().length === avant, 'P12 : pièce non autorisée par le stockage : refus, aucun envoi');
// 6. brouillon copié dans « Brouillons », version précédente remplacée (UIDPLUS)
r = await appel({ action: 'brouillon', compte_id: 'c-art', identite: 'artbo@essai.invalid', to: ['orga@festival.invalid'], subject: 'Brouillon été', html: '<p>v1</p>' });
ok(r.ok && r.uid > 0 && r.dossier === 'Drafts', 'P13 : brouillon copié dans « Drafts » du serveur (uid ' + r.uid + ')');
const r2 = await appel({ action: 'brouillon', compte_id: 'c-art', identite: 'artbo@essai.invalid', to: ['orga@festival.invalid'], subject: 'Brouillon été', html: '<p>v2</p>', brouillon_uid: r.uid });
const brouillons = maildir('artbo@essai.invalid', 'Drafts');
ok(r2.ok && brouillons.length === 1 && brouillons[0].includes(Buffer.from('<p>v2</p>').toString('base64')), 'P14 : nouvelle version : l’ancienne retirée seule, un seul brouillon');
// 7. dossier accentué (UTF-7 modifié), déplacement, recherche accentuée, suppression refusée si non vide
r = await appel({ action: 'creer_dossier', compte_id: 'c-pyr', nom: 'Été 2027' });
ok(r.ok && r.dossiers.some(d => d.nom === 'Été 2027') && existsSync(`${R}/mail/pyrprod@essai.invalid/Maildir/.&AMk-t&AOk- 2027`), 'P15 : dossier « Été 2027 » créé (nom envoyé en UTF-7 modifié, relu lisible)');
r = await appel({ action: 'deplacer', compte_id: 'c-pyr', dossier: 'INBOX', uids: [1], vers: 'Été 2027' });
ok(r.ok && maildir('pyrprod@essai.invalid', '&AMk-t&AOk- 2027').length === 1 && maildir('pyrprod@essai.invalid').length === 0, 'P16 : message déplacé dans « Été 2027 » (aucun effacement)');
r = await appel({ action: 'rechercher', compte_id: 'c-pyr', dossier: 'Été 2027', texte: 'été' });
ok(r.ok && r.trouves === 1, 'P17 : recherche accentuée « été » sur le serveur (LITERAL+)');
r = await appel({ action: 'supprimer_dossier', compte_id: 'c-pyr', dossier: 'Été 2027' });
ok(!r.ok && /non vide/.test(r.error), 'P18 : dossier non vide : suppression refusée');
// 8. droits
r = await appel({ action: 'synchroniser', compte_id: 'c-pyr' }, 'intrus@essai.invalid');
ok(!r.ok && /introuvable ou non autorisé/.test(r.error), 'P19 : compte d’une autre personne : refusé');
console.log(`Messagerie IMAP réelle : ${n}/${n} essais passés`);

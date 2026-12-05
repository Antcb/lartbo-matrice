// Chantier v2, §30 à §39 : messagerie multicomptes (js/messagerie-multi.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const M = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/messagerie-multi.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const comptes = [{id: 'ovh', actif: true, titulaire: 'anthony@lartboristerie.com', fournisseur: 'imap', adresse: 'contact@pyrprod-fictif.invalid', nom: 'Pyrprod'},
  {id: 'gm', actif: true, titulaire: 'anthony@lartboristerie.com', fournisseur: 'gmail_script', adresse: 'anthony@lartboristerie.com', identites: [{adresse: 'anthony@lartboristerie.com', nom: 'Anthony', defaut: true, signature_html: '<p>Sig</p>'}]},
  {id: 'perso', actif: true, titulaire: 'production@lartboristerie.com', fournisseur: 'imap', adresse: 'prod@exemple.invalid'}];
const ids = M.identitesDisponibles(comptes, 'Anthony@lartboristerie.com');
eq(ids.map(i => [i.adresse, i.transport]), [['contact@pyrprod-fictif.invalid', 'smtp'], ['anthony@lartboristerie.com', 'gmail']], 'identités de ses comptes seulement');
const recu = {to: [{email: 'Contact@Pyrprod-fictif.invalid'}], message_id: '<m2@ovh>', references: '<m1@x>', subject: 'Date du 13 mars'};
eq(M.identiteParDefaut(recu, ids).adresse, 'contact@pyrprod-fictif.invalid', 'réponse proposée depuis l’adresse qui a reçu');
eq(M.enTetesReponse(recu), {in_reply_to: '<m2@ovh>', references: '<m1@x> <m2@ovh>', subject: 'Re: Date du 13 mars'}, 'réponse depuis une autre adresse : même fil');
eq(M.enTetesReponse({subject: 'RE: x', message_id: '<a>'}).subject, 'RE: x', 'jamais « Re: Re: »');
// §7 (05/12/2026) : message IMAP (identifiant = Message-ID) et message Gmail (rfc_id, refs) : le fil est gardé quel que soit l'expéditeur choisi
eq(M.enTetesReponse({id: '<p1@pyrprod.fr>', subject: 'Contrat'}), {in_reply_to: '<p1@pyrprod.fr>', references: '<p1@pyrprod.fr>', subject: 'Re: Contrat'}, 'M7-1 : message IMAP sans champ message_id (avant : in_reply_to vide, fil perdu)');
eq(M.enTetesReponse({id: '18c2f', rfc_id: '<g2@mail.gmail.com>', refs: ['<g1@x>'], subject: 'Re: Date'}), {in_reply_to: '<g2@mail.gmail.com>', references: '<g1@x> <g2@mail.gmail.com>', subject: 'Re: Date'}, 'M7-2 : message Gmail : rfc_id et refs');
const msgs = [{id: 1, message_id: '<m1@x>', date: '2027-01-01', compte_id: 'ovh'}, {id: 2, message_id: '<m2@ovh>', in_reply_to: '<m1@x>', references: '<m1@x>', date: '2027-01-02', compte_id: 'ovh'},
  {id: 3, message_id: '<m3@gmail>', in_reply_to: '<m2@ovh>', references: '<m1@x> <m2@ovh>', date: '2027-01-03', compte_id: 'gm'}, {id: 4, message_id: '<m3@gmail>', date: '2027-01-03', compte_id: 'gm'},
  {id: 5, message_id: '<autre@x>', date: '2026-12-01'}];
const cv = M.conversations(msgs);
eq([cv.length, cv[0].messages.length, cv[0].comptes], [2, 3, ['ovh', 'gm']], 'un fil entre deux fournisseurs, sans doublon');
eq(M.ordonner(cv[0].messages).map(m => m.id), [3, 2, 1], 'plus récents en haut par défaut');
eq(M.ordonner(cv[0].messages, false).map(m => m.id), [1, 2, 3], 'ordre inversé');
eq([M.roleDossier('Sent', '\\Sent'), M.roleDossier('INBOX.Éléments envoyés'), M.roleDossier('Courrier indésirable'), M.roleDossier('INBOX'), M.roleDossier('SPAM'), M.roleDossier('Clients')],
  ['sent', 'sent', 'junk', 'inbox', 'junk', null], 'rôles des dossiers IMAP et des libellés Gmail');
const th = [{subject: 'Contrat Festival Fictif', unread: true, participants: [{email: 'prog@festival.invalid'}], structure_id: 's1', mailbox: 'compte:ovh'}, {subject: 'Facture', labels: ['STARRED'], prospect_id: 'p', mailbox: 'anthony'}];
eq(M.filtrer(th, {q: 'festival'}).length, 1, 'recherche par objet / participant');
eq(M.filtrer(th, {q: 'salle temoin', noms: {s1: 'Salle Témoin'}}).length, 1, 'recherche par structure, sans accents');
eq([M.filtrer(th, {nonLus: true}).length, M.filtrer(th, {etoiles: true}).length, M.filtrer([...th, {subject: 'Libre'}], {nonRattaches: true}).length, M.filtrer(th, {compte: 'anthony'}).length], [1, 1, 1, 1], 'filtres');
eq(M.brouillonGagnant({version: 3, html: 'local'}, {version: 2, html: 'serveur'}).html, 'local', 'brouillon : jamais écrasé par une version plus ancienne');
eq(M.citation({from: {name: 'Prog'}, html: '<p>x</p>', date: '2027-01-01T10:00:00Z'}, s => s).startsWith('<details class="mail-cite">'), true, 'historique cité repliable');
console.log(`messagerie-multi : ${n}/${n} essais passés`);

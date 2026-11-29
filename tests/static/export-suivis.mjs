// v1.75 — point 06 : export Excel des suivis (js/export-suivis.js), données FICTIVES (Salle des Lucioles, festival Vent d'Ouest).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../js/export-suivis.js', import.meta.url), 'utf8');
const { addrsIn, destinatairesEntree, envoiMatrice, destinatairesEnvoi, personnesDestinataires, contactRepli, lignesSuivi, suivisRetenus, COLONNES_SUIVIS } =
  await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const C = (id, nom, mails, fonction = '', etoile = false, tels = []) => ({id, nom, mails, fonction, etoile, tels});
const base = {structure: 'Salle des Lucioles', lieu: 'Les Lucioles', ville: 'Nantes', departement: '44', pays: 'France', statut: 'Intérêt', artiste: 'Lune Ardente'};

// colonnes dans l'ordre demandé
ok(COLONNES_SUIVIS.map(c => c.header).join(' | ') === 'Nom de la structure | Nom du festival ou de la salle | Ville | Département | Pays | Statut | Personne concernée | Mail de la personne concernée | Téléphone de la personne concernée | Artiste concerné', 'colonnes et ordre');

// adresses : nom <adresse>, virgules, points-virgules, majuscules
ok(addrsIn('Léa Prog <Lea@Lucioles.fr>; dir@lucioles.fr, "X" <x@y.org>').join() === 'lea@lucioles.fr,dir@lucioles.fr,x@y.org', 'adresses lues');
// entrée importée d'un .eml : « À » et « Cc » seulement, jamais « De »
const body = 'Reçu — **Objet**\n**De :** Paul <paul@lucioles.fr> · **À :** Anthony <anthony@lartboristerie.com> · **Cc :** Léa <lea@lucioles.fr>\n\nTexte avec marc@lucioles.fr';
ok(destinatairesEntree(body).join() === 'anthony@lartboristerie.com,lea@lucioles.fr', 'en-tête : À et Cc, sans l’expéditeur ni le texte');
ok(destinatairesEntree('Note sans en-tête paul@lucioles.fr').length === 0, 'entrée sans en-tête : aucune adresse');

// mails envoyés depuis la Matrice : « À » dans contact_name (adresses) et contact_id ; entrée importée ou synchronisée : jamais
const confirmation = {kind: 'Mail', contact_name: 'lea@lucioles.fr', body: '**Confirmation envoyée** · Les Lucioles\n**Objet :** Confirmation\n\nBonjour'};
ok(envoiMatrice(confirmation) && destinatairesEnvoi(confirmation).join() === 'lea@lucioles.fr', 'mail d’une date : destinataire lu');
const prospection = {kind: 'Mail', contact_name: 'Léa Martin', contact_id: 'lea', body: '**Prospection** · Lune Ardente\n**Objet :** Proposition'};
ok(envoiMatrice(prospection) && destinatairesEnvoi(prospection).join() === 'id:lea', 'prospection : contact reconnu');
ok(envoiMatrice({kind: 'Mail', contact_name: 'x@y.fr', body: '**Relance n°2** (en réponse à « A »)'}), 'relance reconnue');
ok(!envoiMatrice({kind: 'Mail', import_key: 'msgid:<a@b>', contact_name: 'paul@lucioles.fr', body: '**Confirmation envoyée** · X'}), 'entrée importée : jamais (contact_name = expéditeur possible)');
ok(!envoiMatrice({kind: 'Mail', contact_name: 'paul@lucioles.fr', body: 'Reçu — **Objet**'}) && !envoiMatrice({kind: 'Appel', contact_name: 'paul@lucioles.fr', body: '**Prospection**'}), 'mail reçu ou appel : jamais');

const lea = C('lea', 'Léa Martin', ['lea@lucioles.fr'], 'Programmatrice', false, ['06 00 00 00 01']);
const dir = C('dir', 'Jean Durand', ['jean@lucioles.fr'], 'Directeur');
const paul = C('paul', 'Paul Accueil', ['paul@lucioles.fr', 'paul.perso@mail.fr'], 'Accueil');
const tous = [paul, dir, lea];

// destinataires et copies : une ligne par personne, une seule fois même dans plusieurs mails (À dans l'un, Cc dans l'autre)
let rows = lignesSuivi(base, tous, ['lea@lucioles.fr', 'jean@lucioles.fr', 'LEA@lucioles.fr', 'jean@lucioles.fr', 'anthony@lartboristerie.com']);
ok(rows.length === 2 && rows.map(r => r.personne).join() === 'Jean Durand,Léa Martin', 'deux personnes, chacune une fois (ordre de la fiche)');
ok(rows.every(r => r.structure === 'Salle des Lucioles' && r.statut === 'Intérêt' && r.artiste === 'Lune Ardente'), 'colonnes du suivi sur chaque ligne');
ok(rows.find(r => r.personne === 'Léa Martin').telephone === '06 00 00 00 01', 'téléphone de la personne');
// personne jointe sur ses deux adresses : une ligne, les deux adresses utilisées
rows = lignesSuivi(base, tous, ['paul@lucioles.fr', 'paul.perso@mail.fr']);
ok(rows.length === 1 && rows[0].mail === 'paul@lucioles.fr, paul.perso@mail.fr', 'une personne sur deux adresses : une ligne');
// destinataire reconnu sans adresse (prospection envoyée à un contact choisi) : sa ligne, avec son adresse principale
rows = lignesSuivi(base, tous, ['id:paul']);
ok(rows.length === 1 && rows[0].personne === 'Paul Accueil' && rows[0].mail === 'paul@lucioles.fr', 'contact reconnu : adresse principale');
rows = lignesSuivi(base, tous, ['id:paul', 'paul.perso@mail.fr']);
ok(rows.length === 1 && rows[0].mail === 'paul.perso@mail.fr', 'contact reconnu et adresse utilisée : l’adresse utilisée');
// mail d'une date (confirmation) à la programmatrice : sa ligne, pas le repli étoilé
rows = lignesSuivi(base, [C('star', 'Zoé', ['zoe@lucioles.fr'], 'Compta', true), ...tous], destinatairesEnvoi(confirmation));
ok(rows.length === 1 && rows[0].personne === 'Léa Martin', 'mail de confirmation : la destinataire, pas le contact étoilé');
// adresse hors structure seulement : repli
ok(personnesDestinataires(tous, ['autre@ailleurs.fr']).length === 0, 'adresse hors de la structure : personne');

// repli : programmatrice avec adresse choisie avant la direction et avant la première adresse de la fiche
let r = contactRepli(tous);
ok(r.priorite === 2 && r.contact.id === 'lea' && r.contact.mail === 'lea@lucioles.fr', 'programmatrice avant direction et première adresse');
rows = lignesSuivi(base, tous, []);
ok(rows.length === 1 && rows[0].personne === 'Léa Martin' && rows[0].mail === 'lea@lucioles.fr', 'une seule ligne : la programmatrice');
// étoilé d'abord, quelle que soit sa fonction
r = contactRepli([paul, dir, lea, C('star', 'Zoé Compta', ['zoe@lucioles.fr'], 'Comptabilité', true)]);
ok(r.priorite === 1 && r.contact.id === 'star', 'contact étoilé d’abord');
// étoilé SANS adresse : on passe à la programmation
r = contactRepli([C('star', 'Zoé', [], 'Comptabilité', true), paul, dir, lea]);
ok(r.priorite === 2 && r.contact.id === 'lea', 'étoilé sans adresse : priorité suivante');
// programmation sans adresse : direction
r = contactRepli([paul, dir, C('lea', 'Léa', [''], 'Programmatrice')]);
ok(r.priorite === 3 && r.contact.id === 'dir', 'programmatrice sans adresse : direction');
r = contactRepli([paul, C('d2', 'Anne', ['anne@lucioles.fr'], 'Directrice adjointe')]);
ok(r.priorite === 3 && r.contact.id === 'd2', 'directrice reconnue');
r = contactRepli([paul, C('p2', 'Max', ['max@lucioles.fr'], 'Chargé de programmation')]);
ok(r.priorite === 2 && r.contact.id === 'p2', 'programmation reconnue');
r = contactRepli([paul, C('p3', 'Ana', ['ana@lucioles.fr'], 'Chargée du programme jeune public')]);
ok(r.priorite === 4 && r.contact.id === 'paul', '« programme » n’est pas la programmation');
r = contactRepli([paul, C('p2', 'Max', ['max@lucioles.fr'], 'Chargé de programmation')]);
ok(r.priorite === 2 && r.contact.id === 'p2', 'programmation reconnue');
// repli « Direction » : ni directeur technique, ni assistante de direction (décision du 29/11/2026, 19 h 15)
r = contactRepli([paul, C('dt', 'Luc', ['luc@lucioles.fr'], 'Directeur technique'), C('ad', 'Ines', ['ines@lucioles.fr'], 'Assistante de direction')]);
ok(r.priorite === 4 && r.contact.id === 'paul', 'directeur technique et assistante de direction : pas de repli « Direction »');
r = contactRepli([C('dt', 'Luc', ['luc@lucioles.fr'], 'Directrice technique'), C('ad', 'Ines', ['ines@lucioles.fr'], 'Assistant de la direction'), dir]);
ok(r.priorite === 3 && r.contact.id === 'dir', 'le vrai directeur est retenu après eux');
r = contactRepli([paul, C('d3', 'Eva', ['eva@lucioles.fr'], 'Directrice technique, Directrice')]);
ok(r.priorite === 3 && r.contact.id === 'd3', 'aussi directrice : retenue');
// variantes (décision du 29/11/2026, 20 h 36) : même règle quelle que soit la ponctuation ou la formulation
for (const f of ['Directeur-technique', 'Directeur adjoint technique', 'Assistante à la direction', 'DIRECTRICE TECHNIQUE', 'Assistant direction', 'Direction (technique)']){
  r = contactRepli([paul, C('v', 'Var', ['var@lucioles.fr'], f), dir]);
  ok(r.priorite === 3 && r.contact.id === 'dir', `« ${f} » : pas de repli « Direction »`);
}
rows = lignesSuivi(base, [paul, dir, C('v1', 'V1', ['v1@lucioles.fr'], 'Directeur-technique'), C('v2', 'V2', ['v2@lucioles.fr'], 'Directeur adjoint technique'),
  C('v3', 'V3', ['v3@lucioles.fr'], 'Assistante à la direction')], ['v1@lucioles.fr', 'V2@lucioles.fr', 'v3@lucioles.fr']);
ok(rows.map(r => r.personne).join() === 'V1,V2,V3', 'les trois variantes destinataires : exportées');
r = contactRepli([paul, C('da', 'Dir art', ['da@lucioles.fr'], 'Directeur artistique')]);
ok(r.priorite === 3 && r.contact.id === 'da', 'directeur artistique : reste « Direction »');
// destinataire ou en copie : exporté quelle que soit sa fonction
rows = lignesSuivi(base, [paul, dir, lea, C('dt', 'Luc', ['luc@lucioles.fr'], 'Directeur technique'), C('ad', 'Ines', ['ines@lucioles.fr'], 'Assistante de direction')], ['luc@lucioles.fr', 'ines@lucioles.fr']);
ok(rows.map(r => r.personne).join() === 'Luc,Ines', 'directeur technique et assistante de direction destinataires : exportés');
// ni étoilé, ni programmation, ni direction : première adresse de la fiche
r = contactRepli([C('vide', 'Sans mail', []), paul, C('autre', 'Autre', ['autre@lucioles.fr'])]);
ok(r.priorite === 4 && r.contact.id === 'paul' && r.contact.mail === 'paul@lucioles.fr', 'première adresse de la fiche');
// aucune adresse : une ligne, champs de contact vides, structure toujours renseignée
rows = lignesSuivi(base, [C('vide', 'Sans mail', [], 'Programmateur', true)], []);
ok(rows.length === 1 && rows[0].personne === '' && rows[0].mail === '' && rows[0].telephone === '' && rows[0].structure === 'Salle des Lucioles', 'aucune adresse : une ligne vide');
rows = lignesSuivi({...base, structure: 'Festival Vent d’Ouest'}, [], []);
ok(rows.length === 1 && rows[0].structure === 'Festival Vent d’Ouest', 'structure sans contact : une ligne');

// filtres : artistes, statuts, période du dernier échange (bornes comprises) ; deux suivis distincts restent distincts
const suivis = [
  {id: 's1', artistes: ['lune'], status: 'Interest', d: '2026-10-01'},
  {id: 's2', artistes: ['lune'], status: 'Interest', d: '2026-11-15'},   // même structure que s1 : reste distinct
  {id: 's3', artistes: ['soleil'], status: 'Interest', d: '2026-10-10'},
  {id: 's4', artistes: ['lune', 'soleil'], status: 'Mailed', d: '2026-10-20'},
  {id: 's5', artistes: ['lune'], status: 'Closed', d: '2026-10-05'},
  {id: 's6', artistes: ['lune'], status: 'Interest', d: null},
];
const last = p => p.d;
const ids = f => suivisRetenus(suivis, f, last).map(p => p.id).join();
ok(ids({artistes: ['lune'], statuts: ['Interest'], du: '', au: ''}) === 's1,s2,s6', 'artiste et statut');
ok(ids({artistes: ['lune'], statuts: ['Interest', 'Mailed'], du: '2026-10-01', au: '2026-10-20'}) === 's1,s4', 'période, bornes comprises ; sans échange exclu');
ok(ids({artistes: ['lune', 'soleil'], statuts: ['Interest', 'Mailed', 'Closed'], du: '', au: ''}) === 's1,s2,s3,s4,s5,s6', 'plusieurs artistes : chaque suivi une fois');
ok(ids({artistes: ['soleil'], statuts: ['Closed'], du: '', au: ''}) === '', 'aucun suivi');

console.log(`export-suivis : ${n} contrôles conformes`);

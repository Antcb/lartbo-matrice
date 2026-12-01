// v1.80 — Partie I priorité 01 : règles de l'export prospection (js/export-prospection.js), données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../js/export-prospection.js', import.meta.url), 'utf8');
const { COLONNES_PROSPECTION, fonctionsDans, fonctionsExistantes, lignesProspection } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const u = readFileSync(new URL('../../js/utils.js', import.meta.url), 'utf8');
const pick = re => { const m = re.exec(u); assert.ok(m); return m[0].replace(/^export /, ''); };
const outils = new Function(`${pick(/const APOS = .*;/)}\n${pick(/const plain = .*;/)}\n${pick(/export const norm = .*;/)}\nreturn {norm};`)();
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

eq(COLONNES_PROSPECTION.map(c => c[1]), ['Nom de la structure', 'Type', 'Ville', 'Code postal', 'Département', 'Pays', 'Prénom', 'Nom', 'Fonction', 'E-mail', 'Téléphone', 'Lien MATRICE'], 'colonnes dans l’ordre demandé');
eq(COLONNES_PROSPECTION.filter(c => c[3] === 'code').map(c => c[0]), ['cp', 'telephone'], 'code postal et téléphone écrits comme du texte');

const S = (id, name, o = {}) => ({id, name, city: 'Ville', postal_code: '01000', department_code: '01', country: 'France', tags: ['Salle'], ...o});
const C = (id, first_name, last_name, o = {}) => ({id, first_name, last_name, display_name: `${first_name} ${last_name}`, roles: [], ...o});
const base = {
  contacts: [
    C('c1', 'Léa', 'Prog', {email: 'lea@lucioles.example', phone: '06 00 00 00 01', roles: ['Programmation', '★']}),
    C('c2', 'Marc', 'Direc', {email: 'marc@lucioles.example', roles: ['Direction']}),
    C('c3', 'Nina', 'Double', {email: 'nina@lucioles.example', roles: ['Programmation', 'Direction']}),   // deux postes cochés
    C('c4', 'Paul', 'Accueil', {email: 'paul@vent.example', phone: '02 98 00 00 04', roles: ['Accueil']}),
    C('c5', 'Ana', 'Partage', {email: 'partage@commun.example', roles: ['Programmation']}),
    C('c6', 'Tom', 'Sansmail', {phone: '05 55 00 00 06', roles: ['Régie']}),
    C('c7', 'Ève', 'Ici', {email: 'eve@vent.example', roles: ['Communication']}),
    C('c8', 'Désa', 'Bonnée', {email: 'desabonnee@brevo.example', roles: ['Programmation'], brevo_error: null}),
  ],
  contact_structures: [
    {contact_id: 'c1', structure_id: 's1'}, {contact_id: 'c2', structure_id: 's1'}, {contact_id: 'c3', structure_id: 's1'},
    {contact_id: 'c4', structure_id: 's2'},
    {contact_id: 'c5', structure_id: 's3'}, {contact_id: 'c5', structure_id: 's4'},   // même adresse, deux structures
    {contact_id: 'c6', structure_id: 's5'},
    {contact_id: 'c7', structure_id: 's6', role: 'Programmation'},   // fonction propre à cette structure (« ici »)
    {contact_id: 'c8', structure_id: 's8'},
  ],
};
const structs = [S('s1', 'Salle des Lucioles'), S('s2', 'Festival Vent d’Ouest', {postal_code: '29200', generic_email: 'contact@vent.example', generic_phone: '02 98 00 00 00', tags: ['Festival']}),
  S('s3', 'Bar du Port'), S('s4', 'Café du Port'), S('s5', 'Salle Sans Mail', {generic_phone: '05 55 00 00 00'}), S('s6', 'Péniche Ici'),
  S('s7', 'Structure Vide', {generic_email: 'contact@vide.example'}), S('s8', 'Salle Désabonnée'), S('s9', 'Rien du tout', {postal_code: '01500', country: null})];
const opts = {fonctions: ['programmation', 'Direction'], lien: id => `https://matrice.example/index.html#structure=${id}`};
const L = lignesProspection(structs, base, opts, outils);
const r = s => L.filter(x => x.structure === s).map(x => [x.prenom, x.nom, x.fonction, x.email, x.telephone]);

eq(r('Salle des Lucioles'), [['Léa', 'Prog', 'Programmation', 'lea@lucioles.example', '06 00 00 00 01'], ['Marc', 'Direc', 'Direction', 'marc@lucioles.example', ''], ['Nina', 'Double', 'Programmation, Direction', 'nina@lucioles.example', '']],
  'plusieurs postes cochés, plusieurs contacts ; un contact qui correspond à deux postes n’apparaît qu’une fois ; jamais le numéro d’un autre');
eq(r('Festival Vent d’Ouest'), [['Paul', 'Accueil', 'Accueil', 'paul@vent.example', '02 98 00 00 04']], 'aucun poste coché : première adresse des contacts de la fiche');
eq([...r('Bar du Port'), ...r('Café du Port')], [['Ana', 'Partage', 'Programmation', 'partage@commun.example', ''], ['Ana', 'Partage', 'Programmation', 'partage@commun.example', '']], 'adresse partagée entre deux structures : les deux restent');
eq(r('Salle Sans Mail'), [['Tom', 'Sansmail', 'Régie', '', '05 55 00 00 06']], 'aucun e-mail : la structure reste, e-mail vide, téléphone du contact');
eq(r('Péniche Ici'), [['Ève', 'Ici', 'Programmation', 'eve@vent.example', '']], 'fonction propre au rattachement prioritaire sur celles du contact');
eq(r('Structure Vide'), [['', '', '', 'contact@vide.example', '']], 'aucun contact : e-mail générique');
eq(r('Salle Désabonnée'), [['Désa', 'Bonnée', 'Programmation', 'desabonnee@brevo.example', '']], 'adresse désabonnée dans Brevo : gardée (aucune exclusion)');
eq(r('Rien du tout'), [['', '', '', '', '']], 'structure sans aucun e-mail ni téléphone : gardée');
const vent = lignesProspection([structs[1]], {contacts: [], contact_structures: []}, opts, outils)[0];
eq([vent.email, vent.telephone], ['contact@vent.example', '02 98 00 00 00'], 'sans contact : e-mail et téléphone génériques');
const sansContactTel = lignesProspection([structs[4]], {contacts: [], contact_structures: []}, opts, outils)[0];
eq(sansContactTel.telephone, '05 55 00 00 00', 'téléphone générique à défaut de numéro de contact');
const l1 = L[0];
eq([l1.type, l1.ville, l1.cp, l1.departement, l1.pays, l1.lien], ['Salle', 'Ville', '01000', '01', 'France', 'https://matrice.example/index.html#structure=s1'], 'colonnes de la structure, code postal exact (zéro initial), lien direct');
eq(L.find(x => x.structure === 'Rien du tout').pays, '', 'pays absent : vide (rien inventé)');
eq(L.length, 11, 'ordre et nombre de lignes');
eq(fonctionsExistantes(base, outils.norm), ['Accueil', 'Communication', 'Direction', 'Programmation', 'Régie'], 'fonctions existantes (sans ★, sans doublon)');
eq(fonctionsDans(base.contacts[6], {role: 'Programmation ; Billetterie'}), ['Programmation', 'Billetterie'], 'fonction propre : plusieurs postes séparés');
eq(lignesProspection([structs[0]], base, {fonctions: []}, outils).length, 1, 'aucun poste coché : une ligne par structure (repli)');
console.log(`Export prospection (règles) : ${n}/${n} cas vérifiés.`);

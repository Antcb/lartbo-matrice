// v1.81 — Partie I priorité 01 : règles de l'import Excel (js/import-regles.js), données FICTIVES (Salle des Lucioles, festival
// Vent d'Ouest…), sans réseau ni base : les écritures sont appliquées sur une copie en mémoire pour vérifier le réimport.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../js/import-regles.js', import.meta.url), 'utf8');
const R = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
// mêmes outils que l'application : extraits tels quels de js/utils.js (aucune recopie)
const u = readFileSync(new URL('../../js/utils.js', import.meta.url), 'utf8');
const pick = re => { const m = re.exec(u); assert.ok(m, 'utils.js : ' + re); return m[0].replace(/^export /, ''); };
const outils = new Function(`${pick(/export const MAIL_RE = .*;/)}\n${pick(/const mailText = .*;/)}\n${pick(/export const mailOk = .*;/)}\n${pick(/const APOS = .*;/)}\n${pick(/const plain = .*;/)}\n${pick(/export const norm = .*;/)}\nreturn {mailOk, norm};`)();
// listes fermées identiques à js/constants.js
const k = readFileSync(new URL('../../js/constants.js', import.meta.url), 'utf8');
assert.deepEqual(R.EVENT_KINDS, eval(/export const EVENT_KINDS = (\[.*?\]);/.exec(k)[1]));
assert.deepEqual(R.PRICING, eval(/export const PRICING = (\[.*?\]);/.exec(k)[1]));
assert.deepEqual(R.LIEU_CONFIGS, eval(/export const LIEU_CONFIGS = (\[.*?\]);/.exec(k)[1]));   // chantier v2, §40

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const TYPES = ['Festival', 'Salle', 'Scène de Musiques Actuelles', 'Association'];

// ── base fictive ──
const base0 = () => ({
  structures: [
    {id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'La Grange Fictive', postal_code: '23190', city: 'Champagnat', country: 'France', tags: ['Salle'], generic_email: 'contact@grange.example'},
    {id: 'aaaaaaaa-0000-4000-8000-000000000002', name: 'Le Hangar Fictif', postal_code: '44000', city: 'Nantes', country: 'France', tags: []},
    {id: 'aaaaaaaa-0000-4000-8000-000000000003', name: 'Le Hangar Fictif', postal_code: '35000', city: 'Rennes', country: 'France', tags: []},
    {id: 'aaaaaaaa-0000-4000-8000-000000000004', name: 'Salle Sans CP', postal_code: null, city: 'Ailleurs', country: 'France', tags: []},
  ],
  contacts: [
    {id: 'cccccccc-0000-4000-8000-000000000001', first_name: 'Inès', last_name: 'Fictive', display_name: 'Inès Fictive', email: 'ines@grange.example', phone: '05 55 00 00 01', roles: ['Programmation']},
    {id: 'cccccccc-0000-4000-8000-000000000002', first_name: 'Paul', last_name: 'Double', display_name: 'Paul Double', email: 'equipe@partage.example', roles: []},
    {id: 'cccccccc-0000-4000-8000-000000000003', first_name: 'Paula', last_name: 'Double', display_name: 'Paula Double', email: 'equipe@partage.example', roles: []},
    {id: 'cccccccc-0000-4000-8000-000000000004', first_name: 'Jean', last_name: 'Homonyme', display_name: 'Jean Homonyme', email: 'jean.h@ailleurs.example', roles: []},
  ],
  contact_structures: [{contact_id: 'cccccccc-0000-4000-8000-000000000001', structure_id: 'aaaaaaaa-0000-4000-8000-000000000001', role: null}],
  structure_events: [{id: 'eeeeeeee-0000-4000-8000-000000000001', structure_id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'La Grange Fictive', kind: 'Salle', capacity: 300}],
});
let seq = 0;
/** applique les opérations du plan sur la copie en mémoire (comme js/import.js : créations d'abord, clés résolues) */
function appliquer(base, plan){
  const cles = new Map(), id = c => c.id || cles.get(c.cle);
  for (const o of plan.ops){
    if (o.table === 'structures' && o.op === 'insert'){ const r = {id: `nouv-s-${++seq}`, tags: [], ...o.valeurs}; base.structures.push(r); cles.set(o.cle, r.id); }
    if (o.table === 'contacts' && o.op === 'insert'){ const r = {id: `nouv-c-${++seq}`, roles: [], ...o.valeurs}; base.contacts.push(r); cles.set(o.cle, r.id); }
    if (o.op === 'update' && o.id) Object.assign(base[o.table].find(x => x.id === o.id), o.patch);
    if (o.table === 'contact_structures' && o.op === 'insert') base.contact_structures.push({contact_id: id(o.contact), structure_id: id(o.structure), role: o.valeurs.role || null});
    if (o.table === 'contact_structures' && o.op === 'update') Object.assign(base.contact_structures.find(l => l.contact_id === id(o.contact) && l.structure_id === id(o.structure)), o.patch);
    if (o.table === 'structure_events' && o.op === 'insert') base.structure_events.push({id: `nouv-e-${++seq}`, structure_id: id(o.structure), ...o.valeurs});
  }
}
const plan = (f, base, opts = {}) => R.planImport(f, base, {mode: 'completer', typesConnus: TYPES, ...opts}, outils);
const L = (ligne, o) => ({ligne, ...o});
const statuts = p => p.lignes.map(r => `${r.onglet}:${r.ligne}:${r.statut}`);
const ligne = (p, onglet, l) => p.lignes.find(r => r.onglet === onglet && r.ligne === l);

// ══ 1. Import mixte avec lieux ; contact lié à deux structures avec deux fonctions ══
const F1 = {
  structures: [
    L(2, {ref: 'S1', name: 'Salle des Lucioles', tags: 'Salle ; Scène de Musiques Actuelles', address: '3 rue des Lucioles', postal_code: '1000', city: 'Bourg-en-Bresse', department: '01', website: 'lucioles.example', generic_email: 'Contact@Lucioles.example', generic_phone: '04 74 00 00 00'}),
    L(3, {ref: 'S2', name: 'Festival Vent d’Ouest', tags: 'Festival', postal_code: '29200', city: 'Brest', country: 'France'}),
  ],
  contacts: [
    L(2, {first_name: 'Léa', last_name: 'Programme', email: 'Lea.Programme@Lucioles.example', phone: '06 00 00 00 01', role: 'Programmation', star: 'Oui', sref: 'S1'}),
    L(3, {first_name: 'Léa', last_name: 'Programme', email: 'lea.programme@lucioles.example', role: 'Direction artistique', sref: 'S2'}),
    L(4, {first_name: 'Tom', last_name: 'Régie', role: 'Régie générale', sref: 'S2'}),   // sans e-mail : nom + rattachement
    L(5, {first_name: 'Inès', last_name: 'Fictive', email: 'ines@grange.example', sref: 'La Grange Fictive', role: 'Direction'}),   // structure déjà dans MATRICE, par son nom
    L(6, {first_name: 'Solo', last_name: 'Sansstructure', email: 'solo@exemple.example'}),   // contact seul, sans structure
  ],
  lieux: [
    L(2, {sref: 'S1', kind: 'salle', name: 'Salle des Lucioles', capacity: '450', pricing: 'payant', price_avg: '15,50', city: 'Bourg-en-Bresse'}),
    L(3, {sref: 'S2', kind: 'Festival', name: 'Vent d’Ouest', date_start: new Date(Date.UTC(2027, 6, 9)), date_end: '11/07/2027', period: '2e week-end de juillet'}),
    L(4, {sref: 'aaaaaaaa-0000-4000-8000-000000000001', kind: 'Festival', name: 'Festival de la Grange', date_start: '2027-08-20'}),
  ],
};
const b1 = base0();
const p1 = plan(F1, b1);
eq(statuts(p1), ['Structures:2:creation', 'Structures:3:creation', 'Contacts:2:creation', 'Contacts:3:creation', 'Contacts:4:creation',
  'Contacts:5:complement', 'Contacts:6:creation', 'Salles / Festivals:2:creation', 'Salles / Festivals:3:creation', 'Salles / Festivals:4:creation'], 'import mixte : statuts');
const sIns = p1.ops.filter(o => o.table === 'structures' && o.op === 'insert');
eq(sIns[0].valeurs.postal_code, '01000', 'code postal : zéro initial rétabli (4 chiffres, France)');
eq(sIns[0].valeurs.generic_email, 'contact@lucioles.example', 'e-mail générique normalisé');
eq(sIns[0].valeurs.tags, ['Salle', 'Scène de Musiques Actuelles'], 'types séparés par « ; »');
eq(sIns[0].valeurs.department_code, '01', 'département : numéro');
eq(sIns[1].valeurs.country, 'France', 'pays vide = France');
const cIns = p1.ops.filter(o => o.table === 'contacts' && o.op === 'insert');
eq(cIns.length, 3, 'Léa (2 lignes) = UNE seule fiche ; Tom ; Solo');
eq(cIns[0].valeurs, {first_name: 'Léa', last_name: 'Programme', display_name: 'Léa Programme', email: 'lea.programme@lucioles.example', phone: '06 00 00 00 01', roles: ['★']}, 'fiche de Léa (étoile, e-mail normalisé)');
const lIns = p1.ops.filter(o => o.table === 'contact_structures' && o.op === 'insert');
eq(lIns.filter(o => o.contact.cle === cIns[0].cle).map(o => [o.structure.cle, o.valeurs.role]), [['S1', 'Programmation'], ['S2', 'Direction artistique']], 'Léa : deux rattachements, une fonction propre à chacun');
ok(lIns.some(o => o.contact.id === 'cccccccc-0000-4000-8000-000000000001' && o.structure.id === 'aaaaaaaa-0000-4000-8000-000000000001') === false, 'Inès : rattachement déjà présent, pas recréé');
eq(p1.ops.filter(o => o.table === 'contact_structures' && o.op === 'update'), [{table: 'contact_structures', op: 'update', contact: {id: 'cccccccc-0000-4000-8000-000000000001'}, structure: {id: 'aaaaaaaa-0000-4000-8000-000000000001'}, patch: {role: 'Direction'}, src: [['Contacts', 5]]}], 'Inès : fonction propre ajoutée au rattachement existant (vide)');
ok(!p1.ops.some(o => o.table === 'contact_structures' && o.contact.cle === cIns[2].cle), 'Solo : contact sans structure, aucun rattachement');
const eIns = p1.ops.filter(o => o.table === 'structure_events' && o.op === 'insert');
eq(eIns.map(o => [o.structure.cle || o.structure.id, o.valeurs.kind, o.valeurs.capacity ?? null, o.valeurs.pricing ?? null, o.valeurs.price_avg ?? null, o.valeurs.date_start ?? null, o.valeurs.date_end ?? null]),
  [['S1', 'Salle', 450, 'Payant', 15.5, null, null], ['S2', 'Festival', null, null, null, '2027-07-09', '2027-07-11'], ['aaaaaaaa-0000-4000-8000-000000000001', 'Festival', null, null, null, '2027-08-20', null]],
  'lieux : type et tarif reconnus sans accents ni majuscules, nombres « 15,50 », dates du tableur ou jj/mm/aaaa, structure du fichier ou de MATRICE');

// ══ 2. Réimport du même fichier : aucune fiche, aucun rattachement, aucun lieu recréé ══
appliquer(b1, p1);
const nb = b => [b.structures.length, b.contacts.length, b.contact_structures.length, b.structure_events.length];
const avant = nb(b1);
const p2 = plan(F1, b1);
eq(p2.ops, [], 'réimport : aucune écriture');
ok(p2.lignes.every(r => r.statut === 'doublon'), 'réimport : toutes les lignes « doublon » (' + statuts(p2).filter(s => !s.endsWith('doublon')).join(', ') + ')');
appliquer(b1, p2); eq(nb(b1), avant, 'réimport : mêmes nombres de fiches, rattachements et lieux');
// un 3e passage en mode « mettre à jour » : toujours rien
eq(plan(F1, b1, {mode: 'mettre_a_jour'}).ops, [], 'réimport en mode mise à jour : rien à écrire');

// ══ 2 bis. (01/12/2026) Relance après une INTERRUPTION à n'importe quel moment (onglet fermé, réseau coupé) : le même fichier
// réimporté termine le travail sans aucun doublon — même résultat qu'un import d'une traite ══
{
  const ORDRE = ['structures', 'contacts', 'contact_structures', 'structure_events'];   // ordre d'écriture de js/import.js
  const ref = base0(); appliquer(ref, plan(F1, ref));
  const cleS = s => `${outils.norm(s.name)}|${s.postal_code || ''}`, cleC = c => (c.email || '').toLowerCase() || `${outils.norm(c.display_name)}`;
  // contenu comparable d'une base (sans les identifiants techniques) : fiches, rattachements et lieux par leurs clés lisibles
  const contenu = b => { const sN = new Map(b.structures.map(x => [x.id, cleS(x)])), cN = new Map(b.contacts.map(x => [x.id, cleC(x)]));
    return [b.structures.map(cleS).sort(), b.contacts.map(cleC).sort(), b.contact_structures.map(l => `${cN.get(l.contact_id)}|${sN.get(l.structure_id)}|${l.role || ''}`).sort(),
      b.structure_events.map(e => `${sN.get(e.structure_id)}|${e.kind}|${e.date_start || ''}`).sort()]; };
  const attenduContenu = contenu(ref);
  const ops = (pl => ORDRE.flatMap(t => pl.ops.filter(o => o.table === t)))(plan(F1, base0()));
  for (let k = 0; k < ops.length; k++){
    const b = base0(); const p = plan(F1, b);
    appliquer(b, {ops: ORDRE.flatMap(t => p.ops.filter(o => o.table === t)).slice(0, k)});   // interrompu après k écritures
    const relance = plan(F1, b); appliquer(b, relance);                                       // relance : même fichier
    const [st, ct, li, ev] = contenu(b);
    // jamais de doublon : fiches, contacts et lieux identiques à un import d'une traite ; rattachements : ceux d'un import d'une traite
    eq([st, ct, ev], [attenduContenu[0], attenduContenu[1], attenduContenu[3]], `interruption après ${k} écriture(s) sur ${ops.length}, puis relance : mêmes fiches et lieux, aucun en double`);
    eq(li.filter(x => !attenduContenu[2].includes(x)), [], `interruption après ${k} écriture(s), puis relance : aucun rattachement en trop`);
    // seul cas non terminé automatiquement : un contact SANS e-mail créé juste avant l'interruption, pas encore rattaché → à la relance,
    // « À vérifier » (homonymie : on ne devine pas que c'est la même personne), jamais une 2e fiche
    const manquants = attenduContenu[2].filter(x => !li.includes(x));
    const aVerifier = relance.lignes.filter(r => r.onglet === 'Contacts' && r.statut === 'a_verifier');
    eq(manquants.every(x => aVerifier.some(r => x.startsWith(outils.norm(r.nom) + '|'))), true, `interruption après ${k} écriture(s) : chaque rattachement manquant correspond à une ligne « À vérifier » motivée`);
    if (!manquants.length) eq(plan(F1, b).ops, [], `interruption après ${k} écriture(s), relance terminée : un 3e passage n’écrit plus rien`);
  }
}

// ══ 3. Conflit et mode mise à jour ; une cellule vide n'efface rien ══
const F3 = {structures: [L(2, {id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'La Grange Fictive', city: 'Champagnat-le-Jeune', website: 'grange.example', generic_phone: ''})],
  contacts: [L(2, {id: 'https://matrice.example/#contact=cccccccc-0000-4000-8000-000000000001', first_name: 'Inès', last_name: 'Fictive', email: 'ines.nouvelle@grange.example', phone: '', sref: 'La Grange Fictive', role: 'Programmation'})]};
const b3 = base0();
const p3 = plan(F3, b3);
eq(ligne(p3, 'Structures', 2).statut, 'conflit', 'compléter : ville différente = conflit');
eq(ligne(p3, 'Structures', 2).details.map(d => [d.champ, d.avant, d.apres, d.sort]), [['Ville', 'Champagnat', 'Champagnat-le-Jeune', 'gardé (conflit)'], ['Site web', '', 'grange.example', 'ajouté']], 'compléter : conflit montré, champ vide complété');
eq(p3.ops.find(o => o.table === 'structures').patch, {website: 'grange.example'}, 'compléter : seule la case vide est écrite');
eq(ligne(p3, 'Contacts', 2).statut, 'conflit', 'compléter : e-mail différent (contact retrouvé par son identifiant, même dans un lien) = conflit');
ok(!p3.ops.some(o => o.table === 'contacts'), 'compléter : e-mail gardé, téléphone vide n’efface rien');
const p3m = plan(F3, b3, {mode: 'mettre_a_jour'});
eq(ligne(p3m, 'Structures', 2).statut, 'mise_a_jour', 'mise à jour : statut');
eq(ligne(p3m, 'Structures', 2).details[0], {champ: 'Ville', avant: 'Champagnat', apres: 'Champagnat-le-Jeune', sort: 'mis à jour'}, 'mise à jour : avant / après');
eq(p3m.ops.find(o => o.table === 'structures').patch, {city: 'Champagnat-le-Jeune', website: 'grange.example'}, 'mise à jour : ville remplacée, cellule vide n’efface pas le téléphone générique');
eq(p3m.ops.find(o => o.table === 'contacts').patch, {email: 'ines.nouvelle@grange.example'}, 'mise à jour : e-mail remplacé (la synchronisation Brevo garde le désabonnement, voir brevo-regles)');
ok(!('phone' in p3m.ops.find(o => o.table === 'contacts').patch), 'mise à jour : téléphone vide n’efface rien');

// ══ 4. Import partiel avec rejets motivés et lignes à vérifier ══
const F4 = {
  structures: [
    L(2, {ref: 'A', name: '', city: 'Nulle part'}),
    L(3, {ref: 'B', name: 'Structure Correcte', postal_code: '75001'}),
    L(4, {ref: 'C', name: 'Le Hangar Fictif'}),                                  // homonymie : deux « Le Hangar Fictif », pas de CP
    L(5, {ref: 'D', name: 'Mauvais Mail', generic_email: 'pas-une-adresse'}),
    L(6, {ref: 'E', name: 'Type Nouveau', tags: 'Péniche'}),
    L(7, {ref: 'F', name: 'Salle Sans CP', postal_code: '87000'}),                // homonyme sans CP dans MATRICE
    L(8, {ref: 'G', id: 'aaaaaaaa-0000-4000-8000-0000000000ff', name: 'Inconnue'}),
    L(9, {ref: 'B', name: 'Autre ligne B'}),
  ],
  contacts: [
    L(2, {first_name: 'Ana', last_name: 'Valide', email: 'ana@valide.example', sref: 'S-INCONNUE'}),
    L(3, {first_name: 'Bad', last_name: 'Mail', email: 'bad@', sref: 'Le Hangar Fictif'}),
    L(4, {first_name: '', last_name: '', email: 'sansnom@example.example'}),
    L(5, {first_name: 'Généric', last_name: 'Adresse', email: 'contact@grange.example', sref: 'La Grange Fictive'}),
    L(6, {first_name: 'Paul', last_name: 'Double', email: 'equipe@partage.example'}),
    L(7, {first_name: 'Jean', last_name: 'Homonyme', email: 'jean.h@nouvelle.example'}),
    L(8, {first_name: 'Ana', last_name: 'Valide', email: 'ana@valide.example', sref: 'Le Hangar Fictif', scp: '44000', role: 'Programmation'}),
    L(9, {first_name: 'Sans', last_name: 'Rien'}),
    L(10, {first_name: 'Hugo', last_name: 'Partagé', email: 'meme@adresse.example'}),
    L(11, {first_name: 'Hugues', last_name: 'Autre', email: 'meme@adresse.example'}),
  ],
  lieux: [
    L(2, {sref: 'La Grange Fictive', kind: 'Péniche', name: 'Le Bateau'}),
    L(3, {sref: 'La Grange Fictive', kind: 'Salle', name: 'Date Fausse', date_start: '31/02/2027'}),
    L(4, {sref: 'La Grange Fictive', name: 'Sans Jauge', capacity: 'beaucoup'}),
    L(5, {sref: 'La Grange Fictive', name: 'Fin Avant', date_start: '10/07/2027', date_end: '01/07/2027'}),
    L(6, {sref: 'D', name: 'Lieu de D'}),
    L(7, {name: 'Lieu Orphelin'}),
    L(8, {sref: 'Le Hangar Fictif', name: 'Lieu Ambigu'}),
    L(9, {sref: 'La Grange Fictive', name: 'Nouveau Lieu Valide', kind: 'Salle'}),
  ],
};
const p4 = plan(F4, base0());
const motif = (o, l) => `${ligne(p4, o, l).statut} · ${ligne(p4, o, l).motif}`;
eq(motif('Structures', 2), 'rejet · Nom manquant', 'nom manquant');
ok(/^a_verifier · Référence « B » utilisée sur plusieurs lignes/.test(motif('Structures', 3)) && ligne(p4, 'Structures', 9).statut === 'a_verifier', 'référence en double dans le fichier');
ok(/^a_verifier · Correspondances multiples|^a_verifier · Homonymie/.test(motif('Structures', 4)), 'deux structures du même nom : à vérifier (' + motif('Structures', 4) + ')');
ok(/^rejet · E-mail générique invalide/.test(motif('Structures', 5)), 'e-mail générique invalide');
eq(motif('Structures', 6), 'a_verifier · Type nouveau à valider : « Péniche »', 'type nouveau non validé');
ok(/^a_verifier · Homonymie : « Salle Sans CP » existe dans MATRICE sans code postal/.test(motif('Structures', 7)), 'homonyme sans code postal');
ok(/^a_verifier · Identifiant MATRICE introuvable/.test(motif('Structures', 8)), 'identifiant introuvable');
ok(/^a_verifier · Structure introuvable : « S-INCONNUE »/.test(motif('Contacts', 2)), 'référence de structure introuvable');
eq(ligne(p4, 'Contacts', 8).statut, 'creation', 'Ana : sa 2e ligne (structure retrouvée par nom + code postal) est créée malgré la 1re à vérifier');
ok(/^rejet · E-mail invalide/.test(motif('Contacts', 3)), 'e-mail invalide');
eq(motif('Contacts', 4), 'rejet · Prénom ou nom manquant', 'nom manquant');
ok(/^a_verifier · Adresse générique de la structure « La Grange Fictive »/.test(motif('Contacts', 5)), 'adresse générique d’une structure');
ok(/^a_verifier · Adresse partagée par 2 contacts/.test(motif('Contacts', 6)), 'adresse partagée dans MATRICE');
ok(/^a_verifier · Homonymie : « Jean Homonyme » existe déjà/.test(motif('Contacts', 7)), 'homonymie (même nom, autre adresse)');
ok(/^rejet · Contact sans e-mail ni identifiant/.test(motif('Contacts', 9)), 'sans e-mail ni structure');
ok(/^a_verifier · Adresse partagée : « meme@adresse.example » est donnée pour des noms différents/.test(motif('Contacts', 10)) && ligne(p4, 'Contacts', 11).statut === 'a_verifier', 'même adresse pour deux noms du fichier');
ok(/^rejet · Type inconnu/.test(motif('Salles / Festivals', 2)), 'type de lieu hors liste');
ok(/^rejet · Début illisible/.test(motif('Salles / Festivals', 3)), 'date impossible (31/02)');
ok(/^rejet · Jauge illisible/.test(motif('Salles / Festivals', 4)), 'jauge non numérique');
eq(motif('Salles / Festivals', 5), 'rejet · Fin avant le début', 'fin avant début');
ok(/^a_verifier · Structure de la ligne 5 non importée/.test(motif('Salles / Festivals', 6)), 'lieu d’une structure rejetée');
ok(/^rejet · Structure manquante/.test(motif('Salles / Festivals', 7)), 'lieu sans structure');
ok(/^a_verifier · Structure ambiguë : 2 structures « Le Hangar Fictif »/.test(motif('Salles / Festivals', 8)), 'structure ambiguë');
eq(ligne(p4, 'Salles / Festivals', 9).statut, 'creation', 'ligne valide importée malgré les autres');
eq(R.lignesRejetees(p4).length, p4.lignes.filter(r => ['rejet', 'a_verifier'].includes(r.statut)).length, 'lignes rejetées = rejet + à vérifier');
ok(!p4.ops.some(o => o.valeurs?.name === 'Le Bateau' || o.valeurs?.name === 'Type Nouveau'), 'aucune écriture pour une ligne rejetée ou à vérifier');
// type nouveau validé explicitement : accepté tel quel
eq(R.typesNouveaux(F4, TYPES, outils.norm), ['Péniche'], 'types nouveaux listés pour validation');
const p4b = plan(F4, base0(), {typesAcceptes: ['péniche']});
eq(ligne(p4b, 'Structures', 6).statut, 'creation', 'type nouveau validé : la ligne est importée');
eq(p4b.ops.find(o => o.valeurs?.name === 'Type Nouveau').valeurs.tags, ['Péniche'], 'type écrit tel qu’il est dans le fichier');

// ══ 5. Contact sans e-mail : nom + rattachement ; retrouvé au réimport ; homonyme sur deux structures du fichier ══
const F5 = {contacts: [L(2, {first_name: 'Zoé', last_name: 'Sansmail', sref: 'La Grange Fictive', role: 'Billetterie'})]};
const b5 = base0(); const p5 = plan(F5, b5);
eq(ligne(p5, 'Contacts', 2).statut, 'creation', 'sans e-mail : créé avec un nom et une structure');
appliquer(b5, p5);
eq(plan(F5, b5).ops, [], 'sans e-mail : retrouvé au réimport par son nom et son rattachement');
const F5b = {contacts: [L(2, {first_name: 'Zoé', last_name: 'Sansmail', sref: 'Le Hangar Fictif', scp: '44000'})]};
ok(/^a_verifier · Homonymie/.test(`${ligne(plan(F5b, b5), 'Contacts', 2).statut} · ${ligne(plan(F5b, b5), 'Contacts', 2).motif}`), 'sans e-mail, même nom ailleurs : à vérifier (jamais deux fiches)');
const F5c = {contacts: [L(2, {first_name: 'Max', last_name: 'Deuxlieux', sref: 'La Grange Fictive'}), L(3, {first_name: 'Max', last_name: 'Deuxlieux', sref: 'Le Hangar Fictif', scp: '35000'})]};
ok(plan(F5c, base0()).lignes.every(r => r.statut === 'a_verifier'), 'sans e-mail, même nom sur deux structures du fichier : à vérifier');

// ══ 5 bis. Relecture du 01/12 (B1, B2) et points facultatifs ══
// B1 : même personne avec e-mail sur une ligne, sans e-mail sur une autre → jamais deux fiches
const B1 = {structures: [L(2, {ref: 'S1', name: 'Salle Un', postal_code: '01000'}), L(3, {ref: 'S2', name: 'Salle Deux', postal_code: '02000'})],
  contacts: [L(2, {first_name: 'Léa', last_name: 'Martin', email: 'lea@x.example', sref: 'S1'}), L(3, {first_name: 'Léa', last_name: 'Martin', sref: 'S2'})]};
const pB1 = plan(B1, base0());
eq(pB1.ops.filter(o => o.table === 'contacts' && o.op === 'insert').length, 1, 'B1 : une seule fiche créée');
ok(/^a_verifier · Même nom que la ligne 2 du fichier \(avec e-mail\)/.test(`${ligne(pB1, 'Contacts', 3).statut} · ${ligne(pB1, 'Contacts', 3).motif}`), 'B1 : la ligne sans e-mail passe « À vérifier » avec le motif');
// B2 : même identifiant de structure sur deux lignes → la 2e « À vérifier », une seule écriture
const B2 = {structures: [L(2, {id: 'aaaaaaaa-0000-4000-8000-000000000002', name: 'Le Hangar Fictif', address: '1 rue A'}), L(3, {id: 'aaaaaaaa-0000-4000-8000-000000000002', name: 'Le Hangar Fictif', address: '2 rue B'})]};
const pB2 = plan(B2, base0());
eq(pB2.ops.filter(o => o.table === 'structures').length, 1, 'B2 : une seule écriture pour la fiche');
ok(/^a_verifier · Même identifiant MATRICE que la ligne 2/.test(`${ligne(pB2, 'Structures', 3).statut} · ${ligne(pB2, 'Structures', 3).motif}`), 'B2 : 2e ligne « À vérifier »');
// structure du fichier désignée par son nom (sans la référence)
const N1 = {structures: [L(2, {ref: 'G', name: 'Salle Gamma', postal_code: '03000'})], contacts: [L(2, {first_name: 'Gil', last_name: 'Gamma', email: 'gil@gamma.example', sref: 'Salle Gamma'})],
  lieux: [L(2, {sref: 'salle gamma', scp: '3000', name: 'Petite salle'})]};
const pN1 = plan(N1, base0());
eq([ligne(pN1, 'Contacts', 2).statut, ligne(pN1, 'Salles / Festivals', 2).statut], ['creation', 'creation'], 'nom d’une structure du fichier accepté comme référence (avec ou sans code postal)');
eq(pN1.ops.find(o => o.table === 'contact_structures').structure, {cle: 'S1'}, 'rattaché à la structure créée par le fichier');
// identifiant + adresse déjà portée par un autre contact (mode mise à jour) → « À vérifier »
const A1 = {contacts: [L(2, {id: 'cccccccc-0000-4000-8000-000000000004', first_name: 'Jean', last_name: 'Homonyme', email: 'ines@grange.example'})]};
const pA1 = plan(A1, base0(), {mode: 'mettre_a_jour'});
ok(/^a_verifier · Adresse « ines@grange\.example » déjà portée par « Inès Fictive »/.test(`${ligne(pA1, 'Contacts', 2).statut} · ${ligne(pA1, 'Contacts', 2).motif}`) && !pA1.ops.length, 'adresse d’un autre contact : jamais donnée par l’import');

// ══ 6. Lecture des en-têtes et des valeurs ══
eq([R.cpKey('1000'), R.cpKey('1000', 'Belgique'), R.cpKey(' 75 001 ')], ['01000', '1000', '75001'], 'codes postaux');
eq([R.dateOf('09/07/2027'), R.dateOf('2027-07-09'), R.dateOf('9/7/27'), R.dateOf('31/02/2027'), R.dateOf('')], ['2027-07-09', '2027-07-09', '2027-07-09', undefined, null], 'dates');
eq([R.numOf('1 200,50'), R.numOf('12', true), R.numOf('12,5', true), R.numOf('abc')], [1200.5, 12, undefined, undefined], 'nombres');
eq(R.idOf('https://x.example/index.html#structure=AAAAAAAA-0000-4000-8000-000000000001'), 'aaaaaaaa-0000-4000-8000-000000000001', 'identifiant tiré d’un lien de fiche');
ok(p1.ops.every(o => o.src?.length), 'chaque écriture garde la ou les lignes du fichier d’où elle vient');
eq(p1.ops.find(o => o.table === 'contacts' && o.op === 'insert').src, [['Contacts', 2], ['Contacts', 3]], 'fiche de Léa : ses deux lignes');
ok(R.estExempleRangee({...R.EXEMPLES_FEUILLE[1], l: [{...R.EXEMPLES_FEUILLE[1].l[0], date_start: new Date(Date.UTC(2027, 6, 9)), capacity: 3000, price_avg: 25}]}), 'exemple relu depuis Excel (date et nombres convertis) : reconnu');
// ══ (02/12/2026) FORMAT UNIQUE : une ligne par structure, blocs « Contact N » et « Salle ou festival N » ══
{
  const nrm = outils.norm;
  // en-têtes : structure, blocs numérotés librement (Contact 7), colonne technique, colonnes inconnues
  const cols = R.colonnesFeuille(['Nom de la structure *', 'code postal', 'Contact 1 — Prénom', 'contact 1 - e-mail', 'CONTACT 7 — Fonction dans la structure',
    'Salle ou festival 2 — Jauge', 'Contact 3 — Réf. transfert (ne pas modifier)', 'Couleur préférée', 'Identifiant MATRICE'], nrm);
  eq(cols, [{cle: 'name'}, {cle: 'postal_code'}, {cle: 'first_name', bloc: 'contact', n: 1}, {cle: 'email', bloc: 'contact', n: 1}, {cle: 'role', bloc: 'contact', n: 7},
    {cle: 'capacity', bloc: 'lieu', n: 2}, {cle: 'tref', bloc: 'contact', n: 3}, null, null], 'en-têtes du format unique : blocs numérotés, technique reconnue, identifiant MATRICE non lu');
  eq(R.entetesFeuille().filter(c => c.tech).length, 0, 'modèle vierge : aucune colonne technique');
  eq(R.entetesFeuille().map(c => c.lib).filter(l => /identifiant|référence|code de rattachement/i.test(l)), [], 'modèle vierge : aucun identifiant ni code de rattachement à remplir');
  eq(R.EXEMPLES_FEUILLE.every(r => R.estExempleRangee(r)), true, 'lignes d’exemple du modèle reconnues (ignorées si laissées)');
  eq(R.estExempleRangee({s: {...R.EXEMPLES_FEUILLE[0].s, city: 'Lyon'}, c: R.EXEMPLES_FEUILLE[0].c, l: R.EXEMPLES_FEUILLE[0].l}), false, 'ligne d’exemple modifiée : lue');

  // ESSAI 1 : modèle vierge rempli à la main — une structure et deux contacts sur la même ligne, aucun identifiant
  const r1 = [{ligne: 5, s: {name: 'Le Tétras Lyre', tags: 'Salle', postal_code: '38000', city: 'Grenoble'},
    c: [{first_name: 'Nina', last_name: 'Lyre', email: 'nina@tetras.example', role: 'Programmation', star: 'Oui'}, {first_name: 'Hugo', last_name: 'Lyre', phone: '06 12 34 56 78', role: 'Régie'}],
    l: [{kind: 'Salle', name: 'Le Tétras Lyre', capacity: '350', pricing: 'Payant'}]}];
  const f1 = R.fichierDeFeuille(r1, nrm), b1 = base0(), p1 = plan(f1, b1);
  eq(statuts(p1), ['Structures:5:creation', 'Contacts:5 · Contact 1:creation', 'Contacts:5 · Contact 2:creation', 'Salles / Festivals:5 · Salle ou festival 1:creation'],
    'essai 1 : structure, deux contacts (dont un sans e-mail) et sa salle créés depuis UNE ligne, sans identifiant');
  appliquer(b1, p1);
  const st1 = b1.structures.find(x => x.name === 'Le Tétras Lyre');
  eq(b1.contact_structures.filter(l => l.structure_id === st1.id).map(l => [b1.contacts.find(c => c.id === l.contact_id).display_name, l.role]).sort(),
    [['Hugo Lyre', 'Régie'], ['Nina Lyre', 'Programmation']], 'essai 1 : deux rattachements avec leur fonction');
  eq(plan(f1, b1).ops, [], 'essai 1 : réimport du même fichier → aucune écriture');

  // structure sans contact ; contact sans structure (avec e-mail) ; même e-mail sur deux lignes → une fiche, deux rattachements
  const r2 = [{ligne: 2, s: {name: 'Solo Structure', postal_code: '75001'}, c: [], l: []},
    {ligne: 3, s: {}, c: [{first_name: 'Libre', last_name: 'Sans Structure', email: 'libre@exemple.example'}], l: []},
    {ligne: 4, s: {name: 'Club Alpha', postal_code: '69001'}, c: [{first_name: 'Eva', last_name: 'Deux', email: 'eva@deux.example', role: 'Programmation'}], l: []},
    {ligne: 5, s: {name: 'Club Beta', postal_code: '69002'}, c: [{first_name: 'Eva', last_name: 'Deux', email: 'EVA@deux.example ', role: 'Direction'}], l: []},
    {ligne: 6, s: {}, c: [], l: [{kind: 'Salle', name: 'Lieu orphelin'}]}];
  const b2 = base0(), p2 = plan(R.fichierDeFeuille(r2, nrm), b2);
  eq(statuts(p2), ['Structures:2:creation', 'Structures:4:creation', 'Structures:5:creation', 'Contacts:3 · Contact 1:creation', 'Contacts:4 · Contact 1:creation', 'Contacts:5 · Contact 1:creation', 'Salles / Festivals:6 · Salle ou festival 1:rejet'],
    'structure sans contact ; contact sans structure ; même e-mail sur deux lignes ; lieu sans structure rejeté');
  eq(p2.ops.filter(o => o.table === 'contacts').length, 2, 'même e-mail nominatif sur deux lignes : UNE seule fiche');
  appliquer(b2, p2);
  const eva = b2.contacts.find(c => c.email === 'eva@deux.example');
  eq(b2.contact_structures.filter(l => l.contact_id === eva.id).map(l => [b2.structures.find(x => x.id === l.structure_id).name, l.role]).sort(), [['Club Alpha', 'Programmation'], ['Club Beta', 'Direction']], 'une fiche, deux rattachements avec leur fonction propre');
  eq(b2.contact_structures.some(l => l.contact_id === b2.contacts.find(c => c.email === 'libre@exemple.example').id), false, 'contact sans structure : aucun rattachement');

  // même structure répétée à l'identique = suite (plus de contacts que de blocs) ; mêmes nom + CP mais autre valeur = à vérifier
  const r3 = [{ligne: 2, s: {name: 'Suite', postal_code: '13001', city: 'Marseille'}, c: [{first_name: 'A', last_name: 'Un', email: 'a@suite.example'}], l: []},
    {ligne: 3, s: {name: 'Suite', postal_code: '13001', city: 'Marseille'}, c: [{first_name: 'B', last_name: 'Deux', email: 'b@suite.example'}], l: []},
    {ligne: 4, s: {name: 'Suite', postal_code: '13001', city: 'Aix'}, c: [{first_name: 'C', last_name: 'Trois', email: 'c@suite.example'}], l: []}];
  const p3 = plan(R.fichierDeFeuille(r3, nrm), base0());
  eq(statuts(p3), ['Structures:2:creation', 'Structures:4:a_verifier', 'Contacts:2 · Contact 1:creation', 'Contacts:3 · Contact 1:creation', 'Contacts:4 · Contact 1:a_verifier'],
    'structure répétée à l’identique : même structure (contacts rattachés) ; nom + CP identiques mais autre ville : à vérifier, ses contacts aussi');

  // ESSAI 2 (règles) : transfert d'un espace A vers un espace B vide, puis rejeu
  const A = {
    structures: [
      {id: 'sa1', name: 'Salle Alpha', tags: ['Salle', 'Scène de Musiques Actuelles'], address: '1 rue A', postal_code: '01000', city: 'Bourg', department_code: '01', country: 'France', website: 'alpha.example', generic_email: 'contact@alpha.example', generic_phone: '04 00 00 00 01'},
      {id: 'sa2', name: 'Festival Beta', tags: ['Festival'], postal_code: '29200', city: 'Brest', country: 'France'},
      {id: 'sa3', name: 'Grosse Salle', tags: ['Salle'], postal_code: '75011', city: 'Paris', country: 'France', notes: 'Accès décors par la cour', capacity_1: 1200, capacity_2: 800,
        pricing: 'Payant', region: 'Île-de-France', lat: 48.8566, lng: 2.3789, admin: {legal_name: 'SAS Grosse Salle', siret: '01234567800011', vat: 'FR12012345678', vat_subject: 'Oui', signatory: 'A. Signataire'}},
      // deux structures DISTINCTES aux champs identiques, rattachements et informations administratives différents
      {id: 'sa4', name: 'Salle Jumelle', tags: ['Salle'], postal_code: '69001', city: 'Lyon', country: 'France', admin: {legal_name: 'Association Jumelle Nord', vat_subject: 'Non'}},
      {id: 'sa5', name: 'Salle Jumelle', tags: ['Salle'], postal_code: '69001', city: 'Lyon', country: 'France', admin: {legal_name: 'SARL Jumelle Sud', vat: 'FR99000000001', vat_subject: 'Oui'}},
    ],
    contacts: [
      {id: 'ca1', first_name: 'Lou', last_name: 'Deuxfois', display_name: 'Lou Deuxfois', email: 'lou@deux.example', email_2: 'lou.perso@ailleurs.example', phone: '06 00 00 00 01', phone_2: '01 00 00 00 01', roles: ['★', 'Programmation']},
      {id: 'ca2', first_name: 'Max', last_name: 'Sansmail', display_name: 'Max Sansmail', roles: ['Régie']},
      {id: 'ca3', first_name: 'Paul', last_name: 'Partage', display_name: 'Paul Partage', email: 'equipe@beta.example', roles: []},
      {id: 'ca4', first_name: 'Paula', last_name: 'Partage', display_name: 'Paula Partage', email: 'equipe@beta.example', roles: []},
      {id: 'ca5', first_name: 'Libre', last_name: 'Seul', display_name: 'Libre Seul', email: 'libre@seul.example', roles: []},
      {id: 'ca6', first_name: 'Sans', last_name: 'Rien', display_name: 'Sans Rien', roles: []},
      {id: 'cj1', first_name: 'Nora', last_name: 'Nord', display_name: 'Nora Nord', email: 'nora@jumelle-nord.example', roles: []},
      {id: 'cj2', first_name: 'Sacha', last_name: 'Sud', display_name: 'Sacha Sud', roles: []},
      ...Array.from({length: 6}, (_, i) => ({id: 'cg' + i, first_name: 'Membre', last_name: 'N' + i, display_name: 'Membre N' + i, email: `m${i}@grosse.example`, roles: []})),
    ],
    contact_structures: [
      {contact_id: 'ca1', structure_id: 'sa1', role: 'Programmation'}, {contact_id: 'ca1', structure_id: 'sa2', role: 'Direction'},
      {contact_id: 'ca2', structure_id: 'sa1', role: 'Régie'}, {contact_id: 'ca2', structure_id: 'sa2', role: 'Régie générale'},
      {contact_id: 'ca3', structure_id: 'sa2', role: null}, {contact_id: 'ca4', structure_id: 'sa2', role: 'Billetterie'},
      {contact_id: 'cj1', structure_id: 'sa4', role: 'Programmation'}, {contact_id: 'cj2', structure_id: 'sa5', role: 'Régie'}, {contact_id: 'ca1', structure_id: 'sa5', role: 'Conseil'},
      ...Array.from({length: 6}, (_, i) => ({contact_id: 'cg' + i, structure_id: 'sa3', role: 'Équipe'})),
    ],
    structure_events: [
      {id: 'ea1', structure_id: 'sa1', kind: 'Salle', name: 'Salle Alpha', capacity: 400, pricing: 'Payant', price_avg: 18},
      {id: 'ea2', structure_id: 'sa2', kind: 'Festival', name: 'Beta Fest', date_start: '2027-07-09', date_end: '2027-07-11', period: 'juillet', city: 'Brest', capacity: 5000},
      {id: 'ea3', structure_id: 'sa2', kind: 'Événement', name: 'Beta Off', notes: 'gratuit'},
      {id: 'ej1', structure_id: 'sa4', kind: 'Salle', name: 'Grande salle', capacity: 300}, {id: 'ej2', structure_id: 'sa5', kind: 'Salle', name: 'Grande salle', capacity: 900},
      {id: 'ea4', structure_id: 'sa3', kind: 'Salle', name: 'Club 1'}, {id: 'ea5', structure_id: 'sa3', kind: 'Salle', name: 'Club 2'}, {id: 'ea6', structure_id: 'sa3', kind: 'Salle', name: 'Club 3'},
    ],
  };
  const ADMIN = eval(/export const ADMIN_FIELDS = (\[[\s\S]*?\]);/.exec(k)[1]);
  const rangees = R.rangeesTransfert(A.structures, A, {sansStructure: true, admin: ADMIN}).map((r, i) => ({...r, ligne: i + 2}));
  eq(rangees.map(r => [r.s.name || '', r.c.length, r.l.length]), [['Salle Alpha', 2, 1], ['Festival Beta', 4, 2], ['Grosse Salle', 6, 3], ['Salle Jumelle', 1, 1], ['Salle Jumelle', 2, 1], ['', 1, 0], ['', 1, 0]],
    'transfert : une ligne par structure avec TOUS ses contacts (6 > 3 blocs du modèle) et lieux (3 > 2), puis les contacts sans structure');
  eq(rangees[0].c[0].star, 'Oui', 'transfert : contact étoilé en premier, étoile gardée');
  const B = {structures: [], contacts: [], contact_structures: [], structure_events: []};
  const pT = plan(R.fichierDeFeuille(rangees, nrm), B, {typesConnus: ['Salle', 'Festival', 'Scène de Musiques Actuelles']});
  eq(pT.lignes.filter(r => ['a_verifier', 'rejet'].includes(r.statut)).map(r => r.ligne + ' ' + r.motif), [], 'transfert : aucune ligne à vérifier ni rejetée');
  appliquer(B, pT);
  // contenu comparable : sans identifiants techniques
  const vue = b => { const sN = new Map(b.structures.map(x => [x.id, x.name])), cN = new Map(b.contacts.map(x => [x.id, x.display_name]));
    return {structures: b.structures.map(x => [x.name, (x.tags || []).join(';'), x.address || '', x.postal_code || '', x.city || '', x.department_code || '', x.website || '', x.generic_email || '', x.generic_phone || '',
      x.notes || '', x.capacity_1 ?? '', x.capacity_2 ?? '', x.pricing || '', x.region || '', x.lat ?? '', x.lng ?? '', JSON.stringify(Object.entries(x.admin || {}).sort())]).sort(),
      contacts: b.contacts.map(x => [x.display_name, x.email || '', x.email_2 || '', x.phone || '', x.phone_2 || '', [...(x.roles || [])].sort().join(';')]).sort(),
      liens: b.contact_structures.map(l => [cN.get(l.contact_id), sN.get(l.structure_id), l.role || '']).sort(),
      lieux: b.structure_events.map(e => [sN.get(e.structure_id), e.kind, e.name, String(e.date_start || '').slice(0, 10), String(e.date_end || '').slice(0, 10), e.period || '', e.city || '', e.capacity ?? '', e.pricing || '', e.price_avg ?? '', e.notes || '']).sort()}; };
  const vA = vue(A), vB = vue(B);
  eq(vB.structures, vA.structures, 'transfert : structures identiques (champs compris)');
  eq(vB.contacts, vA.contacts, 'transfert : contacts identiques, fiche entière (2e adresse, 2e numéro, fonctions de la fiche, étoile ; dont un sans e-mail, adresse partagée, deux sans structure)');
  eq(vB.liens, vA.liens, 'transfert : rattachements et fonctions propres identiques (dont Lou et Max liés à deux structures, et Paul sans fonction propre)');
  eq(vB.lieux, vA.lieux, 'transfert : salles et festivals identiques');
  eq(B.contacts.filter(c => c.display_name === 'Max Sansmail').length, 1, 'transfert : contact SANS e-mail lié à deux structures → une seule fiche');
  // deux structures identiques : chacune ses propres contacts et lieux (rattachements par structure, comparés via les fiches)
  const parStructure = b => b.structures.filter(x => x.name === 'Salle Jumelle').map(x => [x.admin?.legal_name, b.contact_structures.filter(l => l.structure_id === x.id).map(l => b.contacts.find(c => c.id === l.contact_id).display_name + ' (' + l.role + ')').sort(),
    b.structure_events.filter(e => e.structure_id === x.id).map(e => e.name + ' ' + e.capacity)]).sort((a, b2) => a[0].localeCompare(b2[0]));
  eq(parStructure(B), parStructure(A), 'deux structures identiques : jamais fusionnées, chacune avec ses contacts, ses lieux et ses informations administratives');
  eq(parStructure(B).length, 2, 'deux structures « Salle Jumelle » dans l’espace B');
  // bilan : fiches uniques et rattachements comptés à part
  eq([pT.bilan['Contacts (fiches)'], pT.bilan.Rattachements], [{creation: A.contacts.length}, {creation: A.contact_structures.length}], 'bilan : contacts comptés une fois (fiches uniques), rattachements à part');
  const rejeu = plan(R.fichierDeFeuille(rangees, nrm), B, {typesConnus: ['Salle', 'Festival', 'Scène de Musiques Actuelles']});
  eq(rejeu.ops, [], 'transfert rejoué : aucune écriture, aucun doublon (structures identiques comprises)');
  eq([rejeu.bilan.Structures, rejeu.bilan['Contacts (fiches)'], rejeu.bilan.Rattachements], [{doublon: A.structures.length}, {doublon: A.contacts.length}, {doublon: A.contact_structures.length}], 'rejeu : tout « Déjà à jour » (fiches et liens)');
  // espace cible qui a DÉJÀ une « Salle Jumelle » (même nom, même CP) : rapprochement ambigu → « À vérifier » (jamais une fusion au hasard)
  const C = {structures: [{id: 'cible-1', name: 'Salle Jumelle', postal_code: '69001', city: 'Lyon', country: 'France', tags: []}], contacts: [], contact_structures: [], structure_events: []};
  const pC = plan(R.fichierDeFeuille(rangees, nrm), C, {typesConnus: ['Salle', 'Festival', 'Scène de Musiques Actuelles']});
  eq(pC.lignes.filter(r => r.onglet === 'Structures' && /Jumelle/.test(r.nom)).map(r => r.statut + ' · ' + r.motif.split(' :')[0]), ['a_verifier · Rapprochement ambigu', 'a_verifier · Rapprochement ambigu'],
    'espace cible avec une structure de même nom + CP : les deux structures identiques du fichier « À vérifier »');
  eq(pC.ops.filter(o => o.table === 'structures').length, 3, 'les autres structures restent importées');
  // réf. transfert copiée avec un bloc puis modifiée à la main (relecture B2) : jamais deux personnes fondues en une fiche
  const rc = [{ligne: 2, s: {name: 'Copie', postal_code: '44000'}, c: [{first_name: 'Ana', last_name: 'Copie', tref: 'x1'}, {first_name: 'Bob', last_name: 'Autre', email: 'bob@copie.example', tref: 'x1'}], l: []},
    {ligne: 3, s: {name: 'Copie 2', postal_code: '44000'}, c: [{first_name: 'Cé', last_name: 'Line', email: 'ce@copie.example', tref: 'x2'}, {first_name: 'Cé', last_name: 'Line', email: 'autre@copie.example', tref: 'x2'}], l: []}];
  const pc = plan(R.fichierDeFeuille(rc, nrm), {structures: [], contacts: [], contact_structures: [], structure_events: []});
  eq(pc.lignes.filter(r => r.onglet === 'Contacts').map(r => r.statut + ' · ' + r.motif.split(' sur ')[0]), Array(4).fill(null).map((_, i) => i < 2 ? 'a_verifier · Réf. transfert incohérente : noms différents' : 'a_verifier · Réf. transfert incohérente : adresses différentes'),
    'réf. transfert portée par deux noms ou deux adresses : « À vérifier », aucune fiche');
  eq(pc.ops.filter(o => o.table === 'contacts').length, 0, 'réf. transfert incohérente : aucune fiche créée');
  // (relecture B1 v1.81.3) ligne de structure copiée (réf. de structure comprise) puis modifiée : jamais fondue dans la première
  const rs = [{ligne: 2, s: {name: 'Alpha', postal_code: '75001', stref: 'X1'}, c: [{first_name: 'Léa', last_name: 'Un', email: 'lea@alpha.example'}], l: []},
    {ligne: 3, s: {name: 'Gamma', postal_code: '69001', stref: 'X1'}, c: [{first_name: 'Tom', last_name: 'Deux', email: 'tom@gamma.example'}], l: []},
    {ligne: 4, s: {name: 'Delta', postal_code: '13001', stref: 'X2'}, c: [{first_name: 'Ana', last_name: 'Trois', email: 'ana@delta.example'}], l: []},
    {ligne: 5, s: {name: 'Delta', postal_code: '13001', stref: 'X2'}, c: [{first_name: 'Bob', last_name: 'Quatre', email: 'bob@delta.example'}], l: []}];
  const ps = plan(R.fichierDeFeuille(rs, nrm), {structures: [], contacts: [], contact_structures: [], structure_events: []});
  eq(ps.lignes.filter(r => r.onglet === 'Structures').map(r => r.nom + ' · ' + r.statut + ' · ' + r.motif.split(' :')[0]),
    ['Alpha · a_verifier · Réf. transfert de structure incohérente', 'Gamma · a_verifier · Réf. transfert de structure incohérente', 'Delta · creation · '],
    'même réf. de structure avec des champs différents : les deux lignes « À vérifier » ; mêmes champs = suite de la même structure');
  eq(ps.ops.filter(o => o.table === 'contact_structures').length, 2, 'aucun contact rattaché à une structure « À vérifier » (seuls Ana et Bob, à Delta)');
  eq(ps.lignes.filter(r => r.onglet === 'Contacts' && /Léa|Tom/.test(r.nom)).map(r => r.statut), ['a_verifier', 'a_verifier'], 'contacts des structures incohérentes « À vérifier »');
  eq(R.colonnesFeuille(['Contact 0 — Prénom', 'Contact 1 — E-mail 2', 'Contact 1 — Fonctions de la fiche'], nrm), [null, {cle: 'email_2', bloc: 'contact', n: 1}, {cle: 'roles', bloc: 'contact', n: 1}],
    '« Contact 0 » non reconnu (signalé) ; colonnes du transfert lues');
  eq(R.entetesFeuille().some(c => ['email_2', 'phone_2', 'roles'].includes(c.cle)), false, 'modèle vierge : sans les colonnes du transfert');
}

// (01/12/2026) bilan Brevo de l'import : trois états distincts (plus « non concerné » sans adresse) ; une réponse d'avant le lot ne compte pas
const D = '2026-12-01T10:00:00.000Z';
eq([{email: 'a@x.example', brevo_at: '2026-12-01T10:00:05.000Z', brevo_error: null}, {email: 'b@x.example', brevo_at: '2026-12-01T10:00:05.000Z', brevo_error: 'Fiche désabonnée'},
  {email: 'c@x.example', brevo_at: null}, {email_2: 'd@x.example', brevo_at: '2026-11-30T09:00:00.000Z', brevo_error: null}, {phone: '06'}].map(c => R.etatBrevo(c, D)),
  ['synchronisé', 'échec', 'en attente', 'en attente', 'sans e-mail (non concerné)'], 'bilan Brevo : synchronisé / échec / en attente (réponse antérieure au lot = en attente) / non concerné');
// chantier v2 (§40) : configuration et code postal des salles / festivals — libellés lus, valeur inconnue rejetée, export de transfert
const V1 = {structures: [L(2, {ref: 'V', name: 'Salle Véga', postal_code: '44000'})],
  lieux: [L(2, {sref: 'V', name: 'Grande salle', configuration: 'plein air', postal_code: '44100'}), L(3, {sref: 'V', name: 'Patio', configuration: 'dehors'}), L(4, {sref: 'V', name: 'Club'})]};
const pV1 = plan(V1, base0());
eq(pV1.ops.filter(o => o.table === 'structure_events').map(o => [o.valeurs.name, o.valeurs.configuration ?? null, o.valeurs.postal_code ?? null]),
  [['Grande salle', 'plein_air', '44100'], ['Club', null, null]], 'configuration lue par son libellé (accents et majuscules ignorés), vide = non renseignée ; code postal gardé');
eq(`${ligne(pV1, 'Salles / Festivals', 3).statut} · ${ligne(pV1, 'Salles / Festivals', 3).motif}`, 'rejet · Configuration inconnue : « dehors » (Intérieur, Plein air ou Mixte)', 'configuration inconnue : ligne rejetée avec le motif');
const tV = R.rangeesTransfert([{id: 's-v', name: 'Salle Véga'}], {structures: [{id: 's-v', name: 'Salle Véga'}], contacts: [], contact_structures: [],
  structure_events: [{id: 'e-1', structure_id: 's-v', name: 'Grande salle', configuration: 'mixte', postal_code: '44100'}]});
eq([tV[0].l[0].configuration, tV[0].l[0].postal_code], ['Mixte', '44100'], 'transfert : configuration écrite par son libellé, code postal repris');
console.log(`Import Excel (règles) : ${n}/${n} cas vérifiés.`);

// Chantier v2, §76 à §81 : embauches et paie (js/paie-regles.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const P = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/paie-regles.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const champs = [{k: 'ssn', label: 'N° de sécurité sociale', req: true}, {k: 'iban', label: 'IBAN', req: true}, {k: 'licence_no', label: 'N° de permis', req: true, if: ['has_licence', 'Oui']}, {k: 'notes', label: 'Notes'}];
eq(P.manquants({info: {ssn: '__rempli__'}}, champs), ['IBAN'], 'manquants : champs obligatoires seulement ; condition respectée');
eq(P.brut(4, '150,5'), 602, 'brut = nombre × montant');
eq(P.brut(null, 150), null, 'jamais d’estimation');
const shows = [{id: 's1', project_id: 'p', date: '2027-03-13', venue: 'Salle Exemple', city: 'Villeexemple'}];
const emps = [{id: 'e1', first_name: 'Alex', last_name: 'Fictif', email: 'alex@exemple.invalid', info: {ssn: 'x', iban: 'y'}}];
const lignes = [{id: 'l1', show_id: 's1', category: 'Staff', employee_id: 'e1', label: 'Musicien', paie_type: 'cachet', paie_unites: 1, paie_taux: 250, forecast: 420},
  {id: 'l2', show_id: 's1', category: 'Staff', pay_mode: 'facture', label: 'Ingé son (facture)', amount: 300}, {id: 'l3', show_id: 's1', category: 'Staff', label: 'Régisseur'}, {id: 'l4', show_id: 's1', category: 'VHR'}];
const r = P.recapitulatif({shows, lignes, employes: emps, champs});
eq(r.map(x => [x.cle, x.statut, x.brut, x.facture]).sort(), [['MATRICE-l1', 'a_embaucher', 250, false], ['MATRICE-l2', null, null, true], ['MATRICE-l3', 'a_embaucher', null, false]], 'récapitulatif (lignes Staff seulement)');
eq(r.find(x => x.cle === 'MATRICE-l3').manque, ['salarié à choisir', 'type de rémunération', 'rémunération'], 'informations manquantes');
eq(r.find(x => x.facture).manque, [], 'prestataire sur facture : ni embauche ni bulletin');
eq(P.lignesExport(r).length, 2, 'export : recrutements seulement (pas les factures)');
eq(P.lignesExport(r).find(x => x[0] === 'MATRICE-l1').slice(0, 4), ['MATRICE-l1', 'p', 'Fictif', 'Alex'], 'export : référence unique et identité');
const imp = P.importCouts([{reference: 'MATRICE-l1', cout: '431,27'}, {reference: 'MATRICE-l1', cout: '1'}, {reference: 'X', cout: 3}, {reference: 'MATRICE-l3', cout: 'abc'}], r);
eq(imp.maj, [{ligne_id: 'l1', amount: 431.27, avant: null}], 'coûts définitifs importés');
eq(imp.refus.map(x => x.motif), ['référence en double dans le fichier', 'référence inconnue', 'coût illisible'], 'refus expliqués');
console.log(`paie-regles : ${n}/${n} essais passés`);

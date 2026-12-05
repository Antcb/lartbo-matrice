// Chantier v2, §69 à §75 : notes de frais (js/ndf-regles.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const N = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/ndf-regles.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
eq(N.ligneTva({ttc: 120, taux: 20}), {ht: 100, taux: 20, tva: 20, ttc: 120, determinee: true}, 'TTC + taux → HT et TVA');
eq(N.ligneTva({ht: 50, tva: 5.5}), {ht: 50, taux: 11, tva: 5.5, ttc: 55.5, determinee: true}, 'HT + TVA → TTC et taux');
eq(N.ligneTva({ttc: 42}), {ht: null, taux: null, tva: null, ttc: 42, determinee: false}, 'TTC seul : TVA NON inventée');
eq(N.incoherence({ht: 100, tva: 20, ttc: 125}), true, 'HT + TVA ≠ TTC signalé');
const d = {lignes_tva: [{ttc: 22, taux: 10}, {ttc: 12, taux: 20}], devise: 'EUR'};
eq(N.totauxDepense(d), {ht: 30, tva: 4, ttc: 34, devise: 'EUR', eur: 34, htEur: 30, remboursable: 34, tvaDeterminee: true, coutBudget: 34, manque: []}, 'plusieurs taux sur un justificatif');
eq(N.totauxDepense({...d, tva_recuperable: true}).coutBudget, 30, 'TVA récupérable : coût budget HT, remboursement TTC');
eq(N.totauxDepense({lignes_tva: [{ttc: 100}], devise: 'CHF'}).manque, ['taux de conversion'], 'devise sans taux : rien d’inventé');
eq(N.totauxDepense({lignes_tva: [{ttc: 100}], devise: 'CHF', taux_conversion: '1,07'}).eur, 107, 'conversion en euros');
eq(N.indemnite(250, null).motif, 'barème à choisir (Réglages › Notes de frais)', 'aucun barème inventé');
eq(N.indemnite(250, {par_km: 0.6, fixe: 0}).montant, 150, 'indemnités au barème des Réglages');
const ess = {id: 'a', personne: 'p', date: '2026-03-01', categorie: 'carburant', trajet_id: 't1', lignes_tva: [{ttc: 80}], fournisseur: 'Station'};
eq(N.doublons({id: 'b', personne: 'p', date: '2026-03-01', categorie: 'ik', trajet_id: 't1'}, [ess]), ['même trajet déjà remboursé en frais réels'], 'frais réels et IK du même trajet refusés');
eq(N.doublons({...ess, id: 'c'}, [ess]), ['dépense identique déjà saisie (même jour, fournisseur et montant)'], 'même dépense deux fois');
eq(N.doublons({...ess, id: 'c', categorie: 'peage', lignes_tva: [{ttc: 30}]}, [ess]), [], 'essence et péage du même trajet : autorisés');
const deps = [{lignes_tva: [{ttc: 100}]}, {lignes_tva: [{ttc: 50}], statut_ligne: 'refusee'}, {lignes_tva: [{ttc: 40}], montant_accepte: 30}];
eq(N.totauxNote(deps, [{montant: 200}], []), {retenu: 130, avances: 200, rembourse: 0, aRembourser: 0, aRestituer: 70, solde: -70}, 'avances supérieures : à restituer');
eq(N.totauxNote(deps, [{montant: 50}], [{montant: 30}]).aRembourser, 50, 'reste après avances et remboursements');
eq(N.transitionPermise('soumise', 'validee', {valideur: false}), false, 'seul un valideur valide');
eq(N.transitionPermise('soumise', 'validee', {valideur: true}), true, 'valideur : validation');
eq(N.transitionPermise('remboursee', 'brouillon', {valideur: true}), false, 'note remboursée : figée');
eq(N.BUDGET_CAT('peage'), 'VHR', 'déplacements → catégorie VHR du budget');
// §6 risque 2 (05/12/2026) : réel porté par les notes de frais VALIDÉES d'un déplacement, réparti par date, recalculé
{ const rep = (m, ds) => ds.map((id, i) => ({show_id: id, montant: Math.round(m / ds.length * 100) / 100}));
  const deps = [{transport_id: 'T', statut_ligne: 'acceptee', montant_accepte: 100, show_ids: ['a', 'b'], note: 'validee'},
    {transport_id: 'T', statut_ligne: 'refusee', montant_accepte: 999, show_ids: ['a'], note: 'validee'},
    {transport_id: 'T', statut_ligne: 'acceptee', montant_accepte: 30, show_ids: ['a'], note: 'soumise'},
    {transport_id: 'T', statut_ligne: 'acceptee', lignes_tva: [], show_ids: ['a'], note: 'remboursee'},
    {transport_id: 'U', statut_ligne: 'acceptee', montant_accepte: 70, show_ids: ['a'], note: 'validee'}];
  const r = N.reelNdfLie(deps, x => x.note, 'transport_id', 'T', 'a', () => true, rep);
  eq(r, {montant: 50, inconnues: 1}, 'C2-6 : 100 € sur deux dates → 50 € ; refusée, non validée, autre déplacement exclus ; montant illisible signalé');
  eq(N.reelNdfLie(deps, x => x.note, 'transport_id', 'Z', 'a', () => true, rep).montant, null, 'C8-2 : aucune dépense validée → null, jamais 0 €'); }
console.log(`ndf-regles : ${n}/${n} essais passés`);

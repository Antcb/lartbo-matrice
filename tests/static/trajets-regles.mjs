// Chantier v2, §11 à §14 : véhicules, carburant, trajets, répartition entre dates (js/trajets-regles.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const T = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/trajets-regles.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
// véhicules
eq(T.vehiculeValide({nom: 'Utilitaire fictif', carburant: 'gazole', conso: 9.5, places: 3}), '', 'véhicule valide');
eq(T.vehiculeValide({nom: '', carburant: 'gazole', conso: 9}), 'nom du véhicule à indiquer', 'nom obligatoire');
eq(T.vehiculeValide({nom: 'X', carburant: 'kérosène', conso: 9}), 'carburant à choisir', 'carburant connu');
eq(T.vehiculeValide({nom: 'X', carburant: 'gazole', conso: 0}), 'consommation aux 100 km à indiquer (plus de 0)', 'consommation > 0');
eq(T.vehiculeValide({nom: 'X', carburant: 'gazole', conso: '8,5', classe_peage: '9'}), 'catégorie de péage inconnue', 'virgule acceptée ; classe connue');
// carburant : distance × conso ÷ 100 × prix (cahier §13)
const t = {km_calcule: 420, vehicules: [{conso: 9.5, prix_carburant: 1.80, peage: 32.4}, {conso: 6, prix_carburant: 1.9, cout_km: 0.1, km: 400}],
  frais: [{type: 'stationnement', ttc: 24, tva: 4}, {type: 'train', ht: 60, tva: 6}]};
eq(T.coutVehicule(t, t.vehicules[0]), {carburant: 71.82, peage: 32.4, km_cout: 0, total: 104.22, manque: []}, '420 km × 9,5 L × 1,80 € = 71,82 € + péage');
eq(T.coutVehicule(t, t.vehicules[1]).total, 85.6, 'km propre au véhicule (400) : 45,60 € + 40 € de coût kilométrique');
eq(T.kmTrajet({km_calcule: 420, km_saisi: 450}), 450, 'kilométrage saisi prioritaire (alternative manuelle)');
eq(T.coutVehicule({}, {conso: 9}).manque, ['distance', 'prix du carburant'], 'éléments manquants signalés');
eq(T.fraisLigne({ttc: 24, tva: 4}), {ht: 20, tva: 4, ttc: 24}, 'frais : HT déduit du TTC et de la TVA');
eq(T.fraisLigne({ht: 60, tva: 6}), {ht: 60, tva: 6, ttc: 66}, 'frais : TTC calculé');
eq(T.totalTrajet(t), {vehicules: 189.82, frais: 80, total: 269.82, complet: true, manque: []}, 'total du trajet');
// répartition (cahier §14)
eq(T.repartir(100, ['a', 'b', 'c']), [{show_id: 'a', part: 33.33, montant: 33.33}, {show_id: 'b', part: 33.33, montant: 33.33}, {show_id: 'c', part: 33.33, montant: 33.34}], 'parts égales, centime sur la dernière date');
eq(T.repartir(200, ['a', 'b'], {a: 75, b: 25}).map(x => x.montant), [150, 50], 'parts saisies');
eq(T.repartir(200, ['a', 'b'], {a: 75, b: 20}), {erreur: 'Les parts font 95 % au lieu de 100 %'}, 'parts incomplètes refusées');
eq(T.repartir(200, ['a', 'a', null]).length, 1, 'dates en double ou vides ignorées');
// points
eq(T.pointsTrajet({depart: {label: 'Base', lat: 45, lng: 1}, etapes: [{label: 'Salle', lat: 46, lng: 2}, {label: 'Sans coordonnées'}], retour: true}).sansCoordonnees, ['Sans coordonnées'], 'points sans coordonnées signalés');
eq(T.pointsTrajet({depart: {label: 'Base', lat: 45, lng: 1}, etapes: [{label: 'Salle', lat: 46, lng: 2}], retour: true}).points.map(p => p.label), ['Base', 'Salle', 'Base'], 'retour au point de départ');
console.log(`trajets-regles : ${n}/${n} essais passés`);

// Chantier v2, §23 à §29 : billetterie (js/ticketing-regles.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const T = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/ticketing-regles.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const tarifs = [{key: 'plein', label: 'Plein tarif', qty: 200, price: 25}, {key: 'reduit', label: 'Tarif réduit', qty: 100, price: 15}];
const rel = [{releve_le: '2026-03-01', total_vendus: 50, created_at: 'a'}, {releve_le: '2026-03-08', total_vendus: 120, created_at: 'b'},
  {releve_le: '2026-03-15', total_vendus: 190, invitations: 12, par_tarif: {plein: 130, reduit: 60}, created_at: 'c'}];
const ev = T.evolution(rel);
eq(ev.map(r => r.delta), [50, 70, 70], 'évolution calculée par différence avec le relevé précédent');
eq(ev[2].parJour, 10, '70 billets en 7 jours = 10 par jour');
eq(T.rythme(rel), 10, 'rythme sur 7 jours');
eq(T.evolution([{releve_le: '2026-03-01', total_vendus: 50}, {releve_le: '2026-03-02', total_vendus: 40}])[1].baisse, true, 'baisse signalée (remboursements ou erreur)');
eq(T.evolution([...rel, {releve_le: '2026-03-20', total_vendus: 999, annule_at: 'x'}]).length, 3, 'relevé annulé ignoré');
eq(T.prixMoyenPrevu(tarifs), 21.67, 'prix moyen prévisionnel');
eq(T.recetteReleve(rel[2], tarifs, 21.67), {brut: 4150, estimee: false, ecart: 0}, 'recette ventilée : 130 × 25 + 60 × 15');
eq(T.recetteReleve(rel[1], tarifs, 21.67), {brut: 2600.4, estimee: true, ecart: 0}, 'relevé global : recette ESTIMÉE au prix moyen prévisionnel');
eq(T.recetteReleve(rel[1], tarifs, null).brut, null, 'sans prix moyen : pas d’estimation');
eq(T.panierRestant(tarifs, {plein: 130, reduit: 60}), 21.36, 'panier moyen des ventes restantes (70 pleins, 40 réduits)');
eq(T.fraisBilletterie({frais_fixe: 1, frais_pct: 2, frais_forfait: 50, frais_a_charge: 'organisateur'}, 190, 4150), {total: 323, public: 0, organisateur: 323}, 'frais : fixe + % + forfait, à la charge de l’organisateur');
eq(T.fraisBilletterie({frais_fixe: 1, frais_a_charge: 'public'}, 190, 4150), {total: 190, public: 190, organisateur: 0}, 'frais à la charge du public : hors recette');
const ind = T.indicateurs({capacity: 320, tarifs, invitationsPrevues: 20, releves: rel, cfg: {frais_pct: 2, encaissements: [{montant: 1000}]}, breakBillets: 240});
eq([ind.vendus, ind.invitations, ind.jaugeCommerciale, ind.restantes, ind.remplissage, ind.occupation], [190, 12, 300, 118, 63.33, 63.13], 'jauge totale ≠ commercialisable ; invitations sans recette');
eq([ind.brut, ind.frais, ind.net, ind.encaisse, ind.aRecevoir, ind.resteBreak], [4150, 83, 4067, 1000, 3067, 50], 'brut, frais, net ; vendu ≠ encaissé ; reste pour le break');
eq(T.indicateurs({capacity: 320, tarifs, releves: rel, breakRecette: 5000}).resteBreak, 40, 'break en recette : billets restants au panier moyen des ventes restantes');
eq(T.indicateurs({capacity: 100, tarifs, releves: []}).dernier, null, 'aucun relevé');
// import
const shows = [{id: 's1', venue: 'Salle Fictive', date: '2026-04-01'}];
const plan = T.planImport([{date: '2026-04-01', releve_le: '2026-03-15', total_vendus: '190'}, {date: '2026-04-01', releve_le: '2026-03-15', total_vendus: '191'},
  {date: '2026-04-02', releve_le: '2026-03-15', total_vendus: '3'}, {date: '2026-04-01', releve_le: '2026-03-08', total_vendus: '120'}],
  [{show_id: 's1', releve_le: '2026-03-08', total_vendus: 110}], l => shows.find(s => s.date === l.date));
eq(plan.map(p => p.action), ['creation', 'refus', 'refus', 'mise_a_jour'], 'import : création, doublon du fichier, date introuvable, mise à jour d’un relevé existant');
console.log(`ticketing-regles : ${n}/${n} essais passés`);

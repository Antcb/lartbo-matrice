// v1.76 — point 14 : montants HT de l'export des dates (js/export-dates.js), données FICTIVES ; b = forme de showBudget(s).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../js/export-dates.js', import.meta.url), 'utf8');
const { montantsHT } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;   // même arrondi que js/utils.js
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const B = (fee, com, share = 0, annule = false) => ({fee, gross: fee + share, com, annule});
ok(eq(montantsHT(B(2000, 300), 2000, r2), {cachet: 2000, net: 1700}), '2 000 € HT − 300 € HT = 1 700 € HT');
ok(eq(montantsHT(B(2000, 0), '2000.00', r2), {cachet: 2000, net: 2000}), 'commission nulle (explicite ou coproduction) : net = cachet');
ok(eq(montantsHT(B(0, 0), null, r2), {cachet: null, net: null}), 'cachet non renseigné : cellules vides');
ok(eq(montantsHT(B(0, 0), '', r2), {cachet: null, net: null}), 'cachet vide : cellules vides');
ok(eq(montantsHT(B(0, 0), 0, r2), {cachet: 0, net: 0}), 'cachet 0 saisi : 0');
ok(eq(montantsHT(B(2000, 600, 1000), 2000, r2), {cachet: 2000, net: 2400}), 'coréalisation : MG en cachet, net = MG + part − commission');
ok(eq(montantsHT(B(800, 120, 0, true), 2000, r2), {cachet: 800, net: 680}), 'date annulée : montant dû après annulation, comme la fiche');
ok(eq(montantsHT(B(800, 120, 0, true), null, r2), {cachet: 800, net: 680}), 'date annulée sans cachet saisi : montant dû');
ok(eq(montantsHT(B(2333.33, 349.999), 2333.33, r2), {cachet: 2333.33, net: 1983.33}), 'arrondi au centime');
ok(eq(montantsHT({fee: 2000, gross: 2000, com: NaN}, 2000, r2), {cachet: 2000, net: null}), 'commission illisible : net vide, cachet gardé');
ok(eq(montantsHT({fee: NaN, gross: 2000, com: 0}, 2000, r2), {cachet: null, net: null}), 'cachet illisible : cellules vides');
// commission inconnue (montant ou taux illisible, que la fiche affiche à 0) : net vide, cachet gardé ; commission à 0 : net = cachet
ok(eq(montantsHT(B(2000, 0), 2000, r2, NaN), {cachet: 2000, net: null}), 'commission inconnue : net vide');
ok(eq(montantsHT(B(2000, 0), 2000, r2, null), {cachet: 2000, net: null}), 'commission absente de la ligne (illisible) : net vide');
ok(eq(montantsHT(B(2000, 0), 2000, r2, 0), {cachet: 2000, net: 2000}), 'commission à 0 : net = cachet');
ok(eq(montantsHT(B(2000, 300), 2000, r2, 300), {cachet: 2000, net: 1700}), 'commission lue 300 : 1 700');
console.log(`export-dates : ${n} contrôles conformes`);

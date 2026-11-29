// v1.76 — point 14 : montants HT de l'export des dates (js/export-dates.js), données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../js/export-dates.js', import.meta.url), 'utf8');
const { montantsHT } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;   // même arrondi que js/utils.js
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
ok(eq(montantsHT(2000, [300], r2), {cachet: 2000, net: 1700}), '2 000 € HT − 300 € HT = 1 700 € HT');
ok(eq(montantsHT('2000.00', ['300.00'], r2), {cachet: 2000, net: 1700}), 'montants de la base (texte numérique)');
ok(eq(montantsHT(2000, [0], r2), {cachet: 2000, net: 2000}), 'commission explicitement nulle : net = cachet');
ok(eq(montantsHT(2000, [], r2), {cachet: 2000, net: null}), 'aucune ligne de commission : net vide');
ok(eq(montantsHT(2000, [null], r2), {cachet: 2000, net: null}), 'commission illisible : net vide');
ok(eq(montantsHT(null, [300], r2), {cachet: null, net: null}), 'cachet manquant : les deux vides');
ok(eq(montantsHT('', [0], r2), {cachet: null, net: null}), 'cachet vide : les deux vides');
ok(eq(montantsHT(2333.33, [349.999], r2), {cachet: 2333.33, net: 1983.33}), 'arrondi au centime');
ok(eq(montantsHT(2000, [200, 100], r2), {cachet: 2000, net: 1700}), 'plusieurs lignes de commission : somme');
ok(eq(montantsHT(0, [0], r2), {cachet: 0, net: 0}), 'cachet 0 explicite : 0');
console.log(`export-dates : ${n} contrôles conformes`);

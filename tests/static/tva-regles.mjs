// Chantier v2, §10 du cahier des charges du 03/12/2026 : TVA des lignes de facturation (js/tva-regles.js), données FICTIVES.
// Mêmes cas que la répétition SQL (supabase/repetitions/2026-12-03_v2_02_tva_essai.sql) : les deux côtés donnent les mêmes taux.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const T = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/tva-regles.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const ESP = 'st-esp', FR = 'st-fr', SALLE = 'st-salle', PART = 'pa-1';
const show = {id: 'c1', partner_id: PART, structure_id: SALLE, prod_mode: 'booking'}, showProd = {id: 'c3', structure_id: SALLE, prod_mode: 'production'};
const projEsp = {admin_structure_id: ESP}, projFr = {admin_structure_id: FR};
const raw = {regles: [
  {emetteur: 'artbo', destinataire: ESP, nature: '*', regime: 'autoliquidation'},
  {emetteur: 'partner:' + PART, destinataire: '*', nature: 'commission', regime: 'taux', taux: 20},
  {emetteur: '*', destinataire: '*', nature: 'cachet', regime: 'taux', taux: 'abc'}]};
const {regles, rejets} = T.normaliserRegles(raw);
eq(regles.length, 2, 'règle invalide écartée'); eq(rejets.map(r => r.motif), ['taux entre 0 et 100 % à indiquer'], 'motif du rejet');
eq(T.normaliserRegles([{emetteur: 'artbo', destinataire: '*', regime: 'autoliquidation'}]).regles.length, 1, 'ancien format (liste) accepté');
const t = (p, o = {}) => T.tvaLigne({p, show, project: projEsp, regles, ...o});
// sans règle : comportement d'avant
eq(T.tvaLigne({p: {kind: 'artbo'}, show, project: projEsp, regles: [], emise: true, ht: 570}).taux, 20, 'sans règle : 20 % présumés');
eq(T.tvaLigne({p: {kind: 'artbo'}, show, project: projEsp, regles: [], emise: true, ht: 570}).source, 'defaut', '… signalés « présumés »');
eq(T.tvaLigne({p: {kind: 'solde'}, show: showProd, project: projEsp, regles: [], emise: true, ht: 1000}).taux, 5.5, 'cachet sans TVA : 5,5 % présumés');
eq(T.tvaLigne({p: {kind: 'solde'}, show: {...showProd, vat_rate: 0}, project: projEsp, regles}).source, 'date', 'cachet : TVA de la date avant la règle');
// règles par parties
eq([t({kind: 'artbo'}).taux, t({kind: 'artbo'}).regime, t({kind: 'artbo'}).source], [0, 'autoliquidation', 'regle'], 'commission vers la structure espagnole : autoliquidation');
eq([t({kind: 'partner'}).taux, t({kind: 'partner'}).regime], [20, 'taux'], 'part du partenaire (même artiste) : 20 %');
eq(T.tvaLigne({p: {kind: 'artbo'}, show, project: projFr, regles}).source, 'defaut', 'autre destinataire : aucune règle');
// facture émise : référence de la facture, la règle n'est qu'une suggestion
const emise = t({kind: 'artbo'}, {emise: true, ht: 570});
eq([emise.taux, emise.source, emise.suggestion?.regime], [20, 'defaut', 'autoliquidation'], 'émise : montant inchangé, suggestion « autoliquidation »');
const releve = t({kind: 'artbo', invoiced_ttc: 570}, {emise: true, ht: 570});
eq([releve.taux, releve.source, releve.ttcFacture], [0, 'facture', 570], 'référence Pennylane : 570 € TTC → 0 %');
eq(t({kind: 'artbo', invoiced_ttc: 684}, {emise: true, ht: 570}).taux, 20, 'référence Pennylane à 684 € : 20 %');
eq(t({kind: 'artbo', invoiced_ttc: 570}, {emise: false, ht: 570}).source, 'regle', 'TTC relevé ignoré tant que la facture n’est pas émise');
// relecture B1 : le taux réel se calcule sur le HT RELEVÉ, pas sur le HT de la Matrice ; arrondi au dixième
eq(t({kind: 'solde', invoiced_ttc: 1266, invoiced_ht: 1200}, {emise: true, ht: 1000}).taux, 5.5, 'HT Pennylane 1 200 ≠ HT Matrice 1 000 : 5,5 % (et non 26,6 %)');
eq(t({kind: 'solde', invoiced_ttc: 1055, invoiced_ht: 1000.13}, {emise: true, ht: 1000}).taux, 5.5, 'arrondis au centime : 5,5 % (et non 5,49 %)');
eq(t({kind: 'solde', invoiced_ttc: 1266, invoiced_ht: 1200}, {emise: true, ht: 1000}).ttcFacture, 1266, 'TTC de référence : celui de Pennylane');
eq([t({kind: 'solde', invoiced_ttc: 0, invoiced_ht: 0}, {emise: true, ht: 1000}).taux, t({kind: 'solde', invoiced_ttc: 0, invoiced_ht: 0}, {emise: true, ht: 1000}).source], [5.5, 'defaut'], 'facture à 0 € HT : aucun taux réel (jamais −100 %)');
// régime noté sur la ligne, distinct d'un taux à 0 %
eq([t({kind: 'artbo', vat_regime: 'autoliquidation'}, {emise: true, ht: 570}).regime, t({kind: 'artbo', vat_regime: 'autoliquidation'}, {emise: true, ht: 570}).suggestion], ['autoliquidation', null], 'autoliquidation notée : conforme à la règle');
const zero = t({kind: 'artbo', vat_rate: 0}, {emise: true, ht: 570});
eq([zero.taux, zero.regime, zero.suggestion?.regime], [0, 'taux', 'autoliquidation'], '0 % saisi ≠ autoliquidation : à qualifier');
eq(T.tvaLigne({p: {kind: 'artbo'}, show, project: projEsp, regles, interne: true}).regime, 'interne', 'commission de production : pas de facture');
// A1 : le destinataire RÉEL (client Pennylane relevé) décide, jamais le nom de l'artiste
eq(T.tvaLigne({p: {kind: 'artbo', vat_rate: 0}, show, project: projEsp, regles, emise: true, ht: 600, destinataireReel: 'st-autre'}).suggestion, null, 'facture émise à un autre client : aucune suggestion d’autoliquidation');
eq(T.tvaLigne({p: {kind: 'artbo', vat_rate: 0}, show, project: projFr, regles, emise: true, ht: 600, destinataireReel: ESP}).suggestion?.regime, 'autoliquidation', 'client réel = structure de la règle : suggestion « autoliquidation »');
eq(T.destinataireDe({kind: 'partner'}, show, projEsp), null, 'part du partenaire : destinataire inconnu (A3)');
// textes
eq(T.tvaTexte(t({kind: 'artbo'})), 'Autoliquidation (TVA due par le client)', 'texte autoliquidation');
eq(T.tvaTexte(T.tvaLigne({p: {kind: 'artbo'}, show, project: projFr, regles})), '20 % présumés (TVA non renseignée)', 'texte TVA présumée');
eq(T.tvaTexte(releve), '0 % (facture Pennylane)', 'texte référence Pennylane');
// règle la plus précise d'abord
const prec = T.normaliserRegles([{emetteur: '*', destinataire: '*', regime: 'taux', taux: 10}, {emetteur: 'artbo', destinataire: ESP, nature: 'commission', regime: 'taux', taux: 0}]).regles;
eq(T.regleApplicable(prec, {emetteur: 'artbo', destinataire: ESP, nature: 'commission'}).taux, 0, 'règle la plus précise');
eq(T.regleApplicable(prec, {emetteur: 'artbo', destinataire: FR, nature: 'commission'}).taux, 10, 'règle générale sinon');
// parité avec la base : mêmes régimes et natures que la migration
const sql = readFileSync(new URL('../../supabase/migrations/2026-12-03_v2_02_tva.sql', import.meta.url), 'utf8');
eq(/vat_regime in \('autoliquidation', 'non_soumise'\)/.test(sql) && T.VAT_REGIMES.map(r => r[0]).join() === 'taux,autoliquidation,non_soumise', true, 'régimes identiques côté base');
eq(/in \('\*', 'commission', 'cachet'\)/.test(sql) && T.VAT_NATURES.map(r => r[0]).join() === '*,commission,cachet', true, 'natures identiques côté base');
console.log(`tva-regles : ${n}/${n} essais passés`);

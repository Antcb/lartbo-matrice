/**
 * (v1.76, point 14 — demande d'Anthony du 29/11/2026, 23 h 08) Export des dates : règle des montants HT, sans état, testée par
 * tests/static/export-dates.mjs (données fictives). Fenêtre et lecture des données : js/exports.js (exportShows).
 *  - Deux options indépendantes : « Cachet HT » et « Montant HT après déduction de la commission ».
 *  - Mêmes montants que la fiche de la date (onglet Budget, export pour l'artiste) : showBudget (js/budget.js) — cachet HT avant
 *    commission (MG en coréalisation ; montant dû après annulation pour une date annulée), commission L'ArtBo retenue
 *    (commissionAmount : ligne de la date, sinon taux applicable ; coproduction sans ligne : 0), net = rémunération brute
 *    (cachet + part validée en coréalisation) − commission, au centime. Commission nulle : net = cachet.
 *  - Donnée nécessaire manquante (cachet non renseigné, hors date annulée avec montant dû) : cellules vides, jamais 0 inventé.
 */
const vide = v => v == null || v === '' || !Number.isFinite(Number(v));

/**
 * b : résultat de showBudget(s) {fee, gross, com, annule} ; cachetSaisi : shows.fee_ht ; arrondi : r2 de js/utils.js (passé par
 * l'appelant : ce module reste sans import) → {cachet, net}
 */
export function montantsHT(b, cachetSaisi, arrondi){
  if (!b || (!b.annule && vide(cachetSaisi)) || [b.fee, b.gross, b.com].some(vide)) return {cachet: null, net: null};
  return {cachet: arrondi(Number(b.fee)), net: arrondi(Number(b.gross) - Number(b.com))};
}

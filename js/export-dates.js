/**
 * (v1.76, point 14 — demande d'Anthony du 29/11/2026, 23 h 08) Export des dates : règle des montants HT, sans état, testée par
 * tests/static/export-dates.mjs (données fictives). Fenêtre et lecture des données : js/exports.js (exportShows).
 *  - Deux options indépendantes : « Cachet HT » et « Montant HT après déduction de la commission ».
 *  - Mêmes montants que la fiche de la date (onglet Budget, export pour l'artiste) : showBudget (js/budget.js) — cachet HT avant
 *    commission (MG en coréalisation ; montant dû après annulation pour une date annulée), commission L'ArtBo retenue
 *    (commissionAmount : ligne de la date, sinon taux applicable ; coproduction sans ligne : 0), net = rémunération brute
 *    (cachet + part validée en coréalisation) − commission, au centime. Commission nulle : net = cachet.
 *  - Donnée nécessaire manquante (cachet non renseigné, hors date annulée avec montant dû) : cellules vides, jamais 0 inventé.
 *  - Commission INCONNUE (montant ou taux illisible sur la date ou sa ligne : la fiche l'affiche à 0) : net vide, cachet gardé ;
 *    commission à 0 : net = cachet (décision d'Anthony du 30/11/2026, 8 h 05).
 */
const vide = v => v == null || v === '' || !Number.isFinite(Number(v));

/**
 * b : résultat de showBudget(s) {fee, gross, com, annule} ; cachetSaisi : shows.fee_ht ; arrondi : r2 de js/utils.js (passé par
 * l'appelant : ce module reste sans import) ; commissionLue : commission de la date AVANT le repli à 0 de commissionAmount (ligne de
 * commission : payAmount ; sans ligne : taux applicable) → {cachet, net}
 */
export function montantsHT(b, cachetSaisi, arrondi, commissionLue){
  if (!b || (!b.annule && vide(cachetSaisi)) || vide(b.fee)) return {cachet: null, net: null};
  const inconnue = [b.gross, b.com].some(vide) || (commissionLue !== undefined && vide(commissionLue));
  return {cachet: arrondi(Number(b.fee)), net: inconnue ? null : arrondi(Number(b.gross) - Number(b.com))};
}

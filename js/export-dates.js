/**
 * (v1.76, point 14 — demande d'Anthony du 29/11/2026, 23 h 08) Export des dates : règles sans état, testées par
 * tests/static/export-dates.mjs (données fictives). Fenêtre et lecture des données : js/exports.js (exportShows).
 *  - Montants HT, deux options indépendantes : « Cachet HT » et « Montant HT après déduction de la commission ».
 *  - Cachet = cachet HT de la date (fee_ht) ; commission = commission L'ArtBo retenue sur la fiche de la date (lignes « artbo »
 *    comptées, montant par les règles existantes : payAmount). Net = cachet − commission, au centime.
 *  - Commission explicitement nulle (0) : net = cachet. Donnée manquante (cachet vide, aucune ligne de commission, montant
 *    illisible) : cellule vide, jamais 0 inventé.
 */
const num = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);

/**
 * {cachet, net} — cachet : nombre ou null ; commissions : montants des lignes de commission de la date (null = illisible) ;
 * arrondi : r2 de js/utils.js (passé par l'appelant : ce module reste sans import)
 */
export function montantsHT(cachet, commissions, arrondi){
  const c = num(cachet);
  const coms = (commissions || []).map(num);
  const net = c == null || !coms.length || coms.some(x => x == null) ? null
    : arrondi(c - coms.reduce((t, x) => t + x, 0));
  return {cachet: c, net};
}

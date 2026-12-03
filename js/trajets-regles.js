/**
 * 🚐 Véhicules, carburant et trajets — chantier v2, §11 à §14 du cahier des charges du 03/12/2026 (module pur, sans état :
 * testé par tests/static/trajets-regles.mjs). Écran : js/trajets.js ; réglages `vehicles`, `fuel_prices`, `trajet_depart` ;
 * table `trajets` (migration 2026-12-03_v2_04_trajets.sql).
 *
 * Règles :
 *  - carburant d'un véhicule = distance × consommation aux 100 km ÷ 100 × prix du carburant (cahier §13) ;
 *  - coût d'un véhicule = carburant + péage (saisi : aucune source gratuite fiable des péages) + distance × coût kilométrique facultatif ;
 *  - le prix du carburant et la consommation sont COPIÉS sur le trajet au moment du calcul (référence conservée pour l'historique ;
 *    changer les Réglages ne modifie pas les trajets déjà calculés) ;
 *  - un trajet concernant plusieurs dates est réparti À PARTS ÉGALES par défaut (le centime restant sur la dernière date), ou selon
 *    les parts saisies (total 100 %) (cahier §14) ;
 *  - estimations : prix du carburant TTC à la pompe, TVA non déduite (décision D8, à confirmer) ; frais réels saisis en HT / TVA / TTC.
 */

export const CARBURANTS = [['gazole', 'Gazole', 'L'], ['sp95', 'SP95-E10', 'L'], ['sp98', 'SP98', 'L'], ['e85', 'E85', 'L'], ['gpl', 'GPLc', 'L'], ['electrique', 'Électrique', 'kWh']];
export const VEHICULE_TYPES = [['voiture', 'Voiture'], ['utilitaire', 'Utilitaire'], ['minibus', 'Minibus'], ['camion', 'Camion'], ['autre', 'Autre']];
export const CLASSES_PEAGE = [['1', 'Classe 1 (véhicule léger)'], ['2', 'Classe 2 (intermédiaire)'], ['3', 'Classe 3 (poids lourd 2 essieux)'], ['4', 'Classe 4 (poids lourd 3 essieux et +)'], ['5', 'Classe 5 (moto)']];
export const FRAIS_TYPES = [['stationnement', 'Stationnement'], ['location', 'Location de véhicule'], ['train', 'Train'], ['avion', 'Avion'], ['taxi', 'Taxi / VTC'], ['transport_local', 'Transports locaux'], ['autre', 'Autre frais de déplacement']];
export const DEPARTS = [['habituel', 'Lieu habituel'], ['precedent', 'Concert précédent'], ['adresse', 'Autre adresse']];
export const carburantLabel = k => (CARBURANTS.find(c => c[0] === k) || [null, k || '—'])[1];
export const uniteCarburant = k => (CARBURANTS.find(c => c[0] === k) || [null, null, 'L'])[2];

const plein = v => v != null && String(v).trim() !== '';
export const num = v => plein(v) && Number.isFinite(Number(String(v).replace(',', '.'))) ? Number(String(v).replace(',', '.')) : null;
const c2 = n => Math.round(n * 100) / 100;

/** Véhicule lisible (réglage brut → fiche propre) ; motif si invalide */
export function vehiculeValide(v){
  if (!v || !plein(v.nom)) return 'nom du véhicule à indiquer';
  if (!CARBURANTS.some(c => c[0] === v.carburant)) return 'carburant à choisir';
  if (!(num(v.conso) > 0 && num(v.conso) < 200)) return 'consommation aux 100 km à indiquer (plus de 0)';
  if (plein(v.places) && !(Number.isInteger(num(v.places)) && num(v.places) > 0 && num(v.places) < 100)) return 'nombre de places entre 1 et 99';
  if (plein(v.cout_km) && !(num(v.cout_km) >= 0 && num(v.cout_km) < 100)) return 'coût kilométrique entre 0 et 100 €';
  if (plein(v.classe_peage) && !CLASSES_PEAGE.some(c => c[0] === String(v.classe_peage))) return 'catégorie de péage inconnue';
  return '';
}

/** Distance d'un véhicule sur le trajet : la sienne si saisie, sinon celle du trajet (saisie, sinon calculée) */
export const kmTrajet = t => num(t?.km_saisi) ?? num(t?.km_calcule);
export const kmVehicule = (t, v) => num(v?.km) ?? kmTrajet(t);

/** Coût estimé d'un véhicule du trajet {carburant, peage, km_cout, total, manque} ; « manque » liste ce qui empêche le calcul */
export function coutVehicule(t, v){
  const km = kmVehicule(t, v), conso = num(v?.conso), prix = num(v?.prix_carburant), manque = [];
  if (km == null) manque.push('distance'); if (conso == null) manque.push('consommation'); if (prix == null) manque.push('prix du carburant');
  const carburant = km != null && conso != null && prix != null ? c2(km * conso / 100 * prix) : null;
  const peage = num(v?.peage) ?? 0, kmCout = km != null && num(v?.cout_km) ? c2(km * num(v.cout_km)) : 0;
  return {carburant, peage: c2(peage), km_cout: kmCout, total: carburant == null ? null : c2(carburant + peage + kmCout), manque};
}

/** Autres frais (stationnement, location, train…) : HT, TVA, TTC (TTC = HT + TVA si non saisi ; HT = TTC − TVA si seul le TTC est connu) */
export function fraisLigne(f){
  let ht = num(f?.ht), tva = num(f?.tva), ttc = num(f?.ttc);
  if (ttc == null && ht != null) ttc = c2(ht + (tva ?? 0));
  if (ht == null && ttc != null) ht = c2(ttc - (tva ?? 0));
  return {ht, tva: tva ?? (ht != null && ttc != null ? c2(ttc - ht) : null), ttc};
}

/** Total estimé du trajet (véhicules + autres frais HT) ; complet = tous les véhicules calculables */
export function totalTrajet(t){
  const vs = (t?.vehicules || []).map(v => coutVehicule(t, v)), fr = (t?.frais || []).map(fraisLigne);
  const vehicules = c2(vs.reduce((s, x) => s + (x.total ?? 0), 0)), frais = c2(fr.reduce((s, x) => s + (x.ht ?? 0), 0));
  return {vehicules, frais, total: c2(vehicules + frais), complet: vs.every(x => x.total != null), manque: [...new Set(vs.flatMap(x => x.manque))]};
}

/** Répartition entre les dates : parts saisies (total 100 %) ou parts égales ; centimes : le reste sur la dernière date.
 *  Renvoie [{show_id, montant, part}] ou {erreur}. */
export function repartir(total, dates, parts = null){
  const ids = [...new Set((dates || []).filter(Boolean))];
  if (!ids.length) return [];
  const p = parts && Object.keys(parts).length ? ids.map(id => num(parts[id])) : null;
  if (p){
    if (p.some(x => x == null || x < 0)) return {erreur: 'Une part par date à indiquer (0 compris)'};
    const s = c2(p.reduce((a, b) => a + b, 0)); if (Math.abs(s - 100) > 0.01) return {erreur: 'Les parts font ' + String(s).replace('.', ',') + ' % au lieu de 100 %'};   // module pur : pas d'import de pct()
  }
  const pct = p || ids.map(() => 100 / ids.length);
  const out = ids.map((id, i) => ({show_id: id, part: c2(pct[i]), montant: c2(total * pct[i] / 100)}));
  const ecart = c2(total - out.reduce((a, x) => a + x.montant, 0)); if (out.length && ecart) out[out.length - 1].montant = c2(out[out.length - 1].montant + ecart);
  return out;
}

/** Points du trajet dans l'ordre : départ, étapes, (retour au départ) — pour le calcul d'itinéraire ; points sans coordonnées signalés */
export function pointsTrajet(t){
  const pts = [t?.depart, ...(t?.etapes || [])].filter(Boolean);
  if (t?.retour && t?.depart) pts.push(t.depart);
  return {points: pts, sansCoordonnees: pts.filter(x => !(Number.isFinite(Number(x.lat)) && Number.isFinite(Number(x.lng)))).map(x => x.label || '?')};
}

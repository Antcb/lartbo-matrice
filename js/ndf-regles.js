/**
 * 🧾 Notes de frais — chantier v2, §69 à §75 du cahier des charges du 03/12/2026 (module pur : tests/static/ndf-regles.mjs).
 * Écran : js/ndf.js ; tables ndf_depenses, ndf_notes, ndf_avances (migration 2026-12-03_v2_07_notes_frais.sql).
 *
 * Règles :
 *  - une dépense porte un ou plusieurs taux de TVA (lignes HT / taux / TVA / TTC) ; un montant manquant se déduit des autres
 *    seulement quand c'est possible ; une TVA absente n'est JAMAIS inventée (TVA « non déterminée », TTC seul gardé) ;
 *  - devise : montant en euros = TTC × taux de conversion (saisi ; aucun taux inventé) ;
 *  - montant remboursable = TTC en euros par défaut, modifiable ; la TVA récupérable n'en change pas le remboursement (elle sert
 *    au budget : coût HT si récupérable, TTC sinon) ;
 *  - frais de déplacement : essence et péages réels proposés d'abord ; indemnités kilométriques au barème des Réglages
 *    (aucun barème inventé) ; un même trajet ne se rembourse jamais deux fois (frais réels ET indemnités refusés ensemble) ;
 *  - note : brouillon → soumise → à corriger / validée / refusée → partiellement remboursée → remboursée ; lignes acceptées ou
 *    refusées avec motif ; avances déduites ; reste à rembourser ou à restituer.
 */
const plein = v => v != null && String(v).trim() !== '';
export const num = v => plein(v) && Number.isFinite(Number(String(v).replace(',', '.'))) ? Number(String(v).replace(',', '.')) : null;
const c2 = n => Math.round(n * 100) / 100;

export const CATEGORIES = [['carburant', 'Carburant'], ['peage', 'Péage'], ['ik', 'Indemnités kilométriques'], ['stationnement', 'Stationnement'],
  ['train', 'Train'], ['avion', 'Avion'], ['taxi', 'Taxi / VTC'], ['transport_local', 'Transports locaux'], ['hebergement', 'Hébergement'],
  ['repas', 'Repas'], ['materiel', 'Matériel'], ['autre', 'Autre']];
export const DEPLACEMENT = ['carburant', 'peage', 'ik', 'stationnement', 'train', 'avion', 'taxi', 'transport_local'];
export const STATUTS = [['brouillon', 'Brouillon'], ['soumise', 'Soumise'], ['a_corriger', 'À corriger'], ['validee', 'Validée'], ['refusee', 'Refusée'],
  ['partiellement_remboursee', 'Partiellement remboursée'], ['remboursee', 'Remboursée']];
export const statutLabel = s => (STATUTS.find(x => x[0] === s) || [null, s || '—'])[1];
export const categorieLabel = c => (CATEGORIES.find(x => x[0] === c) || [null, c || '—'])[1];
/** Catégorie de dépense → catégorie de budget (lignes de budget existantes) */
export const BUDGET_CAT = c => DEPLACEMENT.includes(c) ? 'VHR' : c === 'hebergement' || c === 'repas' ? 'Accueil' : c === 'materiel' ? 'Technique' : 'Autres';

/** Une ligne de TVA cohérente : deux valeurs connues suffisent ; rien d'inventé. {ht, taux, tva, ttc, determinee} */
export function ligneTva(l){
  let ht = num(l?.ht), taux = num(l?.taux), tva = num(l?.tva), ttc = num(l?.ttc);
  if (ht != null && taux != null){ tva = tva ?? c2(ht * taux / 100); ttc = ttc ?? c2(ht + tva); }
  else if (ttc != null && taux != null){ ht = ht ?? c2(ttc / (1 + taux / 100)); tva = tva ?? c2(ttc - ht); }
  else if (ht != null && tva != null){ ttc = ttc ?? c2(ht + tva); taux = ht ? c2(tva / ht * 100) : null; }
  else if (ttc != null && tva != null){ ht = ht ?? c2(ttc - tva); taux = ht ? c2(tva / ht * 100) : null; }
  const determinee = tva != null;
  return {ht: determinee ? ht : null, taux: determinee ? taux : null, tva: determinee ? tva : null, ttc: ttc ?? (determinee ? c2(ht + tva) : null), determinee};
}
/** Écart à signaler : HT + TVA ≠ TTC au centime près */
export const incoherence = l => { const x = ligneTva(l); return x.determinee && x.ht != null && x.ttc != null && Math.abs(c2(x.ht + x.tva) - x.ttc) > 0.01; };

/** Totaux d'une dépense (toutes ses lignes de TVA) en devise puis en euros ; remboursable par défaut = TTC en euros */
export function totauxDepense(d){
  const ls = (Array.isArray(d?.lignes_tva) && d.lignes_tva.length ? d.lignes_tva : [{ttc: d?.ttc}]).map(ligneTva);
  const somme = k => ls.some(x => x[k] == null) ? null : c2(ls.reduce((a, x) => a + x[k], 0));
  // §6 (05/12/2026) : TTC inconnu (aucune ligne lisible) → null, jamais 0 € ; une ligne inconnue parmi d'autres → total inconnu
  const ttc = somme('ttc'), devise = d?.devise || 'EUR';
  const taux = devise === 'EUR' ? 1 : num(d?.taux_conversion);
  const eur = taux == null || ttc == null ? null : c2(ttc * taux), htEur = somme('ht') == null || taux == null ? null : c2(somme('ht') * taux);
  const remboursable = num(d?.montant_remboursable) ?? eur;
  return {ht: somme('ht'), tva: somme('tva'), ttc, devise, eur, htEur, remboursable, tvaDeterminee: ls.every(x => x.determinee),
    coutBudget: d?.tva_recuperable && htEur != null ? htEur : eur, manque: [...(taux == null ? ['taux de conversion'] : []), ...(ttc == null ? ['montant TTC'] : [])]};
}

/** Indemnités kilométriques : barème des Réglages {id, label, par_km, fixe} ; montant = km × par_km + fixe ; sans barème : rien */
export function indemnite(km, bareme){
  const k = num(km), b = bareme && num(bareme.par_km) != null ? bareme : null;
  if (k == null || k < 0) return {montant: null, motif: 'kilométrage à indiquer'};
  if (!b) return {montant: null, motif: 'barème à choisir (Réglages › Notes de frais)'};
  return {montant: c2(k * num(b.par_km) + (num(b.fixe) ?? 0)), motif: ''};
}

/** Double comptabilisation d'un trajet : frais réels de déplacement ET indemnités kilométriques sur le même trajet, ou même
 *  dépense saisie deux fois (même personne, même date, même montant, même fournisseur) — renvoie les motifs */
export function doublons(d, autres){
  const out = [], t = totauxDepense(d);
  for (const o of autres || []){
    if (o.id === d.id || o.refuse) continue;
    if (d.trajet_id && o.trajet_id === d.trajet_id && ((d.categorie === 'ik') !== (o.categorie === 'ik')) && [d.categorie, o.categorie].some(c => ['carburant', 'peage', 'ik'].includes(c)))
      out.push('même trajet déjà remboursé en ' + (o.categorie === 'ik' ? 'indemnités kilométriques' : 'frais réels'));
    if (d.trajet_id && o.trajet_id === d.trajet_id && d.categorie === 'ik' && o.categorie === 'ik') out.push('indemnités kilométriques déjà saisies pour ce trajet');
    if (o.personne === d.personne && o.date === d.date && String(o.fournisseur || '').toLowerCase() === String(d.fournisseur || '').toLowerCase()
        && totauxDepense(o).ttc === t.ttc && t.ttc > 0) out.push('dépense identique déjà saisie (même jour, fournisseur et montant)');
  }
  return [...new Set(out)];
}

/** Totaux d'une note : retenu (lignes acceptées), avances, remboursements, reste à rembourser ou à restituer */
export function totauxNote(depenses, avances, remboursements){
  const retenu = c2((depenses || []).filter(d => d.statut_ligne !== 'refusee').reduce((a, d) => a + (num(d.montant_accepte) ?? totauxDepense(d).remboursable ?? 0), 0));
  const av = c2((avances || []).reduce((a, x) => a + (num(x.montant) ?? 0), 0)), rb = c2((remboursements || []).reduce((a, x) => a + (num(x.montant) ?? 0), 0));
  const solde = c2(retenu - av - rb);
  return {retenu, avances: av, rembourse: rb, aRembourser: Math.max(0, solde), aRestituer: Math.max(0, -solde), solde};
}

/** Transitions permises (qui valide : les valideurs des Réglages) */
const TRANS = {brouillon: ['soumise'], soumise: ['a_corriger', 'validee', 'refusee'], a_corriger: ['soumise'], validee: ['partiellement_remboursee', 'remboursee'],
  partiellement_remboursee: ['remboursee', 'partiellement_remboursee'], refusee: [], remboursee: []};
export const transitionPermise = (de, vers, {valideur = false} = {}) => (TRANS[de] || []).includes(vers)
  && (['a_corriger', 'validee', 'refusee', 'partiellement_remboursee', 'remboursee'].includes(vers) ? valideur : true);
/** Statut après un remboursement : remboursée si le reste est nul, sinon partiellement */
export const statutApresRemboursement = totaux => totaux.aRembourser <= 0.005 ? 'remboursee' : 'partiellement_remboursee';

/** §6 (05/12/2026) — réel porté par des notes de frais VALIDÉES (validée, partiellement remboursée, remboursée) pour un trajet estimé
 *  ou un déplacement de tournée (cle : 'trajet_id' | 'transport_id'), pour UNE date : chaque dépense répartie à parts égales entre ses
 *  dates (repartir), recalculé (jamais additionné deux fois). Dépense au montant inconnu : ignorée et signalée (inconnues > 0).
 *  Aucune dépense validée → montant null (réel inconnu, jamais 0 €). */
export function reelNdfLie(depenses, statutNote, cle, id, showId, datesOk, repartir){
  let total = 0, n = 0, inconnues = 0;
  for (const x of depenses || []){
    if (x[cle] !== id || x.statut_ligne === 'refusee' || !['validee', 'partiellement_remboursee', 'remboursee'].includes(statutNote(x))) continue;
    const ds = (x.show_ids || []).filter(datesOk); if (!ds.includes(showId)) continue;
    const m = num(x.montant_accepte) ?? totauxDepense(x).coutBudget; if (m == null){ inconnues++; continue; }
    total += repartir(m, ds).find(q => q.show_id === showId)?.montant || 0; n++;
  }
  return {montant: n ? Math.round(total * 100) / 100 : null, inconnues};
}

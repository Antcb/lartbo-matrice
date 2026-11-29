/**
 * (v1.72, L3 du point 02 — décisions d'Anthony du 28/11/2026, 12 h 08) Règles de l'annulation d'une date engagée, sans état ni
 * réseau : testées par tests/static/annulation-regles.mjs (données fictives). Même calcul côté base : supabase/migrations/
 * 2026-11-28_v1.72_annulation.sql (annulation_regime, annulation_appliquer, annulation_relance_impaye).
 *  - Factures émises et paiements : jamais modifiés.
 *  - Montant total dû après annulation (HT, acompte compris ; 0 = sans frais) : ce qui reste à facturer = montant dû − facturé net
 *    après avoirs. Il va sur le solde non émis (sinon la première ligne non émise) ; les autres lignes non émises — ou toutes si rien
 *    ne reste — « ne doivent plus être émises » (montant 0, gardées visibles). Montant initial gardé dans la fiche.
 *  - Aucun avoir, aucun remboursement créé : facturé au-delà, encaissé au-delà et reste sans ligne sont seulement « À régulariser ».
 */
import { r2 } from './utils.js';

/** Régime d'une date annulée : booking (commission seule), coproduction et coréalisation (sans calcul, L8), sinon cession */
export const regimeAnnulation = s => (s?.prod_mode || 'production') === 'booking' ? 'booking'
  : s?.contract_type === 'Co-Production' ? 'coprod' : s?.contract_type === 'Co-Réalisation' ? 'corea' : 'cession';
export const REGIME_LABEL = {cession: 'Cession', booking: 'Booking (commission seule)', coprod: 'Coproduction', corea: 'Coréalisation'};
/** (v1.74, L8) Régimes avec un montant total dû : cession, coréalisation, coproduction — même règle : base (annulations_montant) */
export const avecMontant = r => r === 'cession' || r === 'corea' || r === 'coprod';
/**
 * (v1.74, L8 — décision d'Anthony du 29/11/2026, 11 h 40) Coréalisation et coproduction annulées : billets remboursés ; ni solde à
 * facturer, ni partage de résultat, ni reversement. Montant dû d'après l'origine : nous annulons (« artiste ») → 0 (acompte encaissé
 * remboursé) ; l'organisateur annule → acompte facturé (net d'avoirs) gardé ; décision commune ou autre → montant saisi (null ici).
 * Même calcul côté base : annulation_du_auto.
 */
export function montantDuAuto({regime, origine, acompteFactureNetHt = 0}){
  if (regime !== 'corea' && regime !== 'coprod') return null;
  if (origine === 'artiste') return 0;
  if (origine === 'organisateur') return r2(acompteFactureNetHt);
  return null;
}
/** (v1.74, L6) Libellé de la ligne d'indemnité (base : annulation_indemnite) */
export const INDEMNITE_LABEL = 'Indemnité d’annulation';

/**
 * Plan d'annulation d'une cession. lignes : [{id, kind (acompte | solde | autre), sort, emise, montant (HT du moment), avoir (HT couvert)}].
 * Renvoie le facturé net, ce qui reste à facturer, le dépassement (facturé au-delà du montant dû → avoir à émettre), la ligne qui
 * porte le reste et le plan des lignes non émises [{id, initial, nouveau, etat: 'recalculee' | 'abandonnee'}].
 */
export function planAnnulation({du, lignes}){
  const ls = (lignes || []).filter(l => ['acompte', 'solde', 'autre'].includes(l.kind));
  const factureNet = r2(ls.filter(l => l.emise).reduce((t, l) => t + Math.max(0, (Number(l.montant) || 0) - Math.min(Number(l.avoir) || 0, Math.max(0, Number(l.montant) || 0))), 0));
  const d = r2(du), resteAFacturer = Math.max(0, r2(d - factureNet)), depassement = Math.max(0, r2(factureNet - d));
  const ordre = (a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0) || String(a.id).localeCompare(String(b.id));
  const nonEmises = ls.filter(l => !l.emise).sort(ordre);
  const cible = (nonEmises.find(l => l.kind === 'solde') || nonEmises[0] || null)?.id ?? null;
  const plan = nonEmises.map(l => { const nouveau = l.id === cible ? resteAFacturer : 0;
    return {id: l.id, kind: l.kind, initial: r2(l.montant), nouveau, etat: nouveau > 0 ? 'recalculee' : 'abandonnee'}; });
  return {du: d, factureNet, resteAFacturer, depassement, cible, plan, resteSansLigne: cible ? 0 : resteAFacturer};
}

/** Relance d'impayé d'une date annulée (décision 6) : gardée seulement si le montant réclamé (restes dus HT des factures relancées) ne
 *  dépasse pas ce qui reste dû après annulation (montant dû − encaissé HT). Booking, coproduction, coréalisation : jamais (à revoir). */
export function relanceImpaye({regime, du, encaisseHt, reclameHt}){
  if (regime !== 'cession' || du == null) return {garde: false, encore: null};
  const encore = Math.max(0, r2(Number(du) - (Number(encaisseHt) || 0)));
  return {garde: r2(reclameHt) <= encore + 0.01, encore};
}

/** (v1.72.3, décision du 28/11/2026, 14 h 31) Qui est à l'origine de l'annulation : information, elle ne fixe ni les montants dus ni
 *  le sens des paiements (saisis à part : montant dû, commission). Même liste côté base : annulations.origine */
export const ORIGINE_LABEL = {artiste: 'L’artiste', organisateur: 'L’organisateur', commun: 'Décision commune', autre: 'Autre'};
/** Commission L'ArtBo convenue : à revoir (traitement en L5) ou non due — annulations.commission */
export const COMMISSION_LABEL = {a_revoir: 'À revoir', non_due: 'Non due', maintenue: 'Maintenue (montant retenu)'};

/**
 * (v1.74, L5) Commission L'ArtBo d'une date annulée : ce qui est retenu face à ce qui est fait. Même calcul côté base : annulation_suivi.
 *  - cible : 0 si non due, montant HT retenu si maintenue, null si à revoir (bloque) ;
 *  - production : versé à L'ArtBo (versements, ou commission marquée versée sans détail) → reste à verser / trop-versé à restituer ;
 *  - booking : facture de commission nette d'avoirs (émise) → reste à facturer / avoir à émettre ; encaissé → reste à encaisser /
 *    à rembourser à l'artiste. Écart toléré : 1 centime. Ligne non figée : elle porte déjà le montant retenu (annulation_commission).
 */
export function suiviCommission({mode, statut, retenue, factureNetHt = 0, encaisseHt = 0, verse = 0, restitue = 0}){
  const cible = statut === 'non_due' ? 0 : statut === 'maintenue' ? r2(retenue) : null;
  if (cible == null) return {cible, ecarts: [], bloque: true, motif: 'Commission à revoir : indique « non due » ou « maintenue » (montant)'};
  // écarts : {k, montant} — affichés par l'application avec eur2 (js/annulation.js), motif en clair pour l'historique et les essais
  const ecarts = [], ecart = (k, v) => { if (v > TOLERANCE) ecarts.push({k, montant: r2(v)}); };
  const out = {cible};
  if (mode === 'booking'){
    out.factureNetHt = r2(factureNetHt); out.encaisseHt = r2(encaisseHt);
    ecart('facturer', cible - out.factureNetHt); ecart('avoir', out.factureNetHt - cible); ecart('encaisser', cible - out.encaisseHt); ecart('rembourser', out.encaisseHt - cible);
  } else {
    // (v1.74) restitutions enregistrées (« Enregistrer une restitution ») : réduisent l'écart, le versement d'origine reste
    out.restitue = r2(restitue); out.verse = r2(verse - out.restitue); ecart('verser', cible - out.verse); ecart('restituer', out.verse - cible);
  }
  return {...out, ecarts, bloque: ecarts.length > 0, motif: ecarts.length ? 'Commission : ' + ecarts.map(e => `${ECART_COMMISSION[e.k]} ${e.montant.toFixed(2)} €`).join(' ; ') : ''};
}
/** (v1.74, L5) Libellés des écarts de commission (application : montant formaté par eur2) */
export const ECART_COMMISSION = {facturer: 'facture de commission à émettre :', avoir: 'avoir de commission à émettre :', encaisser: 'à encaisser :',
  rembourser: 'à rembourser à l’artiste :', verser: 'à verser à L’ArtBo :', restituer: 'versé en trop, à restituer au compte de l’artiste :'};

const ttcDe = (ht, tva) => r2((Number(ht) || 0) * (1 + (Number(tva) || 0) / 100));
/**
 * (v1.72.3) Opérations d'une date annulée : qui doit payer qui, avec le montant de chaque opération. Rien n'est créé : MATRICE affiche
 * les actions ; avoirs émis à la main dans Pennylane, aucun remboursement déclenché.
 *  - facture  : reste à facturer (lignes recalculées) — L'ArtBoristerie facture l'organisateur ;
 *  - paiement : ce que l'organisateur doit encore payer (montant dû − encaissé), facture à émettre comprise ;
 *  - avoir    : facturé net au-delà du montant dû — document de L'ArtBoristerie à l'organisateur (même s'il n'y a rien à rembourser :
 *               acompte facturé jamais encaissé) ;
 *  - remboursement : encaissé au-delà du montant dû — L'ArtBoristerie rembourse l'organisateur (dont déjà saisi) ;
 *  - commission : non due et déjà facturée ou versée → à régulariser (L5) ; non due sinon → rien à verser ; à revoir.
 * Existence et sens de chaque opération : comparés en HT (relecture v1.72.3, B1 — jamais un taux de la date contre le taux d'une
 * ligne). TTC : seulement si toutes les lignes facturées sont au taux de la date (tvaUniforme) ; sinon ttc = null, « TVA mixte, à
 * vérifier » (aucun montant TTC inventé).
 */
export function operationsAnnulation({regime, du, tva, tvaUniforme = true, factureNetHt = 0, factureNetTtc = 0, encaisseHt = 0, encaisseTtc = 0, rembourseSaisiTtc = 0, resteAFacturerHt = 0, commission = {}}){
  const ops = [];
  if (regime === 'cession' && du != null){
    const duTtc = ttcDe(du, tva), t = v => tvaUniforme ? Math.max(0, r2(v)) : null;
    if (resteAFacturerHt > 0.005) ops.push({type: 'facture', de: 'artbo', vers: 'organisateur', ht: r2(resteAFacturerHt), ttc: t(ttcDe(resteAFacturerHt, tva))});
    const attenduHt = Math.max(0, r2(du - encaisseHt));
    if (attenduHt > 0.005) ops.push({type: 'paiement', de: 'organisateur', vers: 'artbo', ht: attenduHt, ttc: t(duTtc - encaisseTtc)});
    const avoirHt = Math.max(0, r2(factureNetHt - du));
    if (avoirHt > 0.005) ops.push({type: 'avoir', de: 'artbo', vers: 'organisateur', ht: avoirHt, ttc: t(factureNetTtc - duTtc)});
    const rembHt = Math.max(0, r2(encaisseHt - du));
    if (rembHt > 0.005){ const ttc = t(encaisseTtc - duTtc);
      ops.push({type: 'remboursement', de: 'artbo', vers: 'organisateur', ht: rembHt, ttc,
        saisi: ttc == null ? r2(rembourseSaisiTtc) : Math.min(ttc, r2(rembourseSaisiTtc)), aSaisir: ttc == null ? null : Math.max(0, r2(ttc - rembourseSaisiTtc))}); }
  }
  const c = commission || {};
  if (c.existe){
    const statut = c.statut === 'maintenue' ? 'maintenue' : c.statut === 'non_due' ? ((c.facturee || c.versee) ? 'a_regulariser' : 'non_due') : 'a_revoir';
    ops.push({type: 'commission', statut, ht: r2(c.montant), versee: r2(c.verse), facturee: !!c.facturee, retenue: c.statut === 'maintenue' ? r2(c.retenue) : null});
  }
  return ops;
}

/**
 * (v1.73, L4 — décisions d'Anthony du 28/11/2026, 16 h 46) Suivi des régularisations d'une cession annulée : pour chaque rubrique, ce qui
 * était prévu, ce qui est fait (avec ses preuves) et ce qui reste ; conditions de clôture. Même calcul côté base : annulation_suivi
 * (migration v1.73), qui revérifie à la clôture et rouvre le dossier si un mouvement fait réapparaître un reste.
 *  - Facturation (HT) : montant dû / facturé net (factures émises − avoirs rattachés) / reste à facturer.
 *  - Avoirs (HT) : facturé brut au-delà du montant dû / avoirs rattachés / reste à émettre. Un avoir ne rembourse jamais rien.
 *  - Encaissement (TTC) : montant dû TTC / encaissé net / reste à encaisser.
 *  - Remboursements (TTC) : trop-perçu / remboursements FAITS (une saisie « à faire » ne compte pas) / reste à rembourser.
 *  TTC établi seulement si toutes les lignes de la cession ont la TVA de la date ; sinon null (« TTC à vérifier »), décision en HT.
 *  Écart toléré : 1 centime (comme les rapprochements). Conditions de clôture (une par code) : cession seulement ; aucun reste ;
 *  aucun avoir importé « à rattacher » sur la date ; avenant signé (case + lien), sauf annulation sans frais sans facture émise ;
 *  commission ni « à revoir », ni non due déjà facturée ou versée. Les dépenses dues ne bloquent pas (décision 4).
 */
export const TOLERANCE = 0.01;
export function suiviRegularisation({regime, du, tva, tvaUniforme = true, factureBrutHt = 0, avoirsHt = 0, encaisseHt = 0, encaisseTtc = 0,
  rembourseFaitTtc = 0, rembourseAFaireTtc = 0, factureEmise = false, avoirsARattacher = 0, avenant = {}, commission = {}}){
  const blocages = [], bloque = (code, motif) => blocages.push({code, motif});
  // (v1.74, L5) commission : à revoir, ou écart entre le montant retenu et ce qui est fait (versé, ou facturé et encaissé en booking)
  const c = commission || {}, com = c.existe && regime !== 'coprod' ? suiviCommission({mode: regime === 'booking' ? 'booking' : 'production', statut: c.statut,
    retenue: c.retenue, factureNetHt: c.factureNetHt, encaisseHt: c.encaisseHt, verse: c.verse, restitue: c.restitue}) : null;
  if (com?.bloque) bloque('commission', com.motif);
  const signe = !!(avenant.signe && String(avenant.lien || '').trim());
  // (v1.74, L5) booking : la régularisation porte sur la seule commission (L'ArtBo n'est pas partie au contrat : pas d'avenant demandé)
  if (regime === 'booking') return {cession: false, regime, commission: com, blocages, pret: !blocages.length};
  if (!avecMontant(regime) || du == null){
    bloque('regime', 'Montant total dû à saisir (« Corriger l’annulation »)');
    return {cession: false, regime, commission: com, blocages, pret: false};
  }
  const d = r2(du), net = r2(factureBrutHt - avoirsHt), duTtc = r2(d * (1 + (Number(tva) || 0) / 100));
  const facturation = {prevu: d, fait: net, reste: Math.max(0, r2(d - net))};
  const avoir = {prevu: Math.max(0, r2(factureBrutHt - d)), fait: r2(avoirsHt), reste: Math.max(0, r2(net - d))};
  const encaissement = {prevuTtc: tvaUniforme ? duTtc : null, faitTtc: tvaUniforme ? r2(encaisseTtc) : null, resteTtc: tvaUniforme ? Math.max(0, r2(duTtc - encaisseTtc)) : null,
    resteHt: Math.max(0, r2(d - encaisseHt))};
  const remboursement = {prevuTtc: tvaUniforme ? Math.max(0, r2(encaisseTtc + rembourseFaitTtc - duTtc)) : null, faitTtc: r2(rembourseFaitTtc), aFaireTtc: r2(rembourseAFaireTtc),
    resteTtc: tvaUniforme ? Math.max(0, r2(encaisseTtc - duTtc)) : null, resteHt: Math.max(0, r2(encaisseHt - d))};
  const reste = (ttc, ht) => (ttc ?? ht) > TOLERANCE;
  if (facturation.reste > TOLERANCE) bloque('facturation', `Reste à facturer : ${facturation.reste.toFixed(2)} € HT`);
  if (avoir.reste > TOLERANCE) bloque('avoir', `Avoir à émettre : ${avoir.reste.toFixed(2)} € HT`);
  if (reste(encaissement.resteTtc, encaissement.resteHt)) bloque('encaissement', encaissement.resteTtc == null ? `Reste à encaisser : ${encaissement.resteHt.toFixed(2)} € HT (TTC à vérifier)` : `Reste à encaisser : ${encaissement.resteTtc.toFixed(2)} € TTC`);
  if (reste(remboursement.resteTtc, remboursement.resteHt)) bloque('remboursement', remboursement.resteTtc == null ? 'Remboursement à faire : TTC à vérifier' : `Reste à rembourser : ${remboursement.resteTtc.toFixed(2)} € TTC`);
  if (avoirsARattacher > 0) bloque('a_rattacher', `${avoirsARattacher} avoir(s) importé(s) à rattacher sur cette date`);
  const dispense = d <= TOLERANCE && !factureEmise;
  if (!dispense && !signe) bloque('avenant', 'Avenant signé à renseigner (case et lien)');
  return {cession: true, regime, commission: com, du: d, duTtc: tvaUniforme ? duTtc : null, tvaUniforme, facturation, avoir, encaissement, remboursement, avenantDispense: dispense, blocages, pret: !blocages.length};
}

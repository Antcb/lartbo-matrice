/**
 * 🧮 Calculs financiers : acomptes, solde, commission L'ArtBo, part partenaire, net.
 */
import { r2, eur2 } from './utils.js';
import { byId, setting, showCommissionPct } from './selectors.js';
import { normaliserRegles, tvaLigne, tvaTexte } from './tva-regles.js';
import { S } from './state.js';
import { commissionBase } from './corea.js';
import { avecMontant, operationsAnnulation, planAnnulation, relanceImpaye, suiviRegularisation } from './annulation-regles.js';

/** Lignes financières d'une date QUI COMPTENT : une ligne « hors calcul » (coproduction, import — v1.44) est gardée pour la traçabilité
 *  mais n'entre dans aucun calcul, indicateur, compte, rappel ni opération Pennylane. Même règle côté base : payment_is_emitted, rappels. */
export const counted = p => !!p && (p.hors_calcul == null || p.hors_calcul === '');
export function paymentsOf(showId){ return allPaymentsOf(showId).filter(counted); }
/** Toutes les lignes, y compris hors calcul (affichage de traçabilité seulement) */
export function allPaymentsOf(showId){ return S.db.show_payments.filter(p=>p.show_id===showId).sort((a,b)=>(a.sort||0)-(b.sort||0)); }
/** Coproduction (décision d'Anthony du 27/10/2026) : ni facture de cession, ni acompte, ni solde, ni commission générés ;
 *  seules ses opérations réelles, ajoutées à la main, comptent. Même règle côté base : on_show_confirmed, ensure_production_payments. */
export const isCoproduction = s => s?.contract_type === 'Co-Production';

export function payAmount(p){
  if (p.amount!=null && p.amount!=='') return Number(p.amount);
  const s = byId('shows', p.show_id); const fee = Number(s?.fee_ht)||0;
  if (p.kind==='cnm') return null;
  // §6 (05/12/2026, v2_19) : cachet non renseigné = montant NON calculable (null, « cachet à renseigner »), jamais 0 € ; même règle :
  // base payment_amount_for, Pennylane (montant refusé)
  if (s && (s.fee_ht==null || s.fee_ht==='') && (['artbo','partner','solde'].includes(p.kind) || (p.pct!=null && p.pct!==''))) return null;
  // production : solde pas encore émis = cession − TOUS les acomptes de la date, prévus et facturés (décision d'Anthony du
  // 10/11/2026, qui remplace la règle C1 du 26/10). Un solde émis garde son montant (jamais recalculé, §6.4).
  if (p.kind==='solde' && s && !isBookingShow(s) && !isInvoiced(p)) return soldeDue(p.show_id, p.id);
  // commission : % de la ligne > % de la date > % de l'artiste > Réglages selon le mode de la date (§6.3, v1.46a — plus de 0 ni de 15 en dur)
  // base : cachet HT, plus la part du résultat validée en coréalisation (rémunération brute de l'artiste, v1.51)
  if (p.kind==='artbo')   return Math.round(commissionBase(s) * (filled(p.pct) ? Number(p.pct) : showCommissionPct(s))) / 100;
  if (p.kind==='partner') return Math.round(commissionBase(s) * showCommissionPct(s) * (Number(p.pct ?? s.partner_pct)||0) / 100) / 100;
  if (p.kind==='cnm' || p.pct==null || p.pct==='') return null;
  return Math.round(fee * Number(p.pct)) / 100;
}

/**
 * Commission de PRODUCTION (lot D1, option B décidée par Anthony le 27/10) : un montant TOTAL dû (la ligne, unique par date)
 * et l'historique des VERSEMENTS réels (table commission_transfers : montant, date, référence).
 *  - déjà transféré = somme des versements ; reste = total − déjà transféré ; « versée » seulement quand le reste est nul ;
 *  - commission marquée versée avant ce lot, sans versement détaillé : versée en totalité à sa date (compatibilité).
 * Même règle côté base : commission_total, commission_transferred, déclencheurs de la migration v1.43.
 */
export const transfersOf = payId => (S.db.commission_transfers || []).filter(t => t.payment_id === payId)
  .sort((a, b) => String(a.transferred_at).localeCompare(String(b.transferred_at)) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
export const isProdCommission = p => !!p && p.kind === 'artbo' && !isBookingShow(byId('shows', p.show_id));
export function commissionState(p){
  const total = Math.round((payAmount(p) || 0) * 100) / 100, list = p ? transfersOf(p.id) : [];
  const legacy = !list.length && !!p?.paid_at;
  const transferred = legacy ? total : Math.round(list.reduce((t, x) => t + Number(x.amount || 0), 0) * 100) / 100;
  const remaining = Math.max(0, Math.round((total - transferred) * 100) / 100);
  return {total, transferred, remaining, transfers: list, legacy, full: transferred > 0 && remaining < 0.005, partial: transferred > 0 && remaining >= 0.005};
}

/**
 * (v1.80, demande d'Anthony du 01/12/2026) date passée en « Annulée » SANS fiche d'annulation (statut posé directement, ex. dates
 * historiques) : elle reste dans Production et dans les chiffres de l'année ; seules ses lignes réellement émises ou payées comptent
 * (jamais un montant seulement prévu, jamais le cachet initial — même principe que la décision 9 du 28/11/2026).
 */
export const annuleeSansFiche = s => !!s && s.status === 'Annulée' && !annulationOf(s.id);
export const compteDansTotaux = (p, s) => !annuleeSansFiche(s) || isInvoiced(p) || filled(p.paid_at);

export function netArtbo(s){
  const pays = paymentsOf(s.id).filter(p => compteDansTotaux(p, s));
  const a = pays.filter(p=>p.kind==='artbo').reduce((t,p)=>t+(payAmount(p)||0),0);
  const b = pays.filter(p=>p.kind==='partner').reduce((t,p)=>t+(payAmount(p)||0),0);
  return a-b;
}

export function payPct(p){
  const s = byId('shows', p.show_id);
  if (p.pct!=null) return p.pct;
  if (p.kind==='artbo') return s ? showCommissionPct(s) : null;
  if (p.kind==='partner') return s?.partner_pct;
  return null;
}

/** Montant PRÉVU au contrat (échéancier : fiche, mail, contrat) : saisi, ou % prévu × cachet — jamais le solde recalculé */
export function planAmount(p){
  if (p.amount!=null && p.amount!=='') return Number(p.amount);
  const fee = Number(byId('shows', p.show_id)?.fee_ht)||0;
  return p.pct==null || p.pct==='' ? null : Math.round(fee * Number(p.pct)) / 100;
}

/** Date en booking : L'ArtBo n'est qu'agent (règle d'Anthony du 26/10) */
export const isBookingShow = s => s?.prod_mode === 'booking';
/** Ligne suivie par L'ArtBo. En booking, seules sa commission et la part partenaire : les acomptes / soldes sont les factures de
 *  l'artiste à l'organisateur, gardés en base pour l'historique mais hors de tout affichage, calcul, relance ou rattachement. */
export const tracked = p => !!p && !(isBookingShow(byId('shows', p.show_id)) && !['artbo', 'partner'].includes(p.kind));

/** TVA : 5,5 % sur les cachets (cession, co-réalisation…), 20 % sur les commissions. Modifiable par date / par ligne. */
export const showVat = s => s?.vat_rate ?? 5.5;
/** Régime de TVA : la structure administrative de l'artiste fait référence (05/11/2026). En booking, c'est elle qui contractualise :
 *  « non soumise » alors que la date n'est pas à 0 % → à vérifier (TTC = HT attendu), jamais corrigé automatiquement. */
export const vatConflict = s => { if (s?.prod_mode !== 'booking') return false;
  const adm = byId('structures', byId('projects', s.project_id)?.admin_structure_id)?.admin;
  return /^\s*non\b/i.test(adm?.vat_subject || '') && Number(s.vat_rate ?? 5.5) !== 0; };

/** TVA d'une ligne. En production, la commission L'ArtBo n'est pas facturée (L'ArtBo se la verse) : pas de TVA. */
export const selfPaidCommission = p => p.kind === 'artbo' && byId('shows', p.show_id)?.prod_mode !== 'booking';
/** TVA d'une ligne (chantier v2, §10) : référence de la facture émise, TVA ou régime notés sur la ligne, TVA de la date (cachets),
 *  règle des Réglages selon les parties (factures pas encore émises), sinon taux par défaut « présumé ». Détail : js/tva-regles.js.
 *  Même règle côté base : public.payment_vat (migration 2026-12-03_v2_02_tva.sql). */
export const vatRules = () => normaliserRegles(setting('vat_rules')).regles;
export const vatInfo = p => { const s = byId('shows', p.show_id);
  const client = p.invoiced_customer_id ? (S.db.structures || []).find(x => String(x.pennylane_id || '') === String(p.invoiced_customer_id)) : null;   // client réel (Pennylane)
  return tvaLigne({p, show: s, project: byId('projects', s?.project_id), regles: vatRules(), emise: isInvoiced(p), ht: payAmount(p), interne: selfPaidCommission(p), destinataireReel: client?.id || null}); };
export const payVat = p => vatInfo(p).taux;
export const vatLabel = p => tvaTexte(vatInfo(p));
export const ttc = (ht, rate) => ht==null ? null : Math.round(ht * (1 + (Number(rate)||0)/100) * 100) / 100;

/** Facture émise (CONVENTIONS §6.3–6.4, Q4) : envoyée, payée, numérotée ou liée à Pennylane.
 *  Une facture émise n'est jamais modifiée automatiquement ni silencieusement. SEULE définition à utiliser.
 *  Exception (lot C1, décision du 26/10) : la commission d'une date en PRODUCTION n'est pas une facture (L'ArtBo se la verse) ;
 *  seul son versement (date) la fige — un ancien numéro saisi (celui de la facture d'acompte) ne la rend pas « émise ». */
const filled = v => v != null && String(v).trim() !== '';   // comme la base (btrim) : un numéro fait d'espaces ne compte pas
export const isInvoiced = p => !!(p && (selfPaidCommission(p) ? filled(p.paid_at) : EMITTED_FIELDS.some(k => filled(p[k]))));
/** Ce qui rend une facture « émise » : une fois rempli, aucun de ces champs ne s'efface (sinon la facture se déverrouillerait).
 *  Même règle côté base : déclencheur show_payments_emitted_guard (supabase/migrations/2026-10-24_v1.40_factures_emises.sql). */
export const EMITTED_FIELDS = ['sent_at', 'paid_at', 'invoice_number', 'pennylane_id'];
/** Date « engagée » : une de ses lignes porte une opération enregistrée (quel que soit le mode). Son mode ne change plus,
 *  ni directement ni par l'artiste (lot D1). Même règle côté base : show_has_financial_record. */
export const hasFinancialRecord = showId => paymentsOf(showId).some(p => EMITTED_FIELDS.some(k => filled(p[k])) || (p.kind === 'artbo' && transfersOf(p.id).length > 0));   // un versement de commission engage aussi la date (v1.43)
/** Champs qui figent une ligne : commission de production = seulement sa date de versement */
export const emittedFieldsOf = p => selfPaidCommission(p) ? ['paid_at'] : EMITTED_FIELDS;
/** Acompte : 'facture' (émis), 'prevu' (au contrat, pas encore facturé : déjà déduit du solde, reste dû) ; '' pour les autres lignes.
 *  Décision d'Anthony du 10/11/2026 : plus d'acompte « caduc » automatique quand le solde est facturé — il reste dû (même compte,
 *  mêmes relances) jusqu'à ce que l'utilisateur le retire (0 %). Même règle côté base : show_payments_caduc_guard (v1.61.1). */
export const acompteState = p => p?.kind !== 'acompte' ? '' : isInvoiced(p) ? 'facture' : 'prevu';
/** Acompte RETIRÉ par l'utilisateur (non facturé, 0 % ou 0 € : plus dû) : ni rappel ni étape de suivi. Même règle côté base :
 *  reminder_candidates (a_retire, migration v1.61.1). */
export const acompteRetire = p => p?.kind === 'acompte' && !isInvoiced(p)
  && (p.amount != null && p.amount !== '' ? Number(p.amount) === 0 : p.pct != null && p.pct !== '' && Number(p.pct) === 0);
/** Solde à facturer d'une date de production : cession − tous les acomptes de la date, prévus et facturés (jamais négatif ;
 *  décision du 10/11/2026). Même règle : base payment_amount_for, Pennylane montantAttendu.
 *  Protection (plusieurs lignes de solde sur une date, cas anormal que l'application ne crée pas) : les autres soldes émis ou
 *  saisis sont déduits, et seul le PREMIER solde calculé reçoit le reste — la cession n'est jamais comptée deux fois. */
export function soldeDue(showId, id = null){
  const pays = paymentsOf(showId), fee = Number(byId('shows', showId)?.fee_ht) || 0;
  const done = pays.filter(p => p.kind === 'acompte').reduce((t, p) => t + (payAmount(p) || 0), 0);
  const me = id && pays.find(p => p.id === id), others = pays.filter(p => p.kind === 'solde' && p.id !== id);
  const computed = q => !isInvoiced(q) && (q.amount == null || q.amount === '');
  const before = q => (q.sort || 0) < (me.sort || 0) || ((q.sort || 0) === (me.sort || 0) && String(q.id) < String(me.id));
  if (me && others.some(q => computed(q) && before(q))) return 0;
  const fixed = others.filter(q => !computed(q)).reduce((t, q) => t + (payAmount(q) || 0), 0);
  return Math.max(0, Math.round((fee - done - fixed) * 100) / 100);
}
/** Plusieurs lignes de solde sur une date : anomalie signalée (jamais corrigée automatiquement) */
export const multiSolde = showId => paymentsOf(showId).filter(p => p.kind === 'solde').length > 1;
/** Solde déjà facturé : aucun acompte ajouté ; un acompte non facturé peut seulement être retiré (0 %), §6.4 (10/11/2026) */
export const soldeInvoiced = showId => paymentsOf(showId).some(p => p.kind === 'solde' && isInvoiced(p));
/** (v1.68, décisions d'Anthony du 26/11/2026) Facture émise que l'on peut « Déverrouiller pour corriger » dans MATRICE : acompte,
 *  solde, autre ligne, commission en booking, part partenaire — payée ou non ; jamais une commission de production (pas une facture)
 *  ni une ligne hors calcul, ni un acompte / solde d'une date en booking (factures de l'artiste). Type de la ligne figé.
 *  Même règle côté base : facture_corriger. Le document Pennylane n'est jamais touché. */
export const FIXABLE_KINDS = ['acompte', 'solde', 'autre', 'artbo', 'partner'];
export const canFixInvoice = p => !!p && counted(p) && tracked(p) && FIXABLE_KINDS.includes(p.kind) && !selfPaidCommission(p) && isInvoiced(p);
/** Corrections enregistrées d'une ligne, la plus récente d'abord */
export const correctionsOf = id => (S.db.facture_corrections || []).filter(c => c.payment_id === id).sort((a, b) => String(b.at).localeCompare(String(a.at)));

/**
 * Avoirs Pennylane (v1.69, L1 du point 02 — décisions d'Anthony du 26/11/2026, D7) : Anthony les crée dans Pennylane ; MATRICE les
 * importe (« Synchroniser Pennylane », table pennylane_avoirs) et les affiche sous la facture d'origine. Un avoir n'est JAMAIS un
 * encaissement ni un remboursement : il réduit seulement ce qui reste dû sur la facture. Avoir « À rattacher » ou disparu de
 * Pennylane : affiché, jamais compté. Même règle côté base : avoir_couvert, reminder_candidates (migration v1.69) ; serveur :
 * supabase/functions/pennylane/regles.ts (planAvoir, encaissementPennylane).
 */
export const avoirsOf = payId => (S.db.pennylane_avoirs || []).filter(a => a.payment_id === payId && a.etat === 'rattache' && !a.gone_at && !a.facture_remplacee)
  .sort((a, b) => String(a.invoice_date || '').localeCompare(String(b.invoice_date || '')));
/**
 * (v1.71, L2b — décisions d'Anthony du 27/11/2026, 11 h 55) Documents rattachés à une ligne, tous affichés : ceux qui comptent
 * (avoirsOf) et ceux d'une facture REMPLACÉE par une réémission (option B : la ligne suit la facture réémise ; l'avoir de l'ancienne
 * facture reste visible mais ne réduit plus son net). Même règle : base avoir_couvert / reglement_couverture (facture_remplacee),
 * serveur regles.ts / index.ts.
 */
export const avoirsVisiblesOf = payId => (S.db.pennylane_avoirs || []).filter(a => a.payment_id === payId && a.etat === 'rattache' && !a.gone_at)
  .sort((a, b) => String(a.invoice_date || '').localeCompare(String(b.invoice_date || '')));
/** Factures d'origine remplacées par une réémission (gardées visibles, détachées comprises : historique) */
export const facturesRemplaceesOf = payId => (S.db.factures_remplacees || []).filter(f => f.payment_id === payId)
  .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
/** Documents classés « Hors MATRICE / sans objet » (motif obligatoire ; consultables, classement corrigeable) */
export const avoirsHorsMatrice = () => (S.db.pennylane_avoirs || []).filter(a => a.etat === 'hors_matrice' && !a.gone_at);
export const QUALIFICATIONS_AVOIR = {erreur_facturation: 'Erreur de facturation'};
/** (R3, décision du 27/11/2026) Virement groupé : cumul des affectations actives et reste non attribué (jamais négatif) */
export function virementGroupeEtat(v){
  const parts = (S.db.reglements || []).filter(r => r.virement_groupe_id === v.id && !r.annule_at);
  const attribue = Math.round(parts.reduce((t, r) => t + Number(r.montant_ttc || 0), 0) * 100) / 100;
  return {parts, attribue, reste: Math.round(Math.max(0, Number(v.montant_ttc) - attribue) * 100) / 100};
}
/** (décision d'Anthony du 26/11/2026, point 3) Avoir rattaché dont Pennylane indique maintenant une AUTRE facture d'origine (ou
 *  plus aucune) : écart persistant, à vérifier, jamais de nouveau rattachement automatique. Même règle : regles.ts origineEcart. */
export const origineEcart = a => {
  if (!a || a.etat !== 'rattache') return false;
  // (v1.71, décision du 27/11/2026, 16 h 16) rattachement MANUEL : écart seulement si Pennylane indique une origine qui le contredit —
  // ni l'origine connue ou confirmée au rattachement, ni la facture que la ligne suit (ou qu'elle a remplacée) ; origine absente : rien
  if (a.rattache_mode === 'manuel'){
    const o = a.credited_pennylane_id, l = byId('show_payments', a.payment_id);
    return filled(o) && String(o) !== String(a.rattache_origine ?? '') && String(o) !== String(l?.pennylane_id ?? '')
      && !(S.db.factures_remplacees || []).some(f => f.payment_id === a.payment_id && !f.detache_at && String(f.pennylane_id) === String(o));
  }
  return filled(a.rattache_origine) && String(a.rattache_origine) !== String(a.credited_pennylane_id ?? '');
};
export const avoirsAVerifier = () => (S.db.pennylane_avoirs || []).filter(a => !a.gone_at && origineEcart(a));
/** Avoirs que la synchronisation n'a pas pu rattacher seule (origine inconnue, absente de MATRICE ou ambiguë) */
export const avoirsARattacher = () => (S.db.pennylane_avoirs || []).filter(a => a.etat === 'a_rattacher' && !a.gone_at);
/** Montant HT couvert par les avoirs d'une ligne, plafonné au montant de la ligne */
export function avoirCouvert(p){
  const c = avoirsOf(p.id).reduce((t, a) => t + (Number(a.amount_ht) || 0), 0);
  return Math.round(Math.min(c, Math.max(0, payAmount(p) || 0)) * 100) / 100;
}
/** Facture émise entièrement couverte par ses avoirs (montant figé > 0, au moins un avoir) : plus due, ni « à envoyer » ni
 *  « paiement à vérifier », hors des impayés. Même règle que la base (reminder_candidates, colonne soldee : amount > 0,
 *  avoir_couvert > 0 et ≥ amount ; relecture v1.69, B1). */
export function soldeeParAvoir(p){
  if (!p || !isInvoiced(p) || !filled(p.amount) || !(Number(p.amount) > 0)) return false;
  const c = avoirsOf(p.id).reduce((t, a) => t + (Number(a.amount_ht) || 0), 0);
  return c > 0 && c >= Number(p.amount) - 0.005;
}
/**
 * (v1.70, L2a du point 02 — décisions d'Anthony du 26/11/2026, 18 h 47 : D10, E1 à E4, R1, R2) Encaissements et remboursements RÉELS,
 * un par mouvement (table reglements), en TTC : base du rapprochement bancaire (E2). Un avoir n'est jamais un encaissement (E3).
 * Paiement historique (date « Payée » notée sans mouvement enregistré) : lu tel quel — sa date, le montant de la ligne — sans aucune
 * écriture ni reconstitution (E1). Même règle côté serveur : supabase/functions/pennylane/regles.ts (planEncaissement, encaisseNet).
 */
export const reglementsOf = payId => (S.db.reglements || []).filter(r => r.payment_id === payId && !r.annule_at)
  .sort((a, b) => String(a.date || a.created_at || '').localeCompare(String(b.date || b.created_at || '')));
/** Toutes les saisies d'une ligne, annulées comprises (traçabilité, R2) */
export const reglementsTousOf = payId => (S.db.reglements || []).filter(r => r.payment_id === payId)
  .sort((a, b) => String(a.date || a.created_at || '').localeCompare(String(b.date || b.created_at || '')));
/** TTC de la facture d'une ligne et TTC de ses avoirs (montant TTC de Pennylane, sinon calculé avec la TVA de la ligne) */
export const factureTtc = p => { const v = vatInfo(p); return v.source === 'facture' ? v.ttcFacture : ttc(payAmount(p) || 0, v.taux) || 0; };   // v2 : TTC réellement facturé s'il est relevé
export const avoirsTtc = p => Math.round(avoirsOf(p.id).reduce((t, a) => t + (a.amount_ttc != null && a.amount_ttc !== '' ? Number(a.amount_ttc) : ttc(Number(a.amount_ht) || 0, payVat(p))), 0) * 100) / 100;
/** Équivalent HT d'un montant TTC de la ligne : affiché seulement s'il est fiable (TVA de la ligne connue, pas de doute de TVA sur la
 *  structure de l'artiste, E2) ; les calculs en HT (indicateurs, comptes) l'utilisent toujours, signalé « ≈ » s'il n'est pas fiable */
export const htFiable = p => !vatConflict(byId('shows', p.show_id));
const versHt = (p, v) => Math.round(v / (1 + (Number(payVat(p)) || 0) / 100) * 100) / 100;
/**
 * Mouvements réels d'une ligne, dans l'ordre : ceux enregistrés (faits) et, pour un paiement historique sans encaissement enregistré,
 * le paiement noté tel quel. sens +1 encaissement / −1 remboursement ; ttc et ht signés.
 */
export function mouvementsOf(p){
  const out = reglementsOf(p.id).filter(r => r.etat === 'fait').map(r => { const v = (r.sens === 'remboursement' ? -1 : 1) * Number(r.montant_ttc);
    return {date: r.date, ttc: v, ht: versHt(p, v), compte: r.compte || null, sens: r.sens, source: r.source, rapproche: !!r.transaction_id, historique: false, id: r.id}; });
  if (p.paid_at && !out.some(m => m.sens === 'encaissement'))
    out.unshift({date: p.paid_at, ttc: factureTtc(p), ht: payAmount(p) || 0, compte: p.payee || null, sens: 'encaissement', source: 'historique', rapproche: false, historique: true});
  return out;
}
const somme = (ms, k) => Math.round(ms.reduce((t, m) => t + (Number(m[k]) || 0), 0) * 100) / 100;
/** (décision d'Anthony du 26/11/2026, 20 h 54) Ligne qui a des encaissements enregistrés (non annulés) : sa date « Payée » découle
 *  des mouvements réels, jamais forcée à la main (même règle : déclencheur show_payments_paye_par_reglements) */
export const payeeParMouvements = p => reglementsOf(p.id).some(r => r.sens === 'encaissement' && r.etat === 'fait');
/** Encaissé réel net (encaissements − remboursements faits), TTC et équivalent HT */
export const encaisseTtc = p => somme(mouvementsOf(p), 'ttc');
export const encaisseHt = p => somme(mouvementsOf(p), 'ht');
/** Remboursements décidés pas encore faits (TTC) */
export const aRembourserTtc = p => Math.round(reglementsOf(p.id).filter(r => r.sens === 'remboursement' && r.etat === 'a_faire').reduce((t, r) => t + Number(r.montant_ttc), 0) * 100) / 100;
/** Facturé net après avoirs (TTC) d'une facture émise */
export const factureNetTtc = p => isInvoiced(p) ? Math.max(0, Math.round((factureTtc(p) - avoirsTtc(p)) * 100) / 100) : 0;
/** Reste dû TTC : rien si la ligne est notée payée (paiement conservé, E1) ; sinon facturé net − encaissé net */
export const resteDuTtc = p => !isInvoiced(p) || p.paid_at ? 0 : Math.max(0, Math.round((factureNetTtc(p) - encaisseTtc(p)) * 100) / 100);
/** Encaissé au-delà du net facturé (trop-perçu, ou facture réémise pas encore rattachée) : signalé, jamais remboursé d'office */
export const tropPercuTtc = p => isInvoiced(p) ? Math.max(0, Math.round((encaisseTtc(p) - factureNetTtc(p) - aRembourserTtc(p)) * 100) / 100) : 0;
/** Reste dû HT d'une facture émise (indicateurs) : ligne notée payée → 0 ; sans mouvement enregistré → montant − avoirs (v1.69) ;
 *  avec mouvements → équivalent HT du reste dû TTC */
export const resteDu = p => p.paid_at ? 0 : !reglementsOf(p.id).length ? Math.max(0, Math.round(((payAmount(p) || 0) - avoirCouvert(p)) * 100) / 100)
  : versHt(p, resteDuTtc(p));
/** (décision E3) Les cinq montants d'une date, toujours distincts : reste contractuel (cession − encaissé sur acomptes / soldes),
 *  facturé net après avoirs, encaissé réel, reste dû, reste à rembourser — en TTC, HT fiable à côté quand il l'est */
export function restesDate(s){
  const suivies = paymentsOf(s.id).filter(p => ['acompte', 'solde', 'autre'].includes(p.kind)), bill = suivies.filter(p => BILL_KINDS.includes(p.kind));
  const tot = (ls, f) => Math.round(ls.reduce((t, p) => t + f(p), 0) * 100) / 100;
  const fee = Number(s.fee_ht) || 0, feeTtc = ttc(fee, showVat(s)) || 0;
  return {contratHt: Math.max(0, Math.round((fee - tot(bill, encaisseHt)) * 100) / 100), contratTtc: Math.max(0, Math.round((feeTtc - tot(bill, encaisseTtc)) * 100) / 100),
    factureNet: tot(suivies, factureNetTtc), encaisse: tot(suivies, encaisseTtc), resteDu: tot(suivies, resteDuTtc), aRembourser: tot(suivies, aRembourserTtc),
    trop: tot(suivies, tropPercuTtc), fiable: !vatConflict(s), emis: suivies.some(isInvoiced)};
}

/** (v1.72, L3) Fiche d'annulation ACTIVE d'une date (jamais plus d'une : index annulations_active), sinon null */
export const annulationOf = showId => (S.db.annulations || []).find(a => a.show_id === showId && !a.retablie_at) || null;
/** (v1.72, décision 1 d'Anthony du 28/11/2026) Date ENGAGÉE : contrat signé, facture émise, encaissement, commission versée ou dépense
 *  engagée même non payée (pièce, montant réel ou paiement). Son passage en « Annulée » passe par « Annuler la date » ; « Sans Suite »
 *  y est refusé. Même règle côté base : show_engagee (garde shows_annulation_guard). */
export const depenseEngagee = l => filled(l.amount) || filled(l.paid_at) || filled(l.reimbursed_at) || filled(l.doc_number) || filled(l.file_path);
export const dateEngagee = s => !!s && (filled(s.contract_signed)
  || paymentsOf(s.id).some(p => isInvoiced(p) || (p.kind === 'artbo' && transfersOf(p.id).length > 0))
  || (S.db.reglements || []).some(r => r.show_id === s.id && r.etat === 'fait' && !r.annule_at)
  || (S.db.budget_lines || []).some(l => l.show_id === s.id && depenseEngagee(l)));
/** Montant total dû après annulation (HT) d'une cession annulée, sinon null (date active, booking, coproduction, coréalisation) */
export const montantDuApresAnnulation = s => { const a = s && annulationOf(s.id); return a && avecMontant(a.regime) && filled(a.montant_du_ht) ? Number(a.montant_du_ht) : null; };

/**
 * (v1.72, L3) État d'une date annulée (fiche active) : montant dû, facturé net après avoirs, reste à facturer (porté par les lignes
 * recalculées, sinon « sans ligne »), facturé au-delà (avoir à émettre), encaissé HT, encaissé au-delà, relance d'impayé gardée ou
 * suspendue (« À régulariser »). Rien n'est créé : affichage et relances seulement. Même règle côté base : annulation_relance_impaye.
 */
export function etatAnnulation(s){
  const a = s && annulationOf(s.id); if (!a) return null;
  // (v1.74, L8) coréalisation : montant dû = minimum garanti retenu, comme une cession ; (L6) l'indemnité a sa propre ligne, hors du
  // plan des lignes de cession (montant de cession = montant dû − indemnité) — même calcul côté base : annulation_appliquer
  const regime = a.regime, du = avecMontant(regime) && filled(a.montant_du_ht) ? Number(a.montant_du_ht) : null, booking = regime === 'booking';
  const bill = paymentsOf(s.id).filter(p => ['acompte', 'solde', 'autre'].includes(p.kind));
  const ind = a.indemnite_payment_id ? bill.find(p => p.id === a.indemnite_payment_id) : null, indHt = filled(a.indemnite_ht) ? Number(a.indemnite_ht) : 0;
  const billC = bill.filter(p => p !== ind);
  const plan = planAnnulation({du: Math.max(0, r2((du ?? 0) - indHt)), lignes: billC.map(p => ({id: p.id, kind: p.kind, sort: p.sort, emise: isInvoiced(p), montant: payAmount(p) || 0, avoir: avoirCouvert(p)}))});
  const aEmettre = r2(billC.filter(p => !isInvoiced(p) && p.annulation !== 'abandonnee').reduce((t, p) => t + (payAmount(p) || 0), 0));
  // facturé net de TOUTES les lignes (indemnité comprise) face au montant dû total — comme annulation_depasse et annulation_suivi
  const netTout = r2(bill.filter(isInvoiced).reduce((t, p) => t + Math.max(0, (payAmount(p) || 0) - Math.min(avoirCouvert(p), Math.max(0, payAmount(p) || 0))), 0));
  const indAFaire = ind && !isInvoiced(ind) ? payAmount(ind) || 0 : 0;
  const encaisse = r2(bill.reduce((t, p) => t + encaisseHt(p), 0));
  // factures relancées (impayé) : celles de la cession, ou la facture de commission en booking
  const relancees = paymentsOf(s.id).filter(p => (booking ? p.kind === 'artbo' : ['acompte', 'solde', 'autre'].includes(p.kind)) && isInvoiced(p) && p.sent_at && !p.paid_at && !p.reminders_paused && !soldeeParAvoir(p));
  const reclame = r2(relancees.reduce((t, p) => t + resteDu(p), 0));
  const rel = relanceImpaye({regime: avecMontant(regime) ? 'cession' : regime, du, encaisseHt: encaisse, reclameHt: reclame});
  // (v1.72.3) qui doit payer qui : facture à émettre, paiement attendu, avoir à émettre, remboursement TTC, commission (non due → à
  // régulariser si déjà facturée ou versée) — affichage seulement, rien n'est créé (js/annulation-regles.js operationsAnnulation)
  const com = paymentsOf(s.id).find(p => p.kind === 'artbo'), cs = com && !booking ? commissionState(com) : null;
  let comInfo;
  const tvaUniforme = bill.every(p => Number(payVat(p)) === Number(showVat(s)));
  const ops = operationsAnnulation({regime: avecMontant(regime) ? 'cession' : regime, du, tva: showVat(s), tvaUniforme, encaisseHt: encaisse, factureNetHt: netTout,
    factureNetTtc: r2(bill.reduce((t, p) => t + factureNetTtc(p), 0)), encaisseTtc: r2(bill.reduce((t, p) => t + encaisseTtc(p), 0)),
    rembourseSaisiTtc: r2(bill.reduce((t, p) => t + aRembourserTtc(p), 0)), resteAFacturerHt: du == null ? 0 : r2(plan.resteAFacturer + indAFaire),
    commission: comInfo = {existe: !!com && regime !== 'coprod', statut: a.commission, montant: com ? payAmount(com) || 0 : 0, facturee: !!com && !selfPaidCommission(com) && isInvoiced(com),
      versee: !!com && (booking ? filled(com.paid_at) : (cs.transferred > 0.005 || filled(com.paid_at))), verse: cs ? cs.transferred : (com && filled(com.paid_at) ? payAmount(com) || 0 : 0),
      // (v1.74, L5) montant retenu ; booking : facture de commission nette d'avoirs (émise) et encaissé — même calcul : annulation_suivi
      retenue: filled(a.commission_retenue_ht) ? Number(a.commission_retenue_ht) : null,
      factureNetHt: com && booking && isInvoiced(com) ? Math.max(0, r2((payAmount(com) || 0) - Math.min(avoirCouvert(com), Math.max(0, payAmount(com) || 0)))) : 0,
      encaisseHt: com && booking ? encaisseHt(com) : 0,
      restitue: com && !booking ? r2((S.db.commission_restitutions || []).filter(r => r.payment_id === com.id && !r.annule_at).reduce((t, r) => t + Number(r.montant || 0), 0)) : 0}});
  return {a, regime, du, factureNet: du == null ? null : netTout, resteAFacturer: du == null ? null : r2(plan.resteAFacturer + indAFaire), aEmettre: r2(aEmettre + indAFaire),
    indemnite: ind ? {ligne: ind, ht: indHt, tva: a.indemnite_tva} : null,
    resteSansLigne: du == null ? 0 : Math.max(0, r2(plan.resteAFacturer - aEmettre)), depassement: du == null ? 0 : Math.max(0, r2(netTout - du)),
    encaisse, encaisseAuDela: du == null ? 0 : Math.max(0, r2(encaisse - du)), reclame, relancees, relanceGardee: rel.garde, encore: rel.encore, ops,
    // (v1.73, L4) suivi des régularisations et conditions de clôture — même calcul côté base : annulation_suivi
    suivi: suiviRegularisation({regime, du, tva: showVat(s), tvaUniforme,
      factureBrutHt: r2(bill.filter(isInvoiced).reduce((t, p) => t + Math.max(0, payAmount(p) || 0), 0)), avoirsHt: r2(bill.filter(isInvoiced).reduce((t, p) => t + avoirCouvert(p), 0)),
      encaisseHt: encaisse, encaisseTtc: r2(bill.reduce((t, p) => t + encaisseTtc(p), 0)),
      rembourseFaitTtc: r2(bill.reduce((t, p) => t + reglementsOf(p.id).filter(r => r.sens === 'remboursement' && r.etat === 'fait').reduce((x, r) => x + Number(r.montant_ttc), 0), 0)),
      rembourseAFaireTtc: r2(bill.reduce((t, p) => t + aRembourserTtc(p), 0)), factureEmise: bill.some(isInvoiced),
      avoirsARattacher: avoirsARattacher().filter(x => x.show_id === s.id).length, avenant: {signe: !!a.avenant_signe, lien: a.avenant_lien}, commission: comInfo}),
    // état du dossier : régularisé (clôturé par la base), prêt à clôturer, ou à régulariser
    get dossier(){ return a.cloture_at ? 'regularise' : this.suivi.pret ? 'pret' : 'a_regulariser'; }};
}

/** (v1.72, ajustement du 28/11/2026, 13 h 25) Création refusée : aucune ligne de facturation (acompte, solde, autre) sur une date
 *  annulée avec une fiche active — le montant dû se change par « Corriger l'annulation ». Même règle côté base :
 *  show_payments_annulation_guard (insert). Appelée par data.insertRow pour TOUTE création. */
export function insertBlocked(table, values){
  if (table === 'show_payments' && ['acompte', 'solde', 'autre'].includes(values?.kind) && annulationOf(values.show_id))
    return 'Date annulée : aucune ligne de facturation (acompte, solde, autre ligne) ne s’y ajoute ; passe par « Corriger l’annulation ».';
  return '';
}

/** Pourquoi une ligne de facturation ne peut plus changer ('' = modifiable) */
export function billLockReason(p){
  if (!p) return '';
  // (v1.72) ligne non émise fixée par l'annulation de la date : seulement par « Corriger l'annulation » (garde de la base aussi)
  if (p.annulation && !isInvoiced(p)) return p.annulation === 'abandonnee' ? 'Ne doit plus être émise (date annulée) : passe par « Corriger l’annulation ».' : 'Montant fixé par l’annulation de la date : passe par « Corriger l’annulation ».';
  if (isInvoiced(p)) return selfPaidCommission(p) ? 'Commission déjà versée : elle ne se modifie plus.' : 'Facture déjà émise (envoyée, numérotée, dans Pennylane ou payée) : elle ne se modifie plus.';
  // solde facturé : un acompte NON facturé reste modifiable pour être retiré (0 %, ou supprimé) — seul ce changement est permis
  // (acompteRetireOnly, appelé par changeBlocked) ; décision d'Anthony du 10/11/2026
  // commission de production versée en partie (lot D1) : son total est figé dès le premier versement (base : show_payments_commission_lock)
  if (p.kind === 'artbo' && transfersOf(p.id).length) return 'Commission en partie versée : son montant total ne se modifie plus (note les versements restants).';
  return '';
}

/** Solde déjà facturé (production) : un acompte non facturé ne peut plus que se RETIRER — % à 0 (montant vide ou 0) ; tout autre
 *  changement de son %, de son montant, de sa TVA, de sa date ou de son type est refusé (le solde émis, figé, ne se réadapte plus). */
function acompteRetireOnly(row, patch){
  if (row.kind !== 'acompte' || isInvoiced(row) || isBookingShow(byId('shows', row.show_id)) || !soldeInvoiced(row.show_id)) return '';
  const zero = v => v == null || v === '' || Number(v) === 0;
  const retire = !['vat_rate', 'vat_regime', 'show_id', 'kind'].some(k => k in patch && !sameVal(patch[k], row[k]))
    && 'pct' in patch && Number(patch.pct) === 0 && patch.pct !== null && patch.pct !== '' && zero('amount' in patch ? patch.amount : row.amount);
  return retire ? '' : 'Le solde de cette date est déjà facturé : un acompte non facturé peut seulement être retiré (0 %).';
}
const sameVal = (a, b) => (a == null || a === '' ? null : Number.isFinite(Number(a)) ? Number(a) : a) === (b == null || b === '' ? null : Number.isFinite(Number(b)) ? Number(b) : b);
/** GARDE-FOU CENTRAL (appelé par data.save pour TOUT enregistrement) : refuse un changement qui modifierait une facture émise,
 *  directement (montant, %, TVA de la ligne) ou par la date dont son montant dépend (cachet, TVA, % de commission ou de partenaire).
 *  patch = null : SUPPRESSION (appel de data.remove) — une ligne verrouillée, ou une date qui porte une facture émise
 *  (la base efface en chaîne ses factures et son budget), ne se supprime pas.
 *  Renvoie le message à afficher, '' si le changement est permis. CONVENTIONS §6.3–6.5 (Q4, Q5). */
/** Pièce gardée « à rattacher » (facture de vente déposée sans ligne sûre) : pas encore référencée par une ligne */
const pieceFree = a => !S.db.show_payments.some(p => p.file_path === a.path) && !S.db.budget_lines.some(l => l.file_path === a.path);
export const pieceShowId = a => (/^budget\/([^/]+)\//.exec(a.path || '') || [])[1];
/** Pièces à rattacher d'une date */
export const piecesToAttach = s => !s ? [] : S.db.attachments.filter(a => pieceShowId(a) === s.id && pieceFree(a));
/** Toutes les pièces à rattacher (dates supprimées ou hors de la liste Production comprises : jamais introuvables) */
export const allPiecesToAttach = () => S.db.attachments.filter(a => { const id = pieceShowId(a); return id && !id.startsWith('projet-') && pieceFree(a); });

/** Lignes dont le montant est figé dès qu'elles sont émises / versées (lot D1) : la CNM n'a pas de montant calculé */
export const FROZEN_KINDS = ['acompte', 'solde', 'autre', 'artbo', 'partner'];
/**
 * Complément d'un enregistrement (appelé par data.save) : quand une ligne DEVIENT émise ou versée — facture d'acompte / de solde
 * envoyée, payée, numérotée ou liée à Pennylane ; commission ou part partenaire versée — son montant calculé à ce moment-là est
 * enregistré et ne bougera plus jamais, même si le cachet ou un % change ensuite (lot C1 pour le solde, lot D1 pour toutes).
 * Un montant déjà saisi à la main est gardé tel quel. Même règle côté base : déclencheur show_payments_freeze (migration v1.42).
 */
export function freezeOnEmit(table, id, patch){
  if (table !== 'show_payments' || !patch) return {};
  const row = byId('show_payments', id);
  if (!row || !FROZEN_KINDS.includes(row.kind) || isInvoiced(row) || (row.amount != null && row.amount !== '') || 'amount' in patch) return {};
  if (!isInvoiced({...row, ...patch})) return {};
  const s = byId('shows', row.show_id);
  if (s?.fee_ht == null || s.fee_ht === '') return {};   // cession pas encore saisie : rien à figer (jamais un montant figé à 0 €)
  if (row.kind === 'solde' && multiSolde(row.show_id)) return {};   // plusieurs soldes (anomalie signalée) : rien n'est figé automatiquement
  const amount = row.kind === 'solde' && !isBookingShow(s) ? soldeDue(row.show_id, row.id) : payAmount(row);
  return amount == null ? {} : {amount};
}
/** Date qui a des lignes déjà émises ou versées : un changement de cachet / % / mode mérite un avertissement (lot D1) */
export const emittedLinesOf = showId => paymentsOf(showId).filter(p => FROZEN_KINDS.includes(p.kind) && (isInvoiced(p) || (p.kind === 'artbo' && transfersOf(p.id).length)));

/** Recette qualifiée d'une coproduction au résultat clôturé : verrouillée (même règle que la base : result_lock_payments, v1.51) */
const closedReceiptLock = (p, patch) => { const s = p && byId('shows', p.show_id);
  if (!s?.result_closed_at || (p.coprod_role == null && (patch == null || patch.coprod_role == null))) return '';
  if (patch === null || ['coprod_role', 'coprod_holder', 'amount', 'pct', 'kind', 'show_id'].some(k => k in patch && String(patch[k] ?? '') !== String(p[k] ?? '')))
    return 'Résultat clôturé : les recettes qualifiées de cette date sont verrouillées. Rouvre le résultat (avec un motif) pour les modifier.';
  return ''; };
/**
 * Suppression et archivage d'une date (v1.60.3) : {blocked: refus de suppression, archiveBlocked: refus d'archivage}, dans
 * l'ordre et avec les textes de la base (show_deletion_state, migration v1.60.3). Une date dont la suppression est refusée
 * mais l'archivage permis (devis ou document Pennylane, lignes hors calcul…) peut être archivée (réponse d'Anthony du 07/11).
 */
export function showRemovalState(id){
  const s = byId('shows', id), pays = allPaymentsOf(id), blocked = [], archiveBlocked = [], pl = (n, w) => n > 1 ? w + 's' : w;
  if (s?.result_closed_at){
    blocked.push('Le résultat de cette date est clôturé : rouvre-le d’abord (bouton « Rouvrir », avec un motif), puis supprime la date.');
    archiveBlocked.push('Le résultat de cette date est clôturé : rouvre-le d’abord (bouton « Rouvrir », avec un motif).'); }
  if (s?.archived_at) archiveBlocked.push('Cette date est déjà archivée.');
  if (pays.some(p => !counted(p))) blocked.push('Cette date garde des lignes hors calcul (traçabilité) : elle ne se supprime pas.');
  // comme la base : lors de la suppression en chaîne, la date n'existe plus pour le déclencheur, qui applique la définition
  // complète — une commission de production numérotée (historique) empêche donc aussi la suppression de sa date
  if (hasFinancialRecord(id)){
    blocked.push('Cette date a des factures émises : elle ne se supprime pas (ses factures et son budget seraient effacés avec elle).');
    archiveBlocked.push('Cette date a des factures émises ou des versements : elle reste dans les listes, les comptes et les relances (pas d’archivage).'); }
  if (filled(s?.pennylane_quote_id) || filled(s?.pennylane_quote_url) || pays.some(p => filled(p.pennylane_url)))
    blocked.push('Cette date est liée à un document Pennylane (devis ou facture) : elle ne se supprime pas (rien n’est jamais supprimé dans Pennylane, le document resterait sans sa date).');
  const known = S.db.pennylane_a_rattacher.filter(r => r.show_id === id), n = known.length;
  if (n) blocked.push(`Cette date a ${n} ${pl(n, 'facture')} Pennylane ${pl(n, 'connue')} de la synchronisation (à rattacher, rattachée ou annulée) : elle ne se supprime pas.`);
  if (known.some(r => !r.resolved_at && !r.cancelled_at)) archiveBlocked.push('Cette date a une facture Pennylane à rattacher : rattache-la d’abord (onglet Factures).');
  if (S.db.pennylane_rattachements.some(r => r.show_id === id)) blocked.push('Cette date a un historique de rattachement de factures Pennylane : elle ne se supprime pas (traçabilité).');
  // pièces gardées « à rattacher » : la date ne se supprime pas tant qu'elles n'ont pas été rattachées (décision d'Anthony du 25/10)
  const k = piecesToAttach(s).length;
  if (k){ blocked.push(`Cette date a ${k} ${pl(k, 'pièce')} à rattacher (onglet Factures) : rattache-${k > 1 ? 'les' : 'la'} avant de supprimer la date.`);
    archiveBlocked.push(`Cette date a ${k} ${pl(k, 'pièce')} à rattacher (onglet Factures) : rattache-${k > 1 ? 'les' : 'la'} d’abord.`); }
  return {blocked, archiveBlocked};
}
export function changeBlocked(table, id, patch){
  if (table === 'show_payments'){ const why = closedReceiptLock(byId('show_payments', id), patch); if (why) return why; }
  if (patch === null){
    if (table === 'show_payments' && !counted(byId('show_payments', id))) return 'Ligne hors calcul (gardée pour la traçabilité) : elle ne se supprime pas.';
    // suppression d'une date : refus de showRemovalState (même ordre et mêmes textes que la base, v1.60.3)
    if (table === 'shows') return showRemovalState(id).blocked[0] || '';
    if (table === 'show_payments'){ const why = billLockReason(byId('show_payments', id)); return why && why.replace('ne se modifie plus', 'ne se supprime pas').replace('ne peuvent plus changer', 'ne se suppriment plus'); }
    return '';
  }
  if (!patch) return '';
  if (table === 'show_payments'){
    const row = byId('show_payments', id);
    if (!row) return '';
    if (!counted(row)) return 'Ligne hors calcul (gardée pour la traçabilité) : elle ne se modifie plus.';
    const blank = v => v == null || String(v).trim() === '';
    // facture émise : ni numéro, ni date d'envoi, ni date de paiement, ni identifiant Pennylane ne s'efface (pas de déverrouillage)
    // commission de production versée en partie (lot D1) : « versée » seulement quand tout est transféré — une date de versement
    // ne remplace pas le versement du reste. Même règle côté base : show_payments_commission_lock (migration v1.43)
    if (isProdCommission(row) && transfersOf(row.id).length && 'paid_at' in patch && !blank(patch.paid_at) && blank(row.paid_at)){
      const st = commissionState(row);
      if (st.remaining >= 0.005) return `Commission versée en partie : note le versement du reste (${eur2(st.remaining)}) au lieu d’une date de versement.`;
    }
    // (v1.72) ligne qui ne doit plus être émise (date annulée) : ni numéro, ni envoi, ni paiement, ni lien Pennylane (base : show_payments_annulation_guard)
    if (row.annulation === 'abandonnee' && EMITTED_FIELDS.some(k => k in patch && !blank(patch[k]))) return 'Cette ligne ne doit plus être émise (date annulée) : corrige d’abord l’annulation.';
    if (isInvoiced(row) && emittedFieldsOf(row).some(k => k in patch && !blank(row[k]) && blank(patch[k])))
      return 'Facture déjà émise : son numéro, sa date d’envoi, sa date de paiement et son identifiant Pennylane ne s’effacent pas (une régularisation se décide à part).';
    // (v1.61.1, décision d'Anthony du 10/11/2026) plus d'acompte « caduc » : un acompte non facturé reste dû et peut s'émettre
    // même après le solde (la base ne le refuse plus : show_payments_caduc_guard)
    // (v1.72) ligne rattachée par changement de date ou de nature à une date annulée : même refus qu'une création (insertBlocked)
    if (['show_id', 'kind'].some(k => k in patch && !sameVal(patch[k], row[k]))){ const why = insertBlocked('show_payments', {...row, ...patch}); if (why) return why; }
    // (v2, §10) TTC réellement facturé : relevé dans Pennylane par la synchronisation seulement (base : show_payments_tva_guard)
    if (['invoiced_ttc', 'invoiced_ht', 'invoiced_customer_id'].some(k => k in patch && !sameVal(patch[k], row[k]))) return 'Le montant réellement facturé se relève dans Pennylane (synchronisation) : il ne se saisit pas ici.';
    if (!['amount', 'pct', 'vat_rate', 'vat_regime', 'show_id', 'kind'].some(k => k in patch && !sameVal(patch[k], row[k]))) return '';
    return billLockReason(row) || acompteRetireOnly(row, patch);
  }
  // mode d'une date engagée (lot D1, décisions du 26/10) : jamais changé — même définition large que la suppression d'une date.
  // Même règle côté base : shows_frozen_guard, project_mode_to_shows, show_follow_project_mode (show_has_financial_record)
  if (table === 'shows' && 'prod_mode' in patch && !sameVal(patch.prod_mode, byId('shows', id)?.prod_mode) && hasFinancialRecord(id))
    return 'Cette date a des opérations financières enregistrées (facture, versement, numéro ou lien Pennylane) : son mode booking / production ne change plus. Une régularisation se décide à part.';
  // TVA d'une date (lot D1, point 7) : refusée dès qu'une facture émise dépend de la TVA de la date (ligne sans TVA propre,
  // hors commissions et parts à 20 %) — même règle que la base (shows_frozen_guard), même si le TTC calculé ne change pas
  if (table === 'shows' && 'vat_rate' in patch && !sameVal(patch.vat_rate, byId('shows', id)?.vat_rate)
      && paymentsOf(id).some(p => isInvoiced(p) && !filled(p.vat_rate) && !['artbo', 'partner'].includes(p.kind)))
    return 'Des factures de cette date sont déjà émises avec la TVA de la date : la TVA ne change plus (leur montant TTC changerait). Une régularisation se décide à part.';
  // corea_share / contract_type : base de la commission en coréalisation (MG + part validée, v1.51)
  if (table === 'shows' && ['fee_ht', 'vat_rate', 'artbo_pct', 'partner_pct', 'prod_mode', 'corea_share', 'contract_type'].some(k => k in patch)){   // prod_mode : TVA de la commission
    const s = byId('shows', id), lines = s ? paymentsOf(id).filter(isInvoiced) : [];
    if (!lines.length) return '';
    const values = () => JSON.stringify(lines.map(p => { const a = payAmount(p); return [a, ttc(a, payVat(p))]; }));
    const before = values(), keep = {};
    Object.keys(patch).forEach(k => { keep[k] = s[k]; });
    Object.assign(s, patch);
    const after = values();
    Object.assign(s, keep);                                   // simulation seulement : la date reste inchangée
    if (before !== after) return 'Des factures de cette date sont déjà émises : ce changement (cachet, TVA, % ou mode booking / production) modifierait leur montant. Il est refusé ; une régularisation se décide à part.';
  }
  return '';
}

/** Lignes qui facturent le cachet (acomptes, solde) : ensemble, 100 % du cachet au plus. Commissions, taxe CNM et « autres » à part. */
export const BILL_KINDS = ['acompte', 'solde'];
/** % du cachet d'une ligne AU CONTRAT : saisi, ou déduit du montant HT saisi (conditions, mail, fiche, contrat) */
export function billPct(p){
  const fee = Number(byId('shows', p.show_id)?.fee_ht) || 0;
  if (p.amount != null && p.amount !== '' && fee) return Number(p.amount) / fee * 100;   // montant saisi : il fait foi
  return p.pct != null && p.pct !== '' ? Number(p.pct) : null;
}
/** Solde de production pas encore émis : son montant est calculé (cession − acomptes de la date, décision du 10/11/2026) */
export const soldeComputed = p => !!p && p.kind === 'solde' && !isInvoiced(p) && (p.amount == null || p.amount === '') && !isBookingShow(byId('shows', p.show_id));
/** % RÉEL d'une ligne dans l'onglet Factures : pour un solde calculé, sa part effective (pas le % prévu au contrat) */
export function billedPct(p){
  if (!soldeComputed(p)) return billPct(p);
  const fee = Number(byId('shows', p.show_id)?.fee_ht) || 0;
  return fee ? payAmount(p) / fee * 100 : null;
}
/** Total des factures d'une date face au cachet */
export function billingOf(s){
  // tous les acomptes (prévus et facturés) + le solde = le cachet (décision du 10/11/2026 : le solde n'en compte plus le reste)
  const all = paymentsOf(s.id).filter(p => BILL_KINDS.includes(p.kind));
  const lines = all, planned = all.filter(p => acompteState(p) === 'prevu');
  const sum = (list, f) => r2(list.reduce((t, p) => t + (f(p) || 0), 0));
  // (v1.72) date annulée (cession) : acomptes + solde = le montant dû après annulation (cachet initial gardé à part)
  const du = montantDuApresAnnulation(s), ht = sum(lines, payAmount), fee = du ?? (Number(s.fee_ht) || 0);
  return {lines, ht, ttc: sum(lines, p => ttc(payAmount(p), payVat(p))), fee, feeTtc: ttc(fee, showVat(s)) || 0, annule: du != null, cachetInitial: Number(s.fee_ht) || 0,
    pct: fee ? r2(ht / fee * 100) : 0, gap: r2(fee - ht),
    sentHt: sum(lines.filter(p => p.sent_at), payAmount), paidHt: sum(lines, encaisseHt),   // (v1.70) encaissé réel, historique lu tel quel
    otherHt: sum(paymentsOf(s.id).filter(p => p.kind === 'autre'), payAmount),
    planned, plannedHt: sum(planned, payAmount)};
}

/**
 * Indicateurs financiers (décision d'Anthony du 26/10, lot C1) — à ne JAMAIS additionner entre eux :
 *  ① resteProd : reste à encaisser sur les contrats de production = Σ (cession − encaissé), par date ;
 *  ② impayesProd : factures d'acompte / de solde de production émises et non réglées ;
 *  ③ commissionsBooking : factures de commission booking émises et non réglées.
 * Les factures de l'artiste sur une date booking n'entrent dans aucun des trois.
 */
export function financeOf(shows){
  const out = {resteProd: 0, impayesProd: 0, commissionsBooking: 0, datesProd: 0, factures: 0, commissions: 0};
  for (const s of shows){
    const pays = paymentsOf(s.id);
    if (isBookingShow(s)){
      // (v1.69) avoirs : seule la part non couverte reste due ; une facture soldée par avoir n'est plus impayée
      const due = pays.filter(p => p.kind === 'artbo' && isInvoiced(p) && !p.paid_at && resteDu(p) > 0);
      out.commissionsBooking += due.reduce((t, p) => t + resteDu(p), 0); out.commissions += due.length;
      continue;
    }
    const bill = pays.filter(p => BILL_KINDS.includes(p.kind));
    const cashed = bill.reduce((t, p) => t + encaisseHt(p), 0);   // (v1.70, E3) encaissé réel ; paiement historique lu tel quel (E1)
    // coproduction : pas de cession à encaisser ; seules ses factures réelles (s'il y en a) restent à encaisser (27/10/2026), moins
    // leurs encaissements partiels (v1.70, réponse d'Anthony du 26/11 : un encaissement partiel compte partout, en équivalent HT)
    // (v1.72, décision 9) date annulée : cession → montant dû après annulation (jamais le cachet initial) ; coproduction / coréalisation
    // annulées (sans calcul, L8) → seulement les factures réelles restant dues
    const du = montantDuApresAnnulation(s), sansCalcul = isCoproduction(s) || ((!!annulationOf(s.id) || annuleeSansFiche(s)) && du == null);
    out.resteProd += du != null ? Math.max(0, du - cashed) : sansCalcul ? bill.filter(p => !p.paid_at && compteDansTotaux(p, s)).reduce((t, p) => t + Math.max(0, (payAmount(p) || 0) - encaisseHt(p)), 0) : Math.max(0, (Number(s.fee_ht) || 0) - cashed); out.datesProd++;
    const due = bill.filter(p => isInvoiced(p) && !p.paid_at && resteDu(p) > 0);   // (v1.69) avoirs déduits
    out.impayesProd += due.reduce((t, p) => t + resteDu(p), 0); out.factures += due.length;
  }
  for (const k of ['resteProd', 'impayesProd', 'commissionsBooking']) out[k] = r2(out[k]);
  return out;
}

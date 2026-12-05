/**
 * 💶 Budget d'une date et compte dédié d'un artiste.
 *
 * Une date en production : le cachet HT arrive sur le compte dédié (ex. « Compte The Locos L'ArtBo »),
 * on en retire la commission L'ArtBo et les dépenses (HT ; salaires : coût total), le reste revient à l'artiste
 * (ligne « Solde artiste », versée à Pipi pour The Locos).
 * Chaque ligne a un montant prévu (saisi ou calculé) et un montant réel (lu sur la pièce) ; elle est « payée » quand paid_at est rempli.
 * Une date cochée « booking uniquement » (prod_mode = booking) n'a pas de budget : seulement la facture de commission.
 */
import { r2 } from './utils.js';
import { montantDuApresAnnulation, commissionState, encaisseHt, isBookingShow, isCoproduction, isInvoiced, mouvementsOf, payAmount, paymentsOf, reglementsOf, resteDu } from './calc.js';
import { CONFIRMED_PROD } from './constants.js';
import { byId, setting, showCommissionPct, showsOfProject } from './selectors.js';
import { cnmBearer, cnmOf, commissionBase, commissionPctOf, coreaShareOf, isAbroad, isCnmLine, isCorea } from './corea.js';
import { S } from './state.js';
import { isProductionShow } from './production-budget.js';

const num = v => v==null || v==='' ? null : Number(v);

export const isProdShow = s => !!s && s.prod_mode !== 'booking';
export const isFree = s => /gratuit/i.test(s?.ticketing_type || '');
export { isAbroad, isCnmLine, isSacemLine } from './corea.js';   // une seule définition (v1.51)
/** Taxe CNM dans le budget de la date : en France, quand L'ArtBo en supporte le coût (v1.51 : structure saisie sur la date,
 *  sinon l'usage habituel — gratuit → L'ArtBo, payant → l'organisateur ; coréalisation payante : à attribuer) */
export const cnmDue = s => cnmBearer(s) === 'artbo' && !isAbroad(s);
export const payslipCost = () => num(setting('movinmotion_payslip_cost')) ?? 20.3;
export const cnmPct = () => num(setting('default_cnm_pct')) ?? 3.5;   // taux des Réglages ; taux d'une date : cnmRate (corea.js)

export const linesOf = showId => S.db.budget_lines.filter(l => l.show_id === showId).sort((a,b) => (a.sort||0)-(b.sort||0) || (a.created_at||'').localeCompare(b.created_at||''));
export const offLinesOf = projectId => S.db.budget_lines.filter(l => !l.show_id && l.project_id === projectId).sort((a,b) => (a.doc_date||'').localeCompare(b.doc_date||'') || (a.created_at||'').localeCompare(b.created_at||''));

export const commissionOf = s => paymentsOf(s.id).find(p => p.kind === 'artbo');
// coproduction sans ligne de commission réelle : aucune commission (jamais calculée sur le cachet, décision du 27/10/2026)
export const commissionAmount = s => { const p = commissionOf(s); return p ? payAmount(p) || 0 : isCoproduction(s) ? 0 : r2(commissionBase(s) * showCommissionPct(s) / 100); };   // coréalisation : MG + part validée (v1.51)

/**
 * Commission d'une coréalisation (décision d'Anthony du 27/10/2026, 22 h 35) : due = (MG + part validée) × taux ; une commission
 * déjà FACTURÉE (booking : envoyée, numérotée, liée à Pennylane) ou ENCAISSÉE (booking : payée ; production : versée à L'ArtBo)
 * garde son montant historique ; l'écart éventuel est AFFICHÉ comme régularisation à prévoir, jamais fait automatiquement.
 */
const filledV = v => v != null && String(v).trim() !== '';
export function coreaCommissionCheck(s){
  const p = isCorea(s) ? commissionOf(s) : null; if (!p) return null;
  const booking = isBookingShow(s), held = r2(payAmount(p) || 0), due = r2(Math.round(commissionBase(s) * commissionPctOf(s)) / 100);
  const invoiced = booking && ['sent_at', 'invoice_number', 'pennylane_id'].some(k => filledV(p[k]));
  const cashed = booking ? (filledV(p.paid_at) ? held : 0) : commissionState(p).transferred;
  const frozen = filledV(p.amount) || isInvoiced(p) || cashed > 0;
  return {booking, due, held, invoiced, cashed, frozen, gap: frozen ? r2(due - held) : 0};
}

/** Ligne de solde artiste (automatique ou ajoutée à la main / par une pièce) : comptée une seule fois, dans le solde */
export const isSolde = l => l.auto === 'solde_artiste' || l.category === 'Solde artiste';
/**
 * Ligne CNM d'une coréalisation dont la CNM est AUSSI « déduite du résultat partagé » (précisions d'Anthony du 07/11/2026) : la
 * déduction de l'assiette partagée ne dit pas, à elle seule, qui paie la CNM ni qui en récupère le montant. Les dépenses et le reste
 * artiste n'en tiennent PAS compte (inchangés, en attente du rapprochement des dates réelles : tools/rapprochement-cnm.mjs) ; seul le
 * break PRÉVISIONNEL (js/break.js) ne la déduit qu'une fois.
 */
export const cnmViaShare = l => { if (!l || !isCnmLine(l) || !l.show_id) return false; const s = byId('shows', l.show_id);
  return !!s && isCorea(s) && !!s.cnm_in_result; };

/** (v1.67, point n°10) ligne de salaire payée sur facture : montant HT, aucun bulletin de paie ; vide = au cachet (calcul d'avant) */
export const isFacture = l => l?.pay_mode === 'facture';
/** Nombre de bulletins PROPOSÉ pour la date : quantités des lignes de salaire au cachet (les lignes sur facture n'en génèrent aucun) */
export const bulletinsProposed = showId => linesOf(showId).filter(l => l.category === 'Staff' && !isFacture(l)).reduce((t,l) => t + (Number(l.qty)||0), 0);
/** Nombre de bulletins compté sur la ligne Movinmotion : celui saisi pour la date (0 compris), sinon le nombre proposé */
export const bulletinsOf = l => l.qty != null && l.qty !== '' ? Number(l.qty) : bulletinsProposed(l.show_id);

/** Montant prévu HT d'une ligne (saisi, ou calculé pour les lignes automatiques) */
export function lineForecast(l){
  if (l.forecast != null && !isSolde(l)) return Number(l.forecast);   // le solde artiste n'a pas de prévu saisi : c'est toujours le reste calculé
  if (!l.auto && l.qty != null && l.unit_cost != null) return r2(Number(l.qty) * Number(l.unit_cost));   // quantité × prix unitaire (salariés, salle, promoteur…)
  const s = byId('shows', l.show_id);
  // coût par bulletin figé sur la ligne (v1.57) ; ancienne ligne sans coût figé : le réglage du moment, comme avant
  // (v1.67) nombre de bulletins : saisi pour la date (0 compris), sinon proposé d'après les lignes au cachet
  if (l.auto === 'movinmotion' && s) return r2((l.unit_cost != null ? Number(l.unit_cost) : payslipCost()) * bulletinsOf(l));
  if (l.auto === 'cnm' && s){
    // une dépense CNM réelle saisie à part remplace le calcul (jamais les deux)
    // (B6) une ligne CNM saisie à la main, même seulement prévue, remplace aussi le calcul (copie d'une autre date…)
    if (linesOf(s.id).some(x => x.id !== l.id && !x.auto && isCnmLine(x) && (x.amount != null || x.forecast != null))) return 0;
    return cnmDue(s) ? cnmOf(s).amount ?? 0 : 0;
  }
  if (l.auto === 'solde_artiste' && s){   // ce qui reste du cachet, moins les autres soldes déjà notés
    const others = linesOf(s.id).filter(x => isSolde(x) && x.id !== l.id).reduce((t,x) => t + (x.amount != null ? Number(x.amount) : 0), 0);   // les autres versements ne comptent que par leur montant saisi
    return Math.max(0, r2(availableForArtist(s) - others));
  }
  return null;
}
/**
 * Coût à renseigner (demande d'Anthony du 07/11/2026) : ligne saisie (pas automatique, pas un solde artiste) dont la QUANTITÉ est
 * connue mais pas le prix (ex. cachets du budget type posés sans jauge ou sans coût dans le spectacle), sans prévu ni réel saisi.
 * Elle compte pour 0 dans les totaux : le budget est alors « incomplet », jamais présenté comme fiable ou définitif.
 */
const filledN = v => v != null && v !== '';
export const isMissingCost = l => !!l && !l.auto && !isSolde(l) && !filledN(l.amount) && !filledN(l.forecast)
  && filledN(l.qty) && Number(l.qty) > 0 && !filledN(l.unit_cost);
/**
 * (v1.67, demande d'Anthony du 25/11/2026) CNM supportée par L'ArtBo mais incalculable : ligne CNM automatique sans prévu ni réel,
 * aucune ligne CNM saisie à la main, et base inconnue (cession payante : recettes de billetterie non connues). Elle compte 0 € dans
 * les totaux mais n'est jamais présentée comme calculée : « CNM à renseigner », budget incomplet. Hors budgets de production (la CNM
 * y est calculée par le tableau de billetterie, production-budget.js) et hors coréalisation (base = recettes du partage).
 */
export const CNM_TODO = 'CNM à renseigner';
export function isCnmToFill(l){
  if (l?.auto !== 'cnm' || filledN(l.forecast) || filledN(l.amount)) return false;
  const s = byId('shows', l.show_id); if (!s || !cnmDue(s) || isProductionShow(s)) return false;
  if (linesOf(s.id).some(x => x.id !== l.id && !x.auto && isCnmLine(x) && (filledN(x.amount) || filledN(x.forecast)))) return false;
  return cnmOf(s).amount == null;
}
/** Lignes d'une date dont le coût reste à renseigner (coûts vides du budget type, CNM incalculable) */
export const missingCostLines = showId => linesOf(showId).filter(l => isMissingCost(l) || isCnmToFill(l));
/** Nom d'une ligne à renseigner dans les messages */
export const missingCostName = l => isCnmToFill(l) ? CNM_TODO : (l.label || l.category || 'ligne sans libellé');
/** Texte commun « Budget incomplet — coûts à renseigner » (synthèse, reste artiste, points d'équilibre, export) */
export const INCOMPLETE = 'Budget incomplet — coûts à renseigner';
export const missingCostText = ls => `${INCOMPLETE} : ${ls.map(missingCostName).join(' ; ')}`;
/** Montant retenu : le réel s'il est connu, sinon le prévu */
export const lineValue = l => l.amount != null ? Number(l.amount) : (lineForecast(l) || 0);
export const lineStatus = l => l.paid_at || l.reimbursed_at ? 'paid' : (l.doc_number || l.file_path || l.amount != null) ? 'doc' : 'planned';
/** §6 (05/12/2026) — état d'une dépense, quatre étapes distinctes, jamais confondues :
 *   « payé » : date de paiement (ou de remboursement) notée ; « réalisé » : montant réel connu (pièce lue ou saisi), pas encore payé ;
 *   « engagé » : pièce reçue (numéro, date ou fichier) ou facture de prestataire rattachée, montant réel encore inconnu ;
 *   « prévu » : seulement un prévu (saisi ou calculé) ; « à renseigner » : ni prévu ni réel. */
export const ETATS_LIGNE = {paye: 'Payé', realise: 'Réalisé', engage: 'Engagé', prevu: 'Prévu', inconnu: 'À renseigner'};
export function etatLigne(l, facturesRattachees = []){
  if (l.paid_at || l.reimbursed_at) return 'paye';
  if (l.amount != null && l.amount !== '') return 'realise';
  if (l.doc_number || l.doc_date || l.file_path || facturesRattachees.some(f => f.budget_line_id === l.id && ['validee', 'reglee', 'transmise'].includes(f.statut))) return 'engage';
  return lineForecast(l) != null ? 'prevu' : 'inconnu';
}

/** Rémunération brute − commission − dépenses (hors solde artiste) = ce qui peut revenir à l'artiste.
 *  Brute = cachet HT (MG), plus la part du résultat validée en coréalisation (v1.51) ; la commission n'est retirée qu'une fois. */
export function availableForArtist(s){
  const out = linesOf(s.id).filter(l => !isSolde(l)).reduce((t,l) => t + lineValue(l), 0);
  return commissionBase(s) - commissionAmount(s) - out;
}

export function showBudget(s){
  const lines = linesOf(s.id);
  // (v1.72, décision 9) date annulée (cession) : le prévisionnel part du montant dû après annulation, jamais du cachet initial
  const du = montantDuApresAnnulation(s), fee = du ?? (Number(s.fee_ht)||0), share = coreaShareOf(s), gross = r2(fee + share), com = commissionAmount(s);
  const expenses = lines.filter(l => !isSolde(l)).reduce((t,l) => t + lineValue(l), 0);
  const solde = lines.filter(isSolde).reduce((t,l) => t + lineValue(l), 0);
  const forecastExp = lines.filter(l => !isSolde(l)).reduce((t,l) => t + (lineForecast(l) ?? (Number(l.amount)||0)), 0);
  const docs = lines.filter(l => lineValue(l) !== 0);
  return {fee, annule: du != null, cachetInitial: Number(s.fee_ht) || 0, share, gross, com, expenses: r2(expenses), forecastExp: r2(forecastExp), available: r2(gross - com - expenses), solde: r2(solde),
    result: r2(gross - com - expenses - solde), lines,
    docsIn: docs.filter(l => l.doc_number || l.file_path).length, docsAll: docs.length, paid: docs.filter(l => l.paid_at).length};
}

/** Dates d'un projet qui passent par le compte dédié (production, confirmées), toutes années */
export const prodShowsOf = projectId => showsOfProject(projectId).filter(s => CONFIRMED_PROD.includes(s.status) && isProdShow(s)).sort((a,b) => (a.date||'').localeCompare(b.date||''));

/** Mouvement réel d'une date (encaissement, paiement, remboursement) : il reste compté même si la date est annulée (audit A-05) */
const hasRealMove = s => paymentsOf(s.id).some(p => p.paid_at || reglementsOf(p.id).some(r => r.etat === 'fait')) || S.db.budget_lines.some(l => l.show_id === s.id && (l.paid_at || l.reimbursed_at));   // (v1.70) mouvements enregistrés compris
/** Dates du compte dédié : confirmées en production, plus les dates non confirmées qui ont un mouvement réel (seuls leurs mouvements faits comptent) */
const accountShowsOf = projectId => showsOfProject(projectId).filter(s => isProdShow(s) && (CONFIRMED_PROD.includes(s.status) || hasRealMove(s)))
  .sort((a,b) => (a.date||'').localeCompare(b.date||''));
const confirmed = s => CONFIRMED_PROD.includes(s?.status);

/** Compte d'encaissement d'un acompte / solde : vide = « Non renseigné », jamais un compte supposé (CONVENTIONS §6.6, Q6) */
const payee = p => p.payee || null;
const isOwnProdShow = s => /^(Production|Co-Production)$/.test(s?.contract_type || '');
/** Ligne de budget qui passe par le compte dédié : hors date, ou date du compte (confirmée, ou avec un mouvement réel) */
const accountLineOk = l => { if (!l.show_id) return true; const sh = byId('shows', l.show_id);
  return isProdShow(sh) && !isOwnProdShow(sh) && (confirmed(sh) || l.paid_at || l.reimbursed_at); };

/**
 * Compte dédié : solde réel (ce qui est arrivé − ce qui est parti) et prévu en fin de tournée.
 * Entrées : acomptes / soldes encaissés (HT). Sorties : commission L'ArtBo virée, lignes payées par le compte,
 * avances (L'ArtBo, une personne) une fois remboursées ou déduites du compte. Payé par l'organisateur ou l'artiste : hors compte.
 */
export function accountOf(projectId){
  const p = byId('projects', projectId);
  const a = {opening: Number(p?.account_opening)||0, inDone:0, inTodo:0, outDone:0, outTodo:0, artboAdvance:0, byCat:{},
    unassignedDone:0, unassignedTodo:0};   // encaissements « compte non renseigné » : hors solde du compte, montrés à part (§6.6)
  // une date que L'ArtBo produit (contrat Production / Co-Production) a son propre budget : hors compte dédié de l'artiste
  const isOwnProd = s => /^(Production|Co-Production)$/.test(s?.contract_type || '');
  for (const s of accountShowsOf(projectId).filter(x => !isOwnProd(x))){
    const conf = confirmed(s);   // date non confirmée (annulée…) : seuls ses mouvements FAITS comptent
    for (const pay of paymentsOf(s.id)){
      const v = payAmount(pay) || 0;
      // commission (lot D1) : seuls les versements réels sortent du compte ; le reste à transférer reste « à venir »
      if (pay.kind === 'artbo'){ const st = commissionState(pay); a.outDone += st.transferred; if (conf) a.outTodo += st.remaining; continue; }
      // acompte prévu (pas facturé) : à recevoir sur son compte, comme le solde — le solde n'en compte plus le montant
      // (cession − acomptes de la date, décision du 10/11/2026), la cession n'est donc jamais comptée deux fois
      if (['acompte','solde','autre'].includes(pay.kind)){
        // (v1.70, L2a) mouvements réels (encaissements et remboursements, chacun sur son compte, équivalent HT) ; paiement historique
        // lu tel quel (E1) ; reste attendu = reste dû après avoirs et encaissements (facture émise) ou montant prévu
        for (const m of mouvementsOf(pay)){ if (m.compte === 'compte') a.inDone += m.ht; else if (!m.compte) a.unassignedDone += m.ht; }
        if (!conf || pay.paid_at) continue;
        const todo = isInvoiced(pay) ? resteDu(pay) : Math.max(0, v - encaisseHt(pay)), who = payee(pay);
        if (who === 'compte') a.inTodo += todo; else if (!who) a.unassignedTodo += todo;
      }
    }
    if (conf) a.byCat['Commission'] = (a.byCat['Commission']||0) + commissionAmount(s);
  }
  const lines = S.db.budget_lines.filter(l => l.project_id === projectId && accountLineOk(l));
  for (const l of lines){
    const v = lineValue(l);
    const conf = !l.show_id || confirmed(byId('shows', l.show_id));
    if (!conf && !(l.paid_at || l.reimbursed_at)) continue;
    if (conf) a.byCat[l.category || 'Autres'] = (a.byCat[l.category || 'Autres']||0) + v;
    // payé par le compte, ou avancé par L'ArtBo / une personne puis remboursé par le compte
    const payer = l.payer || 'compte';
    if (payer === 'compte') l.paid_at ? a.outDone += v : a.outTodo += v;
    else if (payer === 'artbo' || payer === 'autre'){
      // avance de L'ArtBo ou d'une personne : sort du compte quand elle est remboursée / déduite, sinon reste à payer
      if (l.reimbursed_at) a.outDone += v;
      else { a.outTodo += v; if (payer === 'artbo' && l.paid_at) a.artboAdvance += v; }
    }
  }
  Object.keys(a).forEach(k => typeof a[k] === 'number' && (a[k] = r2(a[k])));
  a.real = r2(a.opening + a.inDone - a.outDone);
  a.end = r2(a.real + a.inTodo - a.outTodo);
  return a;
}

/**
 * Mouvements réels du compte dédié, dans l'ordre des dates, avec le solde après chaque mouvement :
 * exactement ce que compte « solde réel » (à pointer avec le relevé de la banque).
 */
export function accountMoves(projectId){
  const p = byId('projects', projectId), moves = [];
  const isOwnProd = s => /^(Production|Co-Production)$/.test(s?.contract_type || '');
  const where = s => s ? `${s.venue || '?'} (${String(s.date || '').split('-').reverse().join('/')}${s.archived_at ? ', date archivée' : ''})` : 'hors date';   // v1.60.3
  for (const s of accountShowsOf(projectId).filter(x => !isOwnProd(x))){
    for (const pay of paymentsOf(s.id)){
      // commission (lot D1) : un mouvement par versement réel (date, référence) ; commission versée avant ce lot sans détail : un mouvement
      if (pay.kind === 'artbo'){
        const st = commissionState(pay);
        if (st.legacy && st.total) moves.push({date: pay.paid_at, label: `Commission L'ArtBo — ${where(s)}`, amount: -st.total, calc: pay.amount == null || pay.amount === ''});
        for (const t of st.transfers) moves.push({date: t.transferred_at, label: `Commission L'ArtBo — ${where(s)}${st.transfers.length > 1 || st.remaining ? ' (versement)' : ''}${t.reference ? ' · ' + t.reference : ''}`, amount: -Number(t.amount), calc: false});
        continue;
      }
      // (v1.70, L2a) un mouvement par encaissement / remboursement réel arrivé sur le compte (équivalent HT) ; paiement historique tel quel
      if (!['acompte','solde','autre'].includes(pay.kind)) continue;   // compte vide : « Non renseigné », pas un mouvement du compte
      for (const m of mouvementsOf(pay)) if (m.compte === 'compte' && m.ht)
        moves.push({date: m.date, label: `${pay.label || pay.kind}${m.sens === 'remboursement' ? ' (remboursement)' : m.historique ? '' : ' (encaissement)'} — ${where(s)}`, amount: m.ht, calc: m.historique ? pay.amount == null || pay.amount === '' : false});
    }
  }
  const lines = S.db.budget_lines.filter(l => l.project_id === projectId && accountLineOk(l));
  for (const l of lines){
    const payer = l.payer || 'compte', date = payer === 'compte' ? l.paid_at : (payer === 'artbo' || payer === 'autre') ? l.reimbursed_at : null;
    const v = lineValue(l); if (!date || !v) continue;
    moves.push({date, label: `${l.label || l.category || 'Dépense'}${l.supplier ? ' · ' + l.supplier : ''} — ${where(byId('shows', l.show_id))}${payer !== 'compte' ? ` (avance ${payerLabel(payer, p)} remboursée)` : ''}`, amount: -v, calc: l.amount == null});
  }
  moves.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
  let bal = Number(p?.account_opening) || 0;
  for (const m of moves){ bal = r2(bal + m.amount); m.balance = bal; }
  return moves;
}

/** Libellés des payeurs pour un projet */
export function payerLabel(code, project){
  return ({compte: project?.account_name || 'Compte dédié', artbo: "L'ArtBo", artiste: project?.artist_payee || 'Artiste', organisateur: 'Organisateur', partenaire: 'Coproducteur', autre: 'Autre'})[code || 'compte'] || code;
}

/** §6 (05/12/2026) — estimation initiale gardée : quand le PREMIER réel arrive sur une ligne dont le prévu n'est pas enregistré mais
 *  calculé (quantité × prix unitaire), ce prévu est enregistré tel qu'il était à ce moment-là ; il ne bouge plus si la quantité ou le
 *  prix changent ensuite (prévu ≠ réel, jamais écrasé). Lignes automatiques (bulletins, CNM, solde artiste) : inchangées. Complément
 *  d'enregistrement (data.save), comme freezeOnEmit. */
export function gardePrevu(table, id, patch){
  if (table !== 'budget_lines' || !patch || !('amount' in patch) || patch.amount == null || patch.amount === '' || 'forecast' in patch) return {};
  const l = byId('budget_lines', id);
  if (!l || l.auto || (l.amount != null && l.amount !== '') || (l.forecast != null && l.forecast !== '')) return {};
  const f = lineForecast(l);
  return f == null ? {} : {forecast: f};
}

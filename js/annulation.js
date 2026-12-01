/**
 * (v1.72, L3 du point 02 — décisions d'Anthony du 28/11/2026, 12 h 08) « Annuler la date » : du clic sur « Annulée » (ou « Sans
 * Suite ») d'une date ENGAGÉE jusqu'à la fiche d'annulation. Écritures uniquement par les fonctions de la base (show_annuler,
 * annulation_corriger, annulation_retablir) ; aucun document ni mouvement financier créé, rien n'est envoyé à Pennylane.
 * Règles : js/annulation-regles.js (calcul), js/calc.js (dateEngagee, etatAnnulation) ; même règle côté base (migration v1.72).
 */
import { go, render } from './app.js';
import { S } from './state.js';
import { refreshFor, sb } from './data.js';
import { byId, projName, structName } from './selectors.js';
import { aRembourserTtc, allPaymentsOf, avoirsARattacher, annulationOf, avoirCouvert, commissionState, dateEngagee, depenseEngagee, encaisseHt, encaisseTtc, etatAnnulation, factureNetTtc,
  avoirsOf, isInvoiced, mouvementsOf, payAmount, paymentsOf, payVat, reglementsOf, resteDu, selfPaidCommission, showVat, soldeeParAvoir, transfersOf, ttc } from './calc.js';
import { COMMISSION_LABEL, ECART_COMMISSION, INDEMNITE_LABEL, ORIGINE_LABEL, REGIME_LABEL, avecMontant, montantDuAuto, operationsAnnulation, planAnnulation, regimeAnnulation, relanceImpaye } from './annulation-regles.js';
import { genererAvenant } from './avenant.js';
import { payerLabel } from './budget.js';
import { isOff } from './constants.js';
import { openModal } from './ui/modal.js';
import { ask, askText } from './ui/dialog.js';
import { esc, eur2, fmtDate, pct, toast, today } from './utils.js';

const KIND = {acompte: 'Acompte', solde: 'Solde', autre: 'Autre ligne', artbo: 'Commission L’ArtBo', partner: 'Commission partenaire', cnm: 'Taxe CNM'};
const nom = p => p.label || KIND[p.kind] || p.kind;
const CESSION = ['acompte', 'solde', 'autre'];
const lien = j => /^https?:\/\//i.test(String(j || '')) ? `<a href="${esc(j)}" target="_blank" rel="noopener">${esc(j)} ↗</a>` : esc(j || '—');

/** Le statut demandé impose « Annuler la date » : date engagée qui passe en « Annulée » ou « Sans Suite » (décision 1) */
export const annulationRequise = (s, statut) => !!s && isOff(statut) && !isOff(s.status) && dateEngagee(s);
/** Date annulée avec une fiche active : son statut ne change que par « Rétablir la date » (même garde côté base) */
export const statutVerrouille = s => !!s && !!annulationOf(s.id);
export const STATUT_VERROUILLE = 'Date annulée avec une fiche d’annulation : son statut ne change que par « Rétablir la date » (onglet Annulation de la date, dans Production).';

/** Lignes que l'écran montre selon le régime : booking = commission seule (décision 8) */
const lignesVues = (s, regime) => allPaymentsOf(s.id).filter(p => regime === 'booking' ? ['artbo', 'partner'].includes(p.kind) : true);

/** Constat (lecture) : conditions initiales, ce qui est déjà facturé ou encaissé, commission, dépenses engagées */
function constatHTML(s, regime){
  const ls = lignesVues(s, regime), com = paymentsOf(s.id).find(p => p.kind === 'artbo');
  const dep = (S.db.budget_lines || []).filter(l => l.show_id === s.id && depenseEngagee(l));
  const ligne = p => { const emise = isInvoiced(p);
    return `<tr data-constat="${p.id}"><td data-label="Ligne">${esc(nom(p))}${p.invoice_number ? ` <span class="muted small">${esc(p.invoice_number)}</span>` : ''}</td>
      <td class="num" data-label="Montant HT">${eur2(payAmount(p))}</td><td data-label="État">${emise ? 'émise' : '<span class="muted">non émise</span>'}</td>
      <td class="num" data-label="Avoirs HT">${emise ? eur2(avoirCouvert(p)) : '—'}</td><td class="num" data-label="Encaissé HT">${CESSION.includes(p.kind) || regime === 'booking' ? eur2(encaisseHt(p)) : '—'}</td>
      <td class="num" data-label="Reste dû HT">${emise && !p.paid_at && !soldeeParAvoir(p) ? eur2(resteDu(p)) : '—'}</td></tr>`; };
  // fenêtre : tableaux déjà en fiches sur téléphone (classe cards et noms de colonnes, comme les tableaux des vues — js/app.js)
  return `<div class="full annul-constat">
    <h3 class="block-title">Ce qui existe (lecture seule)</h3>
    <div class="steps">
      <label>Date</label><span>${esc([fmtDate(s.date), s.venue, s.city, projName(s.project_id)].filter(Boolean).join(' · '))}</span>
      <label>Régime</label><span>${esc(REGIME_LABEL[regime])}</span>
      <label>Cachet initial HT</label><span><b>${eur2(s.fee_ht)}</b> (${eur2(ttc(Number(s.fee_ht) || 0, showVat(s)))} TTC) — gardé tel quel</span>
      <label>Contrat</label><span>${esc(s.contract_type || '—')}${s.contract_signed ? ` · signé le ${fmtDate(s.contract_signed)}` : ''}</span>
    </div>
    <div class="tbl-wrap"><table class="cards"><thead><tr><th>Ligne</th><th class="num">Montant HT</th><th>État</th><th class="num">Avoirs HT</th><th class="num">Encaissé HT</th><th class="num">Reste dû HT</th></tr></thead>
      <tbody>${ls.map(ligne).join('') || '<tr><td colspan="6" class="muted">Aucune ligne</td></tr>'}</tbody></table></div>
    ${com && regime !== 'coprod' ? `<p class="small">Commission L’ArtBo : <b>${eur2(payAmount(com))}</b>${transfersOf(com.id).length ? ` · déjà versée : ${eur2(commissionState(com).transferred)}` : ''} — à revoir, non due ou maintenue selon l’accord (« Commission L’ArtBo » ci-dessous).</p>` : ''}
    ${dep.length ? `<p class="small">Dépenses engagées : ${dep.map(l => `${esc(l.label || l.category || 'ligne')} ${l.amount != null && l.amount !== '' ? eur2(l.amount) : ''}${l.paid_at ? ` (payée le ${fmtDate(l.paid_at)})` : ' (pas encore payée)'}`).join(' · ')}</p>` : ''}
  </div>`;
}

/** Organisateur de la date : structure liée, sinon le lieu */
const orga = s => structName(s.structure_id) || s.venue || 'l’organisateur';
/** Comptes sur lesquels l'argent est arrivé (compte d'encaissement, §6.6 — « non renseigné » tel quel) */
const comptes = s => [...new Set(paymentsOf(s.id).filter(p => CESSION.includes(p.kind)).flatMap(p => mouvementsOf(p).filter(m => m.sens === 'encaissement' && m.ttc > 0))
  .map(m => m.compte ? payerLabel(m.compte, byId('projects', s.project_id)) : 'compte non renseigné'))];
const AB = 'L’ArtBoristerie';
/** (v1.72.3, décision du 28/11/2026, 14 h 31) Qui doit payer qui : une ligne par opération, avec son montant ; rien n'est créé */
export function operationsHTML(s, ops, regime = 'cession'){
  const o = orga(s), hasRemb = ops.some(x => x.type === 'remboursement'), cs = comptes(s);
  // TTC : null quand les lignes n'ont pas toutes le taux de la date (TVA mixte) — montant HT seul, TTC à vérifier (rien d'inventé)
  const mixte = '<span class="warn-txt">TTC à vérifier (TVA mixte)</span>';
  const ttcTxt = x => x.ttc == null ? mixte : `${eur2(x.ttc)} TTC`;
  const fort = x => x.ttc == null ? `<b>${eur2(x.ht)} HT</b> (${mixte})` : `<b>${eur2(x.ttc)} TTC</b>`;
  const ligne = x => {
    if (x.type === 'facture') return `<b>Facture à émettre</b> — ${AB} → ${esc(o)} : <b>${eur2(x.ht)} HT</b> (${ttcTxt(x)}). Rappel « Facture à faire » dès l’annulation.`;
    if (x.type === 'paiement') return `<b>Paiement attendu</b> — ${esc(o)} → ${AB} : ${fort(x)} (facture à émettre comprise).`;
    if (x.type === 'avoir') return `<b>Avoir à émettre</b> (à la main, dans Pennylane) — ${AB} → ${esc(o)} : <b>${eur2(x.ht)} HT</b> (${ttcTxt(x)})${hasRemb ? '' : ' — aucun remboursement : rien n’a été encaissé au-delà du montant dû'}.`;
    if (x.type === 'remboursement') return `<b>Remboursement réel</b> — ${AB} → ${esc(o)} (bénéficiaire) : ${fort(x)}${cs.length ? ` · encaissé sur : ${esc(cs.join(', '))}` : ''}${x.saisi > 0.005 ? ` · déjà saisi : ${eur2(x.saisi)}${x.aSaisir != null ? `, reste à saisir : ${eur2(x.aSaisir)}` : ''}` : ''}. Rien n’est déclenché automatiquement.`;
    if (x.statut === 'a_regulariser') return `<b class="warn-txt">Commission L’ArtBo non due — à régulariser</b> : ${eur2(x.ht)} HT${x.facturee ? ' déjà facturée' : ''}${x.versee > 0.005 ? ` · déjà versée : ${eur2(x.versee)}` : ''} ; historique conservé.`;
    if (x.statut === 'non_due') return `<b>Commission L’ArtBo non due</b> — rien à verser.`;
    if (x.statut === 'maintenue') return `<b>Commission L’ArtBo maintenue</b> : ${eur2(x.retenue)} HT retenus (suivi de la régularisation ci-dessus).`;
    return `Commission L’ArtBo : montant gardé (${eur2(x.ht)} HT), à revoir (« Commission… »).`;
  };
  const vide = avecMontant(regime) && !ops.some(x => x.type !== 'commission') ? '<li data-operation="aucune">Rien à facturer, encaisser, avoir ni rembourser.</li>' : '';
  if (!vide && !ops.length) return '';
  return `<div class="mt small" data-operations><b>Qui doit payer qui</b> — MATRICE affiche les actions, rien n’est créé ni envoyé :
    <ul>${vide}${ops.map(x => `<li data-operation="${x.type}"${x.statut ? ` data-statut="${x.statut}"` : ''}>${ligne(x)}</li>`).join('')}</ul></div>`;
}

/** Aperçu du calcul (cession) pour un montant dû saisi : ce que deviennent les lignes, sans rien enregistrer */
export function apercuHTML(s, du, origine = new Map(), commission = 'a_revoir', indemnite = 0, indId = null){
  const bill = paymentsOf(s.id).filter(p => CESSION.includes(p.kind) && p.id !== indId);
  const ind = Number(indemnite) > 0 ? Math.round(Number(indemnite) * 100) / 100 : 0;
  if (du == null || !Number.isFinite(du) || du < 0) return '<p class="muted small" data-apercu="vide">Saisis le montant total dû après annulation pour voir ce que deviennent les lignes.</p>';
  // correction : les lignes encore non émises repartent de leur montant d'avant l'annulation (même calcul que la base)
  const montant = p => !isInvoiced(p) && origine.has(p.id) ? Number(origine.get(p.id).montant_initial) || 0 : payAmount(p) || 0;
  if (ind > du + 0.005) return '<p class="warn-txt small" data-apercu="indemnite">L’indemnité fait partie du montant total dû : elle ne peut pas le dépasser.</p>';
  const pl = planAnnulation({du: Math.round((du - ind) * 100) / 100, lignes: bill.map(p => ({id: p.id, kind: p.kind, sort: p.sort, emise: isInvoiced(p), montant: montant(p), avoir: avoirCouvert(p)}))});
  const enc = Math.round(bill.reduce((t, p) => t + encaisseHt(p), 0) * 100) / 100;
  const relancees = bill.filter(p => isInvoiced(p) && p.sent_at && !p.paid_at && !p.reminders_paused && !soldeeParAvoir(p));
  const rel = relanceImpaye({regime: 'cession', du, encaisseHt: enc, reclameHt: relancees.reduce((t, p) => t + resteDu(p), 0)});
  const etat = p => { if (isInvoiced(p)) return '<span>Émise — conservée telle quelle</span>';
    const x = pl.plan.find(y => y.id === p.id);
    return x.etat === 'recalculee' ? `<b>À émettre : ${eur2(x.nouveau)} HT</b> <span class="muted small">(initialement ${eur2(x.initial)})</span>` : `<span class="warn-txt">Ne doit plus être émise</span> <span class="muted small">(initialement ${eur2(x.initial)})</span>`; };
  const regul = [pl.depassement - ind > 0.005 && 'Facturé au-delà du montant dû : avoir à émettre (détail ci-dessous).',
    enc - du > 0.005 && 'Encaissé au-delà du montant dû : remboursement à faire (détail ci-dessous).',
    pl.resteSansLigne > 0 && `${eur2(pl.resteSansLigne)} HT restent à facturer sans ligne non émise pour les porter.`,
    relancees.length && !rel.garde && `Relance d’impayé suspendue : ${eur2(relancees.reduce((t, p) => t + resteDu(p), 0))} réclamés pour ${eur2(rel.encore)} encore dus.`].filter(Boolean);
  return `<div data-apercu="${pl.du}"><div class="tbl-wrap"><table class="cards"><thead><tr><th>Ligne</th><th>Après l’annulation</th></tr></thead>
    <tbody>${bill.map(p => `<tr data-apercu-ligne="${p.id}"><td data-label="Ligne">${esc(nom(p))}</td><td data-label="Après l’annulation">${etat(p)}</td></tr>`).join('')}
      ${ind ? `<tr data-apercu-ligne="indemnite"><td data-label="Ligne">${esc(INDEMNITE_LABEL)}</td><td data-label="Après l’annulation"><b>À émettre : ${eur2(ind)} HT</b> <span class="muted small">(ligne distincte, TVA choisie)</span></td></tr>` : ''}</tbody></table></div>
    <p class="small">Montant dû ${eur2(du)} HT${ind ? ` (dont indemnité ${eur2(ind)})` : ''} · facturé net ${eur2(pl.factureNet)} · encaissé ${eur2(enc)} · <b>reste à facturer ${eur2(pl.resteAFacturer + ind)} HT</b></p>
    ${regul.length ? `<div class="warn-txt small" data-a-regulariser><b>À régulariser</b> (aucun avoir ni remboursement automatique) :<ul>${regul.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
    ${operationsHTML(s, operationsAnnulation({regime: 'cession', du, tva: showVat(s), tvaUniforme: bill.every(p => payVat(p) === showVat(s)), encaisseHt: enc, factureNetHt: pl.factureNet,
      factureNetTtc: bill.reduce((t, p) => t + factureNetTtc(p), 0), encaisseTtc: bill.reduce((t, p) => t + encaisseTtc(p), 0),
      rembourseSaisiTtc: bill.reduce((t, p) => t + aRembourserTtc(p), 0), resteAFacturerHt: pl.resteAFacturer + ind, commission: commissionInfo(s, commission)}))}</div>`;
}
/** Commission de la date pour le récapitulatif (même lecture que js/calc.js etatAnnulation) */
function commissionInfo(s, statut){
  const com = paymentsOf(s.id).find(p => p.kind === 'artbo'); if (!com) return {existe: false};
  const booking = regimeAnnulation(s) === 'booking', cs = booking ? null : commissionState(com);
  return {existe: regimeAnnulation(s) !== 'coprod', statut, montant: payAmount(com) || 0, facturee: !selfPaidCommission(com) && isInvoiced(com),
    versee: booking ? !!com.paid_at : (cs.transferred > 0.005 || !!com.paid_at), verse: cs ? cs.transferred : (com.paid_at ? payAmount(com) || 0 : 0)};
}

// (v1.72.3) origine de l'annulation d'un côté, conditions financières convenues de l'autre : l'une ne fixe pas les autres
const champs = (regime, v = {}) => [
  {k: 'origine', label: 'À l’origine de l’annulation', type: 'select', options: Object.entries(ORIGINE_LABEL)},
  {k: 'origine_precision', label: 'Précision (facultatif)', placeholder: 'ex. maladie, salle fermée, intempéries'},
  {k: 'motif', label: 'Motif', type: 'textarea', rows: 2, full: true},
  {k: 'decide_le', label: 'Date de la décision', type: 'date'},
  {k: 'justificatif', label: 'Justificatif (lien ou référence)', placeholder: 'ex. lien du mail, clause 7 du contrat'},
  {k: 'conditions_titre', type: 'html', full: true, html: '<h3 class="block-title">Conditions financières convenues</h3><p class="help">Saisies à part : qui annule ne fixe pas à lui seul les montants dus ni le sens des paiements.</p>'},
  ...(avecMontant(regime) ? [{k: 'montant', label: regime === 'cession' ? 'Montant total dû par l’organisateur après annulation (HT, acompte compris ; 0 = rien dû, acompte à restituer)'
    : 'Montant total dû (HT) — seulement pour une décision commune ou autre ; sinon calculé : nous annulons → 0 (acompte remboursé), l’organisateur annule → acompte gardé', type: 'number', full: true}] : []),
  // (v1.74, L6) indemnité convenue : comprise dans le montant total dû, facturée sur sa propre ligne ; TVA choisie à chaque fois
  ...(avecMontant(regime) && !v.correction ? [{k: 'indemnite', label: 'Dont indemnité d’annulation (HT, facultatif)', type: 'number'},
    {k: 'indemnite_tva', label: 'TVA de l’indemnité', type: 'select', options: tvaIndemnite(v.tva)}] : []),
  // (v1.74, L5) commission : à revoir, non due, ou maintenue avec le montant retenu ; ensuite par « Commission… » sur la fiche
  ...(regime === 'coprod' || v.correction ? [] : [{k: 'commission', label: 'Commission L’ArtBo', type: 'select', blank: false, options: Object.entries(COMMISSION_LABEL)},
    {k: 'commission_retenue', label: 'Commission maintenue (HT)', type: 'number', placeholder: 'si maintenue'}]),
  ...(v.correction ? [{k: 'motif_correction', label: 'Motif de la correction', type: 'textarea', rows: 2, full: true}] : []),
];
/** (v1.74, L6) TVA de l'indemnité : choix explicite (traitement fiscal à trancher) — taux de la date, 20 %, ou hors champ (0 %) */
export const tvaIndemnite = tva => [[String(tva ?? 5.5), `TVA de la date (${pct(tva ?? 5.5)})`], ...(Number(tva) === 20 ? [] : [['20', '20 %']]), ['0', '0 % — hors champ de la TVA']];
const num = v => v == null || String(v).trim() === '' ? null : Number(String(v).replace(',', '.'));
const lire = (v, regime) => ({du: avecMontant(regime) ? v.montant : null, motif: String(v.motif || '').trim(), decide: v.decide_le, j: v.justificatif || null,
  origine: v.origine || null, precision: String(v.origine_precision || '').trim() || null, commission: v.commission || 'a_revoir',
  retenue: num(v.commission_retenue), indemnite: num(v.indemnite), tvaInd: v.indemnite_tva === '' || v.indemnite_tva == null ? null : Number(v.indemnite_tva)});
const verifier = (x, regime) => {
  if (!ORIGINE_LABEL[x.origine]) return 'Indique qui est à l’origine de l’annulation';
  if (avecMontant(regime) && (x.du == null || !Number.isFinite(x.du) || x.du < 0)) return 'Indique le montant total dû après annulation (HT ; 0 = sans frais)';
  if (x.commission === 'maintenue' && !(x.retenue > 0)) return 'Indique le montant de la commission maintenue (HT)';
  if (x.commission !== 'maintenue' && x.retenue != null) return 'Montant de commission : seulement si elle est maintenue';
  if (x.indemnite != null && !(x.indemnite > 0)) return 'Indemnité : plus de 0 € HT, ou laisse vide';
  if (x.indemnite > 0 && x.indemnite > Number(x.du) + 0.005) return 'L’indemnité fait partie du montant total dû : elle ne peut pas le dépasser';
  if (x.indemnite > 0 && (x.tvaInd == null || !Number.isFinite(x.tvaInd))) return 'Choisis la TVA de l’indemnité';
  if (!x.motif) return 'Indique le motif de l’annulation';
  if (!x.decide) return 'Indique la date de la décision';
  return '';
};
/** (v1.74, L8) Acompte facturé net d'avoirs (coréalisation / coproduction : gardé si l'organisateur annule) — base : annulation_du_auto */
const acompteNet = s => paymentsOf(s.id).filter(p => p.kind === 'acompte' && isInvoiced(p))
  .reduce((t, p) => t + Math.max(0, (payAmount(p) || 0) - Math.min(avoirCouvert(p), Math.max(0, payAmount(p) || 0))), 0);
const duAuto = (s, regime, origine) => montantDuAuto({regime, origine, acompteFactureNetHt: acompteNet(s)});
/** Montant dû calculé d'après l'origine (coréalisation, coproduction) : remplace la saisie ; une saisie différente est refusée */
function appliquerAuto(x, s, regime){
  const auto = duAuto(s, regime, x.origine);
  if (auto == null) return '';
  if (x.du != null && Number.isFinite(x.du) && Math.abs(x.du - auto) > 0.005) return `Montant dû calculé d’après l’origine de l’annulation (${eur2(auto)} HT) : laisse le champ vide`;
  x.du = auto; x.auto = true; return '';
}
/** Aperçu tenu à jour pendant la saisie du montant (fenêtre ouverte) */
function suivreMontant(s, origine, ind = null, regime = 'cession'){
  const dlg = document.querySelector('#modal'), f = dlg?.querySelector('form'), out = dlg?.querySelector('#annul-apercu');
  if (!f || !out || !f.elements.montant) return;
  const maj = () => { const raw = String(f.elements.montant.value || '').replace(',', '.').trim(), auto = duAuto(s, regime, f.elements.origine?.value);
    out.innerHTML = (auto != null ? `<p class="small" data-du-auto>Montant dû calculé d’après l’origine : <b>${eur2(auto)} HT</b> (${auto ? 'acompte facturé gardé' : 'acompte encaissé à rembourser'} ; ni solde, ni partage, ni reversement).</p>` : '')
      + apercuHTML(s, auto != null ? auto : raw === '' ? null : Number(raw), origine, f.elements.commission?.value || 'a_revoir',
      f.elements.indemnite ? num(f.elements.indemnite.value) || 0 : ind?.ht || 0, ind?.id || null); };
  f.elements.montant.addEventListener('input', maj); f.elements.indemnite?.addEventListener('input', maj); f.elements.commission?.addEventListener('change', maj);
  f.elements.origine?.addEventListener('change', maj); maj();
}
async function recharger(showId){
  for (const [t, c] of [['shows', 'id'], ['show_payments', 'show_id'], ['annulations', 'show_id'], ['annulations_journal', 'show_id'], ['show_reports', 'show_id']]) await refreshFor(t, c, [showId]);
}
/** Montre la fiche d'annulation de la date (Production, ligne de la date annulée › onglet Annulation) */
function montrerFiche(s){
  S.openProd.add(s.id); S.tab['prod:' + s.id] = 'annulation';
  if (s.date) S.year = Number(String(s.date).slice(0, 4)) || S.year;
  go('production');
  setTimeout(() => document.getElementById('prod-' + s.id)?.scrollIntoView({block: 'start'}), 60);
}

/**
 * « Annuler la date » : constat, montant dû (cession), motif, date, justificatif, aperçu, confirmation avant → après, puis fiche.
 * Fermer la fenêtre (ou « Revenir ») n'enregistre rien. statut : « Annulée » ou « Sans Suite » demandé (refusé pour une date engagée).
 */
export async function annulerDate(id, statut = 'Annulée'){
  const s = byId('shows', id); if (!s) return;
  if (statutVerrouille(s)) return toast(STATUT_VERROUILLE, true);
  if (!dateEngagee(s)) return;   // date non engagée : changement direct, comme avant (appelant)
  const regime = regimeAnnulation(s);
  const intro = `<p class="help full">${statut === 'Sans Suite' ? '<b>« Sans Suite » n’est pas possible pour une date engagée</b> (contrat signé, facture émise, encaissement, commission versée ou dépense engagée) : elle passe par l’annulation. ' : ''}La date passera en « Annulée » avec une fiche d’annulation. Factures émises et paiements restent intacts ; <b>aucun avoir, aucun remboursement ni aucun document</b> n’est créé ou envoyé. Fermer cette fenêtre n’enregistre rien.</p>
    ${constatHTML(s, regime)}
    ${regime === 'corea' || regime === 'coprod' ? `<p class="help full">${REGIME_LABEL[regime]} : billets remboursés ; ni solde à facturer, ni partage de résultat, ni reversement. Si nous annulons, l’acompte encaissé est remboursé (avoir et remboursement suivis) ; si l’organisateur annule, l’acompte est gardé. Décision commune ou autre : saisis le montant dû.</p>`
      : regime === 'booking' ? '<p class="help full">Booking : L’ArtBo ne suit que sa commission — la régularisation porte sur la commission (non due ou maintenue), sans avenant demandé.</p>' : ''}`;
  const fen = openModal({title: 'Annuler la date', wide: true, saveLabel: 'Vérifier et annuler la date', cancelLabel: 'Fermer', values: {id: 'annuler:' + s.id, decide_le: today(), commission: 'a_revoir', indemnite_tva: ''},
    extraTop: intro, fields: champs(regime, {tva: showVat(s)}), extra: avecMontant(regime) ? '<div class="full" id="annul-apercu"></div>' : '',
    onSave: async v => {
      const x = lire(v, regime), err = appliquerAuto(x, s, regime) || verifier(x, regime);
      if (err){ toast(err, true); return false; }
      const plan = avecMontant(regime) ? planAnnulation({du: x.du - (x.indemnite || 0), lignes: paymentsOf(s.id).filter(p => CESSION.includes(p.kind)).map(p => ({id: p.id, kind: p.kind, sort: p.sort, emise: isInvoiced(p), montant: payAmount(p) || 0, avoir: avoirCouvert(p)}))}) : null;
      const qui = `Origine : ${ORIGINE_LABEL[x.origine]}${x.precision ? ` (${x.precision})` : ''}. Commission : ${COMMISSION_LABEL[x.commission].toLowerCase()}${x.commission === 'maintenue' ? ` (${eur2(x.retenue)} HT)` : ''}. `;
      const apres = avecMontant(regime)
        ? `Montant dû ${eur2(x.du)} HT${x.indemnite ? ` dont indemnité ${eur2(x.indemnite)} (ligne distincte, TVA ${pct(x.tvaInd)})` : ''} (cachet initial ${eur2(s.fee_ht)} gardé) · reste à facturer ${eur2(plan.resteAFacturer)} HT${plan.plan.length ? ` · ${plan.plan.map(l => `${nom(byId('show_payments', l.id))} : ${l.etat === 'recalculee' ? eur2(l.nouveau) + ' à émettre' : 'ne doit plus être émise'}`).join(' · ')}` : ''}${plan.depassement > 0 ? ` · facturé au-delà : ${eur2(plan.depassement)} (à régulariser)` : ''}.`
        : 'Lignes inchangées.';
      // deux boutons sans ambiguïté : « Annuler la date » / « Revenir » (Échap ou clic dehors : rien n'est enregistré)
      if ((await ask({title: 'Annuler la date ?', text: `Avant : « ${s.status} ». Après : « Annulée », avec sa fiche d’annulation. ${qui}${apres} Factures émises et paiements inchangés ; aucun avoir ni remboursement créé.`,
        actions: [{value: true, label: 'Annuler la date', danger: true}], cancel: 'Revenir'})) !== true) return false;
      const {data: fiche, error} = await sb.rpc('show_annuler', {p_show: s.id, p_montant: x.auto ? null : x.du, p_motif: x.motif, p_decide_le: x.decide, p_justificatif: x.j,
        p_origine: x.origine, p_commission: regime === 'coprod' || x.commission === 'maintenue' ? 'a_revoir' : x.commission, p_origine_precision: x.precision});
      if (error){ toast(error.message, true); return false; }
      // (v1.74, L5 / L6) commission décidée et indemnité : enregistrées sur la fiche (la ligne de commission non figée prend le montant
      // retenu ; l'indemnité a sa propre ligne) ; un refus laisse la fiche en place, à compléter par « Commission… » / « Indemnité… »
      const suite = [];
      if (fiche?.id && regime !== 'coprod' && x.commission !== 'a_revoir'){
        const {error: e1} = await sb.rpc('annulation_commission', {p_id: fiche.id, p_statut: x.commission, p_retenue: x.commission === 'maintenue' ? x.retenue : null, p_motif: 'Décidé à l’annulation : ' + x.motif});
        if (e1) suite.push('commission non enregistrée (' + e1.message + ')');
      }
      if (fiche?.id && x.indemnite > 0){
        const {error: e2} = await sb.rpc('annulation_indemnite', {p_id: fiche.id, p_ht: x.indemnite, p_tva: x.tvaInd, p_motif: 'Décidée à l’annulation : ' + x.motif});
        if (e2) suite.push('indemnité non enregistrée (' + e2.message + ')');
      }
      await recharger(s.id);
      if (suite.length) toast(`Date annulée ; ${suite.join(' ; ')} — à compléter sur la fiche`, true);
      else toast('Date annulée : fiche d’annulation enregistrée');
      setTimeout(() => montrerFiche(byId('shows', s.id) || s), 0);
      return true;
    }});
  if (avecMontant(regime)) suivreMontant(s, undefined, null, regime);   // fenêtre ouverte : aperçu tenu à jour pendant la saisie
  return fen;
}

/** Corriger la fiche : mêmes champs, motif de correction obligatoire, trace avant / après (base : annulation_corriger) */
export async function corrigerAnnulation(annulId){
  const a = (S.db.annulations || []).find(x => x.id === annulId && !x.retablie_at); if (!a) return;
  const s = byId('shows', a.show_id); if (!s) return;
  const fen = openModal({title: 'Corriger l’annulation', wide: true, saveLabel: 'Corriger', cancelLabel: 'Fermer', values: {id: 'corriger:' + a.id, montant: a.montant_du_ht, motif: a.motif, decide_le: a.decide_le, justificatif: a.justificatif,
      origine: a.origine, origine_precision: a.origine_precision, commission: a.commission || 'a_revoir'},
    extraTop: `<p class="help full">Les factures émises depuis l’annulation restent telles quelles ; les lignes encore non émises sont recalculées. Le motif de la correction est obligatoire ; l’ancienne version reste dans l’historique.</p>`,
    fields: champs(a.regime, {correction: true}), extra: avecMontant(a.regime) ? '<div class="full" id="annul-apercu"></div>' : '',
    onSave: async v => {
      const x = lire(v, a.regime), err = appliquerAuto(x, s, a.regime) || verifier(x, a.regime), mc = String(v.motif_correction || '').trim();
      if (err){ toast(err, true); return false; }
      if (!mc){ toast('Indique le motif de la correction', true); return false; }
      const {error} = await sb.rpc('annulation_corriger', {p_id: a.id, p_montant: x.auto ? null : x.du, p_motif: x.motif, p_decide_le: x.decide, p_justificatif: x.j, p_motif_correction: mc,
        p_origine: x.origine, p_commission: null, p_origine_precision: x.precision});   // (v1.74) commission : par « Commission… »
      if (error){ toast(error.message, true); return false; }
      await recharger(a.show_id); toast('Annulation corrigée'); return true;
    }});
  // aperçu : lignes encore non émises reprises à leur montant d'avant l'annulation (le serveur recalcule de même)
  if (avecMontant(a.regime)) suivreMontant(s, new Map((a.lignes || []).map(l => [l.payment_id, l])), a.indemnite_payment_id ? {id: a.indemnite_payment_id, ht: Number(a.indemnite_ht) || 0} : null, a.regime);
  return fen;
}

/** Rétablir : seulement si rien n'a été ajouté ni modifié depuis l'annulation (contrôle de la base) ; motif obligatoire */
export async function retablirDate(annulId){
  const a = (S.db.annulations || []).find(x => x.id === annulId && !x.retablie_at); if (!a) return;
  const motif = await askText({title: 'Rétablir la date ?', text: `La date reprend le statut « ${a.statut_avant} » et ses lignes non émises leur état d’avant l’annulation. Refusé si une facture, un avoir, un paiement, un remboursement ou une restitution de commission a été ajouté ou modifié depuis : la date reste alors à régulariser. La fiche reste dans l’historique.`,
    label: 'Motif', ok: 'Rétablir la date', check: v => String(v || '').trim() ? '' : 'Motif obligatoire'});
  if (motif == null) return;
  const {error} = await sb.rpc('annulation_retablir', {p_id: a.id, p_motif: motif});
  if (error) return toast(error.message, true);
  await recharger(a.show_id); toast(`Date rétablie en « ${a.statut_avant} »`); render();
}

/** Fiche d'annulation (onglet « Annulation » de la date, dans Production) */
export function ficheAnnulationHTML(s){
  const a = annulationOf(s.id); if (!a) return '';
  const e = etatAnnulation(s), ini = a.initial || {}, sh = ini.show || {};
  const avant = new Map((a.lignes || []).map(l => [l.payment_id, l]));
  const vues = lignesVues(s, a.regime);
  const apres = p => { const x = avant.get(p.id);
    // (v1.74, L5) ligne de commission fixée par « Commission… » : montant d'origine dans la fiche (commission_ligne)
    const xc = p.kind === 'artbo' && a.commission_ligne?.payment_id === p.id ? a.commission_ligne : null;
    if (p.kind === 'artbo' && p.annulation === 'abandonnee') return `<span class="warn-txt" data-ne-plus-emettre>Non due — ne doit plus être émise</span>${xc ? ` <span class="muted small">(initialement ${eur2(xc.montant_initial)})</span>` : ''}`;
    if (p.kind === 'artbo' && p.annulation === 'recalculee' && !isInvoiced(p)) return `<b>Commission retenue : ${eur2(payAmount(p))} HT</b>${xc ? ` <span class="muted small">(initialement ${eur2(xc.montant_initial)})</span>` : ''}`;
    if (p.annulation === 'abandonnee') return `<span class="warn-txt" data-ne-plus-emettre>Ne doit plus être émise</span>${x ? ` <span class="muted small">(initialement ${eur2(x.montant_initial)})</span>` : ''}`;
    if (p.annulation === 'recalculee' && !isInvoiced(p)) return `<b>À émettre : ${eur2(payAmount(p))} HT</b>${x ? ` <span class="muted small">(initialement ${eur2(x.montant_initial)})</span>` : ''}`;
    if (p.kind === 'artbo' && a.commission !== 'a_revoir') { const c = e?.suivi?.commission;
      return c?.bloque ? `<span class="warn-txt">${esc(COMMISSION_LABEL[a.commission])} — ${esc(ecartsTxt(c))}</span>` : `<span>${esc(COMMISSION_LABEL[a.commission])} — réglée</span>`; }
    if (['artbo', 'partner'].includes(p.kind)) return '<span class="warn-txt">Montant gardé — à revoir</span>';
    return isInvoiced(p) ? `Émise — conservée telle quelle${p.annulation === 'recalculee' && x ? ` <span class="muted small">(recalculée à l’annulation, initialement ${eur2(x.montant_initial)})</span>` : ''}` : '<span class="muted">Non émise</span>'; };
  // (v1.72.3) facturé et encaissé au-delà : détaillés dans « Qui doit payer qui » (avoir, remboursement TTC et bénéficiaire)
  const regul = !e ? [] : [e.depassement > 0 && 'Facturé au-delà du montant dû : avoir à émettre (détail ci-dessus).',
    e.encaisseAuDela > 0.005 && 'Encaissé au-delà du montant dû : remboursement à faire (détail ci-dessus).',
    e.resteSansLigne > 0.005 && `${eur2(e.resteSansLigne)} HT restent à facturer sans ligne non émise pour les porter.`,
    e.relancees.length && !e.relanceGardee && (e.regime === 'cession' ? `Relance d’impayé suspendue : ${eur2(e.reclame)} réclamés pour ${eur2(e.encore)} encore dus (affectation à vérifier).` : 'Relance de la facture de commission suspendue : commission à revoir.'),
    e.suivi?.commission?.bloque && e.suivi.commission.cible != null && `Commission L’ArtBo (${COMMISSION_LABEL[a.commission].toLowerCase()}) — ${ecartsTxt(e.suivi.commission)}.`].filter(Boolean);
  const journal = (S.db.annulations_journal || []).filter(j => j.annulation_id === a.id).sort((x, y) => String(x.at).localeCompare(String(y.at)));
  const ACT = {annuler: 'Annulée', corriger: 'Corrigée', retablir: 'Rétablie', avenant: 'Avenant', cloturer: 'Clôturée (régularisée)', rouvrir: 'Rouverte automatiquement',
    commission: 'Commission', indemnite: 'Indemnité', avenant_genere: 'Avenant généré'};
  const detail = j => j.action === 'commission' ? ` (${esc(COMMISSION_LABEL[j.avant?.commission] || '—')} → ${esc(COMMISSION_LABEL[j.apres?.commission] || '—')}${j.apres?.commission_retenue_ht != null ? ` : ${eur2(j.apres.commission_retenue_ht)} HT` : ''})`
    : j.action === 'indemnite' ? ` (${j.avant?.indemnite_ht != null ? eur2(j.avant.indemnite_ht) : 'aucune'} → ${j.apres?.indemnite_ht != null ? `${eur2(j.apres.indemnite_ht)} HT, TVA ${pct(j.apres.indemnite_tva)}` : 'aucune'})` : '';
  return `<div class="annul-fiche" data-fiche-annulation="${a.id}">
    ${e ? suiviHTML(s, e) : ''}
    <p class="tab-intro"><b>Date annulée</b> le ${fmtDate(a.created_at)}${a.created_by ? ` par ${esc(a.created_by)}` : ''} · décision du ${fmtDate(a.decide_le)} · ${esc(REGIME_LABEL[a.regime])}${a.corrige_at ? ` · corrigée le ${fmtDate(a.corrige_at)}` : ''}
      <button class="btn sm" data-act="annulationCorriger" data-id="${a.id}">Corriger l’annulation…</button>
      <button class="btn sm ghost" data-act="annulationRetablir" data-id="${a.id}">Rétablir la date…</button></p>
    <div class="prod-cols">
      <div><h3 class="block-title">Conditions initiales (figées)</h3>
        <div class="steps"><label>Statut</label><span>${esc(a.statut_avant)}</span>
          <label>Cachet HT</label><span>${eur2(sh.fee_ht)}${sh.vat_rate != null ? ` · TVA ${pct(sh.vat_rate)}` : ''}</span>
          <label>Contrat</label><span>${esc(sh.contract_type || '—')}${sh.contract_signed ? ` · signé le ${fmtDate(sh.contract_signed)}` : ''}</span>
          <label>Commission</label><span>${sh.artbo_pct != null ? pct(sh.artbo_pct) : '—'}</span></div>
        <ul class="small">${(ini.lignes || []).filter(l => a.regime !== 'booking' || ['artbo', 'partner'].includes(l.kind)).map(l => `<li>${esc(l.label || KIND[l.kind] || l.kind)} : ${eur2(l.montant_ht)} HT${l.emise ? ` · émise${l.invoice_number ? ' ' + esc(l.invoice_number) : ''}` : ' · non émise'}${l.paid_at ? ` · payée le ${fmtDate(l.paid_at)}` : ''}</li>`).join('')}</ul></div>
      <div><h3 class="block-title">Conditions retenues</h3>
        <div class="steps">${avecMontant(a.regime) && a.montant_du_ht != null ? `<label>${a.regime === 'corea' ? 'Minimum garanti retenu' : 'Montant total dû'}</label><b data-montant-du>${eur2(a.montant_du_ht)} HT</b>`
            : `<label>Calcul</label><span>${a.regime === 'booking' ? 'Commission seule' : a.regime === 'coprod' ? 'Résultat réel de la coproduction (onglet Budget)' : 'Montant dû à saisir (« Corriger l’annulation »)'}</span>`}
          ${avecMontant(a.regime) ? `<label>Indemnité</label><span data-indemnite>${a.indemnite_ht != null ? `${eur2(a.indemnite_ht)} HT · TVA ${pct(a.indemnite_tva)} <span class="muted small">(comprise dans le montant dû, ligne distincte)</span>` : '<span class="muted">aucune</span>'}
            <button class="btn sm ghost" data-act="annulationIndemnite" data-id="${a.id}">Indemnité…</button></span>` : ''}
          <label>Origine</label><span data-origine="${esc(a.origine || '')}">${esc(ORIGINE_LABEL[a.origine] || '—')}${a.origine_precision ? ` — ${esc(a.origine_precision)}` : ''}</span>
          ${a.regime === 'coprod' ? '' : `<label>Commission</label><span data-commission="${esc(a.commission || 'a_revoir')}">${esc(COMMISSION_LABEL[a.commission] || COMMISSION_LABEL.a_revoir)}${a.commission === 'maintenue' ? ` : ${eur2(a.commission_retenue_ht)} HT` : ''}
            <button class="btn sm ghost" data-act="annulationCommission" data-id="${a.id}">Commission…</button></span>`}
          <label>Motif</label><span>${esc(a.motif)}</span><label>Justificatif</label><span>${lien(a.justificatif)}</span></div>
        ${e && e.du != null ? `<p class="small" data-montants-annulation>Facturé net ${eur2(e.factureNet)} HT · encaissé ${eur2(e.encaisse)} HT · reste à facturer <b>${eur2(e.resteAFacturer)} HT</b> · encore dû ${eur2(e.encore)} HT</p>` : ''}</div>
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>Ligne</th><th class="num">Montant HT</th><th>Après l’annulation</th></tr></thead>
      <tbody>${vues.map(p => `<tr data-ligne-annulation="${p.id}"><td>${esc(nom(p))}${p.invoice_number ? ` <span class="muted small">${esc(p.invoice_number)}</span>` : ''}</td><td class="num">${eur2(payAmount(p))}</td><td>${apres(p)}</td></tr>`).join('')}</tbody></table></div>
    ${e ? operationsHTML(s, e.ops, a.regime) : ''}
    ${regul.length ? `<div class="mt small" data-a-regulariser><b class="warn-txt">À régulariser</b> — rien n’est fait automatiquement :<ul>${regul.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
    ${journal.length ? `<details class="mt"><summary>Historique (${journal.length})</summary><ul class="small">${journal.map(j => `<li>${fmtDate(j.at)} · ${esc(ACT[j.action] || j.action)}${j.auteur ? ` par ${esc(j.auteur)}` : ''}${j.motif ? ` — ${esc(j.motif)}` : ''}${detail(j)}${j.action === 'corriger' ? ` (montant dû : ${eur2(j.avant?.montant_du_ht)} → ${eur2(j.apres?.montant_du_ht)}${j.avant?.origine !== j.apres?.origine ? ` ; origine : ${esc(ORIGINE_LABEL[j.avant?.origine] || '—')} → ${esc(ORIGINE_LABEL[j.apres?.origine] || '—')}` : ''}${j.avant?.commission !== j.apres?.commission ? ` ; commission : ${esc(COMMISSION_LABEL[j.avant?.commission] || '—')} → ${esc(COMMISSION_LABEL[j.apres?.commission] || '—')}` : ''})` : ''}</li>`).join('')}</ul></details>` : ''}
  </div>`;
}

// ─── (v1.73, L4 — décisions d'Anthony du 28/11/2026, 16 h 46) suivi des régularisations ──────────────────────────────────────
export const DOSSIER_LABEL = {a_regulariser: 'À régulariser', pret: 'Prêt à clôturer', regularise: 'Régularisé'};
const MOTIF = {regime: 'montant dû à saisir (« Corriger l’annulation »)', facturation: 'reste à facturer', avoir: 'avoir à émettre', encaissement: 'reste à encaisser', remboursement: 'reste à rembourser',
  a_rattacher: 'avoir importé à rattacher sur la date', avenant: 'avenant signé à renseigner', commission: 'commission à revoir ou à régulariser'};
/** (v1.74, L5) écarts de commission en clair, montants par eur2 */
const ecartsTxt = c => (c?.ecarts || []).map(e => `${ECART_COMMISSION[e.k]} ${eur2(e.montant)}`).join(' ; ');
/** (v1.74, L5) ligne « Commission » du suivi : retenu / fait / écart (production : versé ; booking : facturé net et encaissé) */
function commissionLigne(a, c){
  if (!c) return '';
  const fait = c.cible == null ? '—' : c.verse != null ? `${eur2(c.verse + (c.restitue || 0))} versés${c.restitue ? ` − ${eur2(c.restitue)} restitués` : ''}` : `${eur2(c.factureNetHt)} facturés · ${eur2(c.encaisseHt)} encaissés`;
  const com = paymentsOf(a.show_id).find(p => p.kind === 'artbo');
  const rests = com ? (S.db.commission_restitutions || []).filter(r => r.payment_id === com.id) : [];
  const trop = (c.ecarts || []).some(e => e.k === 'restituer');
  const detail = rests.map(r => `<li data-restitution="${r.id}"${r.annule_at ? ' class="muted"' : ''}>${r.annule_at ? '<s>' : ''}Restitution ${eur2(r.montant)} le ${esc(fmtDate(r.date))} · ${esc(payerLabel(r.compte, byId('projects', byId('shows', a.show_id)?.project_id)))} · réf. ${esc(r.reference)}${r.annule_at ? `</s> — annulée (${esc(r.annule_motif)})` : ` <button class="btn sm ghost" data-act="restitutionAnnuler" data-id="${r.id}">Annuler…</button>`}</li>`).join('');
  return `<tr data-suivi="commission"><td data-label="Rubrique"><b>Commission L’ArtBo (HT)</b> <span class="muted small">${esc(COMMISSION_LABEL[a.commission] || '')}</span></td>
    <td class="num" data-label="Prévu">${c.cible == null ? '<span class="warn-txt">à revoir</span>' : eur2(c.cible)}</td><td class="num" data-label="Fait">${fait}</td>
    <td class="num" data-label="Reste"><b${c.bloque ? ' class="warn-txt"' : ''}>${c.bloque ? esc(c.cible == null ? 'à décider' : ecartsTxt(c)) : 'réglée'}</b>
      ${trop ? ` <button class="btn sm ghost" data-act="annulationRestitution" data-id="${a.show_id}">Enregistrer une restitution…</button>` : ''}${detail ? `<ul class="small">${detail}</ul>` : ''}</td></tr>`;
}
/** Avenant, commission, blocages et bouton de clôture (tous régimes) */
function piedSuivi(s, a, sv, d, {avenant = true} = {}){
  const avenantOk = sv.avenantDispense ? '<span class="muted">non requis (sans frais, aucune facture émise)</span>'
    : a.avenant_signe ? `signé · ${lien(a.avenant_lien)}` : '<span class="warn-txt">à renseigner</span>';
  const doc = a.avenant_doc_id ? ` · <a href="https://docs.google.com/document/d/${esc(a.avenant_doc_id)}/edit" target="_blank" rel="noopener" data-avenant-doc>avenant généré le ${fmtDate(a.avenant_doc_at)} ↗</a>` : '';
  const bloque = sv.blocages.filter(b => MOTIF[b.code]);
  return `<div class="steps mt">${avenant ? `<label>Avenant signé</label><span data-avenant>${avenantOk}${doc} ${sv.avenantDispense ? '' : `<button class="btn sm ghost" data-act="annulationAvenant" data-id="${a.id}">Renseigner l’avenant…</button>
        <button class="btn sm ghost" data-act="annulationAvenantGenerer" data-id="${a.id}">Générer l’avenant…</button>`}</span>` : '<label>Avenant</label><span class="muted">non demandé en booking (L’ArtBo n’est pas partie au contrat)</span>'}
      ${a.regime === 'coprod' ? '' : `<label>Commission</label><span>${sv.blocages.some(b => b.code === 'commission') ? '<span class="warn-txt">bloque la clôture</span>' : 'ne bloque pas'} <button class="btn sm ghost" data-act="annulationCommission" data-id="${a.id}">Commission…</button></span>`}
      <label>Dépenses dues</label><span class="muted">suivies dans le budget de la date (ne bloquent pas)</span></div>
    ${d === 'regularise' ? '' : bloque.length ? `<p class="small" data-blocages><b>Avant de clôturer :</b> ${bloque.map(b => `<span data-blocage="${b.code}">${esc(MOTIF[b.code])}</span>`).join(' · ')}</p>`
      : `<p data-pret><button class="btn primary sm" data-act="annulationCloturer" data-id="${a.id}">Clôturer…</button> <span class="small muted">Tout est réglé : la base revérifie avant de passer le dossier à « Régularisé ».</span></p>`}`;
}
const ttcOu = (v, ht) => v == null ? `<span class="warn-txt">TTC à vérifier</span>${ht != null ? ` <span class="muted small">(${eur2(ht)} HT)</span>` : ''}` : `${eur2(v)} TTC`;
/** Preuves : avoirs rattachés aux factures de la date ; remboursements faits (date, compte, référence, rapproché ou non) et décidés */
function preuves(s){
  const bill = paymentsOf(s.id).filter(p => CESSION.includes(p.kind) && isInvoiced(p)), proj = byId('projects', s.project_id);
  const avoirs = bill.flatMap(p => avoirsOf(p.id).map(x => `<li data-preuve-avoir>${esc(x.invoice_number || 'Avoir')}${x.invoice_date ? ` du ${fmtDate(x.invoice_date)}` : ''} : ${eur2(x.amount_ht)} HT sur ${esc(nom(p))}</li>`));
  const rembs = bill.flatMap(p => reglementsOf(p.id).filter(r => r.sens === 'remboursement').map(r => r.etat === 'fait'
    ? `<li data-preuve-remboursement="fait">${eur2(r.montant_ttc)} TTC remboursés le ${fmtDate(r.date)}${r.compte ? ` depuis ${esc(payerLabel(r.compte, proj))}` : ''}${r.reference ? ` · réf. ${esc(r.reference)}` : ''} · ${r.transaction_id ? 'rapproché' : '<b>Non rapproché</b>'}</li>`
    : `<li data-preuve-remboursement="a_faire" class="muted">${eur2(r.montant_ttc)} TTC « à faire » (décidé) — non compté tant qu’il n’est pas fait</li>`));
  return {avoirs, rembs};
}
/** Tableau prévu / fait / reste, état du dossier, motifs de blocage, avenant et clôture (onglet Annulation) */
export function suiviHTML(s, e){
  const a = e.a, sv = e.suivi, d = e.dossier;
  const etat = `<span class="${d === 'regularise' ? 'ok-badge' : d === 'pret' ? 'badge' : 'warn-badge'}" data-dossier="${d}">${esc(DOSSIER_LABEL[d])}</span>`;
  const rouvert = a.reouvert_at && d !== 'regularise' ? `<p class="warn-txt small" data-reouvert>Rouvert automatiquement le ${fmtDate(a.reouvert_at)} — ${esc(a.reouvert_cause || '')}</p>` : '';
  const ferme = a.cloture_at ? `<p class="small" data-cloture>Régularisé le ${fmtDate(a.cloture_at)}${a.cloture_par ? ` par ${esc(a.cloture_par)}` : ''}.</p>` : '';
  // (v1.74) booking : la commission seule (L5) ; coréalisation / coproduction sans montant (fiche d'avant la v1.74) : montant dû à saisir
  if (!sv.cession){
    const tete = `<section class="mt annul-suivi" data-suivi-regularisation><h3 class="block-title">Suivi des régularisations ${etat}</h3>${rouvert}${ferme}`;
    if (a.regime === 'booking') return `${tete}<p class="small">Booking : la régularisation porte sur la seule commission de L’ArtBo (facture à l’artiste, avoir, encaissement ou remboursement).</p>
      ${sv.commission ? `<div class="tbl-wrap"><table class="cards"><thead><tr><th>Rubrique</th><th class="num">Retenu</th><th class="num">Fait</th><th class="num">Reste</th></tr></thead><tbody>${commissionLigne(a, sv.commission)}</tbody></table></div>` : '<p class="small muted">Aucune ligne de commission sur cette date.</p>'}
      ${piedSuivi(s, a, sv, d, {avenant: false})}</section>`;
    return `${tete}<p class="small warn-txt">Montant dû à saisir : « Corriger l’annulation ».</p>${piedSuivi(s, a, sv, d)}</section>`;
  }
  const {avoirs, rembs} = preuves(s);
  // (28/11/2026, 23 h 10) avoirs « À rattacher » dont le lien avec CETTE date est établi (show_id posé par la synchronisation) : ils
  // bloquent la clôture, affichés avec leur résolution (mêmes actions que la liste « Avoirs Pennylane à rattacher ») ; rattaché ou
  // classé « Hors MATRICE », un avoir ne bloque plus. Un avoir sans lien établi avec la date (show_id vide) ne la bloque pas.
  const aRattacher = avoirsARattacher().filter(x => x.show_id === s.id);
  const arHTML = aRattacher.length ? `<div class="mt small" data-avoirs-a-rattacher><b class="warn-txt">Avoir${aRattacher.length > 1 ? 's' : ''} importé${aRattacher.length > 1 ? 's' : ''} à rattacher sur cette date</b> — bloque${aRattacher.length > 1 ? 'nt' : ''} la clôture tant qu’il${aRattacher.length > 1 ? 's ne sont' : ' n’est'} pas traité${aRattacher.length > 1 ? 's' : ''} :
    ${aRattacher.map(x => `<div class="file-row" data-avoir-a-rattacher="${x.id}"><span>${esc(x.invoice_number || 'Avoir ' + x.pennylane_id)} · − ${eur2(x.amount_ht)} HT${x.invoice_date ? ' · ' + fmtDate(x.invoice_date) : ''}${x.reason ? ` — <span class="muted">${esc(x.reason)}</span>` : ''}</span>
      ${x.url ? `<a class="btn sm ghost" href="${esc(x.url)}" target="_blank" rel="noopener">Voir ↗</a>` : ''} <button class="btn sm" data-act="avoirRattacher" data-id="${x.id}">Rattacher…</button> <button class="btn sm ghost" data-act="avoirHors" data-id="${x.id}">Hors MATRICE…</button></div>`).join('')}</div>` : '';
  const ligne = (code, titre, prevu, fait, reste, detail = '') => `<tr data-suivi="${code}"><td data-label="Rubrique"><b>${titre}</b>${detail}</td><td class="num" data-label="Prévu">${prevu}</td>
    <td class="num" data-label="Fait">${fait}</td><td class="num" data-label="Reste"><b${sv.blocages.some(b => b.code === code) ? ' class="warn-txt"' : ''}>${reste}</b></td></tr>`;
  const R = sv.remboursement, E = sv.encaissement;
  return `<section class="mt annul-suivi" data-suivi-regularisation>
    <h3 class="block-title">Suivi des régularisations ${etat}</h3>${rouvert}${ferme}
    <div class="tbl-wrap"><table class="cards"><thead><tr><th>Rubrique</th><th class="num">Prévu</th><th class="num">Fait</th><th class="num">Reste</th></tr></thead><tbody>
      ${ligne('facturation', 'Facturation (HT)', eur2(sv.facturation.prevu), eur2(sv.facturation.fait), eur2(sv.facturation.reste), ' <span class="muted small">montant dû · facturé net · reste à facturer</span>')}
      ${ligne('encaissement', 'Encaissement', E.prevuTtc == null ? ttcOu(null, sv.du) : `${eur2(E.prevuTtc)} TTC`, E.faitTtc == null ? ttcOu(null) : `${eur2(E.faitTtc)} TTC`, ttcOu(E.resteTtc, E.resteHt), ' <span class="muted small">montant dû · encaissé net · reste à encaisser</span>')}
      ${ligne('avoir', 'Avoirs (HT)', eur2(sv.avoir.prevu), eur2(sv.avoir.fait), eur2(sv.avoir.reste), `${avoirs.length ? `<ul class="small">${avoirs.join('')}</ul>` : ' <span class="muted small">aucun avoir rattaché</span>'}<span class="muted small">Un avoir ne rembourse rien.</span>`)}
      ${ligne('remboursement', 'Remboursements', R.prevuTtc == null ? ttcOu(null, R.resteHt) : `${eur2(R.prevuTtc)} TTC`, `${eur2(R.faitTtc)} TTC`, ttcOu(R.resteTtc, R.resteHt), rembs.length ? `<ul class="small">${rembs.join('')}</ul>` : ' <span class="muted small">aucun remboursement enregistré</span>')}
      ${commissionLigne(a, sv.commission)}
    </tbody></table></div>${arHTML}${piedSuivi(s, a, sv, d)}
    <p class="small"><button class="btn sm ghost" data-act="subtab" data-key="prod:${s.id}" data-tab="factures">Factures, avoirs et remboursements →</button>
      <span class="muted">Rattacher un avoir, enregistrer un remboursement : depuis l’onglet Factures. Rien n’est créé automatiquement.</span></p>
  </section>`;
}
/** Avenant signé (décision 2) : case + lien ; décocher peut rouvrir un dossier régularisé (base : annulation_avenant) */
export async function avenantAnnulation(annulId){
  const a = (S.db.annulations || []).find(x => x.id === annulId && !x.retablie_at); if (!a) return;
  return openModal({title: 'Avenant d’annulation', saveLabel: 'Enregistrer', cancelLabel: 'Fermer', values: {id: 'avenant:' + a.id, signe: !!a.avenant_signe, lien: a.avenant_lien || ''},
    extraTop: `<p class="help full">Le justificatif de la décision d’annulation reste dans la fiche.${a.avenant_doc_id ? ` Avenant généré : <a href="https://docs.google.com/document/d/${esc(a.avenant_doc_id)}/edit" target="_blank" rel="noopener">ouvrir le Google Doc ↗</a> — coche « signé » avec le lien du document signé.` : ' « Générer l’avenant… » prépare le document depuis le modèle de Réglages › Contrats.'}</p>`,
    fields: [{k: 'signe', label: 'Avenant signé', type: 'checkbox', full: true}, {k: 'lien', label: 'Lien vers l’avenant signé', placeholder: 'https://…', full: true}],
    onSave: async v => {
      const signe = !!v.signe, l = String(v.lien || '').trim();
      if (signe && !l){ toast('Indique le lien vers l’avenant signé', true); return false; }
      const {error} = await sb.rpc('annulation_avenant', {p_id: a.id, p_signe: signe, p_lien: l || null});
      if (error){ toast(error.message, true); return false; }
      await recharger(a.show_id); toast('Avenant enregistré'); return true;
    }});
}
/** Clôture manuelle (décision 1) : confirmation, puis la base revérifie toutes les conditions (annulation_cloturer) */
export async function cloturerAnnulation(annulId){
  const a = (S.db.annulations || []).find(x => x.id === annulId && !x.retablie_at); if (!a) return;
  const s = byId('shows', a.show_id), e = s && etatAnnulation(s);
  if (!e || e.dossier !== 'pret') return toast('Le dossier n’est pas prêt à clôturer', true);
  if ((await ask({title: 'Clôturer la régularisation ?', text: `Tout est réglé : ${a.regime === 'booking' ? 'commission retenue facturée et encaissée' : a.regime === 'coprod' ? 'résultat de la coproduction clôturé, avenant signé' : 'facturation, encaissements, avoirs et remboursements à zéro, avenant renseigné ou non requis, commission sans blocage'}. Le dossier passera à « Régularisé » ; il se rouvrira de lui-même si un mouvement fait réapparaître un reste.`,
    actions: [{value: true, label: 'Clôturer'}], cancel: 'Revenir'})) !== true) return;
  const {error} = await sb.rpc('annulation_cloturer', {p_id: a.id});
  await recharger(a.show_id);
  if (error) return toast(error.message, true);
  toast('Dossier régularisé'); render();
}

/** (v1.74, L5) Commission d'une date annulée : à revoir, non due, ou maintenue (montant HT) ; motif obligatoire (base : annulation_commission) */
export async function commissionAnnulation(annulId){
  const a = (S.db.annulations || []).find(x => x.id === annulId && !x.retablie_at); if (!a) return;
  const s = byId('shows', a.show_id), com = s && paymentsOf(s.id).find(p => p.kind === 'artbo');
  const fige = com && (a.regime === 'booking' ? isInvoiced(com) : transfersOf(com.id).length > 0 || !!com.paid_at);
  return openModal({title: 'Commission L’ArtBo (date annulée)', saveLabel: 'Enregistrer', cancelLabel: 'Fermer',
    values: {id: 'commission:' + a.id, commission: a.commission || 'a_revoir', commission_retenue: a.commission_retenue_ht ?? ''},
    extraTop: `<p class="help full">${com ? `Commission d’origine : <b>${eur2(a.commission_ligne?.montant_initial ?? payAmount(com))} HT</b>. ` : 'Aucune ligne de commission sur cette date. '}${fige
      ? 'La ligne est déjà ' + (a.regime === 'booking' ? 'facturée' : 'versée (en tout ou partie)') + ' : son montant ne change pas ; l’écart avec ce qui est retenu reste à régulariser (avoir, remboursement, versement ou restitution), et bloque la clôture.'
      : 'Non due : la ligne ne doit plus être émise. Maintenue : elle prend le montant retenu.'} Le montant d’origine reste dans la fiche.</p>`,
    fields: [{k: 'commission', label: 'Commission', type: 'select', blank: false, options: Object.entries(COMMISSION_LABEL)},
      {k: 'commission_retenue', label: 'Montant maintenu (HT)', type: 'number', placeholder: 'si maintenue'},
      {k: 'motif', label: 'Motif', type: 'textarea', rows: 2, full: true}],
    onSave: async v => {
      const statut = v.commission || 'a_revoir', ret = num(v.commission_retenue), motif = String(v.motif || '').trim();
      if (statut === 'maintenue' && !(ret > 0)){ toast('Indique le montant de la commission maintenue (HT)', true); return false; }
      if (!motif){ toast('Indique le motif', true); return false; }
      const {error} = await sb.rpc('annulation_commission', {p_id: a.id, p_statut: statut, p_retenue: statut === 'maintenue' ? ret : null, p_motif: motif});
      if (error){ toast(error.message, true); return false; }
      await recharger(a.show_id); toast('Commission enregistrée'); return true;
    }});
}
/** (v1.74, L6) Indemnité d'annulation : montant HT (vide = aucune), TVA choisie, motif ; recalcule les lignes non émises (base : annulation_indemnite) */
export async function indemniteAnnulation(annulId){
  const a = (S.db.annulations || []).find(x => x.id === annulId && !x.retablie_at); if (!a) return;
  const s = byId('shows', a.show_id); if (!s) return;
  return openModal({title: INDEMNITE_LABEL, saveLabel: 'Enregistrer', cancelLabel: 'Fermer',
    values: {id: 'indemnite:' + a.id, indemnite: a.indemnite_ht ?? '', indemnite_tva: a.indemnite_tva != null ? String(Number(a.indemnite_tva)) : ''},
    extraTop: `<p class="help full">L’indemnité est <b>comprise</b> dans le montant total dû (${eur2(a.montant_du_ht)} HT) et facturée sur sa propre ligne ; les lignes de cession non émises portent le reste. La TVA se choisit à chaque fois (traitement fiscal à préciser). Vide = aucune indemnité.</p>`,
    fields: [{k: 'indemnite', label: 'Indemnité (HT)', type: 'number'}, {k: 'indemnite_tva', label: 'TVA de l’indemnité', type: 'select', options: tvaIndemnite(showVat(s))},
      {k: 'motif', label: 'Motif', type: 'textarea', rows: 2, full: true}],
    onSave: async v => {
      const ht = num(v.indemnite), tva = v.indemnite_tva === '' || v.indemnite_tva == null ? null : Number(v.indemnite_tva), motif = String(v.motif || '').trim();
      if (ht != null && !(ht > 0)){ toast('Indemnité : plus de 0 € HT, ou laisse vide', true); return false; }
      if (ht != null && ht > Number(a.montant_du_ht) + 0.005){ toast('L’indemnité fait partie du montant total dû : elle ne peut pas le dépasser', true); return false; }
      if (ht != null && tva == null){ toast('Choisis la TVA de l’indemnité', true); return false; }
      if (!motif){ toast('Indique le motif', true); return false; }
      const {error} = await sb.rpc('annulation_indemnite', {p_id: a.id, p_ht: ht, p_tva: ht == null ? null : tva, p_motif: motif});
      if (error){ toast(error.message, true); return false; }
      await recharger(a.show_id); toast(ht == null ? 'Indemnité retirée' : 'Indemnité enregistrée'); return true;
    }});
}

/** (v1.74, L5) « Enregistrer une restitution » : trop-versé de commission DÉJÀ rendu (montant, date, compte, référence) ; aucun
 * virement ; le versement d'origine reste ; une restitution partielle laisse l'écart ouvert (base : commission_restitution) */
export async function restitutionCommission(showId){
  const s = byId('shows', showId), e = s && etatAnnulation(s), c = e?.suivi?.commission; if (!c) return;
  const reste = (c.ecarts || []).find(x => x.k === 'restituer')?.montant || 0, proj = byId('projects', s.project_id);
  return openModal({title: 'Enregistrer une restitution de commission', saveLabel: 'Enregistrer', cancelLabel: 'Fermer',
    values: {id: 'restitution:' + s.id, montant: reste, date: today(), compte: 'artbo'},
    extraTop: `<p class="help full">Restitution <b>déjà faite</b> au compte de l’artiste (aucun virement n’est lancé). Trop-versé restant : <b>${eur2(reste)}</b>. Le versement d’origine reste enregistré ; une restitution partielle laisse l’écart ouvert.</p>`,
    fields: [{k: 'montant', label: 'Montant restitué', type: 'number'}, {k: 'date', label: 'Date du virement', type: 'date'},
      {k: 'compte', label: 'Parti de', type: 'select', blank: false, options: ['compte', 'artbo', 'artiste', 'autre'].map(x => [x, payerLabel(x, proj)])},
      {k: 'reference', label: 'Référence du virement', full: true}],
    onSave: async v => {
      const m = num(v.montant), ref = String(v.reference || '').trim();
      if (!(m > 0)){ toast('Montant restitué : plus de 0 €', true); return false; }
      if (m > reste + 0.005){ toast(`Restitution plus grande que le trop-versé restant (${eur2(reste)})`, true); return false; }
      if (!v.date){ toast('Indique la date du virement', true); return false; }
      if (!ref){ toast('Indique la référence du virement', true); return false; }
      const {error} = await sb.rpc('commission_restitution', {p_show: s.id, p_montant: m, p_date: v.date, p_compte: v.compte, p_reference: ref});
      if (error){ toast(error.message, true); return false; }
      await refreshFor('commission_restitutions', 'show_id', [s.id]); toast('Restitution enregistrée'); return true;
    }});
}
async function annulerRestitution(id){
  const r = (S.db.commission_restitutions || []).find(x => x.id === id && !x.annule_at); if (!r) return;
  const m = await askText({title: 'Annuler la restitution ?', text: `Restitution de ${eur2(r.montant)} du ${fmtDate(r.date)} (réf. ${r.reference}) : elle reste dans l’historique, marquée annulée, et ne compte plus.`,
    label: 'Motif', ok: 'Annuler la restitution', check: v => String(v || '').trim() ? '' : 'Motif obligatoire'});
  if (m == null) return;
  const {error} = await sb.rpc('commission_restitution_annuler', {p_id: r.id, p_motif: m});
  if (error) return toast(error.message, true);
  await refreshFor('commission_restitutions', 'show_id', [r.show_id]); await refreshFor('annulations', 'show_id', [r.show_id]); toast('Restitution annulée'); render();
}

export const ANNUL_ACTIONS = {
  annulationRestitution: t => restitutionCommission(t.dataset.id),
  restitutionAnnuler: t => annulerRestitution(t.dataset.id),
  annulationAvenant: t => avenantAnnulation(t.dataset.id),
  annulationAvenantGenerer: async t => { const a = (S.db.annulations || []).find(x => x.id === t.dataset.id && !x.retablie_at);
    if (a && await genererAvenant(a.id)){ await recharger(a.show_id); render(); } },
  annulationCommission: t => commissionAnnulation(t.dataset.id),
  annulationIndemnite: t => indemniteAnnulation(t.dataset.id),
  annulationCloturer: t => cloturerAnnulation(t.dataset.id),
  annulerDate: t => annulerDate(t.dataset.id, t.dataset.statut || 'Annulée'),
  annulationCorriger: t => corrigerAnnulation(t.dataset.id),
  annulationRetablir: t => retablirDate(t.dataset.id),
};

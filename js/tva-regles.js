/**
 * 🧾 TVA des lignes de facturation — chantier v2, §10 du cahier des charges du 03/12/2026 (module pur, sans état : testé par
 * tests/static/tva-regles.mjs). Même règle côté base : public.payment_vat / public.payment_vat_regle (migration v2_02_tva).
 *
 * Principes (cahier §10) :
 *  - la TVA dépend des PARTIES (qui facture, qui reçoit, quelle nature de facture), jamais du seul nom de l'artiste ;
 *  - règles CONFIGURABLES dans Réglages › TVA et autoliquidation (réglage `vat_rules`) ;
 *  - une facture DÉJÀ ÉMISE garde sa référence : le TTC réellement facturé (relevé dans Pennylane) s'il est connu, sinon la TVA notée
 *    sur la ligne ; une règle ajoutée après coup ne change jamais le montant d'une facture émise (elle produit une « suggestion ») ;
 *  - une TVA ABSENTE n'est pas une TVA à 0 % ni à 20 % : le taux par défaut reste utilisé pour les montants attendus (comportement
 *    d'avant), mais la ligne est signalée « TVA présumée » ;
 *  - l'AUTOLIQUIDATION est un régime distinct (TVA facturée 0 €, due par le client), jamais confondu avec un taux saisi à 0 %.
 */

export const VAT_REGIMES = [['taux', 'Taux de TVA'], ['autoliquidation', 'Autoliquidation'], ['non_soumise', 'Non soumise à la TVA']];
export const VAT_NATURES = [['*', 'Toutes les factures'], ['commission', 'Commissions (L’ArtBo, partenaire)'], ['cachet', 'Cachets (acompte, solde, autre)']];
export const regimeLabel = v => (VAT_REGIMES.find(([k]) => k === v) || [null, 'Taux de TVA'])[1];
export const DEFAUT_COMMISSION = 20, DEFAUT_CACHET = 5.5;

const plein = v => v != null && String(v).trim() !== '';
const num = v => plein(v) && Number.isFinite(Number(v)) ? Number(v) : null;

/** Nature de la facture d'une ligne */
export const natureDe = p => ['artbo', 'partner'].includes(p?.kind) ? 'commission' : 'cachet';
/** Qui facture : L'ArtBoristerie, ou le partenaire de la date pour sa part de commission */
export const emetteurDe = (p, show) => p?.kind === 'partner' ? 'partner:' + (show?.partner_id || '?') : 'artbo';
/** Qui reçoit la facture : commission L'ArtBo → la structure administrative de l'artiste (client prévu de la facture de commission,
 *  comme la fonction Pennylane) ; cachet → l'organisateur de la date ; part du partenaire → INCONNU (A3 : le destinataire ne se déduit
 *  pas d'un nom de fichier ; seules les règles « tout destinataire » s'appliquent). Facture émise : le client réel relevé dans
 *  Pennylane prime (tvaLigne, destinataireReel). */
export const destinataireDe = (p, show, project) => p?.kind === 'partner' ? null : natureDe(p) === 'commission' ? project?.admin_structure_id || null : show?.structure_id || null;

/** Règles lisibles (réglage brut {regles, historique} ou liste → liste propre, règles invalides écartées avec leur motif) */
export function normaliserRegles(raw){
  const ok = [], rejets = [];
  (Array.isArray(raw) ? raw : Array.isArray(raw?.regles) ? raw.regles : []).forEach((r, i) => {
    const pb = !r || typeof r !== 'object' ? 'règle illisible'
      : !plein(r.emetteur) ? 'émetteur manquant' : !plein(r.destinataire) ? 'destinataire manquant'
      : !VAT_NATURES.some(([k]) => k === (r.nature || '*')) ? 'nature inconnue'
      : !VAT_REGIMES.some(([k]) => k === r.regime) ? 'régime inconnu'
      : r.regime === 'taux' && (num(r.taux) == null || num(r.taux) < 0 || num(r.taux) > 100) ? 'taux entre 0 et 100 % à indiquer' : '';
    if (pb) rejets.push({index: i, motif: pb});
    else ok.push({id: r.id || 'r' + i, emetteur: String(r.emetteur), destinataire: String(r.destinataire), nature: r.nature || '*',
      regime: r.regime, taux: r.regime === 'taux' ? num(r.taux) : 0, note: plein(r.note) ? String(r.note) : ''});
  });
  return {regles: ok, rejets};
}

/** Règle applicable : la plus précise (destinataire précis 4, émetteur précis 2, nature précise 1) ; à égalité, la première de la liste */
export function regleApplicable(regles, {emetteur, destinataire, nature}){
  let best = null, score = -1;
  for (const r of regles || []){
    if (r.emetteur !== '*' && r.emetteur !== emetteur) continue;
    if (r.destinataire !== '*' && r.destinataire !== destinataire) continue;
    if (r.nature !== '*' && r.nature !== nature) continue;
    const sc = (r.destinataire !== '*' ? 4 : 0) + (r.emetteur !== '*' ? 2 : 0) + (r.nature !== '*' ? 1 : 0);
    if (sc > score){ best = r; score = sc; }
  }
  return best;
}

/**
 * TVA d'une ligne. Entrées : p (ligne), show, project, regles (normalisées), emise (facture émise), ht (montant HT de la ligne),
 * interne (commission de production : pas de facture).
 * Sortie : {taux, regime, source, regle, suggestion, ttcFacture}
 *   source : 'interne' | 'facture' (TTC relevé dans Pennylane) | 'ligne' | 'date' | 'regle' | 'defaut' (TVA présumée)
 *   suggestion : règle qui donnerait un autre traitement à une facture émise (à qualifier, jamais appliquée seule)
 */
export function tvaLigne({p, show, project, regles = [], emise = false, ht = null, interne = false, destinataireReel = null}){
  if (interne) return {taux: 0, regime: 'interne', source: 'interne', regle: null, suggestion: null, ttcFacture: null};
  // destinataire RÉEL d'une facture émise (client Pennylane relevé = structure liée) prioritaire sur le destinataire prévu
  const nature = natureDe(p), regle = regleApplicable(regles, {emetteur: emetteurDe(p, show), destinataire: destinataireReel || destinataireDe(p, show, project), nature});
  const regimeLigne = ['autoliquidation', 'non_soumise'].includes(p?.vat_regime) ? p.vat_regime : null;
  const tauxLigne = num(p?.vat_rate);
  let out;
  // taux réel : TTC ÷ HT RELEVÉS dans Pennylane (le HT de la Matrice seulement si le HT relevé manque) ; arrondi au dixième
  // (des montants arrondis au centime donneraient 5,49 % au lieu de 5,5 %) — relecture B1 du 03/12/2026
  // HT relevé à 0 (facture ou ligne à 0 €) : aucun taux réel calculable — on passe aux sources suivantes (relecture du 03/12, −100 %)
  const ttcF = num(p?.invoiced_ttc), htF = num(p?.invoiced_ht), htN = htF != null ? htF : num(ht);
  if (emise && ttcF != null && htN > 0 && ttcF >= 0){
    const taux = Math.round((ttcF / htN - 1) * 1000) / 10;
    out = {taux: Math.abs(taux) < 0.005 ? 0 : taux, regime: regimeLigne || 'taux', source: 'facture', ttcFacture: ttcF};
  }
  else if (regimeLigne) out = {taux: 0, regime: regimeLigne, source: 'ligne'};
  else if (tauxLigne != null) out = {taux: tauxLigne, regime: 'taux', source: 'ligne'};
  else if (nature === 'cachet' && num(show?.vat_rate) != null) out = {taux: num(show.vat_rate), regime: 'taux', source: 'date'};
  else if (regle && !emise) out = {taux: regle.regime === 'taux' ? regle.taux : 0, regime: regle.regime, source: 'regle'};
  else out = {taux: nature === 'commission' ? DEFAUT_COMMISSION : DEFAUT_CACHET, regime: 'taux', source: 'defaut'};
  // facture émise : une règle qui dirait autre chose est une SUGGESTION à qualifier (correction soumise à l'accord d'Anthony)
  const differe = regle && (regle.regime !== out.regime || (regle.regime === 'taux' && regle.taux !== out.taux));
  return {ttcFacture: null, ...out, regle: out.source === 'regle' ? regle : null, suggestion: emise && differe ? regle : null};
}

/** Libellé court du traitement de TVA d'une ligne (tableaux, exports) */
export function tvaTexte(info){
  if (!info) return '';
  if (info.regime === 'interne') return 'pas de facture';
  if (info.regime === 'autoliquidation') return 'Autoliquidation (TVA due par le client)';
  if (info.regime === 'non_soumise') return 'Non soumise à la TVA';
  const t = String(info.taux).replace('.', ',') + ' %';
  return info.source === 'defaut' ? `${t} présumés (TVA non renseignée)` : info.source === 'facture' ? `${t} (facture Pennylane)` : t;
}

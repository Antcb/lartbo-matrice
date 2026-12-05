/**
 * 🎟️ Billetterie — chantier v2, §23 à §29 du cahier des charges du 03/12/2026 (module pur, sans état : testé par
 * tests/static/ticketing-regles.mjs). Écran : js/views/ticketing.js ; relevés : table `ticket_releves` (migration v2_05).
 *
 * Règles :
 *  - un RELEVÉ = nombre TOTAL de billets vendus à une date (cumul), par tarif si connu, invitations à part ; l'évolution est
 *    calculée par différence avec le relevé précédent ; les relevés se corrigent (historique de la correction gardé) ;
 *  - relevé GLOBAL (l'organisateur ne donne que le total) : recette ESTIMÉE au prix moyen prévisionnel (s'il est renseigné),
 *    signalée « estimée », remplaçable par une ventilation réelle plus tard ;
 *  - jauge totale ≠ jauge commercialisable (jauge − invitations prévues) ; les invitations ne génèrent aucune recette ;
 *  - billets restant à vendre pour le break : au panier moyen PRÉVISIONNEL des ventes restantes (quotas prévus restants) ;
 *  - frais de billetterie : fixe par billet, % des ventes, forfait ; à la charge du public (ajoutés au prix, hors recette) ou de
 *    l'organisateur / de la production (déduits de la recette) ;
 *  - un billet vendu n'est PAS un encaissement : les encaissements (reversements de la plateforme ou de l'organisateur) se notent à part.
 */

const plein = v => v != null && String(v).trim() !== '';
export const num = v => plein(v) && Number.isFinite(Number(String(v).replace(',', '.'))) ? Number(String(v).replace(',', '.')) : null;
const c2 = n => Math.round(n * 100) / 100;
export const TARIFS_TYPES = ['Plein tarif', 'Tarif réduit', 'Prévente', 'Sur place'];

/** Relevés d'une date triés (date du relevé puis création) avec l'évolution par rapport au précédent */
export function evolution(releves){
  const rs = [...(releves || [])].filter(r => !r.annule_at).sort((a, b) => String(a.releve_le).localeCompare(String(b.releve_le)) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
  return rs.map((r, i) => { const prev = rs[i - 1], d = prev ? (num(r.total_vendus) ?? 0) - (num(prev.total_vendus) ?? 0) : num(r.total_vendus) ?? 0;
    const jours = prev ? Math.max(1, Math.round((new Date(r.releve_le) - new Date(prev.releve_le)) / 864e5)) : null;
    return {...r, delta: d, jours, parJour: jours ? c2(d / jours) : null, baisse: prev ? d < 0 : false}; });
}
/** Rythme des ventes : billets par jour sur les `fenetre` derniers jours couverts par des relevés */
export function rythme(releves, fenetre = 7){
  const ev = evolution(releves); if (ev.length < 2) return null;
  const last = ev[ev.length - 1], lim = new Date(new Date(last.releve_le) - fenetre * 864e5);
  const base = [...ev].reverse().find(r => new Date(r.releve_le) <= lim) || ev[0];
  const j = Math.max(1, Math.round((new Date(last.releve_le) - new Date(base.releve_le)) / 864e5));
  return c2(((num(last.total_vendus) ?? 0) - (num(base.total_vendus) ?? 0)) / j);
}

/** Recette d'un relevé : par tarif si ventilé (prix TTC × quantités), sinon estimée au prix moyen prévisionnel */
export function recetteReleve(r, tarifs, prixMoyenPrevu){
  const par = r?.par_tarif && typeof r.par_tarif === 'object' ? r.par_tarif : null;
  const ventile = par && Object.keys(par).length && (tarifs || []).some((t, i) => num(par[t.key ?? i]) != null);
  if (ventile){
    const brut = c2((tarifs || []).reduce((s, t, i) => s + (num(par[t.key ?? i]) ?? 0) * (num(t.price) ?? 0), 0));
    const n = (tarifs || []).reduce((s, t, i) => s + (num(par[t.key ?? i]) ?? 0), 0);
    return {brut, estimee: false, ecart: n !== (num(r.total_vendus) ?? 0) ? (num(r.total_vendus) ?? 0) - n : 0};
  }
  const pm = num(prixMoyenPrevu);
  return pm == null ? {brut: null, estimee: true, ecart: 0} : {brut: c2((num(r?.total_vendus) ?? 0) * pm), estimee: true, ecart: 0};
}

/** Prix moyen prévisionnel (quotas prévus × prix) ; panier moyen des ventes RESTANTES (quotas prévus − vendus par tarif) */
export function prixMoyenPrevu(tarifs){
  const q = (tarifs || []).reduce((s, t) => s + (num(t.qty) ?? 0), 0);
  return q ? c2((tarifs || []).reduce((s, t) => s + (num(t.qty) ?? 0) * (num(t.price) ?? 0), 0) / q) : null;
}
export function panierRestant(tarifs, parTarif){
  const rest = (tarifs || []).map((t, i) => ({price: num(t.price) ?? 0, q: Math.max(0, (num(t.qty) ?? 0) - (num(parTarif?.[t.key ?? i]) ?? 0))}));
  const q = rest.reduce((s, x) => s + x.q, 0);
  return q ? c2(rest.reduce((s, x) => s + x.q * x.price, 0) / q) : prixMoyenPrevu(tarifs);
}

/** Frais de billetterie d'un nombre de billets et d'une recette brute TTC : {total, public, organisateur} */
export function fraisBilletterie(cfg, billets, brut){
  const fixe = (num(cfg?.frais_fixe) ?? 0) * (billets || 0), pctv = (num(cfg?.frais_pct) ?? 0) / 100 * (brut || 0), forfait = num(cfg?.frais_forfait) ?? 0;
  const total = c2(fixe + pctv + forfait), pub = cfg?.frais_a_charge === 'public';
  return {total, public: pub ? total : 0, organisateur: pub ? 0 : total};
}

/**
 * Indicateurs d'une date : {vendus, invitations, jaugeTotale, jaugeCommerciale, restantes, remplissage, occupation, brut, estimee,
 *   frais, net, encaisse, aRecevoir, breakBillets, resteBreak, dernier}
 * entrées : capacity (jauge), tarifs (prix TTC, quotas prévus), invitationsPrevues, releves, cfg (frais, encaissements),
 *           breakBillets (break contractuel ou calculé, en billets payants), breakRecette (seuil en recette brute TTC, facultatif)
 */
export function indicateurs({capacity, tarifs = [], invitationsPrevues = 0, releves = [], cfg = {}, breakBillets = null, breakRecette = null}){
  const ev = evolution(releves), dernier = ev[ev.length - 1] || null;
  const vendus = num(dernier?.total_vendus) ?? 0, invitations = num(dernier?.invitations) ?? (num(invitationsPrevues) ?? 0);
  const jaugeTotale = num(capacity), jaugeCommerciale = jaugeTotale == null ? null : Math.max(0, jaugeTotale - (num(invitationsPrevues) ?? 0));
  const rec = dernier ? recetteReleve(dernier, tarifs, prixMoyenPrevu(tarifs)) : {brut: 0, estimee: false, ecart: 0};
  const frais = fraisBilletterie(cfg, vendus, rec.brut ?? 0);
  const net = rec.brut == null ? null : c2(rec.brut - frais.organisateur - (num(cfg?.remboursements) ?? 0));
  const encaisse = c2((cfg?.encaissements || []).reduce((s, e) => s + (num(e.montant) ?? 0), 0));
  let resteBreak = null;
  if (num(breakBillets) != null) resteBreak = Math.max(0, num(breakBillets) - vendus);
  else if (num(breakRecette) != null && rec.brut != null){ const pr = panierRestant(tarifs, dernier?.par_tarif); resteBreak = pr ? Math.max(0, Math.ceil((num(breakRecette) - rec.brut) / pr)) : null; }
  return {vendus, invitations, jaugeTotale, jaugeCommerciale,
    restantes: jaugeTotale == null ? null : Math.max(0, jaugeTotale - vendus - invitations),
    remplissage: jaugeCommerciale ? c2(vendus / jaugeCommerciale * 100) : null,
    occupation: jaugeTotale ? c2((vendus + invitations) / jaugeTotale * 100) : null,
    brut: rec.brut, estimee: rec.estimee && !!dernier, ecartVentilation: rec.ecart, frais: frais.total, fraisPublic: frais.public,
    net, encaisse, aRecevoir: net == null ? null : c2(Math.max(0, net - encaisse)), breakBillets: num(breakBillets), resteBreak,
    rythme: rythme(releves), dernier};
}

/** Import CSV / Excel : lignes {date, show_key, total, invitations} → relevés, doublons (même date et même jour de relevé) repérés */
export function planImport(lignes, existants, trouverDate){
  const out = [], vus = new Set();
  for (const [i, l] of (lignes || []).entries()){
    const show = trouverDate(l), jour = String(l.releve_le || '').slice(0, 10), total = num(l.total_vendus);
    let pb = !show ? 'date introuvable' : !/^\d{4}-\d{2}-\d{2}$/.test(jour) ? 'jour du relevé illisible (AAAA-MM-JJ ou JJ/MM/AAAA)' : total == null || total < 0 || !Number.isInteger(total) ? 'total vendu illisible' : '';
    const cle = show ? show.id + '|' + jour : null;
    if (!pb && vus.has(cle)) pb = 'doublon dans le fichier';
    const deja = !pb && (existants || []).find(r => r.show_id === show.id && String(r.releve_le) === jour && !r.annule_at);
    out.push({ligne: i + 2, show, releve_le: jour, total_vendus: total, invitations: num(l.invitations), action: pb ? 'refus' : deja ? (num(deja.total_vendus) === total && (num(deja.invitations) ?? null) === (num(l.invitations) ?? null) ? 'identique' : 'mise_a_jour') : 'creation', existant: deja || null, motif: pb});
    if (cle) vus.add(cle);
  }
  return out;
}

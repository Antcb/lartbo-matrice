/**
 * Notifications : canaux et fréquences par compte — chantier v2, §82–§83 (module PUR, aucun import ; même règle que
 * apps-script/Code.gs : notifCanal_, recapDu_, notifsDuRecap_ — comparées par tests/static/notif-canaux.mjs).
 *
 * Complète la v1.82 sans la changer : une catégorie DÉSACTIVÉE (notif_off, coupures gardées par le serveur) reste « Aucune » ;
 * pour une catégorie reçue, chaque compte choisit le canal (MATRICE, mail, les deux) ; les alertes indispensables ne peuvent
 * jamais être sans canal. Récapitulatif par mail : immédiat (à chaque passage horaire du script), quotidien (heure choisie) ou
 * hebdomadaire (jour et heure choisis) ; chaque compte a SA date de dernier récapitulatif (aucun doublon, rien de perdu).
 * Sans réglage : comportement d'avant (MATRICE + récapitulatif quotidien du matin).
 */
export const CANAUX = [['les_deux', 'MATRICE et mail'], ['matrice', 'MATRICE seulement'], ['mail', 'Mail seulement']];
export const FREQUENCES = [['quotidien', 'Récapitulatif quotidien'], ['hebdo', 'Récapitulatif hebdomadaire'], ['immediat', 'Dès que possible (toutes les heures)']];
export const JOURS = [['1', 'lundi'], ['2', 'mardi'], ['3', 'mercredi'], ['4', 'jeudi'], ['5', 'vendredi'], ['6', 'samedi'], ['7', 'dimanche']];
export const HEURE_DEFAUT = 7;

export const canalDe = (canaux, cat) => { const c = canaux && typeof canaux === 'object' ? canaux[cat] : null; return CANAUX.some(x => x[0] === c) ? c : 'les_deux'; };
/** Visible dans la cloche : pas masquée par une désactivation (masquee) et canal MATRICE */
export const dansCloche = (cat, canaux, masquee) => !masquee && canalDe(canaux, cat) !== 'mail';
/** Envoyée par mail : pas masquée et canal mail */
export const parMail = (cat, canaux, masquee) => !masquee && canalDe(canaux, cat) !== 'matrice';

/** Réglage du récapitulatif lisible : {frequence, heure, jour, explicite} */
export function recapDe(r){
  const ok = r && typeof r === 'object' && FREQUENCES.some(f => f[0] === r.frequence);
  const h = ok && Number.isInteger(Number(r.heure)) && Number(r.heure) >= 0 && Number(r.heure) <= 23 ? Number(r.heure) : HEURE_DEFAUT;
  const j = ok && /^[1-7]$/.test(String(r.jour)) ? Number(r.jour) : 1;
  return {frequence: ok ? r.frequence : 'quotidien', heure: h, jour: j, explicite: !!ok};
}

/** Le récapitulatif de ce compte est-il dû à ce passage du script ? maintenant = {jour: 1..7 (lundi = 1), heure: 0..23, iso} (heure de Paris)
 *  dernier = instant ISO du dernier récapitulatif de ce compte (ou null). Un passage horaire ; jamais deux fois dans la même fenêtre. */
export function recapDu(r, maintenant, dernier){
  const x = recapDe(r), d = dernier ? Date.parse(dernier) : NaN, now = Date.parse(maintenant.iso);
  const depuis = isNaN(d) ? Infinity : (now - d) / 36e5;   // heures
  if (x.frequence === 'immediat') return true;
  if (maintenant.heure !== x.heure) return false;
  if (x.frequence === 'quotidien') return depuis > 20;
  return maintenant.jour === x.jour && depuis > 6 * 24;
}

/** Notifications à mettre dans le récapitulatif : créées après le dernier récapitulatif de ce compte, par mail, non masquées */
export function notifsDuRecap(notifs, {canaux, dernier, categorieDe, masquee}){
  const d = dernier ? Date.parse(dernier) : NaN;
  return (notifs || []).filter(n => !n.withdrawn_at && (isNaN(d) ? !n.emailed_at : Date.parse(n.created_at) > d) && parMail(categorieDe(n), canaux, masquee(n)));   // premier récapitulatif : comme avant (pas encore envoyées)
}

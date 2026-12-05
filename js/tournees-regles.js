/**
 * 🚐 Tour Management — chantier v2, §48 à §63 du cahier des charges du 03/12/2026 (module pur : tests/static/tournees-regles.mjs).
 * Écran : js/tournees.js ; tables tournee_* , materiel, ata_carnets, guest_demandes (migration 2026-12-03_v2_08_tournees.sql) ;
 * page publique de consultation : route.html (js/route-page.js, fonction serveur route_get).
 *
 * Références étudiées (documentations publiques) : Master Tour (itinéraire par journées faites d'événements, équipe et
 * contacts, hôtels et chambres, transports, guest list avec quotas et verrouillage, publication vers l'application mobile,
 * consultation hors connexion) et Corbac (feuilles de route, planning, hébergements, invitations). Écarts et choix : JOURNAL.md (D10).
 *
 * Règles :
 *  - une journée = des événements indépendants ; une heure est en minutes depuis minuit DU JOUR de l'événement (≥ 1440 = après
 *    minuit, affichée « 01:30 (+1) ») ; un événement peut être relatif à un autre (début ou fin de l'autre ± écart) : il suit ;
 *  - fuseau horaire par événement (IANA, Europe/Paris par défaut) : les comparaisons se font en instants absolus ;
 *  - incompatibilité : une même personne sur deux événements qui se chevauchent, ou une arrivée de transport après le début
 *    de l'événement suivant de ses passagers ;
 *  - rien n'est inventé : un poste, un barème de per diem, une capacité de chambre « personnalisée » ou une valeur de matériel
 *    absents restent « à indiquer ».
 */
const plein = v => v != null && String(v).trim() !== '';
export const num = v => plein(v) && Number.isFinite(Number(String(v).replace(',', '.'))) ? Number(String(v).replace(',', '.')) : null;
const c2 = n => Math.round(n * 100) / 100;

export const TYPES_EVT = [['depart', 'Départ'], ['vol', 'Vol'], ['train', 'Train'], ['arrivee', 'Arrivée'], ['dechargement', 'Déchargement'], ['installation', 'Installation'],
  ['montage', 'Montage'], ['balances', 'Balances'], ['interview', 'Interview'], ['repas', 'Repas'], ['portes', 'Ouverture des portes'], ['concert', 'Concert'],
  ['demontage', 'Démontage'], ['hotel', 'Départ vers l’hôtel'], ['repetition', 'Répétition'], ['voyage', 'Journée de voyage'], ['repos', 'Journée de repos'], ['autre', 'Autre']];
export const typeLabel = t => (TYPES_EVT.find(x => x[0] === t) || [null, t || '—'])[1];
export const POSTES = [['artiste', 'Artiste'], ['musicien', 'Musicien'], ['technicien', 'Technicien'], ['chauffeur', 'Chauffeur'], ['regisseur', 'Régisseur'],
  ['tour_manager', 'Tour manager'], ['accompagnateur', 'Accompagnateur'], ['prestataire', 'Prestataire'], ['exterieur', 'Intervenant extérieur']];
export const posteLabel = p => (POSTES.find(x => x[0] === p) || [null, p || '—'])[1];
/** Rubriques d'une feuille de route (§52) ; « finances » et « administratif » sont confidentielles (§60) */
export const RUBRIQUES = [['concert', 'Informations du concert'], ['lieu', 'Lieu, adresse et accès'], ['contacts_locaux', 'Contacts locaux'], ['equipe', 'Équipe et contacts'],
  ['planning', 'Planning et horaires'], ['transports', 'Transports'], ['acces', 'Stationnement et accès livraison'], ['technique', 'Informations techniques'],
  ['repas', 'Repas'], ['hebergement', 'Hébergement'], ['documents', 'Documents utiles'], ['consignes', 'Consignes particulières'], ['suivant', 'Déplacement suivant'],
  ['finances', 'Informations financières'], ['administratif', 'Informations administratives']];
export const CONFIDENTIELLES = ['finances', 'administratif'];
/** Droits par défaut d'un poste : toutes les rubriques non confidentielles ; tour manager et régisseur voient la vision générale.
 *  Proposition modifiable dans Réglages › Tour Management (tm_postes) — aucune donnée financière sans droit explicite. */
export const DROITS_DEFAUT = Object.fromEntries(POSTES.map(([p]) => [p, {rubriques: RUBRIQUES.map(r => r[0]).filter(r => !CONFIDENTIELLES.includes(r)), general: ['tour_manager', 'regisseur'].includes(p)}]));
export const CHAMBRES = [['single', 'Single', 1], ['double', 'Double', 2], ['twin', 'Twin', 2], ['triple', 'Triple', 3], ['autre', 'Personnalisée', null]];
export const PRISES = [['organisateur', 'Pris en charge par l’organisateur'], ['production', 'Pris en charge par la production'], ['per_diem', 'Per diem'], ['aucun', 'Repas non nécessaire']];
export const MOMENTS = [['petit_dejeuner', 'Petit-déjeuner'], ['dejeuner', 'Déjeuner'], ['diner', 'Dîner'], ['apres_concert', 'Après concert']];
export const TRANSPORTS = [['vehicule', 'Véhicule'], ['vol', 'Vol'], ['train', 'Train'], ['local', 'Transport local'], ['autre', 'Autre']];
export const PROVENANCES = [['equipe', 'Transporté par l’équipe'], ['organisateur', 'Fourni par l’organisateur'], ['location', 'Loué'], ['mis_a_disposition', 'Mis à disposition'], ['intervenant', 'Propre à un intervenant']];
export const ETATS_MATERIEL = [['bon', 'Bon état'], ['use', 'Usé'], ['a_reparer', 'À réparer'], ['hors_service', 'Hors service']];
export const labelDe = (liste, k) => (liste.find(x => x[0] === k) || [null, k || '—'])[1];

/* ───────────── heures ───────────── */
/** « 21:30 » → 1290 ; « 01:30 » après un repère du soir (apres ≥ 12:00) → 1530 (passage après minuit) ; vide → null */
export function parseHm(txt, {apres = null} = {}){
  const m = String(txt ?? '').trim().match(/^(\d{1,2})\s*[:hH.]\s*(\d{2})?$/); if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2] || 0); if (h > 47 || mi > 59) return null;
  let v = h * 60 + mi; if (apres != null && v < apres && apres >= 720 && v < 720) v += 1440;
  return v;
}
/** 1530 → « 01:30 (+1) » */
export const hm = v => { if (v == null || !Number.isFinite(v)) return '—'; const j = Math.floor(v / 1440), r = ((v % 1440) + 1440) % 1440;
  return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}${j > 0 ? ` (+${j})` : j < 0 ? ` (${j})` : ''}`; };

/** Décalage d'un fuseau à une date (minutes, ex. Paris en été : 120) — Intl seulement, aucune table inventée */
export function decalageFuseau(date, tz = 'Europe/Paris'){
  try {
    const d = new Date(`${date}T12:00:00Z`), f = new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'});
    const p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
    return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - d.getTime()) / 60000);
  } catch { return null; }
}
/** Instant absolu (ms UTC) d'une heure locale d'un jour dans un fuseau */
export function instant(date, minutes, tz = 'Europe/Paris'){
  if (!date || minutes == null) return null; const off = decalageFuseau(date, tz); if (off == null) return null;
  return Date.parse(`${date}T00:00:00Z`) + (minutes - off) * 60000;
}

/** Résout les horaires relatifs : {id → {debut, fin, erreur}} ; rel = {ref, bord: 'debut'|'fin', ecart} ; durée gardée */
export function resoudre(evts){
  const par = new Map((evts || []).map(e => [e.id, e])), out = new Map();
  const calc = (e, pile = new Set()) => {
    if (out.has(e.id)) return out.get(e.id);
    let debut = num(e.debut), fin = num(e.fin), erreur = '';
    if (e.rel?.ref){
      const r = par.get(e.rel.ref);
      if (!r) erreur = 'événement de référence supprimé';
      else if (pile.has(e.id)) erreur = 'horaires relatifs en boucle';
      else {
        pile.add(e.id); const rr = calc(r, pile); pile.delete(e.id);
        const base = e.rel.bord === 'fin' ? rr.fin ?? rr.debut : rr.debut;
        if (rr.erreur && base == null) erreur = 'référence sans horaire';
        else if (base == null) erreur = 'référence sans horaire';
        else {
          const jours = r.date && e.date ? Math.round((Date.parse(r.date) - Date.parse(e.date)) / 864e5) : 0;   // référence un autre jour
          const duree = debut != null && fin != null ? fin - debut : null;
          debut = base + jours * 1440 + (num(e.rel.ecart) ?? 0); fin = duree != null ? debut + duree : fin;
        }
      }
    }
    if (debut != null && fin != null && fin < debut) fin += 1440;   // fin après minuit
    const res = {debut, fin, erreur}; out.set(e.id, res); return res;
  };
  for (const e of evts || []) calc(e);
  return out;
}

/** Participants d'un événement : liste vide = toute l'équipe présente ce jour-là */
export function participants(e, membres){
  const presents = (membres || []).filter(m => present(m, e.date));
  return (e.participants || []).length ? presents.filter(m => e.participants.includes(m.id)) : presents;
}
/** Présence d'un membre un jour : périodes [{du, au}] ; aucune période = toute la tournée ; remplacé ce jour-là = absent */
export function present(m, date){
  if (!date) return true;
  const per = Array.isArray(m?.periodes) ? m.periodes.filter(p => p && (p.du || p.au)) : [];
  if (per.length && !per.some(p => (!p.du || date >= p.du) && (!p.au || date <= p.au))) return false;
  if ((m?.absences || []).includes(date)) return false;
  return true;
}

/** Incompatibilités horaires : une même personne sur deux événements qui se chevauchent (instants absolus, fuseaux compris) */
export function conflits(evts, membres){
  const h = resoudre(evts), out = [];
  const box = (evts || []).map(e => { const r = h.get(e.id), tz = e.tz || 'Europe/Paris';
    return {e, a: instant(e.date, r.debut, tz), b: instant(e.date, r.fin ?? r.debut, tz), qui: new Set(participants(e, membres).map(m => m.id))}; })
    .filter(x => x.a != null && !['repos', 'voyage'].includes(x.e.type));
  for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++){
    const x = box[i], y = box[j]; if (!(x.a < y.b && y.a < x.b)) continue;
    if (x.e.parallele || y.e.parallele) continue;   // explicitement compatible (ex. repas pendant les balances d'un autre groupe)
    const communs = [...x.qui].filter(q => y.qui.has(q)); if (communs.length) out.push({a: x.e.id, b: y.e.id, membres: communs});
  }
  return out;
}

/** Modification groupée : décale les événements choisis (les relatifs suivent leur référence, ils ne sont pas décalés deux fois) */
export function decaler(evts, ids, minutes){
  const choisis = new Set(ids), d = num(minutes) ?? 0;
  return (evts || []).filter(e => choisis.has(e.id) && !(e.rel?.ref && choisis.has(e.rel.ref)) && !e.rel?.ref)
    .map(e => ({id: e.id, debut: num(e.debut) == null ? null : num(e.debut) + d, fin: num(e.fin) == null ? null : num(e.fin) + d}))
    .concat((evts || []).filter(e => choisis.has(e.id) && e.rel?.ref && !choisis.has(e.rel.ref)).map(e => ({id: e.id, rel: {...e.rel, ecart: (num(e.rel.ecart) ?? 0) + d}})));
}
/** Duplication d'une journée (ou d'une journée type) vers une autre date : références relatives renvoyées vers les copies */
export function dupliquer(evts, versDate, nouvelId){
  const map = new Map((evts || []).map(e => [e.id, nouvelId(e)]));
  return (evts || []).map(e => ({...e, id: map.get(e.id), date: versDate, rel: e.rel?.ref ? {...e.rel, ref: map.get(e.rel.ref) || null} : null}))
    .map(e => e.rel && !e.rel.ref ? {...e, rel: null} : e);
}

/* ───────────── hébergements ───────────── */
export const capaciteChambre = c => num(c?.capacite) ?? (CHAMBRES.find(x => x[0] === c?.type) || [])[2] ?? null;
/** Nuits couvertes par un hébergement : du jour d'arrivée (inclus) au jour de départ (exclu) */
export function nuits(h){
  if (!h?.arrivee) return []; const out = []; let d = h.arrivee; const fin = h.depart || h.arrivee;
  for (let i = 0; i < 60 && (d < fin || (d === h.arrivee && fin === h.arrivee)); i++){ out.push(d); if (fin === h.arrivee) break; const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10); }
  return out;
}
/** Contrôle des chambres : capacité dépassée, personne logée deux fois la même nuit, présents non logés (information) */
export function controleChambres(hebergements, membres){
  const alertes = [], parNuit = new Map();
  for (const h of hebergements || []) for (const c of h.chambres || []){
    const cap = capaciteChambre(c), occ = (c.occupants || []).filter(Boolean);
    if (cap == null) alertes.push({h: h.id, type: 'capacite', texte: `${h.nom || 'Hébergement'} : capacité de la chambre ${c.numero || ''} à indiquer`.replace(/\s+à/, ' à')});
    else if (occ.length > cap) alertes.push({h: h.id, type: 'surcapacite', texte: `${h.nom || 'Hébergement'} : ${occ.length} personnes pour une chambre ${labelDe(CHAMBRES, c.type).toLowerCase()} (${cap})`});
    for (const n of nuits(h)) for (const o of occ){ const k = n + '|' + o; if (parNuit.has(k) && parNuit.get(k) !== h.id + (c.numero || c.id)) alertes.push({h: h.id, type: 'double', membre: o, nuit: n, texte: 'personne logée deux fois la même nuit'}); parNuit.set(k, h.id + (c.numero || c.id)); }
  }
  const nonLoges = [];
  for (const n of [...new Set((hebergements || []).flatMap(nuits))]) for (const m of membres || []) if (present(m, n) && !parNuit.has(n + '|' + m.id) && !m.loge_ailleurs) nonLoges.push({nuit: n, membre: m.id});
  return {alertes, nonLoges};
}

/* ───────────── repas et per diem ───────────── */
/** Totaux par jour : coût production (repas pris en charge par la production) et per diem ; doublons (même personne, jour, moment) */
export function totauxRepas(repas){
  const vus = new Set(), doublons = [], parDate = {};
  for (const r of repas || []){
    const k = `${r.membre_id}|${r.date}|${r.moment}`; if (vus.has(k)){ doublons.push(r); continue; } vus.add(k);
    const d = parDate[r.date] ||= {production: 0, per_diem: 0, organisateur: 0, aucun: 0, aIndiquer: 0};
    const m = num(r.montant);
    if (r.prise === 'production' || r.prise === 'per_diem'){ if (m == null) d.aIndiquer++; else d[r.prise] = c2(d[r.prise] + m); }
    else d[r.prise] = (d[r.prise] || 0) + 1;
  }
  return {parDate, doublons};
}
/** Lignes de budget d'une date (une par nature, montant recalculé : jamais additionné deux fois) */
export const lignesBudgetRepas = (date, t) => [['production', 'Repas (tournée, pris en charge par la production)'], ['per_diem', 'Per diem (tournée)']]
  .map(([k, label]) => ({date, cle: k, label, montant: t?.parDate?.[date]?.[k] ?? 0}));

/* ───────────── transports ───────────── */
/** Contrôles d'un transport : passagers au-delà des places du véhicule ; arrivée après le début de l'événement suivant d'un passager */
export function controleTransport(t, {places = null, evts = [], membres = []} = {}){
  const out = [], pax = (t.passagers || []).filter(Boolean), p = num(places);
  if (p != null && pax.length + (t.chauffeur && !pax.includes(t.chauffeur) ? 1 : 0) > p) out.push(`${pax.length + (t.chauffeur && !pax.includes(t.chauffeur) ? 1 : 0)} personnes pour ${p} places`);
  const arr = instant(t.date_arrivee || t.date, num(t.arrivee), t.tz_arrivee || t.tz || 'Europe/Paris');
  if (arr != null){
    const h = resoudre(evts);
    for (const e of evts){
      if (['depart', 'vol', 'train', 'arrivee', 'voyage', 'repos', 'hotel'].includes(e.type)) continue;
      const debut = instant(e.date, h.get(e.id)?.debut, e.tz || 'Europe/Paris'); if (debut == null) continue;
      const qui = participants(e, membres).map(m => m.id).filter(id => pax.includes(id) || id === t.chauffeur);
      const dep = instant(t.date, num(t.depart), t.tz || 'Europe/Paris');
      if (qui.length && debut < arr && (dep == null || debut > dep)) out.push(`arrivée après le début de « ${e.nom || typeLabel(e.type)} »`);
    }
  }
  return [...new Set(out)];
}
/** Trajet routier vs horaires : temps de route (s) entre deux lieux comparé au temps disponible (fin d'un événement → début du suivant) */
export function routeCompatible({finPrecedent, debutSuivant, dureeSecondes}){
  if (finPrecedent == null || debutSuivant == null || dureeSecondes == null) return {ok: null, marge: null};
  const marge = Math.round((debutSuivant - finPrecedent) / 60000 - dureeSecondes / 60);
  return {ok: marge >= 0, marge};
}
/** Liens vers Apple Plans, Google Maps, Waze (coordonnées ou adresse) */
export function liensCarte({lat, lng, adresse}){
  const q = lat != null && lng != null ? `${lat},${lng}` : encodeURIComponent(adresse || '');
  if (!q) return null;
  return {apple: `https://maps.apple.com/?daddr=${q}`, google: `https://www.google.com/maps/dir/?api=1&destination=${q}`,
    waze: lat != null && lng != null ? `https://waze.com/ul?ll=${q}&navigate=yes` : `https://waze.com/ul?q=${q}&navigate=yes`};
}

/* ───────────── matériel ───────────── */
/** Liste de chargement (ou de déchargement : ordre inverse) d'un véhicule pour une date : lignes affectées, poids et valeurs */
export function listeChargement(materiel, affectations, {vehicule = null, date = null, dechargement = false} = {}){
  const par = new Map((materiel || []).map(m => [m.id, m]));
  const lignes = (affectations || []).filter(a => (!vehicule || a.vehicule === vehicule) && (!date || !(a.dates || []).length || a.dates.includes(date)))
    .map((a, i) => { const m = par.get(a.materiel_id); if (!m) return null; const q = num(a.quantite) ?? num(m.quantite) ?? 1;
      return {ordre: num(a.ordre) ?? i + 1, materiel_id: m.id, designation: m.designation, quantite: q, poids: num(m.poids) == null ? null : c2(num(m.poids) * q / (num(m.quantite) || 1)), vehicule: a.vehicule || null}; })
    .filter(Boolean).sort((a, b) => a.ordre - b.ordre);
  if (dechargement) lignes.reverse();
  const poids = lignes.some(l => l.poids == null) ? null : c2(lignes.reduce((s, l) => s + l.poids, 0));
  return {lignes, poids, pieces: lignes.reduce((s, l) => s + l.quantite, 0), poidsIncomplet: lignes.some(l => l.poids == null)};
}

/* ───────────── carnet ATA ───────────── */
/** Liste générale du carnet (exigences publiques : CCI Paris Île-de-France, douane française, guide HMRC) :
 *  n° d'ordre, désignation commerciale avec marque / modèle et numéro de série (sinon « NSN »), nombre de pièces, poids,
 *  valeur (neuf : prix de vente ; usagé : valeur de remplacement), pays d'origine. Seuls des articles identiques se regroupent.
 *  Le matériel fourni par l'organisateur ou loué sur place ne voyage pas : il est exclu (signalé). */
export function ataListe(selection, materiel){
  const par = new Map((materiel || []).map(m => [m.id, m])), lignes = [], exclus = [], manques = [];
  for (const s of selection || []){
    const m = par.get(s.materiel_id); if (!m) continue;
    if (['organisateur'].includes(m.provenance)){ exclus.push({materiel_id: m.id, motif: 'fourni par l’organisateur : ne voyage pas'}); continue; }
    const q = num(s.quantite) ?? num(m.quantite) ?? 1, vu = num(m.valeur), pu = num(m.poids);
    const n = lignes.length + 1, d = [m.designation, m.marque, m.modele].filter(plein).join(' — ');
    const l = {n, materiel_id: m.id, designation: d, numero_serie: plein(m.numero_serie) ? m.numero_serie : 'NSN', quantite: q,
      poids: pu == null ? null : c2(pu * q / (num(m.quantite) || 1)), valeur: vu == null ? null : c2(vu * q / (num(m.quantite) || 1)), devise: m.devise || 'EUR', origine: m.origine || null,
      proprietaire: m.proprietaire || null};
    const manque = []; if (!plein(m.designation)) manque.push('désignation'); if (l.valeur == null) manque.push('valeur'); if (l.poids == null) manque.push('poids');
    if (!plein(m.origine)) manque.push('pays d’origine'); if (q > 1 && !plein(m.numero_serie) && !m.identiques) manque.push('articles identiques ? (sinon une ligne par article)');
    if (manque.length) manques.push({n, materiel_id: m.id, manque});
    lignes.push(l);
  }
  const valeurs = {}; for (const l of lignes) if (l.valeur != null) valeurs[l.devise] = c2((valeurs[l.devise] || 0) + l.valeur);
  return {lignes, exclus, manques, totaux: {lignes: lignes.length, pieces: lignes.reduce((s, l) => s + l.quantite, 0),
    poids: lignes.some(l => l.poids == null) ? null : c2(lignes.reduce((s, l) => s + l.poids, 0)), valeurs}};
}
/** Échéances du carnet : validité (12 mois au plus, date indiquée par la CCI — jamais calculée à sa place), restitution,
 *  passages (chaque sortie d'un pays doit avoir son entrée / réimportation) */
export function ataEcheances(c, aujourdhui){
  const alertes = [];
  if (!c?.valide_jusqu) alertes.push({niveau: 'info', texte: 'date de validité à indiquer (figure sur le carnet délivré)'});
  else {
    const j = Math.round((Date.parse(c.valide_jusqu) - Date.parse(aujourdhui)) / 864e5);
    if (j < 0) alertes.push({niveau: 'erreur', texte: `carnet expiré depuis ${-j} jour(s)`});
    else if (j <= 30) alertes.push({niveau: 'alerte', texte: `carnet valable encore ${j} jour(s)`});
    if (c.delivre_le && Date.parse(c.valide_jusqu) - Date.parse(c.delivre_le) > 366 * 864e5) alertes.push({niveau: 'alerte', texte: 'validité supérieure à 12 mois : à vérifier'});
  }
  const fin = c?.retour_prevu || c?.valide_jusqu;
  if (!c?.restitue_le && fin && aujourdhui > fin) alertes.push({niveau: 'alerte', texte: 'carnet à restituer à la CCI (voyage terminé)'});
  const sorties = {}; for (const p of c?.passages || []){ const k = p.pays || '?'; if (p.type === 'entree') sorties[k] = (sorties[k] || 0) + 1; if (p.type === 'sortie') sorties[k] = (sorties[k] || 0) - 1; }
  for (const [pays, n] of Object.entries(sorties)) if (n > 0) alertes.push({niveau: 'alerte', texte: `${pays} : entrée sans sortie enregistrée`});
  return alertes;
}

/* ───────────── invitations (guest list) ───────────── */
/** État de la liste d'une représentation : quota total, validées, en attente, reste, verrouillage (manuel ou date limite passée) */
export function guestEtat(cfg, demandes, {maintenant, demandeur = null} = {}){
  const total = num(cfg?.quota), valides = (demandes || []).filter(d => d.statut === 'validee').reduce((s, d) => s + (num(d.nombre) ?? 1), 0);
  const attente = (demandes || []).filter(d => d.statut === 'demandee').reduce((s, d) => s + (num(d.nombre) ?? 1), 0);
  const verrouillee = !!cfg?.verrouillee || (!!cfg?.date_limite && !!maintenant && maintenant.slice(0, 10) > cfg.date_limite);
  const quotaP = demandeur ? num(cfg?.quotas?.[demandeur]) : null;
  const sienne = demandeur ? (demandes || []).filter(d => d.demandeur === demandeur && d.statut !== 'refusee').reduce((s, d) => s + (num(d.nombre) ?? 1), 0) : 0;
  return {total, valides, attente, restant: total == null ? null : Math.max(0, total - valides), verrouillee,
    quotaPersonne: quotaP, restantPersonne: quotaP == null ? null : Math.max(0, quotaP - sienne)};
}
/** Une demande peut-elle être déposée / validée ? motif sinon */
export function guestControle(cfg, demandes, d, {action = 'demander', maintenant} = {}){
  const e = guestEtat(cfg, demandes.filter(x => x.id !== d.id), {maintenant, demandeur: d.demandeur}), n = num(d.nombre) ?? 1;
  if (!plein(d.invite_nom)) return 'nom de l’invité à indiquer';
  if (e.verrouillee) return 'liste verrouillée';
  if (action === 'demander' && e.restantPersonne != null && n > e.restantPersonne) return `quota de la personne dépassé (reste ${e.restantPersonne})`;
  if (action === 'valider' && e.restant != null && n > e.restant) return `quota de la représentation dépassé (reste ${e.restant})`;
  return '';
}

/* ───────────── visibilité (§60) ───────────── */
/** Rubriques autorisées d'un membre : union des droits de ses postes (Réglages, sinon défaut) puis ajustements individuels */
export function droitsMembre(m, cfgPostes = {}){
  const rub = new Set(); let general = false;
  for (const p of m?.postes || []){ const d = cfgPostes[p] || DROITS_DEFAUT[p] || {rubriques: [], general: false}; (d.rubriques || []).forEach(r => rub.add(r)); general ||= !!d.general; }
  for (const r of m?.droits?.ajouts || []) rub.add(r);
  for (const r of m?.droits?.retraits || []) rub.delete(r);
  if (m?.droits?.general != null) general = !!m.droits.general;
  return {rubriques: rub, general};
}
/** Un élément (événement, transport, hébergement, document…) est-il visible pour ce membre ?
 *  visibilite = {mode: 'tous'|'concernes'|'postes'|'personnes', postes, personnes, exclus} ; null membre = vision générale ;
 *  sans réglage : `defaut` (transports et hébergements : les personnes concernées seulement, sauf vision générale) */
export function visible(item, m, {concerne = null, defaut = 'tous'} = {}){
  if (!m) return true;
  const v = item?.visibilite || {}; if ((v.exclus || []).includes(m.id)) return false;
  switch (v.mode || defaut){
    case 'postes': return (m.postes || []).some(p => (v.postes || []).includes(p)) || (v.personnes || []).includes(m.id);
    case 'personnes': return (v.personnes || []).includes(m.id);
    case 'concernes': return concerne == null ? true : !!concerne;
    default: return true;
  }
}

/* ───────────── feuille de route (§52, §60, §61) ───────────── */
/** Feuille de route structurée, pour un membre (sa fonction, son programme) ou générale (m = null) ; seules les rubriques choisies
 *  ET autorisées sont gardées. ctx = {tournee, jours:[{date, show, lieu, contacts_locaux, technique, acces, documents, consignes}],
 *  evts, membres, hebergements, repas, transports, cfgPostes} */
export function feuilleDeRoute(ctx, m = null, rubriquesChoisies = null){
  const droits = m ? droitsMembre(m, ctx.cfgPostes) : {rubriques: new Set(RUBRIQUES.map(r => r[0])), general: true};
  const ok = r => droits.rubriques.has(r) && (!rubriquesChoisies || rubriquesChoisies.includes(r));
  const h = resoudre(ctx.evts || []), membres = ctx.membres || [];
  const nom = id => { const x = membres.find(y => y.id === id); return x ? x.nom : null; };
  const jours = (ctx.jours || []).filter(j => !m || present(m, j.date)).map((j, i, arr) => {
    const evts = (ctx.evts || []).filter(e => e.date === j.date).filter(e => !m || visible(e, m, {concerne: participants(e, membres).some(p => p.id === m.id)}))
      .sort((a, b) => (h.get(a.id)?.debut ?? 1e9) - (h.get(b.id)?.debut ?? 1e9))
      .map(e => ({nom: e.nom || typeLabel(e.type), type: e.type, debut: hm(h.get(e.id)?.debut), fin: h.get(e.id)?.fin == null ? null : hm(h.get(e.id).fin), tz: e.tz && e.tz !== 'Europe/Paris' ? e.tz : null,
        lieu: e.lieu || null, consignes: e.consignes || null, responsable: nom(e.responsable), participants: (e.participants || []).length ? e.participants.map(nom).filter(Boolean) : null,
        contacts: ok('contacts_locaux') && (e.contacts || []).length ? e.contacts : null, documents: ok('documents') && (e.documents || []).length ? e.documents.map(d => d.name) : null}));
    const out = {date: j.date, titre: j.titre || null};
    if (ok('concert') && j.show) out.concert = j.show;
    if (ok('lieu') && j.lieu) out.lieu = j.lieu;
    if (ok('contacts_locaux') && j.contacts_locaux?.length) out.contacts_locaux = j.contacts_locaux;
    if (ok('planning')) out.planning = evts;
    if (ok('transports')) out.transports = (ctx.transports || []).filter(t => t.date === j.date && (!m || visible(t, m, {defaut: droits.general ? 'tous' : 'concernes', concerne: (t.passagers || []).includes(m.id) || t.chauffeur === m.id})))
      .map(t => ({type: t.type, libelle: t.libelle || null, depart: t.lieu_depart || null, arrivee: t.lieu_arrivee || null, heure_depart: hm(num(t.depart)), heure_arrivee: num(t.arrivee) == null ? null : hm(num(t.arrivee)),
        reference: t.reference || null, vehicule: t.vehicule || null, chauffeur: nom(t.chauffeur), passagers: (t.passagers || []).map(nom).filter(Boolean),
        etapes: (t.etapes || []).length ? t.etapes.map(x => ({lieu: x.lieu, heure: x.heure || null})) : null,
        ...(ok('finances') ? {cout: num(t.cout), payeur: t.payeur || null} : {})}));
    if (ok('acces') && j.acces) out.acces = j.acces;
    if (ok('technique') && j.technique) out.technique = j.technique;
    if (ok('repas')) out.repas = (ctx.repas || []).filter(r => r.date === j.date && (!m || r.membre_id === m.id))
      .map(r => ({moment: r.moment, prise: r.prise, personne: m ? null : nom(r.membre_id), ...(m || ok('finances') ? {montant: num(r.montant)} : {}), ...(r.lieu ? {lieu: r.lieu} : {})}));
    if (ok('hebergement')) out.hebergement = (ctx.hebergements || []).filter(x => nuits(x).includes(j.date) || x.arrivee === j.date)
      .filter(x => !m || visible(x, m, {defaut: droits.general ? 'tous' : 'concernes', concerne: (x.chambres || []).some(c => (c.occupants || []).includes(m.id))}))
      .map(x => ({nom: x.nom, adresse: x.adresse || null, telephone: x.telephone || null, arrivee: x.heure_arrivee || null, depart: x.heure_depart || null, petit_dejeuner: x.petit_dejeuner || null,
        parking: x.parking || null, infos: x.infos || null, reservation: x.reservation || null, documents: ok('documents') && (x.documents || []).length ? x.documents.map(d => d.name) : null,
        chambres: (x.chambres || []).filter(c => !m || (c.occupants || []).includes(m.id) || droits.general).map(c => ({type: c.type, numero: c.numero || null, occupants: (c.occupants || []).map(nom).filter(Boolean)})),
        ...(ok('finances') ? {prise_en_charge: x.prise_en_charge || null, cout_prevu: num(x.cout_prevu), cout_reel: num(x.cout_reel)} : {})}));
    if (ok('documents') && j.documents?.length) out.documents = j.documents.filter(d => !m || visible(d, m)).map(d => typeof d === 'string' ? d : d.name || d.nom || '');
    if (ok('consignes') && j.consignes) out.consignes = j.consignes;
    if (ok('suivant')){ const n = arr[i + 1]; if (n) out.suivant = {date: n.date, lieu: n.lieu?.nom || n.titre || null, ville: n.lieu?.ville || null, km: j.vers_suivant?.km ?? null, duree: j.vers_suivant?.duree ?? null}; }
    if (ok('finances') && j.finances) out.finances = j.finances;
    return out;
  });
  const equipe = ok('equipe') ? membres.filter(x => !m || droits.general || jours.some(j => present(x, j.date)))
    .map(x => ({nom: x.nom, fonctions: (x.postes || []).map(posteLabel), telephone: x.telephone || null, mail: x.mail || null, periodes: x.periodes || []})) : null;
  return {tournee: ctx.tournee?.nom || null, pour: m ? m.nom : 'Vision générale', rubriques: [...droits.rubriques].filter(r => !rubriquesChoisies || rubriquesChoisies.includes(r)), equipe, jours};
}

/* ───────────── annonces (§62) ───────────── */
/** Destinataires d'une annonce : cible = {type, ref, ids} ; renvoie les identifiants de membres */
export function destinataires(cible, ctx){
  const membres = ctx.membres || [], ids = new Set();
  switch (cible?.type){
    case 'tournee': membres.forEach(m => ids.add(m.id)); break;
    case 'date': membres.filter(m => present(m, cible.ref)).forEach(m => ids.add(m.id)); break;
    case 'evenement': { const e = (ctx.evts || []).find(x => x.id === cible.ref); if (e) participants(e, membres).forEach(m => ids.add(m.id)); break; }
    case 'vehicule': (ctx.transports || []).filter(t => t.id === cible.ref || (t.vehicule && t.vehicule === cible.ref)).forEach(t => { (t.passagers || []).forEach(p => ids.add(p)); if (t.chauffeur) ids.add(t.chauffeur); }); break;
    case 'hebergement': (ctx.hebergements || []).filter(h => h.id === cible.ref).forEach(h => (h.chambres || []).forEach(c => (c.occupants || []).forEach(o => ids.add(o)))); break;
    case 'postes': membres.filter(m => (m.postes || []).some(p => (cible.ids || []).includes(p))).forEach(m => ids.add(m.id)); break;
    case 'personnes': (cible.ids || []).forEach(i => ids.add(i)); break;
  }
  return [...ids].filter(i => membres.some(m => m.id === i));
}
/** Prochains départs (rappels) : événements « départ / vol / train » et transports dans les `heures` à venir */
export function prochainsDeparts(evts, transports, maintenantMs, heures = 24){
  const h = resoudre(evts || []), lim = maintenantMs + heures * 3600e3, out = [];
  for (const e of evts || []) if (['depart', 'vol', 'train'].includes(e.type)){ const t = instant(e.date, h.get(e.id)?.debut, e.tz || 'Europe/Paris'); if (t != null && t >= maintenantMs && t <= lim) out.push({id: e.id, quand: t, nom: e.nom || typeLabel(e.type)}); }
  for (const x of transports || []){ const t = instant(x.date, num(x.depart), x.tz || 'Europe/Paris'); if (t != null && t >= maintenantMs && t <= lim) out.push({id: x.id, quand: t, nom: x.libelle || labelDe(TRANSPORTS, x.type)}); }
  return out.sort((a, b) => a.quand - b.quand);
}

/** §6 (05/12/2026) — montant d'un déplacement de tournée au budget de la date desservie, sans double compte ni 0 € inventé :
 *  payé par L'ArtBoristerie → son coût (inconnu → null : « à renseigner ») ; payé par un membre remboursé par note de frais → le total
 *  des dépenses VALIDÉES liées à ce déplacement (aucune encore → null) ; relié à un trajet estimé (le trajet porte le coût), organisateur
 *  ou autre → 0 (hors budget, montant connu). Même règle côté base : ndf_depenses_transport_guard (v2_19). */
export function montantTransport(x, ndfValide = null){
  if (!x || x.trajet_id) return 0;
  if (x.payeur === 'artbo') return num(x.cout);
  if (x.payeur === 'note_de_frais') return ndfValide == null ? null : Math.round(Number(ndfValide) * 100) / 100;
  return 0;
}
/** §6 — hébergement pris en charge par la production : le PRÉVU reste le prévu, le RÉEL n'est que le réel (jamais le prévu recopié en réel,
 *  jamais 0 € pour un coût inconnu) */
export const montantsHebergement = h => ({forecast: num(h?.cout_prevu), amount: num(h?.cout_reel)});

/**
 * 🔐 Profils et droits — chantier v2, §16 du cahier des charges du 03/12/2026 (module pur : tests/static/droits-regles.mjs).
 * Même règle côté serveur : fonction SQL public.droit(module, action) (migration 2026-12-03_v2_10_securite.sql), appliquée par des
 * règles d'accès RESTRICTIVES sur les tables : un droit retiré ici est refusé par la base, pas seulement caché à l'écran.
 *
 * Règles :
 *  - un compte de l'équipe SANS profil attribué garde tous les droits (comportement actuel, aucune coupure à la mise en production) ;
 *  - un profil = des actions par module (consultation, création, modification, suppression, import, export, validation),
 *    plus deux accès transversaux : informations financières, informations administratives ; projets autorisés (tous ou une liste) ;
 *  - ajustements individuels : ajouts et retraits d'actions par module, accès transversaux ;
 *  - créer, modifier ou supprimer suppose la consultation ; « administrateur » = tous les droits, dont la corbeille et l'historique.
 */
export const MODULES = [['booking', 'Booking et suivis'], ['production', 'Production et budgets'], ['finances', 'Factures et encaissements'], ['billetterie', 'Ticketing'],
  ['communication', 'Communication'], ['contacts', 'Structures et contacts'], ['projets', 'Projets et artistes'], ['taches', 'Tâches'], ['mails', 'Messagerie'],
  ['salaries', 'Salariés'], ['tournees', 'Tournées'], ['frais', 'Notes de frais'], ['espaces', 'Espaces individuels'], ['parametres', 'Paramètres opérationnels (carburant, véhicules, départ des trajets)'], ['reglages', 'Réglages'], ['historique', 'Historique et corbeille']];
export const ACTIONS = [['consultation', 'Consulter'], ['creation', 'Créer'], ['modification', 'Modifier'], ['suppression', 'Supprimer'], ['import', 'Importer'], ['export', 'Exporter'], ['validation', 'Valider']];
const TOUT = ACTIONS.map(a => a[0]), LIRE = ['consultation'], ECRIRE = ['consultation', 'creation', 'modification', 'export'];
const m = (mods, acts) => Object.fromEntries(mods.map(k => [k, acts]));
/** Profils proposés (exemples du cahier) — tous modifiables, d'autres peuvent être créés */
export const PROFILS_TYPES = [
  {cle: 'administrateur', nom: 'Administrateur', modules: m(MODULES.map(x => x[0]), TOUT), financier: true, administratif: true, sans_projet: true},
  // Booking › Valider = confirmer une date (A31, 04/12/2026) : possible sans accès financier, la suite financière est mise en attente
  {cle: 'booking', nom: 'Booking', modules: {...m(['booking'], [...ECRIRE, 'validation']), ...m(['contacts', 'projets', 'taches', 'mails'], ECRIRE), ...m(['production', 'tournees'], LIRE)}, financier: false, administratif: false},
  {cle: 'production', nom: 'Production', modules: {...m(['production', 'billetterie', 'tournees', 'contacts', 'projets', 'taches', 'frais', 'parametres'], ECRIRE), ...m(['booking', 'finances'], LIRE)}, financier: true, administratif: false},
  {cle: 'communication', nom: 'Communication', modules: {...m(['communication', 'contacts'], ECRIRE), ...m(['projets', 'booking'], LIRE)}, financier: false, administratif: false},
  {cle: 'administration', nom: 'Administration', modules: {...m(['salaries', 'frais', 'espaces', 'taches'], [...ECRIRE, 'validation']), ...m(['projets', 'tournees'], LIRE)}, financier: false, administratif: true},
  {cle: 'comptabilite', nom: 'Comptabilité', modules: {...m(['finances', 'frais'], [...ECRIRE, 'validation', 'import']), ...m(['production', 'booking', 'projets'], LIRE)}, financier: true, administratif: false},
  {cle: 'tour_management', nom: 'Tour management', modules: {...m(['tournees', 'frais'], [...ECRIRE, 'validation']), ...m(['booking', 'production', 'contacts', 'projets'], LIRE)}, financier: false, administratif: false},
  {cle: 'artiste', nom: 'Artiste', modules: m(['projets', 'tournees'], LIRE), financier: false, administratif: false},
  {cle: 'technicien', nom: 'Technicien', modules: m(['tournees'], LIRE), financier: false, administratif: false},
  {cle: 'consultation', nom: 'Consultation seule', modules: m(MODULES.map(x => x[0]).filter(k => !['salaries', 'reglages', 'historique'].includes(k)), LIRE), financier: false, administratif: false}];

/** Droits effectifs. profil null : base pas encore migrée (fonction mes_droits absente) = comportement d'avant (tous les droits) ;
 *  depuis la décision du 04/12/2026, la base renvoie pour un compte de l'équipe SANS profil un objet sans aucun droit (aucunDroit).
 *  ajustements = {ajouts: {module: [actions]}, retraits: {…}, financier, administratif, sans_projet} */
export const aucunDroit = () => ({tout: false, modules: {}, financier: false, administratif: false, projets: [], sans_projet: false});
export function droitsEffectifs(profil, ajustements = {}){
  if (!profil) return {tout: true, modules: m(MODULES.map(x => x[0]), TOUT), financier: true, administratif: true, projets: null, sans_projet: true};
  const mods = Object.fromEntries(MODULES.map(([k]) => [k, new Set(profil.modules?.[k] || [])]));
  for (const [k, acts] of Object.entries(ajustements.ajouts || {})) acts.forEach(a => mods[k]?.add(a));
  for (const [k, acts] of Object.entries(ajustements.retraits || {})) acts.forEach(a => mods[k]?.delete(a));
  for (const k of Object.keys(mods)) if (!mods[k].has('consultation')) mods[k].clear();   // agir suppose de voir
  return {tout: false, modules: Object.fromEntries(Object.entries(mods).map(([k, s]) => [k, [...s]])),
    financier: ajustements.financier ?? !!profil.financier, administratif: ajustements.administratif ?? !!profil.administratif,
    projets: Array.isArray(ajustements.projets) ? ajustements.projets : Array.isArray(profil.projets) ? profil.projets : null,
    sans_projet: ajustements.sans_projet ?? !!profil.sans_projet};
}
export const peut = (d, module, action = 'consultation') => !!d && (d.tout || (d.modules?.[module] || []).includes(action));
/** Onglets de l'application → module */
export const VUE_MODULE = {todo: 'taches', booking: 'booking', prospects: 'booking', mails: 'mails', production: 'production', ticketing: 'billetterie', communication: 'communication',
  structures: 'contacts', contacts: 'contacts', projects: 'projets', employees: 'salaries', frais: 'frais', tournees: 'tournees', espaces: 'espaces', settings: 'reglages'};
// Réglages : visibles avec le droit Réglages, ou avec le seul droit « Paramètres opérationnels » (panneaux opérationnels seulement, A34)
export const vueVisible = (d, vue) => !VUE_MODULE[vue] || peut(d, VUE_MODULE[vue]) || (vue === 'settings' && peut(d, 'parametres'));
/** A30 : un élément sans projet n'est visible d'un profil limité à des projets qu'avec le droit « éléments sans projet » */
export const projetAutorise = (d, pid) => !d?.projets || (pid == null ? !!d.sans_projet : d.projets.includes(pid));
/** Réglages opérationnels (même liste que public.reglage_operationnel, migration v2_16) */
export const REGLAGES_OPERATIONNELS = ['fuel_prices', 'vehicles', 'trajet_depart'];

/** Historique : champs réellement modifiés entre deux versions (valeurs masquées pour les clés secrètes) */
export const SECRETS = /(^|_)(ssn|iban|bic|id_no|passport_no|licence_no|secret|password|api_key|token)($|_)/i;
export function changements(avant, apres){
  const out = [];
  for (const k of new Set([...Object.keys(avant || {}), ...Object.keys(apres || {})])){
    if (['updated_at', 'created_at'].includes(k)) continue;
    const a = avant?.[k], b = apres?.[k]; if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
    out.push({champ: k, avant: SECRETS.test(k) ? (a == null ? null : '•••') : a ?? null, apres: SECRETS.test(k) ? (b == null ? null : '•••') : b ?? null});
  }
  return out;
}

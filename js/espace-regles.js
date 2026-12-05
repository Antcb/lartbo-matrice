/**
 * 🙋 Espaces individuels — chantier v2, §64 à §68 du cahier des charges du 03/12/2026 (module pur : tests/static/espace-regles.mjs).
 * Page personnelle : espace.html (js/espace-page.js) ; gestion par l'équipe : js/espaces.js ; tables et fonctions serveur :
 * migration 2026-12-03_v2_09_espaces.sql (le FILTRAGE des données est fait par le serveur, espace_donnees : ce module sert
 * à l'affichage de la matrice des droits, aux conflits de disponibilité et au classement des modifications du dossier).
 *
 * Règles :
 *  - les droits sont CONFIGURÉS par Anthony pour chaque type de poste (Réglages › Espaces individuels) ; aucun droit n'est
 *    définitif dans le code. Proposition par défaut prudente : feuilles de route, horaires, annonces, dossier personnel,
 *    disponibilités ; tout le reste désactivé jusqu'à décision (A19) ;
 *  - ajustements individuels : ajouts et retraits par personne ;
 *  - une indisponibilité ne modifie jamais une décision de booking : elle est signalée (conflit) ;
 *  - une modification « sensible » du dossier administratif (identité, numéro de sécurité sociale, coordonnées bancaires…)
 *    attend la validation de l'administration ; les autres sont enregistrées et tracées.
 */
import { POSTES } from './tournees-regles.js';

export const DROITS = [['interets', 'Intérêts'], ['options', 'Options'], ['confirmees', 'Dates confirmées'], ['toutes_dates', 'Toutes les dates du projet (sinon : dates concernées)'],
  ['feuilles', 'Feuilles de route'], ['horaires', 'Horaires individuels et collectifs'], ['transports', 'Transports'], ['hebergements', 'Hébergements'], ['contacts', 'Contacts'],
  ['documents', 'Documents'], ['admin', 'Informations administratives personnelles'], ['ndf', 'Notes de frais'], ['invitations', 'Invitations'], ['annonces', 'Annonces'],
  ['disponibilites', 'Disponibilités'], ['factures', 'Factures (prestataires)']];
export const POSTES_ESPACE = [...POSTES, ['manager', 'Manager'], ['collaborateur', 'Collaborateur extérieur']];
const DEFAUT_POSTE = {feuilles: true, horaires: true, annonces: true, admin: true, disponibilites: true, confirmees: true};
export const DROITS_ESPACE_DEFAUT = Object.fromEntries(POSTES_ESPACE.map(([p]) => [p, {...DEFAUT_POSTE, ...(p === 'prestataire' ? {factures: true} : {})}]));

/** Droits d'un compte : union des droits de ses postes (Réglages, sinon défaut) puis ajouts / retraits individuels */
export function droitsCompte(c, cfg = {}){
  const d = Object.fromEntries(DROITS.map(([k]) => [k, false]));
  // poste inconnu de la liste : défaut prudent, comme la base (espace_droits_de, relecture)
  for (const p of c?.postes || []){ const x = cfg[p] || DROITS_ESPACE_DEFAUT[p] || DEFAUT_POSTE; for (const [k] of DROITS) if (x[k]) d[k] = true; }
  for (const k of c?.droits?.ajouts || []) if (k in d) d[k] = true;
  for (const k of c?.droits?.retraits || []) if (k in d) d[k] = false;
  return d;
}
/** Statut d'une date → droit nécessaire pour la voir */
export const droitStatut = st => /^Intérêt/.test(st || '') ? 'interets' : /^Option/.test(st || '') ? 'options' : /^Confirm/.test(st || '') ? 'confirmees' : null;
/** Dates visibles : statut autorisé ; toutes les dates du projet, ou celles où la personne est concernée (équipe d'une tournée) */
export const datesVisibles = (shows, d, concernees = new Set()) => (shows || []).filter(s => { const k = droitStatut(s.status); return k && d[k] && (d.toutes_dates || concernees.has(s.id)); });

/** Indisponibilités en conflit avec une présence prévue (dates de tournée, dates concernées) — signalées, jamais corrigées */
export function conflitsDispo(indispos, presences){
  const out = [];
  for (const p of presences || []) for (const i of indispos || []) if (i.etat === 'indisponible' && p.date >= i.du && p.date <= (i.au || i.du)) out.push({date: p.date, quoi: p.quoi || null, note: i.note || null});
  return out;
}
/** Réponse à une demande de disponibilité */
export const REPONSES = [['disponible', 'Disponible'], ['confirme', 'Présence confirmée'], ['indisponible', 'Indisponible'], ['refuse', 'Refusé'], ['en_attente', 'Réponse en attente']];

/** Champs du dossier dont la modification attend une validation (mêmes clés que le questionnaire RH, js/rh-fields.js) */
export const CHAMPS_SENSIBLES = ['email', 'first_name', 'last_name', 'birth_name', 'birth_date', 'birth_city', 'birth_dept', 'birth_country', 'nationality', 'ssn', 'conges_spectacles',
  'iban', 'bic', 'id_no', 'id_issued', 'id_expires', 'passport_no', 'passport_issued', 'passport_expires', 'licence_no'];
/** Champs que la personne peut modifier depuis son espace (questionnaire RH, hors champs tenus par l'équipe : poste, contrat, matricule…) */
export const CHAMPS_MODIFIABLES = ['civility', ...CHAMPS_SENSIBLES, 'phone', 'address', 'postal_code', 'city', 'country', 'has_licence', 'licence', 'licence_issued', 'licence_expires',
  'licence_b_date', 'sncf_card', 'flying_blue', 'diet'];
export const sensible = k => CHAMPS_SENSIBLES.includes(k);
/** Classement d'une demande de modification : sensible → à valider ; sinon appliquée directement (historique gardé) */
export const traitementModif = k => sensible(k) ? 'a_valider' : 'appliquee';

/** Facture d'un prestataire : statuts et transitions (déposée → transmise → validée / refusée → réglée) */
export const STATUTS_FACTURE = [['transmise', 'Transmise pour validation'], ['validee', 'Validée'], ['refusee', 'Refusée'], ['reglee', 'Réglée']];
const TF = {transmise: ['validee', 'refusee'], validee: ['reglee'], refusee: [], reglee: []};
export const transitionFacture = (de, vers) => (TF[de] || []).includes(vers);

/** §6 (05/12/2026) — report d'une facture de prestataire sur une ligne de budget : le HT S'AJOUTE au réel existant (autres pièces
 *  gardées), jamais en remplacement ; réel inconnu (vide) → la facture seule. Même règle : base prestataire_facture_reporter (v2_19). */
export const reportAjoute = (reel, ht) => ht == null || ht === '' ? (reel == null ? null : Number(reel)) : Math.round(((reel == null || reel === '' ? 0 : Number(reel)) + Number(ht)) * 100) / 100;

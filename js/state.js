/**
 * État de l'application en mémoire (données chargées, onglet, filtres) et préférences du navigateur.
 */
import { localDel, localGet, localSet } from './storage.js';
export const TABLES = ['structures','contacts','contact_structures','projects','partners','shows','show_payments',
  'prospects','prospect_logs','prospect_files','tasks','settings',
  'structure_events','project_logs','project_members','attachments','notifications','mail_templates','employees','budget_lines',
  'commission_transfers',   // versements des commissions de production (lot D1, migration v1.43)
  'pennylane_a_rattacher', 'pennylane_rattachements',   // factures du devis à rattacher à la main et historique des choix (v1.56.9)
  'facture_corrections',   // corrections de factures émises, déverrouillage explicite (v1.68, lecture seule)
  'pennylane_avoirs',   // avoirs importés de Pennylane (v1.69, L1 du point 02 ; lecture seule, absent tant que la migration n'est pas appliquée)
  'reglements',   // encaissements et remboursements réels, un par mouvement, TTC (v1.70, L2a ; lecture seule, absent tant que la migration n'est pas appliquée)
  'factures_remplacees', 'virements_groupes', 'rattachements_journal',   // rattachements manuels (v1.71, L2b ; lecture seule, absents tant que la migration n'est pas appliquée)
  'annulations', 'annulations_journal',   // fiches d'annulation des dates engagées (v1.72, L3 ; lecture seule, écritures par les fonctions serveur)
  'show_reports',   // historique des reports de dates (v1.74, L7 ; lecture seule, écritures par show_reporter ; absent tant que la migration n'est pas appliquée)
  'commission_restitutions',   // restitutions de commission versée en trop (v1.74, L5 ; lecture seule, écritures par commission_restitution)
  'pennylane_virements',   // virements Pennylane déjà comptés comme encaissement, jamais deux fois (v1.69, lecture seule)
  'spectacles',   // spectacles d'un artiste, chacun son budget type (v1.57)
  'show_deletions',   // journal des suppressions de dates (v1.60.3, lecture seule ; absent tant que la migration n'est pas appliquée)
  'artist_calendars', 'artist_calendar_events',   // agendas Google des artistes, lecture seule (v1.62)
  'mail_threads', 'mail_sync_state',   // messagerie intégrée, boîte anthony@ (v1.61) ; les messages restent lus dans Gmail
  'user_preferences',   // préférences personnelles (v1.82, Priorité 15) : la ligne du compte connecté seulement (RLS) ; absente tant que la migration n'est pas appliquée
  'trajets',   // trajets estimés et leur répartition entre les dates (chantier v2, §11 à §14 ; migration v2_04)
  'ticket_releves',   // relevés des ventes de billets (chantier v2, §25 ; migration v2_05)
  'ndf_notes', 'ndf_depenses', 'ndf_avances',   // notes de frais (chantier v2, §69–§75 ; migration v2_07)
  'tournees', 'tournee_membres', 'tournee_evenements', 'tournee_hebergements', 'tournee_repas', 'tournee_transports', 'materiel', 'ata_carnets',
  'guest_demandes', 'tournee_publications', 'tournee_liens', 'tournee_annonces', 'tournee_couts',   // montants de la logistique : accès financier seulement (§9, v2_20)
  'espace_comptes', 'espace_dispos', 'dispo_demandes', 'dispo_reponses', 'espace_modifs', 'prestataire_factures',
  'profils', 'utilisateur_profils',
  'mail_comptes', 'mail_rattachements',
  'campagnes_selections', 'campagnes_lettres'];   // campagnes Brevo (chantier v2, §41–§47 ; migration v2_13)   // messagerie multicomptes (chantier v2, §30–§39 ; migration v2_12) ; brouillons serveur lus à la demande   // profils et droits (chantier v2, §16 ; migration v2_10) ; historique et corbeille lus à la demande   // espaces individuels (chantier v2, §64–§68 ; migration v2_09)   // Tour Management (chantier v2, §48–§63 ; migration v2_08) ; tournee_regimes lue à la demande (gestionnaires)
  // tables du chantier v2 : absentes tant que leur migration n'est pas appliquée

export const S = {
  rtBuffers: new Set(), rtApply: null,   // changements en direct gardés pendant un rechargement partiel (data.js refreshFor)
  user:null, view: localGet('view') || 'todo', todoWho: localGet('todoWho') || '',
  year: Number(localGet('year')) || new Date().getFullYear(),
  projects: (() => { try { const v = JSON.parse(localGet('projects') || 'null'); if (Array.isArray(v)) return v; } catch(e){} const one = localGet('project'); return one ? [one] : []; })(),
  showInactive: localGet('showInactive') === '1',   // dates, tâches… des artistes inactifs (masqués par défaut)
  db: Object.fromEntries(TABLES.map(t => [t, []])),
  rev: Object.fromEntries(TABLES.map(t => [t, 0])),   // compteur de modifications par table (index en cache)
  openProd: new Set(), mapHidden: new Set(JSON.parse(localGet('mapHidden') || '[]')), routePick: {a:null,b:null}, routeCache: {}, search:{},
  showCancelled:false, projectPage:null, structurePage:null, suiviPage:null, focusProspect:null,
  tourneePage: null, tmInventaire: null, tmPour: null, tmApercu: null, tmRubriques: null, tmVehicule: null,   // Tour Management (chantier v2, §48–§63)
  structConfig: null,     // filtre « configuration des lieux » de Structures (chantier v2, §40)
  selStructs: new Set(),   // structures cochées dans la liste (export prospection, v1.81) ; gardées d'un filtre à l'autre
  tab: {},                 // onglet ouvert dans chaque page (structure, projet, suivi)
  linger: new Map(),       // id → heure limite : éléments gardés visibles 5 s après clôture
};

/** Filtre artistes (un ou plusieurs). S.project = l'artiste quand un seul est choisi (valeur par défaut des nouvelles fiches) */
Object.defineProperty(S, 'project', {
  get(){ return S.projects.length === 1 ? S.projects[0] : ''; },
  set(v){ S.projects = v ? [v] : []; },
});
export function setProjects(ids){ S.projects = [...new Set((ids || []).filter(Boolean))]; localSet('projects', JSON.stringify(S.projects)); }

// Préférences et brouillons du navigateur : séparés entre production et test (js/storage.js)
export { localDel, localGet, localSet };

/** Signale qu'une table a changé (les index en cache seront recalculés). */
export function touch(table){ S.rev[table] = (S.rev[table]||0) + 1; }

/**
 * Notifications personnalisables (Priorité 15, demande d'Anthony du 02/12/2026) — module PUR (aucun import), même règle que
 * apps-script/Code.gs (NOTIF_CATS_, récapitulatif quotidien par mail) et que la migration 2026-12-02_v1.82_notifications_preferences.sql
 * (liste des catégories désactivables) : les trois copies sont comparées par tests/static/notif-categories.mjs.
 *
 * Une notification (table notifications, commune à l'équipe) appartient à UNE catégorie, déduite de son type (kind) et, pour les
 * mails (kind « suivi »), du début de sa clé anti-doublon. Chaque utilisateur désactive pour LUI SEUL les catégories facultatives
 * (table user_preferences, colonne notif_off = {catégorie: instant de la désactivation}). Une catégorie désactivée masque les
 * notifications créées APRÈS sa désactivation (les plus anciennes, déjà reçues, restent), dans la cloche et dans le récapitulatif
 * quotidien par mail ; rien d'autre ne change (rappels, tâches, relances, brouillons de boucles, étapes en rouge, messagerie).
 * Réactivation (décision d'Anthony du 02/12/2026, 17 h 48) : la coupure terminée est gardée par le SERVEUR (notif_coupures =
 * {catégorie: [[début, fin], …]}) ; ce qui est arrivé PENDANT la coupure reste masqué (ni cloche, ni compteur, ni récapitulatif),
 * seules les notifications créées après la réactivation sont reçues ; celles d'avant la coupure gardent leur état lu / non lu.
 * Alertes indispensables et type inconnu : toujours affichés.
 */

/** Catégories, dans l'ordre d'affichage. emise = au moins un type est émis aujourd'hui par MATRICE ; optionnelle = désactivable */
export const NOTIF_CATEGORIES = [
  {id: 'contrats_confirmer', label: 'Contrats à confirmer', emise: true, optionnelle: true,
    types: ['precontrat'], detail: '« Pré-contrat à compléter » (après l’envoi de la confirmation, du kit et de la fiche technique).'},
  {id: 'contrats_envoyer', label: 'Contrats à envoyer', emise: true, optionnelle: true,
    types: ['contrat_envoi', 'contrat_cosigne'], detail: '« Contrat à envoyer » et « Contrat co-signé à renvoyer ».'},
  {id: 'contrats_signer', label: 'Contrats à signer', emise: true, optionnelle: true,
    types: ['contrat_signe'], detail: '« Contrat signé à récupérer » (contrat envoyé, signature de l’organisateur attendue).'},
  {id: 'relances_prospection', label: 'Relances de prospection', emise: true, optionnelle: true,
    types: ['suivi:mail-relances:'], detail: '« Relances à vérifier » : relances annulées par un mail rattaché depuis à un autre suivi. Même coupée, elles restent consultables et rétablissables dans Suivi › Relances à vérifier. Les tâches de relance elles-mêmes ne sont pas des notifications.'},
  {id: 'reponses_mails', label: 'Réponses aux mails', emise: true, optionnelle: true,
    types: ['suivi:mail-reponse:', 'suivi:mail-auto:'], detail: '« Réponse reçue » et « Réponse automatique » d’un organisateur (le mail reste dans la messagerie et suspend les relances comme aujourd’hui).'},
  {id: 'taches', label: 'Tâches', emise: false, optionnelle: false, types: [],
    detail: 'Aucune notification émise aujourd’hui : les tâches et leurs échéances s’affichent dans To Do.'},
  {id: 'echeances_admin', label: 'Échéances administratives', emise: true, optionnelle: true, types: ['ata_echeance'],
    detail: 'Carnet ATA proche de son échéance ou à restituer (chantier v2) ; pièces administratives et références de structure : affichées dans les fiches.'},
  {id: 'echeances_fin', label: 'Échéances financières', emise: true, optionnelle: true,
    types: ['facture_acompte', 'solde_envoi', 'facture_envoi', 'booking_commission', 'acompte_paye', 'solde_paye', 'autre_payee',
      'booking_commission_payee', 'commission', 'commission_partenaire', 'annulation_facture', 'annulation_avoir', 'annulation_remboursement'],
    detail: 'Factures à faire et à envoyer, paiements à vérifier, commissions à verser ou à facturer, avoirs et remboursements d’une date annulée.'},
  {id: 'rappels_production', label: 'Rappels de production', emise: true, optionnelle: true,
    types: ['boucle_accueil', 'boucle_com'], detail: '« Boucle accueil & technique » et « Boucle communication » à envoyer (le brouillon Gmail reste préparé chaque matin).'},
  {id: 'formulaires', label: 'Formulaires reçus', emise: true, optionnelle: true,
    types: ['fiche', 'artiste', 'rh'], detail: 'Fiche de renseignements d’un organisateur, fiche artiste, dossier d’un salarié remplis par lien.'},
  {id: 'tournees', label: 'Tournées et feuilles de route', emise: true, optionnelle: true,
    types: ['tournee_publication', 'tournee_annonce', 'tournee_depart'], detail: 'Feuille de route publiée, annonce importante, départ dans les 24 heures (chantier v2).'},
  {id: 'disponibilites', label: 'Disponibilités', emise: true, optionnelle: true,
    types: ['dispo_reponse', 'dispo_indispo'], detail: 'Réponse à une demande de disponibilité, indisponibilité déclarée dans un espace individuel.'},
  {id: 'invitations', label: 'Invitations', emise: true, optionnelle: true,
    types: ['guest_demande'], detail: 'Demande d’invitation déposée (guest list) à valider.'},
  {id: 'notes_frais', label: 'Notes de frais', emise: true, optionnelle: true,
    types: ['ndf_soumise', 'ndf_a_corriger', 'ndf_validee', 'ndf_refusee', 'ndf_remboursee', 'ndf_partiellement_remboursee'], detail: 'Note soumise, à corriger, validée, refusée, remboursée.'},
  {id: 'validations', label: 'Validations et documents', emise: true, optionnelle: true,
    types: ['espace_modif', 'prestataire_facture', 'confirmation_a_finaliser'], detail: 'Modification sensible d’un dossier à valider, facture d’un prestataire transmise, date confirmée par une personne sans accès financier (conditions et mail à finaliser).'},
  {id: 'alertes', label: 'Alertes techniques et de contrôle', emise: true, optionnelle: false,
    types: ['sauvegarde', 'date_archivee_facture'],
    detail: 'Échec ou absence de la sauvegarde quotidienne ; facture émise sur une date archivée (plus suivie ailleurs).',
    pourquoi: 'Ne peuvent pas être désactivées : sans elles, une sauvegarde manquée ou une facture hors suivi passerait inaperçue.'},
];
/** Catégorie des types non classés (nouveau type ajouté plus tard) : toujours affichée, jamais masquée par erreur */
export const CATEGORIE_AUTRE = 'autres';
export const DESACTIVABLES = NOTIF_CATEGORIES.filter(c => c.optionnelle).map(c => c.id);

/** Catégorie d'une notification ({kind, dedupe_key}) */
export function categorieDe(n){
  const kind = String(n?.kind || ''), cle = String(n?.dedupe_key || '');
  for (const c of NOTIF_CATEGORIES) for (const t of c.types){
    const i = t.indexOf(':');
    if (i < 0 ? kind === t : kind === t.slice(0, i) && cle.startsWith(t.slice(i + 1))) return c.id;
  }
  return CATEGORIE_AUTRE;
}

/** Préférences lues (notif_off) : seules les catégories désactivables avec un instant lisible comptent */
export function desactivees(notifOff){
  const out = {};
  if (!notifOff || typeof notifOff !== 'object' || Array.isArray(notifOff)) return out;
  for (const [k, v] of Object.entries(notifOff)) if (DESACTIVABLES.includes(k) && typeof v === 'string' && !Number.isNaN(Date.parse(v))) out[k] = v;
  return out;
}

/** Coupures terminées lues (notif_coupures) : intervalles [début, fin[ lisibles des catégories désactivables seulement */
export function coupures(notifCoupures){
  const out = {};
  if (!notifCoupures || typeof notifCoupures !== 'object' || Array.isArray(notifCoupures)) return out;
  for (const [k, v] of Object.entries(notifCoupures)) if (DESACTIVABLES.includes(k) && Array.isArray(v))
    out[k] = v.filter(x => Array.isArray(x) && x.length === 2 && x.every(d => typeof d === 'string' && !Number.isNaN(Date.parse(d)))).map(([d, f]) => [Date.parse(d), Date.parse(f)]);
  return out;
}

/** Notification masquée pour cet utilisateur : créée pendant une coupure de sa catégorie (en cours : notif_off ; terminée : notif_coupures) */
export function estMasquee(n, notifOff, notifCoupures = null){
  const cat = categorieDe(n), depuis = desactivees(notifOff)[cat], passees = coupures(notifCoupures)[cat] || [];
  if (!depuis && !passees.length) return false;
  const cree = Date.parse(n?.created_at || '');
  if (Number.isNaN(cree)) return !!depuis;   // date de création illisible : traitée comme récente (masquée si coupure en cours)
  return (!!depuis && cree >= Date.parse(depuis)) || passees.some(([d, f]) => cree >= d && cree < f);
}

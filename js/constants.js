/**
 * Listes métier (statuts, contrats, affiches, pôles…), couleurs des statuts, onglets.
 * ➜ Pour ajouter un statut, une option de liste ou un onglet, c'est ici.
 */
export const STATUSES = ['Intérêt Festival','Option Festival','Confirmée Festival',
  'Intérêt Salle','Option Salle','Confirmée Salle','Option Artiste','Confirmée Artiste','Annulée','Sans Suite'];

// Code couleur des statuts (carte, pastilles, liste)
export const STATUS_COLOR = {
  'Intérêt Festival':'#A9C8EC', 'Option Festival':'#4A86D4', 'Confirmée Festival':'#173E7A',
  'Intérêt Salle':'#BFE3B9', 'Option Salle':'#5DBB6E', 'Confirmée Salle':'#1D6B3A',
  'Option Artiste':'#9EA4AD', 'Confirmée Artiste':'#111111',
  'Annulée':'#C8372D', 'Sans Suite':'#8A5A2E', 'Booking':'#C9CDD4',
};
export const stColor = s => STATUS_COLOR[s] || STATUS_COLOR.Booking;

// Famille du statut : int / opt / conf / off
export const stClass = s => !s ? 'book' : s.startsWith('Intérêt') ? 'int' : s.startsWith('Option') ? 'opt' : s.startsWith('Confirmée') ? 'conf' : (s==='Annulée'||s==='Sans Suite') ? 'off' : 'book';

export const isOff = s => s==='Annulée' || s==='Sans Suite';

export const CONFIRMED_PROD = ['Confirmée Salle','Confirmée Festival'];
/** (v1.67, point n°10) options visibles dans Production pour préparer leur budget prévisionnel : jamais comptées comme confirmées ;
 *  « Option Artiste » exclue (hors finances de L'ArtBoristerie, ARTIST_ONLY) */
export const OPTION_PROD = ['Option Salle','Option Festival'];
/** Dates qui ne passent pas par L'ArtBoristerie (« Option Artiste », « Confirmée Artiste ») : visibles partout dans le planning,
 *  jamais comptées dans ses finances (décision d'Anthony du 01/11/2026, v1.53) */
export const ARTIST_ONLY = ['Option Artiste','Confirmée Artiste'];
export const viaArtbo = s => !ARTIST_ONLY.includes(s?.status);

export const CONTRACTS = ['Cession','Co-Réalisation','Production','Co-Production','N.C'];

export const TICKETING = ['Payant/Prix Libre','Gratuit'];

export const POSTER = ['Quantité à demander','En attente des quantités souhaitées','En attente de commande',"En attente d'expédition",'Expédiée','Livrée','Non concerné'];

export const PROSPECT = ['Mailed','Interest','Option','Confirmed','Closed'];
/** Libellés affichés des statuts de suivi (les valeurs restent en anglais dans la base) */
export const PROSPECT_LABEL = {Mailed:'Mail envoyé', Interest:'Intérêt', Option:'Option', Confirmed:'Confirmé', Closed:'Clos'};
export const PROSPECT_OPTS = PROSPECT.map(x => [x, PROSPECT_LABEL[x]]);

export const TASK_STATUS = ['To Do','In Progress','Done','Cancelled'];
export const TASK_STATUS_OPTS = [['To Do','À faire'],['In Progress','En cours'],['Done','Faite'],['Cancelled','Annulée']];

export const PRIORITIES = ['D-Day','Critical','High','Medium','Low'];
export const PRIORITY_LABEL = {'D-Day':'Jour J', Critical:'Critique', High:'Haute', Medium:'Moyenne', Low:'Basse'};
export const PRIORITY_OPTS = PRIORITIES.map(x => [x, PRIORITY_LABEL[x]]);

// Pôles des tâches par défaut (modifiables dans Réglages → réglage « departments »)
export const DEFAULT_DEPARTMENTS = [{name:'Booking',color:'#4A86D4'},{name:'Production',color:'#1D6B3A'},{name:'Communication',color:'#B4539A'},{name:'Admin',color:'#7A5AC8'},{name:'Comptabilité',color:'#C98A12'},{name:'Projets',color:'#283C63'}];

// Équipe : adresse → prénom affiché
export const TEAM_NAMES = {'anthony@lartboristerie.com':'Anthony', 'production@lartboristerie.com':'Chloé'};

// Budget d'une date : catégories de dépenses (l'Excel : Technical, VHR, Promoting, Hospitality, Taxes, Others, Staff, Movinmotion, Fees)
export const BUDGET_CATS = ['Technique','VHR','Promo','Accueil','Taxes','Autres','Staff','Movinmotion','Solde artiste','Salle','Promoteur'];
// Qui paie / qui reçoit l'argent
export const PAYERS = ['compte','artbo','artiste','organisateur','partenaire','autre'];   // partenaire : coproducteur (v1.51)

export const PAY_KINDS = {acompte:'Acompte', solde:'Solde', artbo:"Commission L'ArtBo", partner:'Commission partenaire', cnm:'Taxe CNM (historique)', autre:'Autre'};   // v1.51 : plus de nouvelle ligne CNM en facturation (calculée dans le budget)

// Suivi admin d'une date en production complète
export const PROD_STEPS = [
  ['conf_kit_sent','Conf + FT + kit promo'],
  ['precontract_done','Pré-contrat complété'],
  ['contract_sent','Contrat envoyé'],
  ['contract_signed','Contrat signé'],
  ['contract_cosigned_sent','Contrat co-signé renvoyé'],
  ['boucle_com','Boucle communication'],   // même donnée que l'onglet Communication (v1.60.3, demande d'Anthony du 07/11/2026)
  ['boucle_tech','Boucle technique'],
];
// Projets en « booking seul » : L'ArtBo envoie la conf, puis facture sa commission à l'artiste
export const BOOKING_STEPS = [
  ['conf_kit_sent','Conf + FT + kit promo'],
  ['contract_cosigned_sent','Contrat co-signé (artiste ↔ organisateur)'],
];
/**
 * Dates de suivi d'une date de concert, saisies à la main dans Production › Suivi admin et dans Communication (v1.60.3) :
 * une date déjà renseignée ne se modifie ni ne s'efface sans confirmation (ACTIONS['change:shows.<champ>'], js/actions.js).
 */
export const FOLLOW_DATES = {
  conf_kit_sent: 'Conf + FT + kit promo', precontract_done: 'Pré-contrat complété', contract_sent: 'Contrat envoyé',
  contract_signed: 'Contrat signé', contract_cosigned_sent: 'Contrat co-signé', boucle_com: 'Boucle communication',
  boucle_tech: 'Boucle technique', poster_request_date: 'Demande d’affiches',
};
/** Dates d'une ligne de facture saisies à la main (Production › Factures) : même confirmation (v1.60.3, décision d'Anthony du 07/11/2026) */
export const INVOICE_DATES = { sent_at: 'Envoyée', reminded_at: 'Relancée', paid_at: 'Payée' };

export const VIEWS = [
  ['todo','To Do'], ['booking','Booking'], ['prospects','Suivi'], ['mails','Mails'], ['production','Production'], ['ticketing','Ticketing'], ['communication','Communication'],
  ['structures','Structures'], ['contacts','Contacts'], ['projects','Projets'], ['employees','Salariés'], ['tournees','Tournées'], ['espaces','Espaces'], ['frais','Frais'],
];

export const LOG_KINDS = ['Appel','Mail','RDV','Note'];

export const LOG_ICON = {Appel:'📞', Mail:'✉️', RDV:'🤝', Note:'📝', Lien:'🔗', Fichier:'📎'};

// Délai avant qu'un élément clos / terminé / annulé disparaisse (pour pouvoir annuler)
export const LINGER_MS = 5000;

// Festivals / salles / événements d'une structure
export const EVENT_KINDS = ['Festival', 'Salle', 'Événement'];
export const PRICING = ['Payant', 'Gratuit', 'Prix libre'];
/** Configuration d'une salle / d'un festival et d'une représentation (chantier v2, §40 du cahier du 03/12/2026) ; vide = non renseigné */
export const LIEU_CONFIGS = [['interieur', 'Intérieur'], ['plein_air', 'Plein air'], ['mixte', 'Mixte']];
export const lieuConfigLabel = v => (LIEU_CONFIGS.find(([k]) => k === v) || [null, 'Non renseigné'])[1];

/** Types de structure proposés d'office (on peut en créer d'autres d'un clic) */
/** Types de structure proposés d'office, écrits comme les tags déjà utilisés (pas de doublon SMAC / Scène de Musiques Actuelles…) */
export const STRUCT_TAGS = ['Festival', 'Salle', 'Scène de Musiques Actuelles', 'Scène nationale', 'Théâtre', 'Café Concert', 'Bar / Club', 'Association', 'Mairie / Collectivité', 'Comité des fêtes', 'Agent tourneur', 'Producteur de Spectacles', 'Labels', 'Médias', 'Managers', 'Entreprise'];
/** Postes proposés d'office pour un contact */
export const CONTACT_ROLES = ['Programmateur·rice', 'Direction', 'Administration', 'Production', 'Régie générale', 'Régie technique', 'Communication', 'Billetterie', 'Président·e', 'Booker', 'Manager'];

// Coordonnées administratives (champ admin de la structure) : [clé, libellé, pleine largeur ?] — fiche Structure et transfert (v1.81)
export const ADMIN_FIELDS = [
  ['legal_name','Raison sociale'], ['legal_form','Forme juridique'], ['siret','SIRET'], ['ape','Code APE / NAF'], ['rna','N° RNA (association)'],
  ['vat','N° TVA intracommunautaire'], ['licence','Licence(s) d’entrepreneur de spectacles'],
  ['address','Adresse du siège',true], ['postal_code','Code postal'], ['city','Ville'], ['country','Pays'],
  ['vat_subject','Soumise à la TVA (Oui / Non)'],
  ['signatory','Représenté·e par (nom)'], ['signatory_role','Qualité (président·e, directeur·rice…)'],
  ['signatory_phone','Téléphone du signataire'], ['signatory_email','Mail du signataire'],
  ['email','Mail administratif'], ['phone','Téléphone administratif'], ['billing_email','Mail de facturation'],
  ['notes','Remarques pour les contrats',true],
];


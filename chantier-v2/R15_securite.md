# R15 à R19 — Sécurité : bilan, réalisations du chantier v2, exigences avant commercialisation

Établi le 03/12/2026 (chantier v2). Aucune valeur de secret dans ce document. Vérifications de production : **lecture seule**
(définition de `is_team()`, 2 comptes d'équipe, aucune double authentification enregistrée).

## 1. Protections déjà en place (non refaites)
| Domaine | Protection existante | Source |
|---|---|---|
| Accès aux données | RLS sur toutes les tables, `is_team()` (comptes de `app_users`) ; visiteur et compte hors équipe : 0 ligne | PLAN_SECURITE §1.2 |
| Secrets | coffre `private.import_secrets` (Pennylane, Notion, IA, sauvegarde, import) ; clés illisibles par le navigateur depuis v1.47 | PLAN_SECURITE, SECURITE_SYNCHRO |
| Pages publiques | jetons longs par fiche, fonctions `*_get` / `*_submit` sans fuite de secret, numéros sensibles jamais renvoyés (« déjà renseigné »), CSP stricte (aucun script en ligne sauf la carte d'import) | v1.47, check.mjs §8 |
| HTML des mails | nettoyage DOMPurify (S5-a) | v1.40.1 |
| Dépendances | bibliothèques copiées dans `assets/vendor`, versions figées, aucun CDN (contrôle automatique) | check.mjs §6 |
| Navigateur | stockage séparé production / test, aucun secret gardé | storage.js |
| Analyse de code | CodeQL activé (22/10/2026) ; tests automatiques sans secret ni donnée réelle | CLAUDE.md §6 |
| Sauvegardes | export nocturne vers le dépôt privé `lartbo-matrice-backup` (base + pièces jointes), lancement manuel par GitHub | backup/README.md |

## 2. Réalisé dans le chantier v2 (migration v2_10, fonctions et écrans)
- **Double authentification (§16)** : code à 6 chiffres d'une application d'authentification (Supabase Auth, TOTP, gratuit) ; activation
  individuelle (Réglages › Sécurité › Mon code de connexion) ; **obligation configurable** pour toute l'équipe ou des comptes choisis
  (réglage `securite_2fa`) ; appliquée par la base : `is_team()` exige alors une session vérifiée par code (aal2). Sans réglage,
  `is_team()` est strictement identique à aujourd'hui. Garde-fou : on ne peut pas rendre l'obligation applicable à soi-même sans code actif.
- **Profils et droits (§16)** : 10 profils types modifiables (administrateur, booking, production, communication, administration,
  comptabilité, tour management, artiste, technicien, consultation seule) et profils libres ; droits par module × action
  (consulter, créer, modifier, supprimer, importer, exporter, valider), accès financiers et administratifs, projets autorisés ;
  ajustements individuels. **Depuis le 04/12/2026 : un compte de l'équipe sans profil n'a aucun droit** ; les comptes existants (anthony@,
  production@) reçoivent le profil Administrateur (migration v2_16, accès inchangé). Droits ajoutés : « Éléments sans projet » (A30),
  « Booking › Valider » = confirmer une date (A31), « Paramètres opérationnels » (A34). **Appliqués par la base** : règles RESTRICTIVES ajoutées à 37 tables (un droit retiré = refus de la base,
  pas seulement un bouton caché). Un administrateur ne
  peut pas se retirer ses propres droits, par aucune voie (profil attribué, retraits individuels, modification de son profil : contrôle
  par instruction). **Projets autorisés** : appliqués à toutes les tables reliées à un projet, directement ou par une date, un
  paiement, un suivi, une tournée ou une note ; un élément rattaché à aucun projet reste visible (élément commun, A30).
  **Réglages** : droit « Réglages › modifier » exigé par la base ; réglages qui donnent des droits ou lèvent un verrou (double
  authentification, gestionnaires de tournée, valideurs, droits des espaces, listes et mode essai Brevo) réservés aux
  administrateurs ; `securite_2fa` contrôlé à l'écriture (forme, et refus d'une obligation qui couperait son auteur sans code actif).
  **Fonctions serveur** : pennylane (factures), brevo-campagnes (communication), agenda-ecrire (projets), espace-inviter (espaces),
  lire-piece (production + accès financier) vérifient le droit du profil avec la même fonction `droit` ; sauvegarde-lancer : administrateurs.
  Limite : brevo-sync, cal-sync, mail-sync, resume-suivi, import-suivi et script-google vérifient l'équipe seulement (fonctions
  d'avant le chantier, sans action réservée par profil) ; import / export : contrôlés par l'application (l'export ne peut de toute
  façon contenir que ce que la base laisse lire).
- **Messagerie (§31)** : une conversation rattachée à une fiche devient LISIBLE par ceux qui ont droit à la fiche, jamais modifiable ni
  supprimable par eux ; seul le titulaire de la boîte (ou du compte partagé) rattache une conversation ; envoi SMTP : chaque adresse
  contrôlée (aucune commande ajoutée par un destinataire).
- **Historique (§17)** : `journal_modifs` sur 22 tables (auteur, date et heure, élément, nature, avant / après des seuls champs
  modifiés) ; valeurs secrètes masquées (IBAN, sécurité sociale, pièces, réglages secrets) ; lecture réservée au droit « historique ».
- **Corbeille (§17)** : copie de chaque fiche supprimée ; restauration et suppression définitive réservées aux administrateurs.
- **Sauvegardes (§18)** : toutes les nouvelles tables ajoutées à `backup-export` ; bouton « Lancer une sauvegarde » (fonction
  `sauvegarde-lancer`, administrateurs) ; **restauration vérifiée dans une base isolée** (`tools/restaurer_sauvegarde.py`, refus de la
  production, essai `tests/outils/restauration-pg.sh`).
- **Préparation SaaS (§19)** : table `organisations`, colonne `org_id` sur toutes les tables du chantier v2, profils et droits par
  entreprise ; adresses des valideurs / gestionnaires dans les Réglages (défauts seulement dans le code).
- **Nouveaux modules** : espaces individuels sans accès direct aux tables (fonctions `espace_*`), liens de feuilles de route à jeton
  serveur révocable, régimes et allergies réservés, données secrètes jamais renvoyées.

## 3. Restant à faire
### Immédiatement utile pour l'application actuelle
1. **Activer la double authentification** des deux comptes, puis l'obligation pour toute l'équipe (après la mise en production de v2_10).
2. Vérifier les **réglages Supabase Auth** : longueur minimale des mots de passe, protection contre les mots de passe divulgués,
   durée des sessions, liste des adresses de redirection (espace.html), limites d'envoi de mails. *Non vérifié (lecture des réglages
   Auth impossible par les outils de ce chantier).*
3. Secrets encore lus par le navigateur ou les scripts : suite de PLAN_SECURITE S2 / S3 (clé Brevo, code des scripts Google).
4. Accès au dépôt privé de sauvegarde : seul Anthony (à vérifier, PLAN_SECURITE §1.4).
5. Seconde copie de sauvegarde **indépendante de GitHub** (S1-b, chiffrée, mensuelle) : proposée, non développée (stockage gratuit
   à choisir : Drive de L'ArtBo ou disque d'Anthony ; aucune modification de Drive sans accord).
6. **Procédure d'incident** (fuite, compte compromis) : couper le compte (`app_users` / profil), changer les secrets du coffre,
   révoquer les liens publics (feuilles de route : révocation ; fiches : nouveau jeton), consulter `journal_modifs`, prévenir la CNIL
   sous 72 h en cas de violation de données personnelles.
7. **RGPD** : registre des traitements (salariés, contacts de prospection, artistes, espaces individuels), durées de conservation
   (corbeille et historique : purge à définir), information des personnes invitées dans un espace, consentement pour les régimes
   et allergies (date d'accord exigée).

### Avant toute commercialisation (SaaS)
- Isolation effective par entreprise : `org_id` sur TOUTES les tables + règles RLS par entreprise, `org_courante()` lue du jeton.
- Réglages, intégrations (Google, Brevo, Pennylane, OVH) et identités d'expédition par entreprise ; coffre de secrets par entreprise.
- Stockages de fichiers cloisonnés par entreprise ; sauvegardes et restauration par entreprise.
- Retirer du code les valeurs propres à L'ArtBoristerie (noms, adresses `@lartboristerie.com` présentes dans une douzaine de
  fichiers, textes) au profit des réglages.
- Journal d'accès (connexions, exports), alertes, politique de conservation, contrat de sous-traitance (Supabase, Google).
- Tests d'intrusion et revue de code par un **professionnel indépendant** (voir §4).

## 4. Recommandation : intervention d'un professionnel indépendant
La relecture actuelle est faite par une autre instance du même modèle (limite déclarée dans chaque compte rendu). Recommandé :
1. **Avant la mise en production du chantier v2** (profils, espaces individuels ouverts à des personnes extérieures, liens publics) :
   audit ciblé de 2 à 3 jours — RLS et fonctions `security definer`, pages publiques, fonctions serveur, configuration Supabase Auth.
2. **Avant la commercialisation** : test d'intrusion complet (application, API Supabase, fonctions, scripts Google) et revue de
   l'isolation entre entreprises, idéalement par un prestataire qualifié (référentiel PASSI de l'ANSSI ou équivalent).
Aucun prestataire n'a été contacté (§2 du cahier : aucun engagement sans accord).

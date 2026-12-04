---
title: "MATRICE — chantier v2 : détail des demandes partiellement réalisées (31)"
subtitle: "État au 04/12/2026 (version 1.95.1, branche dev/v2-evolutions-globales — rien en production)"
---

# Lecture du document

**23 ou 31 ?** Mon compte rendu du 03/12 annonçait 23 demandes partielles. En reprenant ligne par ligne, 8 demandes classées
« réalisées » ne l'étaient pas entièrement : des champs existent en base mais aucune saisie n'est possible à l'écran (documents
et contacts par événement, documents de réservation, étapes intermédiaires, documents associés, rattachement d'une facture de
prestataire à une tournée ou à une ligne de budget), et le guide et le livret que tu as refusés. Elles sont reclassées
« partiellement réalisées ». **Total : 31.** Erreur de ma part dans le premier compte rendu.

Pour chaque demande partiellement réalisée : ce qui est fait, ce qui manque exactement, pourquoi, et ce qui peut encore être développé
**sans intervention extérieure** (aucun compte à créer, aucun prestataire, aucune donnée réelle, aucune décision métier nouvelle).

Classement de ce qui reste :

- **F — faisable maintenant** : la règle est décidée (cahier ou décision d'Anthony) ; je le développe dans l'environnement isolé.
- **D — décision d'Anthony** : une règle métier ou une autorisation manque (numéro A… du journal des décisions).
- **E — intervention extérieure** : compte chez un prestataire, essai sur un vrai service ou un vrai appareil, information que seul
  Anthony détient.

Une demande peut combiner les trois.

# Synthèse

| Réf. | Demande | F | D | E |
|---|---|---|---|---|
| R07 | Anciennes demandes (23) | contrôle point par point avec l'inventaire retrouvé | point 10 (300 places), point 16 (code postal) | point 9 (liste des défauts), point 15 (essai Apple Mail réel) |
| R12 | Prix du carburant | — | A8 (source automatique) | — |
| R14 | Transports dans les budgets | transports de tournée et notes de frais vers les budgets | A7 (TTC ou HT) | — |
| R15 | Sécurité de l'application | registre RGPD, procédure d'incident détaillée | — | réglages Supabase Auth (lecture par Anthony), audit (A23) |
| R18 | Sauvegardes indépendantes | — | A21 (emplacement de la copie) | jeton GitHub |
| R19 | Préparation SaaS | — | isolation multi-entreprises reportée par décision | — |
| R24 | Catégories tarifaires | catégories pour les dates en cession | — | — |
| R26 | Indicateurs de billetterie | résultat prévisionnel / actualisé / réel dans l'écran Ticketing | — | — |
| R28 | Break et partage | break calculé (break.js) utilisé quand le break contractuel n'est pas saisi | — | — |
| R29 | Plateformes de billetterie | — | — | Shotgun (accès organisateur) |
| R30 | Messagerie « comme Apple Mail » | voir R33, R36, R37, R39 | — | essai avec une vraie boîte |
| R31 | Messagerie multicomptes | — | A26 (Microsoft) | essai OVH réel |
| R33 | Dossiers, libellés, actions groupées | dossiers IMAP personnalisés, actions groupées, glisser-déposer | — | — |
| R36 | Rédaction non bloquante | plusieurs rédactions ouvertes, envoi programmé | — | — |
| R37 | Recherche et historique | recherche serveur IMAP (historique complet, pièces jointes) | — | — |
| R39 | Synchronisation | contenu des messages IMAP, dossiers personnalisés, tâche planifiée (base isolée) | — | essai réel |
| R43 | Éditeur de newsletters | — | — | limite de Brevo (pas d'intégration de son éditeur) |
| R44 | Destinataires des campagnes | — | A27 (listes Brevo) | — |
| R62 | Annonces de tournée | — | A18 (envoi automatique) | — |
| R74 | PDF de note de frais | — | A15 (bibliothèque pdf-lib) | — |
| R78 | Paie / Movinmotion | — | A28 (contact Movinmotion) | API Movinmotion |
| R86 | Cohérence financière | break (avec R28) | A7 | — |
| R93 | Qualité des documents | sommaire automatique des documents Word / PDF | — | — |
| R51 | Journées et événements | contacts et documents par événement (saisie) | — | — |
| R52 | Documents utiles d'une journée | dépôt de documents | — | — |
| R53 | Hébergements | documents de réservation | — | — |
| R55 | Transports | étapes intermédiaires (saisie) | — | — |
| R57 | Matériel | documents associés | — | — |
| R68 | Factures des prestataires | rattachement à une tournée ou à une ligne de budget | — | — |
| R90 | Guide d'utilisation | manuel complet avec captures et parcours par profil | — | ancien guide de 91 pages introuvable |
| R91 | Livret des règles | refonte avec concordance règle par règle | — | — |

# Détail

## R07 — Anciennes demandes (cahier §7)

- **Fait** : état reconstitué de 12 sujets (R07a à R07l) et suite complète de non-régression (601 essais).
- **Manque** : le contrôle point par point des 23 demandes. Je l'avais déclaré impossible faute d'inventaire ; **l'inventaire
  existe** (« MATRICE — Inventaire des 23 demandes v1.64.0 », 19/11/2026, dans les pièces jointes de la conversation). Erreur de
  ma part, corrigée maintenant.
- **État des points restés ouverts dans cet inventaire** (le détail des 23 points est dans le tableau de suivi, R07) :
  - point 1 (majuscule automatique) : réalisé depuis (v1.66.6 et v1.66.8) ;
  - point 9 (défauts visuels) : corrections v1.56 à v1.68.1 ; ce qui reste ne peut pas être établi sans la liste des signalements
    (**E**) ;
  - point 10 (budget type) : réalisé en v1.67 (rôles musicien, multi-instrumentiste, technicien, frais de bulletin) ; le cas des
    300 places exactement (petite ou grande jauge) reste **à décider (D)** ;
  - point 11 (Pogo Tango, TVA à 0 %) : règle de TVA par parties en v2 (R10) ; les dates déjà en base ne sont pas corrigées
    (données réelles, A1 à A4) ;
  - point 15 (glisser-déposer depuis Mail) : développé et testé par simulation ; essai réel avec l'application Mail **(E)** ;
  - point 16 (code postal complet sur les factures de commission) : aujourd'hui ville et département ; **ta décision (D)** ;
  - point 23 (déverrouiller une facture) : réalisé en v1.68.0 (« Déverrouiller pour corriger », avec motif et journal).
- **Je fais (F)** : le tableau point par point des 23 demandes, avec version, preuve et essai de non-régression.

## R12 — Prix du carburant

- **Fait** : prix de référence par carburant, daté, avec auteur et historique ; prix modifiable par trajet ; prix et consommation
  copiés sur le trajet au moment du calcul (l'historique ne change pas).
- **Manque** : l'actualisation automatique.
- **Pourquoi** : il faut choisir une source. La seule source gratuite et publique repérée est le jeu de données « prix des
  carburants » (data.economie.gouv.fr). Elle n'a pas pu être essayée (réseau de l'environnement de travail fermé).
- **Décision (A8)** : valider cette source et la règle (moyenne nationale du jour, ou d'une région ?).

## R14 — Affectation des frais de transport aux budgets

- **Fait** : trajets répartis à parts égales par défaut entre les dates, parts modifiables ; une ligne « Trajet : … » par date dans le
  budget de production ; prévu et réel sur la même ligne, jamais supprimée si un réel est saisi.
- **Manque** : (1) les transports saisis dans le Tour Management n'alimentent pas les budgets des dates ; (2) les dépenses de
  transport validées dans les notes de frais non plus.
- **Pourquoi** : les deux modules ont été développés après les trajets.
- **Je fais (F)** : relier un transport de tournée (coût saisi) aux dates qu'il dessert avec la même règle de répartition que les
  trajets, et une dépense de note de frais validée rattachée à une date vers le réel de la ligne correspondante — sans double compte
  (une dépense déjà comptée par un trajet ou un transport n'est pas ajoutée une seconde fois).
- **Décision (A7)** : carburant estimé TTC (choix actuel) ou HT.

## R15 — Sécurité de l'application actuelle

- **Fait** : bilan complet (`R15_securite.md`), protections v2 (code de connexion, profils appliqués par la base et par les fonctions
  serveur, historique, corbeille).
- **Manque** : (1) vérification des réglages Supabase Auth (longueur des mots de passe, mots de passe divulgués, durée des sessions,
  adresses de redirection) ; (2) secrets encore lus par le navigateur ou les scripts (plan de sécurité S2 / S3) ; (3) registre RGPD ;
  (4) audit indépendant.
- **Pourquoi** : (1) mes outils ne lisent pas les réglages Auth ; (2) changer la circulation de la clé Brevo touche un automatisme en
  service ; (3) rédaction ; (4) prestataire.
- **Je fais (F)** : le registre des traitements RGPD (projet à valider), la procédure d'incident pas à pas.
- **Extérieur (E)** : lecture des réglages Auth dans le tableau de bord Supabase (je fournirai la liste exacte des écrans) ; audit (A23).

## R18 — Sauvegardes indépendantes et déclenchement manuel

- **Fait** : nouvelles tables incluses dans la sauvegarde nocturne ; bouton « Lancer une sauvegarde » ; restauration vérifiée dans une
  base isolée.
- **Manque** : une seconde copie indépendante de GitHub.
- **Pourquoi** : il faut choisir l'emplacement (Drive de L'ArtBo, disque d'Anthony) et créer un jeton.
- **Décision / extérieur (A21)** : emplacement ; jeton GitHub limité au dépôt de sauvegarde, saisi par Anthony.

## R19 — Préparation de la commercialisation (SaaS)

- **Fait** : table `organisations`, colonne `org_id` sur toutes les tables du chantier, profils par entreprise, valeurs propres à
  L'ArtBo des nouveaux modules dans les Réglages.
- **Manque** : isolation effective entre entreprises (règles par entreprise sur toutes les tables), réglages et secrets par
  entreprise, retrait des valeurs propres à L'ArtBo dans les anciens modules.
- **Pourquoi** : reporté par décision (aucun client tiers aujourd'hui ; c'est une refonte de toutes les règles d'accès).
- **Rien d'autre à faire maintenant.**

## R24 — Catégories tarifaires

- **Fait** : pour les dates produites (production, coproduction, coréalisation), les tarifs viennent du budget de production (prix
  TTC, quotas, TVA de la billetterie, frais) et les relevés peuvent être ventilés par tarif.
- **Manque** : catégories pour les dates en cession (non produites) : seuls des relevés globaux sont possibles.
- **Pourquoi** : ces dates n'ont pas de budget de production où les tarifs sont saisis.
- **Je fais (F)** : catégories saisies directement dans la fiche billetterie d'une date non produite (même structure : plein tarif,
  réduit, prévente, sur place, invitations, catégories personnalisées ; prix TTC, TVA, quantité, frais), à titre d'information —
  aucune recette n'entre dans les comptes de L'ArtBo pour une cession.

## R26 — Indicateurs de billetterie

- **Fait** : vendus, invitations, places restantes, remplissage commercial et occupation, recettes brute et nette, frais, encaissé,
  reste à recevoir, reste pour le break.
- **Manque** : résultat prévisionnel, actualisé et réel dans l'écran Ticketing (ils existent dans le budget de production).
- **Je fais (F)** : reprendre ces trois résultats dans l'écran Ticketing, sans nouveau calcul : prévisionnel = budget prévu ;
  actualisé = budget prévu dont la recette de billetterie est remplacée par la recette nette du dernier relevé ; réel = budget réel
  quand il est complet. Formule écrite dans le livret.

## R28 — Break et partage des résultats

- **Fait** : billets restant au panier moyen prévisionnel des ventes restantes ; règles existantes (minimums garantis, coproduction,
  CNM, annulation) inchangées.
- **Manque** : si aucun break contractuel n'est saisi, l'écran Ticketing n'utilise pas le break calculé qui existe déjà dans le
  budget de production (`break.js`).
- **Je fais (F)** : utiliser le break calculé (scénario « répartition prévue ») quand le break contractuel n'est pas saisi, avec la
  mention « calculé » ; le break contractuel saisi reste prioritaire (décision du 04/11/2026).

## R29 — Plateformes de billetterie

- **Fait** : étude des plateformes ; import CSV / Excel avec aperçu, correspondance des colonnes et doublons.
- **Manque** : connexion directe à une plateforme.
- **Pourquoi** : aucune plateforme n'offre d'accès organisateur documenté et gratuit, sauf Shotgun à vérifier.
- **Extérieur (E)** : demande d'accès Shotgun (message préparé) par Anthony.

## R30 — Messagerie : objectif Apple Mail

Partielle tant que R33, R36, R37 et R39 le sont. Voir ces lignes.

## R31 — Messagerie multicomptes

- **Fait** : comptes Gmail (script existant) et IMAP / SMTP (OVH et fournisseurs standards), personnels ou partagés, identités et
  signatures, boîte unifiée, confidentialité.
- **Manque** : Microsoft 365 / Outlook ; essai avec la vraie boîte OVH.
- **Pourquoi** : Microsoft impose une application inscrite chez Microsoft (connexion OAuth) ; l'essai réel exige un déploiement.
- **Décision / extérieur (A26)**.

## R33 — Dossiers, libellés, actions groupées

- **Fait** : barre latérale (comptes, boîte unifiée, réception, non lus, étoilés, à rattacher), libellés Gmail, rôles des dossiers IMAP.
- **Manque** : dossiers IMAP personnalisés, création / renommage / suppression de dossiers, glisser-déposer d'un message vers un
  dossier, actions groupées (sélection multiple : lu, étoile, déplacer, rattacher).
- **Je fais (F)** : tout cela, côté écran et côté fonction serveur `mail-imap` (commandes IMAP standard), essayé sur un serveur IMAP
  simulé. La suppression d'un dossier n'est proposée que vide (jamais de suppression de messages).

## R36 — Rédaction non bloquante

- **Fait** : rédaction non bloquante, réductible et agrandissable, brouillon gardé.
- **Manque** : plusieurs rédactions ouvertes en même temps ; envoi programmé.
- **Je fais (F)** : plusieurs fenêtres de rédaction empilées ; envoi programmé (date et heure de Paris) stocké dans la base et envoyé
  par une tâche planifiée — essayé en base isolée ; annulation possible jusqu'à l'heure d'envoi.

## R37 — Recherche et historique

- **Fait** : recherche et filtres sur les messages synchronisés ; recherche Gmail complète.
- **Manque** : recherche dans tout l'historique d'une boîte IMAP (messages jamais synchronisés), recherche par nom de pièce jointe.
- **Je fais (F)** : recherche serveur (commande IMAP SEARCH) depuis la barre de recherche, résultats importés à la demande.

## R39 — Synchronisation

- **Fait** : nouveaux messages depuis le dernier passage, reprise après interruption, lu / étoilé, déplacement sans effacement,
  erreurs affichées ; brouillons jamais écrasés.
- **Manque** : contenu complet des messages IMAP (aujourd'hui en-têtes et extrait), dossiers personnalisés, tâche planifiée.
- **Je fais (F)** : lecture du contenu à l'ouverture (texte, HTML nettoyé, pièces jointes listées), synchronisation des dossiers
  personnalisés, tâche planifiée dans la migration (essayée en base isolée).

## R43 — Éditeur de newsletters

- **Fait** : éditeur par blocs MATRICE pour les nouvelles lettres ; modèles Brevo copiés tels quels.
- **Manque** : modifier visuellement un modèle Brevo existant dans MATRICE.
- **Pourquoi** : l'éditeur de Brevo n'est pas intégrable hors de Brevo ; convertir le HTML d'un modèle en blocs perdrait des
  éléments. Limite assumée : la retouche se fait dans Brevo.

## R44 — Destinataires des campagnes

- **Fait** : sélections depuis le répertoire, listes fixes ou dynamiques, décompte, exclusions expliquées.
- **Manque** : envoyer une sélection MATRICE comme liste Brevo.
- **Pourquoi** : cela ajoute des contacts existants à une liste Brevo, contraire à la règle « un contact Brevo n'est jamais modifié, ni
  ses listes ».
- **Décision (A27)**.

## R62 — Communication de tournée

- **Fait** : annonces ciblées, historique, confirmation de lecture, départs des 24 h.
- **Manque** : envoi automatique par mail des annonces et des rappels de départ.
- **Décision (A18)** : par le script Google (mise à jour nécessaire) ou par la messagerie multicomptes.

## R74 — PDF de note de frais

- **Fait** : document imprimable complet, photos des justificatifs intégrées dans l'ordre des lignes, export Excel.
- **Manque** : intégrer les justificatifs PDF dans le même document.
- **Pourquoi** : il faut une bibliothèque (pdf-lib, gratuite, MIT) ; toute dépendance nouvelle demande ton accord (CLAUDE.md §7).
- **Décision (A15)**.

## R78 — Paie : fonctionnement cible

- **Fait** : sélection depuis les dates, préremplissage, manquants, validation humaine, suivi, coûts définitifs importés.
- **Manque** : transmission directe à Movinmotion ; sélection depuis une tournée.
- **Pourquoi** : Movinmotion n'a pas d'API publique.
- **Décision / extérieur (A28)**. La sélection depuis une tournée est **F** (je l'ajoute).

## R86 — Cohérence financière générale

- **Fait** : TVA et autoliquidation, billetterie, trajets, notes de frais, repas, paie sans double compte.
- **Manque** : break de billetterie (R28) ; carburant TTC (A7).
- **Je fais (F)** : R28. **Décision** : A7.

## R93 — Qualité des documents

- **Fait** : polices, en-têtes, pieds de page numérotés, tableaux.
- **Manque** : sommaire automatique.
- **Je fais (F)** : sommaire calculé dans les documents Word et PDF (titres et numéros de page).

## R51, R52, R53, R55, R57 — Tour Management : pièces et étapes

- **Fait** : les champs existent en base (documents d'un événement, d'une journée, d'un hébergement, d'un matériel ; étapes
  intermédiaires d'un transport ; contacts locaux) et sont repris dans les feuilles de route quand ils sont remplis.
- **Manque** : les écrans de saisie (dépôt de fichiers, liste d'étapes, contacts par événement).
- **Pourquoi** : priorité donnée aux calculs et aux contrôles lors du développement.
- **Je fais (F)** : dépôt de documents (stockage de fichiers de la base, comme les pièces des budgets ; aucun dossier Drive réel
  touché), saisie des étapes, contacts par événement ; reprise dans la feuille de route publiée.

## R68 — Factures des prestataires

- **Fait** : dépôt par le prestataire, circuit déposée → transmise → validée / refusée → réglée.
- **Manque** : rattacher la facture à une tournée et à une ligne de budget (le réel de la ligne vient alors de la facture validée).
- **Je fais (F)** : ces deux rattachements, par l'équipe, avec contrôle de double compte.

## R90 — Guide d'utilisation

- **Fait** : un guide court (4 pages), refusé.
- **Manque** : un véritable manuel (toutes les fonctionnalités, étape par étape, captures, parcours par profil, erreurs et solutions).
- **Je fais (F)** : le manuel complet, captures issues de la démonstration.
- **Extérieur (E)** : l'ancien guide de 91 pages n'est ni dans le dépôt, ni dans Drive, ni dans les pièces jointes ; seul le manuel
  Drive « Matrice (LARTBOTRICE) · Manuel » (18/10, v1.24) a été retrouvé. Si tu as le PDF, il sera intégré.

## R91 — Livret des règles métier

- **Fait** : livret de 114 règles, refusé (règles anciennes mêlées, commentaires techniques, chiffres périmés).
- **Je fais (F)** : refonte : chaque règle vérifiée contre le code final, classée (appliquée, corrigée, obsolète, anomalie, décision
  en attente), formulée simplement (conditions, calcul, exceptions, conséquences, exemple), références techniques en annexe ; les
  38 incohérences mises à jour ; registre Excel identique au livret.

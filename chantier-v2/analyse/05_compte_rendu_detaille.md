---
title: "MATRICE — chantier v2 : compte rendu final détaillé"
subtitle: "Version 1.95.1 — branche dev/v2-evolutions-globales — état au 04/12/2026"
---

# 1. Cadre

- **Cahier des charges** : 96 demandes (R01 à R96), reçu le 03/12/2026. Consignes : tout réaliser dans un environnement isolé, une
  seule livraison finale, aucune action sur la production.
- **Branche** : `dev/v2-evolutions-globales`, créée depuis `main` 8317e2c (v1.82.1). 23 commits ; 171 fichiers modifiés ou créés.
- **Versions produites** : 1.83.0 à 1.95.1 (une par lot, numérotées par l'outil du dépôt).
- **Production** : intouchée. Aucune fusion vers `main`, aucune migration, aucune fonction serveur déployée, aucun script Google
  remplacé, aucun mail, fichier Drive, document Pennylane, contact ou campagne Brevo modifiés. Seules des **lectures** SQL ont été
  faites (TVA, rattachements de mails, schéma, nombre de comptes).
- **Statut au 04/12** : Anthony ne valide pas la mise en production ; corrections et compléments en cours dans l'environnement isolé.

# 2. Corrections de mes comptes rendus précédents

1. **Inventaire des 23 anciennes demandes** : déclaré introuvable ; il était dans les pièces jointes. Le contrôle point par point est
   fait (19 réalisées ; points 9, 11, 15, 16 ouverts).
2. **Nombre de demandes partielles** : 23 annoncées ; **31** en réalité. Huit demandes classées « réalisées » avaient des champs en base
   sans écran de saisie (Tour Management, factures de prestataires) ou ont été refusées (guide, livret).
3. **Guide d'utilisation** : 4 pages au lieu d'un manuel complet. Refait (en cours).
4. **Livret des règles** : chiffres périmés (« 4 rattachements douteux sur 92 » au lieu de 34 conversations sur 96 — 35 écrit par erreur le 03/12) et règles
   anciennes non vérifiées. Refait (en cours).

# 3. Ce qui est réalisé, par domaine (dans la branche, non mis en production)

| Domaine | Demandes | Réalisé | Principales limites |
|---|---|---|---|
| Lieux et typologie | R08, R40 | « Lieu du concert » en un seul champ (salles de la structure, autres lieux, villes, nom libre) ; code postal et configuration des salles ; filtres, import / export ; critère des campagnes | Safari / iPhone réels non essayés |
| Éditeurs de texte | R09 | barre de lien au clic : ouvrir, modifier, copier, retirer ; image avec lien | presse-papiers Safari réel non essayé |
| TVA | R10 | règles émetteur × destinataire × nature ; autoliquidation distincte du 0 % ; TTC relevé dans Pennylane comme référence ; TVA présumée signalée ; correction du régime par « Déverrouiller pour corriger » | corrections historiques sur accord (A1–A4) |
| Trajets | R11–R14 | véhicules ; prix du carburant daté ; trajets multi-dates (étapes, retour, plusieurs véhicules, péages, autres frais) ; répartition dans les budgets | prix automatique (A8) ; transports de tournée et notes de frais vers les budgets (en cours) |
| Sécurité | R15–R19 | code de connexion à 6 chiffres ; 10 profils types ; droits appliqués par la base et par les fonctions serveur ; historique ; corbeille ; sauvegarde manuelle ; restauration vérifiée | voir §5 ; A30, A31, A34 et profils (en cours) |
| Agendas | R20–R22 | écriture Option / Confirmée dans l'agenda de l'artiste, aperçu avant écriture, seuls les événements MATRICE touchés | agenda partagé entre projets (A32, en cours) ; script non installé |
| Billetterie | R23–R29 | relevés, évolution, rythme, recettes estimées ou ventilées, jauges, frais, encaissements, import CSV / Excel | catégories en cession, résultats, break calculé (en cours) ; aucune connexion directe |
| Messagerie | R30–R39 | comptes Gmail et IMAP / SMTP, identités, réponse depuis une autre adresse, boîte unifiée, conversations sans doublon, rédaction non bloquante, rattachements multiples, ordre réglable | Microsoft 365 (A26) ; dossiers, recherche serveur, envoi programmé (en cours) |
| Campagnes Brevo | R41–R47 | sélections depuis le répertoire, lettres par blocs, envoi par Brevo après saisie de « ENVOYER », indicateurs relus | listes Brevo (A27) ; modèle Brevo non modifiable dans MATRICE |
| Tour Management | R48–R63 | tournées et dates isolées, équipe, planning, hébergements, repas, transports, carte, matériel, carnets ATA, invitations, feuilles de route publiées (lien révocable, hors connexion), annonces | dépôt de documents et étapes (en cours) ; annonces par mail (A18) |
| Espaces individuels | R64–R68 | page espace.html (connexion par code), droits par poste, disponibilités, dossier administratif, notes de frais, factures de prestataires | rattachement des factures (en cours) ; invitations non essayées en réel |
| Notes de frais | R69–R75 | dépenses multi-taux, devises, indemnités kilométriques sans double compte, circuit de validation, avances, document imprimable | justificatifs PDF (A15) ; lecture automatique (A16) ; montants (A33, en cours) |
| Paie | R76–R81 | récapitulatif des embauches, export et import Movinmotion, suivi jusqu'à « payée » | aucune API Movinmotion (A28) |
| Notifications | R82–R83 | canaux, fréquences, catégories des nouveaux modules | script Google à redéployer |
| Drive | R84–R85 | proposition de classement (rien touché) | A10, A11 |
| Documents | R86–R96 | démonstration publiée, plan de mise en production, suivi | guide, livret et registre à refaire (en cours) |

# 4. Vérifications

- **Essais automatiques** : 35 fichiers de contrôles statiques, 107 fichiers d'essais navigateur, 15 scripts SQL. Suite complète :
  **601 / 601** sur la version 1.95.1. Tests GitHub au vert sur le commit relu.
- **Migrations** : v2_01 à v2_15 appliquées **deux fois de suite** sur des bases PostgreSQL locales jetables, avec des essais de
  contournement (comptes sans droit, jetons invalides ou révoqués).
- **Relecture indépendante** (autre instance de Claude, lancée sans l'historique du développement, consignes rédigées par moi —
  même famille de modèle, limite déclarée) :
  1. 03/12, sur 13bbfa2 : 1 bloquant (taux réel calculé sur le mauvais montant HT), corrigé en 1.86.1 ; revérification : aucun bloquant.
  2. 03/12, sur 7901500 : **9 bloquants**, tous corrigés en 1.95.1 :
     - un administrateur pouvait se retirer ses propres droits par d'autres voies que le profil ;
     - les Réglages n'étaient pas protégés par la base (un compte sans droit pouvait lever des verrous) ;
     - les projets autorisés ne s'appliquaient pas aux tables reliées (paiements, tournées…) ;
     - un rattachement de mail rendait une conversation privée modifiable et supprimable ;
     - injection de commandes SMTP par la copie cachée ;
     - test Brevo envoyé à toute la liste de test si aucune adresse ;
     - note de frais validée supprimable ;
     - retrait d'une personne d'une tournée impossible ;
     - droits des profils non vérifiés par les fonctions serveur.
  3. 03/12, sur ee6fb38 : **« Bloquants : aucun »**.
- **Démonstration** : contrôlée dans Chromium et dans la visionneuse des pages claude.ai.
- **Non vérifié** : Safari Mac et iPhone réels ; code de connexion réel ; invitations des espaces ; IMAP / SMTP réels ; API Brevo réelle ;
  scripts Google ; fonctions serveur déployées ; temps réel avec les nouvelles règles ; performances sur gros volumes ; CodeQL.

# 5. Comptes et profils (question d'Anthony)

- **Comptes concernés par « compte sans profil = tous les droits »** : les deux seuls comptes de l'équipe, anthony@ et production@
  (table `app_users`, lecture du 04/12). Aucun n'a de profil. Ce principe évitait toute coupure à la mise en production.
- **Décision du 04/12** : les nouveaux comptes n'ont que les droits explicitement attribués. Réalisation en cours : la migration
  attribue explicitement le profil Administrateur aux deux comptes existants (accès identique à aujourd'hui) ; un compte ajouté
  ensuite sans profil n'a aucun droit.

# 6. Travaux en cours (04/12)

1. A30 à A34 et profils (sécurité) ;
2. tableau privé des 34 rattachements (erreurs certaines / suspicions) ;
3. fonctions partielles faisables sans décision (voir « demandes partiellement réalisées ») ;
4. manuel complet avec captures, parcours administrateur, collaborateur, artiste, technicien ;
5. livret refondu (règles vérifiées contre le code, classées) et registre Excel identique ;
6. démonstration, suite complète, relecture indépendante, compte rendu.

# 7. Ce qui reste à Anthony

- Répondre aux décisions ouvertes (journal A1–A34).
- Fournir, s'il existe, l'ancien guide de 91 pages (introuvable dans le dépôt, Drive et les pièces jointes) et la liste des défauts
  visuels (point 9 des 23 demandes).
- Plus tard, après validation : feu vert de mise en production, puis plan de mise en production.

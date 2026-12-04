---
title: "MATRICE — chantier v2 : compte rendu détaillé"
subtitle: "Version 1.99.1 — branche dev/v2-evolutions-globales — état au 04/12/2026 au soir"
---

# 1. Cadre

- **Cahier des charges** : 96 demandes (R01 à R96), reçu le 03/12/2026 ; consignes du 04/12 (17 h 44) : pas de mise en production,
  poursuite dans l’environnement isolé, documents transmissibles, développements manquants quand la règle est décidée.
- **Branche** : `dev/v2-evolutions-globales`, créée depuis `main` 8317e2c (v1.82.1). Versions 1.83.0 à 1.99.0 (numérotées par l’outil du dépôt).
- **Production** : intouchée. Aucune fusion vers `main`, aucune migration, aucune fonction serveur déployée, aucun script Google remplacé,
  aucun mail, fichier Drive, document Pennylane, contact ou campagne Brevo modifiés. Seules des **lectures** SQL ont été faites.
- **Aucune autorisation** de mise en production, de migration, de création de tables en production ni de modification de données réelles.

# 2. Corrections de mes comptes rendus précédents

1. Inventaire des 23 anciennes demandes déclaré introuvable : il était dans les pièces jointes ; contrôle fait (R07).
2. Demandes partielles : 23 annoncées le 03/12, **31** en réalité ; il en reste **14** ce soir (toutes liées à une décision ou à une intervention extérieure).
3. Guide de 4 pages : remplacé par un **manuel complet** (65 pages, 64 captures, parcours par profil, erreurs et solutions).
4. Livret : chiffres périmés et règles non vérifiées ; **refait** (104 règles relues dans le code, classées ; 38 incohérences revérifiées).
5. Conversations douteuses : 34 (et non 35) — 15 erreurs certaines, 19 suspicions (tableau privé séparé).
6. Envoi depuis un compte IMAP : les pièces jointes étaient ignorées sans le dire (défaut de ma v1.92) ; l’envoi est désormais refusé avec un message.

# 3. Développé aujourd’hui (04/12)

| Version | Contenu | Demandes |
|---|---|---|
| 1.96.0 | comptes sans profil = aucun droit (profil Administrateur pour anthony@ et production@ à la mise en production) ; éléments sans projet ; confirmation sans accès financier ; agendas partagés protégés ; montants des notes de frais confidentiels ; paramètres opérationnels | A30–A34, profils |
| 1.97.0 | Tour Management : documents (événements, journées, hébergements, matériel, ATA), contacts locaux, étapes des transports, repris dans la feuille de route ; factures de prestataires rattachées à une tournée et à une ligne de budget | R51–R57, R68 |
| 1.98.0 | coût des déplacements de tournée au budget ; break calculé et résultats dans Ticketing ; catégories des dates en cession ; paie par tournée ; projet de registre RGPD et procédure d’incident | R14, R15, R24, R26, R28, R78 |
| 1.99.0 | messagerie IMAP : contenu complet, dossiers, actions groupées, recherche dans tout l’historique, envoi programmé (migration v2_17) | R33, R36, R37, R39 |
| 1.99.1 | corrections de la relecture indépendante (migration v2_18) : droits des profils sur les feuilles de route publiées, liens, disponibilités, agendas, campagnes, notifications ; dépenses limitées à la note de la même personne encore modifiable ; déplacement de tournée au budget seulement s’il est payé par L’ArtBoristerie ; envoi programmé interrompu signalé ; droit Messagerie vérifié par le serveur | relecture |
| documents | manuel complet ; livret et registre Excel produits des mêmes données (sommaire automatique) ; analyses à jour | R90–R93 |

# 4. Vérifications

- **Essais automatiques** : suite complète **612 / 612** sur la v1.99.0 et sur la v1.99.1 ; 16 scripts SQL sur base PostgreSQL locale jetable (v2_16, v2_17 et v2_18
  appliquées deux fois de suite, essais de contournement) ; contrôle GitHub « Tests » au vert sur le dernier commit.
- **Relecture indépendante** (autre instance de Claude, sans l’historique du développement, consignes rédigées par moi — même famille de
  modèle, limite déclarée) : voir §8 (verdict sur le commit exact).
- **Démonstration** republiée (version 3 de la page, v1.99.0), captures du manuel prises dedans (aucune erreur de page).
- **Non vérifié** : Safari Mac et iPhone réels ; double authentification réelle ; invitations des espaces ; serveurs IMAP / SMTP réels et
  tâche planifiée des envois ; API Brevo réelle ; scripts Google (notifications, écriture d’agenda) ; fonctions serveur déployées ; temps réel ;
  gros volumes ; CodeQL sur ces commits.
- **Point visuel constaté** : à 1 440 px, avec les trois nouveaux onglets (Tournées, Espaces, Frais), le dernier onglet est en partie masqué
  (la barre défile) — à traiter avec la refonte de la navigation.

# 5. Comptes et profils

- « Compte sans profil = tous les droits » concernait les **deux seuls comptes** de l’équipe (anthony@, production@ ; lecture du 04/12).
- Désormais : un nouveau compte n’a **que** les droits de son profil ; la migration attribue explicitement le profil Administrateur aux deux
  comptes existants (accès inchangé). Essayé sur base locale (18 essais).

# 6. Ce qui reste (14 demandes partielles)

Voir « demandes partiellement réalisées » : R07, R12, R15, R18, R19, R29, R30, R31, R36, R43, R44, R62, R74, R86 — décisions A7, A8, A15,
A18, A21, A23, A26, A27, A35, A36 et interventions extérieures (Shotgun, Microsoft, essais réels).

# 7. Ce qui reste à Anthony

- Répondre aux décisions ouvertes (journal A1–A36), en particulier A1–A5 (TVA, rattachements), A7, A8, A35.
- Relire le manuel, le livret et le projet de registre RGPD.
- Fournir, s’il existe, l’ancien guide de 91 pages et la liste des défauts visuels (point 9 des 23 demandes).
- Plus tard : feu vert de mise en production, puis plan de mise en production (document 06).

# 8. Relecture indépendante du 04/12 (soir)

Relecteur : autre instance de Claude, lancée sans l’historique du développement (même famille de modèle, consignes rédigées par moi — limite déclarée).

1. **Sur 8abf865 (v1.99.0) : 3 bloquants**, tous corrigés en v1.99.1 :
   - feuilles de route publiées (avec les finances) et jetons des liens lisibles par un compte sans profil ou sans accès financier ; même
     défaut pour disponibilités, demandes, notifications → droits des profils appliqués par la base (v2_18) ;
   - dépense ajoutée à la note validée d’une autre personne → refusée (note de la même personne, brouillon ou à corriger) ;
   - même déplacement compté deux fois (tournée + note de frais) → « Payé par » en choix, seul L’ArtBoristerie entre au budget.
   Points facultatifs traités : état d’un envoi programmé figé après l’heure, envoi interrompu signalé, erreur IMAP notée sur le bon
   compte, droit Messagerie vérifié par le serveur, « confirmation à finaliser » levée seulement avec l’accès financier.
2. **Sur 38a750d (v1.99.1) : « Bloquants : aucun »** — essais de contournement rejoués (base locale, v2_04 à v2_18 deux fois), 612 / 612,
   16 scripts SQL au vert.
   Points facultatifs restants : réglages non secrets et liste des agendas lisibles par un compte d’équipe sans profil (aucune donnée
   financière ni personnelle sensible) ; avec le seul droit « Messagerie › consulter », une conversation ouverte n’est pas marquée lue sur le
   serveur ; un déplacement marqué « L’ArtBoristerie » ET passé en note de frais reste possible (la règle repose sur le choix à la saisie) ;
   noms de dossiers accentués (UTF-7), recherche accentuée (LITERAL+), R68 qui remplace le réel au lieu d’additionner.
   Non vérifié par le relecteur : serveurs IMAP / SMTP réels, tâche planifiée, écran Tournées en navigateur réel, CodeQL.

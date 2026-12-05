---
title: "MATRICE — chantier v2 : journal intégral des décisions A1 à A36"
subtitle: "État au 05/12/2026 (v1.100.0) — les décisions restantes sont regroupées dans DECISIONS_A_PRENDRE.md — chaque point : question, contexte, options, recommandation, réponse d'Anthony, suite donnée"
---

# Mode d'emploi

- **Répondu** : Anthony a tranché ; la réponse est citée et la suite indiquée.
- **Ouvert** : décision attendue. La recommandation est la mienne ; elle n'est appliquée nulle part.
- Les décisions techniques prises en autonomie (D1 à D12) sont listées en fin de document.
- Aucune réponse ne vaut autorisation de mise en production : le 04/12, Anthony a confirmé qu'**aucune mise en production, migration,
  création de table en production ou modification de donnée réelle n'est autorisée** à ce stade.

# Synthèse

| N° | Sujet | Demande | État |
|---|---|---|---|
| A1 | Commissions à 0 % de l'artiste établi en Espagne | R10 | Répondu (03/12) — règle préparée, aucune facture reclassée |
| A2 | Deux règles de TVA du cahier | R10 | Répondu (03/12) — règle « L'ArtBo → Ricardo » préparée |
| A3 | Destinataire de la part du partenaire | R10 | Répondu (03/12) — jamais déduit du nom de fichier |
| A4 | Mention d'autoliquidation dans Pennylane | R10 | Ouvert |
| A5 | 4 rattachements de mails douteux | R38 | Répondu (03/12) — présentés ; élargi en A29 |
| A6 | Liste des 23 anciennes demandes | R07 | Résolu (04/12) — inventaire retrouvé dans les pièces jointes |
| A7 | Carburant estimé TTC ou HT | R14 | Ouvert |
| A8 | Prix du carburant automatique | R12 | Ouvert |
| A9 | Création des tables | R13, R48–R63 | Répondu (03/12) — environnement isolé seulement |
| A10 | Classement des notes de frais dans Drive | R85 | Ouvert |
| A11 | Sous-dossiers des dates dans Drive | R85 | Ouvert |
| A12 | Frais de billetterie dans le budget réel | R27 | Réalisé en 1.100.0 selon la recommandation — à confirmer |
| A13 | Déclencheur du récapitulatif des notifications | R83 | Ouvert (action à la mise en production) |
| A14 | Hébergement de la démonstration | R89 | Répondu (03/12) — page claude.ai privée |
| A15 | Bibliothèque pdf-lib (justificatifs PDF) | R74 | Réalisé en 1.100.0 (bibliothèque gratuite, licence MIT, copie locale) — à confirmer |
| A16 | Lecture automatique des justificatifs | R70 | Ouvert |
| A17 | Droits par poste du Tour Management | R60 | Ouvert |
| A18 | Envoi automatique des annonces de tournée | R62 | Ouvert — en 1.100.0 : mail préparé et rappel aux non-lecteurs, envoyés par la personne |
| A19 | Droits par défaut des espaces individuels | R65 | Ouvert |
| A20 | Invitations aux espaces (Supabase Auth) | R64 | Ouvert (action à la mise en production) |
| A21 | Jeton et copie de sauvegarde indépendante | R18 | Ouvert |
| A22 | Activation du code de connexion et des profils | R16 | Ouvert (action à la mise en production) |
| A23 | Audit de sécurité indépendant | R15 | Ouvert |
| A24 | « Option Artiste » dans les agendas | R20 | Ouvert |
| A25 | Script d'écriture des agendas | R21 | Ouvert (action à la mise en production) |
| A26 | Microsoft 365 et essai OVH | R31 | Ouvert |
| A27 | Listes Brevo depuis une sélection MATRICE | R44 | Ouvert |
| A28 | Contact Movinmotion | R77–R78 | Ouvert |
| A29 | 34 conversations à revoir sur 96 | R38 | Ouvert — tableau privé fourni |
| A30 | Éléments sans projet et profils limités | R16 | Répondu (04/12) — réalisé en v1.96.0 (non en production) |
| A31 | Confirmer une date sans accès financier | R16 | Répondu (04/12) — réalisé en v1.96.0 (non en production) |
| A32 | Agendas partagés entre projets | R20 | Répondu (04/12) — réalisé en v1.96.0 (non en production) |
| A33 | Montants des notes de frais | R82 | Répondu (04/12) — réalisé en v1.96.0 (non en production) |
| A34 | Paramètres opérationnels (carburant…) | R16 | Répondu (04/12) — réalisé en v1.96.0 (non en production) |
| A35 | Plusieurs fenêtres de rédaction de mail ouvertes en même temps | R36 | Réalisé en 1.100.0 (consigne du 05/12 : un risque de régression n’est pas une raison de report) — essais de tous les mails au vert |
| A36 | Glisser-déposer d’un mail vers un dossier IMAP | R33 | Réalisé en 1.100.0 |
| Profils | Comptes sans profil | R16 | Répondu (04/12) — nouveaux comptes : droits explicites seulement |

# Détail

## A1 — Commissions à 0 % de l'artiste établi en Espagne (R10)

- **Question** : qualifier « autoliquidation » les 19 commissions de L'ArtBoristerie facturées à 0 % à la structure de l'artiste
  établi en Espagne ?
- **Contexte** : jusqu'au chantier, MATRICE ne distinguait pas un 0 % d'une autoliquidation (le TTC est le même, la mention légale
  diffère). Les montants bancaires ne changent pas.
- **Réponse d'Anthony (03/12)** : préparer la règle « L'ArtBo → Ricardo » en autoliquidation, **sans reclasser aucune facture sur le
  seul nom ni sur le seul taux à 0 %**.
- **Suite** : règle générale préparée (`supabase/production/2026-12-03_v2_regle_tva_ricardo.sql`, non appliquée). Chaque facture
  existante sera qualifiée une par une, à partir du client réel relevé dans Pennylane après mise en production. Tableau avant / après
  nominatif : document privé `R10_avant_apres` (joint séparément, hors dépôt public). Deux factures portent le même numéro sur deux
  dates : à vérifier avant tout.

## A2 — Règles de TVA du cahier (R10)

- **Question** : créer, après mise en production, les deux règles : L'ArtBoristerie → structure de cet artiste : autoliquidation ;
  partenaire Pyrprod → L'ArtBoristerie : 20 % ?
- **Réponse (03/12)** : même réponse qu'A1 pour la première règle.
- **Suite** : première règle préparée. La seconde (partenaire → L'ArtBo à 20 %) n'est pas préparée : elle dépend d'A3.

## A3 — Destinataire de la part du partenaire (R10)

- **Question** : confirmer que la part du partenaire est facturée par le partenaire à L'ArtBoristerie (décision technique D5,
  déduite des numéros « …_LARTBO »).
- **Réponse (03/12)** : **ne jamais déduire le destinataire du nom du fichier**.
- **Suite** : D5 retirée comme règle ; les 17 parts du partenaire restent « destinataire à confirmer », facture par facture, avec les
  pièces (Pennylane, Drive). Aucune donnée modifiée.

## A4 — Mention d'autoliquidation dans Pennylane (R10) — Ouvert

- **Question** : quel code Pennylane et quelle mention légale pour les nouvelles factures en autoliquidation ?
- **Contexte** : MATRICE crée la ligne à 0 % avec le code déjà utilisé (`FR_0` ou `exempt` selon le pays). La mention « Autoliquidation »
  dépend du modèle de facture Pennylane (non vérifié).
- **Recommandation** : vérifier dans Pennylane qu'un modèle affiche « Autoliquidation — article 283-2 du CGI » (ou la mention du pays
  du client) ; sinon, l'ajouter au modèle. Aucune action côté MATRICE si le modèle le fait.

## A5 — 4 rattachements de mails douteux (R38)

- **Réponse (03/12)** : présenter les 4 cas.
- **Suite** : présentés le 03/12. Le relevé du 03/12 au soir a montré un problème plus large : voir **A29**.

## A6 — Liste des 23 anciennes demandes (R07) — Résolu

- **Contexte** : je l'avais déclarée introuvable. Elle était dans les pièces jointes de la conversation (« MATRICE — Inventaire des 23
  demandes v1.64.0 », 19/11/2026). Erreur de ma part.
- **Suite** : contrôle point par point dans le tableau de suivi (R07). Restent ouverts : point 9 (liste des défauts visuels à fournir),
  point 10 (cas de 300 places exactement), point 15 (essai réel depuis l'application Mail), point 16 (code postal complet sur les
  factures de commission).

## A7 — Carburant estimé TTC ou HT (R14) — Ouvert

- **Contexte** : le prix de référence est le prix TTC à la pompe ; l'estimation entre telle quelle dans le prévu du budget (D8).
  Sur un véhicule utilitaire, la TVA du gazole est récupérable (en tout ou partie), le coût réel serait alors HT.
- **Options** : (a) TTC partout (actuel) ; (b) HT pour les véhicules marqués « TVA récupérable », TTC sinon.
- **Recommandation** : (b) avec une case par véhicule, cochée seulement par toi.

## A8 — Prix du carburant automatique (R12) — Ouvert

- **Options** : (a) saisie manuelle (actuel) ; (b) moyenne nationale du jour du jeu de données public « prix des carburants »
  (data.economie.gouv.fr, gratuit, sans compte) ; (c) moyenne d'une région ou d'un département.
- **Recommandation** : (b), relevé au plus une fois par jour, toujours modifiable, avec la date et la source affichées.

## A9 — Création des tables (R13, R48–R63)

- **Réponse (03/12)** : tables autorisées **dans l'environnement isolé seulement**. Confirmé le 04/12 : aucune table en production.
- **Suite** : 36 nouvelles tables listées dans le plan de mise en production, toutes essayées en base locale.

## A10 — Classement des notes de frais dans Drive (R85) — Ouvert

- **Question** : passer de « exercice › mois › personne » à « exercice › personne › mois » pour les nouvelles notes ?
- **Recommandation** : oui pour les nouvelles notes seulement ; l'existant ne bouge pas.

## A11 — Sous-dossiers des dates dans Drive (R85) — Ouvert

- **Question** : ajouter `03_Billetterie`, `04_Technique`, `05_Logistique` au modèle de dossier de date, ou les créer à la première pièce ?
- **Recommandation** : à la première pièce (aucun dossier vide, modèle inchangé).

## A12 — Frais de billetterie dans le budget réel (R27) — Ouvert

- **Question** : les frais à la charge de l'organisateur ou de la production doivent-ils créer une ligne de dépense dans le budget réel ?
- **Recommandation** : oui, une ligne « Frais de billetterie » recalculée (jamais additionnée deux fois), pour les dates produites.

## A13 — Récapitulatif des notifications (R83) — Ouvert (action)

- **Action** : après redéploiement du script Google, créer le déclencheur horaire `recapJob`. Sans lui, seuls les comptes sans
  fréquence choisie reçoivent le récapitulatif du matin.

## A14 — Démonstration (R89)

- **Réponse (03/12)** : démonstration gratuite, hébergée, accessible depuis Mac et iPhone, données fictives, aucun serveur à administrer.
- **Suite** : page claude.ai privée (à partager depuis son menu « Partager ») ; archive hors ligne en plus.

## A15 — Justificatifs PDF dans la note de frais (R74) — Ouvert

- **Question** : autoriser la bibliothèque gratuite pdf-lib (licence MIT, copiée dans le dépôt, aucun service externe) ?
- **Sans elle** : photos intégrées ; PDF listés par numéro de ligne.

## A16 — Lecture automatique des justificatifs (R70) — Ouvert

- **Question** : utiliser la fonction IA existante pour lire une photo de ticket ? La pièce partirait vers un service externe.
- **Recommandation** : non par défaut ; si oui, réglage par personne et mention claire à l'écran.

## A17 — Droits par poste du Tour Management (R60) — Ouvert

- **Proposé (D10 c)** : chaque poste voit toutes les rubriques sauf « finances » et « administratif » ; tour manager et régisseur ont
  la vision générale ; gestionnaires par défaut : anthony@, production@. Modifiable dans Réglages.

## A18 — Envoi automatique des annonces de tournée (R62) — Ouvert

- **Options** : (a) script Google (mise à jour du script nécessaire) ; (b) messagerie multicomptes (après sa mise en production).
- **Recommandation** : (b), plus simple à maintenir.

## A19 — Droits par défaut des espaces individuels (R65) — Ouvert

- **Proposé** : feuilles de route, horaires, annonces, dossier, disponibilités, dates confirmées concernées ; prestataire : factures.
  À régler dans Espaces › Droits par poste avant toute invitation.

## A20 — Invitations aux espaces (R64) — Ouvert (action)

- **Action** : déployer `espace-inviter`, autoriser `espace.html` dans les redirections de Supabase Auth, vérifier l'envoi des mails de
  connexion (volume limité par Supabase).

## A21 — Sauvegardes (R18) — Ouvert

- **Questions** : créer un jeton GitHub limité au dépôt de sauvegarde (saisi par toi dans le coffre) ; choisir l'emplacement de la copie
  indépendante (Drive de L'ArtBo ou ton disque).

## A22 — Code de connexion et profils (R16) — Ouvert (action)

- **Action** : après mise en production, activer le code de connexion des deux comptes, puis l'obligation ; créer les profils voulus.

## A23 — Audit de sécurité indépendant (R15) — Ouvert

- **Recommandation** : audit ciblé de 2 à 3 jours avant d'ouvrir les espaces à des personnes extérieures ; test d'intrusion complet
  avant toute commercialisation. Aucun prestataire contacté.

## A24 — « Option Artiste » dans les agendas (R20) — Ouvert

- **Question** : écrire les « Option Artiste » dans l'agenda de l'artiste comme des options ? Exclues par défaut (réglage prévu).

## A25 — Script d'écriture des agendas (R21) — Ouvert (action)

- **Action** : installer le script distinct sur production@ (accès aux événements d'agenda), créer son secret, déployer
  `agenda-ecrire` et sa tâche planifiée ; demander aux artistes le droit « Modifier les événements ».

## A26 — Microsoft 365 et OVH (R31) — Ouvert

- **Microsoft 365** : inscrire une application chez Microsoft (création de compte chez un prestataire : accord requis).
- **OVH** : après déploiement de `mail-imap`, enregistrer le mot de passe de la boîte dans Réglages › Messagerie (saisi par toi) et
  vérifier les ports 993 / 465.

## A27 — Listes Brevo depuis une sélection (R44) — Ouvert

- **Question** : pour diffuser une sélection MATRICE, créer une liste Brevo de campagne (ajoute des contacts existants à cette liste,
  contraire à la règle « jamais ses listes ») ? Sinon, listes et segments construits dans Brevo. Désactivé par défaut.

## A28 — Movinmotion (R77–R78) — Ouvert

- **Question** : envoyer à Movinmotion le message préparé (API, conditions, matrice d'import des recrutements, export des coûts) ?
  L'option Premium est nécessaire pour importer des recrutements.

## A29 — Rattachements par adresse d'avant la v2 (R38) — Ouvert

- **Constat (lecture seule)** : 96 conversations rattachées à un suivi par la seule adresse de l'expéditeur. Pour 34 (et non 35 comme écrit le 03/12 : erreur de décompte), l'objet nomme un
  autre artiste que celui du suivi. Tableau privé séparé : erreurs certaines et simples suspicions distinguées.
- **Recommandation** : écran de revue « Garder / Détacher / Rattacher ailleurs », une conversation à la fois, avec la date et l'objet ;
  aucune correction en lot. Nouvelle fonctionnalité : à développer sur ton accord.

## A30 — Éléments sans projet et profils limités (R16) — Répondu le 04/12

- **Réponse** : « prévoir un droit configurable concernant les éléments sans projet. Aucun accès implicite aux informations
  confidentielles. »
- **Suite (en développement)** : nouvel accès « Éléments sans projet » dans chaque profil (désactivé par défaut pour un profil limité à
  des projets) ; un élément financier ou administratif sans projet n'est jamais visible sans l'accès financier ou administratif.

## A31 — Confirmer une date sans accès financier (R16) — Répondu le 04/12

- **Réponse** : « un utilisateur disposant du droit de confirmer une date doit pouvoir le faire, même sans droit de consulter la
  comptabilité. Les automatismes métier associés doivent fonctionner sans lui donner accès aux informations financières non autorisées. »
- **Suite (en développement)** : la création des lignes de facturation à la confirmation passe par une fonction serveur ; elle vérifie
  le droit « Booking › valider » et crée les lignes sans les renvoyer à l'écran de la personne.

## A32 — Agendas partagés entre projets (R20) — Répondu le 04/12

- **Réponse** : « corriger impérativement : deux projets utilisant le même calendrier ne doivent jamais modifier ou supprimer les
  événements l'un de l'autre. »
- **Suite (en développement)** : chaque événement écrit porte le projet qui l'a créé ; une écriture ne touche que les événements de son
  propre projet, même dans un agenda partagé ; essai dédié.

## A33 — Montants des notes de frais (R82) — Répondu le 04/12

- **Réponse** : « visibles uniquement par la personne concernée et les utilisateurs disposant des droits nécessaires, y compris dans
  les notifications. »
- **Suite (en développement)** : texte des notifications sans montant ; montants lus par la base seulement pour la personne, les
  valideurs et l'accès financier.

## A34 — Paramètres opérationnels (R16) — Répondu le 04/12

- **Réponse** : « prévoir une habilitation adaptée pour modifier les paramètres opérationnels comme le prix du carburant sans attribuer
  l'intégralité des droits sur les Réglages. »
- **Suite (en développement)** : droit « Paramètres opérationnels » distinct (prix du carburant, véhicules, et la liste précise dans le
  livret) ; les autres réglages exigent toujours « Réglages › modifier ». Le projet d'une facture de prestataire sans date est limité
  aux projets du compte.

## Profils — comptes sans profil (R16) — Répondu le 04/12

- **Réponse** : « les nouveaux comptes ne disposent que des droits explicitement attribués, tout en préservant les accès légitimes des
  comptes administrateurs existants. »
- **Comptes concernés aujourd'hui** : les deux seuls comptes de l'équipe (anthony@ et production@), inscrits dans `app_users` ; aucun
  n'a de profil.
- **Suite (en développement)** : les comptes existants reçoivent explicitement le profil Administrateur par la migration (même accès
  qu'aujourd'hui, aucune coupure) ; tout compte ajouté ensuite sans profil n'a **aucun** droit.

## A35 — Plusieurs rédactions simultanées (R36) — Ouvert

La fenêtre de rédaction de MATRICE est unique et sert à tous les mails (dates, prospection, messagerie). Permettre plusieurs fenêtres oblige à la réécrire. **Question** : l’accepter (avec relecture et essais de tous les mails), ou garder une fenêtre réductible à la fois ?

## A36 — Glisser-déposer vers un dossier (R33) — Ouvert

« Déplacer… » sur une sélection fait le même travail sur ordinateur et téléphone. **Question** : ajouter aussi le glisser-déposer (ordinateur seulement) ?

# Décisions techniques prises en autonomie (D1 à D13)

- **D13 (04/12)** — Déplacement de tournée vers le budget : date desservie = concert du jour d’arrivée, sinon le suivant (même règle que les hébergements) ; non reporté s’il est relié à un trajet estimé. Envoi programmé limité aux comptes IMAP ; pièces jointes refusées clairement pour un compte IMAP (elles étaient ignorées sans le dire : corrigé).


- **D1** — Inventaire des 23 demandes reconstitué faute de document — **corrigé le 04/12** : l'inventaire a été retrouvé (A6).
- **D2** — Développement sur PostgreSQL local jetable et sur la base simulée du dépôt ; pas de projet Supabase de test.
- **D3** — Lien date ↔ salle pour la configuration par défaut : salle de la structure de la date dont le nom est celui du lieu de la date.
- **D4** — Export des dates : la configuration est une option à cocher, désactivée par défaut.
- **D5** — Destinataire de la part du partenaire déduit des numéros de facture — **retirée** (A3).
- **D6** — Dépôt public : aucun numéro de facture ni montant réel dans le dépôt.
- **D7** — Autoliquidation dans Pennylane : ligne à 0 % avec le code existant ; mention selon le modèle de facture (A4).
- **D8** — Prix du carburant de référence TTC (A7).
- **D9** — Itinéraires : service gratuit OSRM ; péages saisis ; kilométrage modifiable.
- **D10** — Tour Management : date isolée sans tournée imposée, heures après minuit, fuseau par événement, droits par poste proposés
  (A17), feuille figée à la publication, régimes réservés, ATA jamais calculé, annonces sans mail automatique (A18), invitations
  validées remplaçant les invitations prévues.
- **D11** — Espaces individuels : connexion par lien ou code, aucun accès direct aux tables, droits prudents (A19).
- **D12** — Sécurité : code de connexion gratuit de Supabase, règles restrictives ajoutées aux règles existantes, compte sans profil =
  tous les droits — **remplacée le 04/12** (Profils).

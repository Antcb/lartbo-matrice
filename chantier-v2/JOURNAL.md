# Chantier v2 — journal (décisions, étapes, points à arbitrer)

## Décisions techniques prises en autonomie
- **D1 (03/12)** — Inventaire des « 23 anciennes demandes » : aucun document du dépôt, du Projet claude.ai ni des conversations accessibles ne le contient. Il est reconstitué à partir des sujets cités au §7 du cahier (R07a à R07l) et de l'état du code ; à compléter si Anthony fournit la liste.
- **D3 (03/12)** — Lien date ↔ salle pour reprendre la configuration par défaut : il n'existe pas de clé entre une date et une salle ; la salle retenue est celle de la structure de la date dont le nom est celui du lieu de la date (comparaison sans accents ni majuscules). Calcul seulement, aucune écriture.
- **D4 (03/12)** — Export des dates : la configuration est une option à cocher (désactivée par défaut) pour ne pas changer les exports déjà envoyés aux artistes.
- **D2 (03/12)** — Base de développement : PostgreSQL 16 local et jetable pour les migrations ; base simulée du dépôt (`tests/fixtures/mock-supabase.js`) pour l'application et la démonstration. Pas de projet Supabase de test (règle d'Anthony du 01/12/2026).
- **D5 (03/12)** — TVA (§10) : destinataire d'une part du partenaire = L'ArtBoristerie (numéros de factures du partenaire « …_LARTBO », relevés en lecture seule) ; commission L'ArtBo = structure administrative de l'artiste ; cachet = organisateur. Une règle ne s'applique qu'aux factures pas encore émises.
- **D6 (03/12)** — Dépôt GitHub **public** : aucun numéro de facture ni montant réel dans le dépôt ; les tableaux avant / après nominatifs vont dans le compte rendu privé.
- **D7 (03/12)** — Autoliquidation dans Pennylane : la ligne est créée à 0 % avec le code de 0 % déjà utilisé (`FR_0` / `exempt` selon le pays) ; la mention légale d'autoliquidation dépend du modèle de facture Pennylane (non vérifié).
- **D8 (03/12)** — Trajets : prix du carburant de référence = TTC à la pompe ; l'estimation entre au prévu du budget telle quelle (TVA non déduite) ; les autres frais distinguent HT / TVA / TTC.
- **D9 (03/12)** — Itinéraire : service gratuit OSRM déjà utilisé par Booking ; péages saisis (aucune source gratuite fiable) ; kilométrage toujours modifiable.

## Étapes
- 03/12 — **R08 et R40** : v1.83.0. « Lieu du concert » : un seul champ, groupes « Salles et festivals de … », « Autres lieux connus », « Villes et adresses », « Nom libre » (titres non sélectionnables, sautés au clavier), doublons même nom + même ville retirés. Les cas d'essai v1.79 qui imposaient le clic préalable sont retirés (remplacés par le §8). Typologie : colonnes `configuration` (salles et dates) et `postal_code` (salles), vides par défaut.
- 03/12 — Branche créée depuis `main` 8317e2c (v1.82.1) ; cahier des charges, suivi et reprise versionnés.

## Points à arbitrer (regroupés pour le compte rendu final)
- **A1 (R10)** — Qualifier « autoliquidation » les 19 commissions à 0 % de l'artiste établi en Espagne (correction de données, TTC inchangé) ?
- **A2 (R10)** — Créer les deux règles du cahier dans Réglages après mise en production : L'ArtBoristerie → structure administrative de cet artiste : autoliquidation ; partenaire Pyrprod → L'ArtBoristerie : 20 % ?
- **A3 (R10)** — Confirmer D5 (la part du partenaire est facturée par le partenaire à L'ArtBoristerie).
- **A4 (R10)** — Code Pennylane / mention légale d'autoliquidation sur les nouvelles factures (D7).
- **A7 (R14)** — Carburant estimé TTC (D8) ou HT (TVA récupérable sur les utilitaires) ?
- **A8 (R12)** — Actualisation automatique du prix : proposer la moyenne nationale des données publiques « prix des carburants » (data.economie.gouv.fr, gratuite) ? Non branchée (réseau de l'environnement de travail fermé, source non vérifiée).
- **A9 (R13)** — Création de la table `trajets` en production (autorisation requise).
- **A12 (R27)** — Frais de billetterie à la charge de l'organisateur / de la production : les intégrer au budget réel de la date (ligne de dépense) ?
- **A13 (R83)** — Après redéploiement du script : créer le déclencheur horaire `recapJob` (fréquences au choix) ; sans lui, seuls les comptes sans fréquence choisie reçoivent le récapitulatif du matin.
- **A14 (R89)** — Hébergement de la démonstration (Mac / iPhone) : dépôt séparé publié sur GitHub Pages, ou artefact privé claude.ai ? Pour l'instant : archive à ouvrir avec un petit serveur local.
- **A15 (R74)** — Intégrer les justificatifs PDF dans le document de la note de frais : bibliothèque gratuite pdf-lib (MIT) à ajouter dans assets/vendor (dépendance : accord requis) ; sans elle, photos intégrées et PDF listés par numéro de ligne.
- **A16 (R70)** — Lecture automatique des justificatifs : la fonction IA existante (résumés) pourrait lire une photo de ticket, mais envoie la pièce à un service externe : accord requis (confidentialité).
- **A6 (R07)** — Liste d'origine des « 23 demandes » à fournir si elle existe (contrôle point par point) ; à défaut, état reconstitué dans `R07_anciennes_demandes.md`.
- **A5 (R38)** — 92 conversations rattachées automatiquement par adresse avant la v2 (relevé lecture seule) : 4 douteuses (structure avec une date d'un autre artiste à ±90 jours). Les revoir une par une (liste fournie) ; aucune correction en lot.
- 03/12 — **R10** : v1.84.0. TVA par parties (`js/tva-regles.js`, SQL `payment_vat`), régime d'autoliquidation, TTC réellement facturé relevé dans Pennylane, TVA présumée signalée, factures émises à qualifier (Réglages), régime dans « Déverrouiller pour corriger ». Migration `2026-12-03_v2_02_tva.sql` répétée deux fois en base locale (18 essais). Analyse : `R10_TVA_analyse.md`.
- 03/12 — **R38** (règle) : la correspondance d'adresse ne rattache plus une conversation, elle la suggère (« Valider la suggestion ») ; rattachements par identité (fil de prospection, réponse à un message rattaché) inchangés, donc suspension des relances inchangée. **R80** : déjà en place depuis la v1.67 (vérifié).
- 03/12 — **R11 à R14** : v1.85.0. Véhicules et prix du carburant (Réglages), trajets (départ, étapes, retour, véhicules, péages, autres frais), répartition dans les budgets des dates. Migration `2026-12-03_v2_04_trajets.sql` répétée deux fois (6 essais).
- 03/12 — **R23 à R29, R82–R83** : v1.86.0. Billetterie (relevés, recettes, frais, encaissements, import), canaux et fréquences des notifications. Migrations v2_05 (8 essais) et v2_06 (6 essais). Étude des plateformes, proposition Drive, état et plan du lot C.
- 03/12 — **Relecture indépendante** de 13bbfa2 : 1 bloquant B1 (taux réel calculé sur le HT de la Matrice au lieu du HT relevé dans Pennylane) corrigé des deux côtés en v1.86.1, avec cas statique et SQL ; points facultatifs : essai billetterie fiabilisé, TRUNCATE retiré sur `trajets` et `ticket_releves`, taux arrondi au dixième.
- 03/12 — **Corrections** v1.86.2 (−100 %, client réel Pennylane, partenaire à destinataire inconnu, prévu / réel des trajets, essai stabilisé, règle A1 préparée dans `supabase/production/`). **R69–R75** : v1.87.0, notes de frais (onglet Frais).

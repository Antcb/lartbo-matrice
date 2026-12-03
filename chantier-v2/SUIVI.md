# Chantier v2 — suivi exhaustif des demandes

Cahier des charges : `chantier-v2/CAHIER_DES_CHARGES_v2.txt` (reçu le 03/12/2026, 15 h 50). Branche : `dev/v2-evolutions-globales`, créée depuis `main` 8317e2c (v1.82.1).
**Production intouchable pendant le chantier** (§2 du cahier) : ni `main`, ni migration, ni fonction, ni script Google, ni donnée réelle, ni envoi réel. Une seule demande de fusion finale, après feu vert d'Anthony.

Reprise après une coupure de session : lire `chantier-v2/REPRISE.md`, puis ce fichier (colonne Statut), puis `chantier-v2/JOURNAL.md` (dernières entrées).

Statuts : `À faire` · `En cours` · `Réalisé et vérifié` · `Réalisé mais non vérifié en conditions réelles` · `Partiellement réalisé` · `Bloqué par une dépendance externe` · `En attente d'une décision métier` · `Reporté conformément aux instructions`.

| Réf. | Demande (cahier §) | Statut | Preuve / fichiers | Limite |
|---|---|---|---|---|
| R01 | Autonomie, compte rendu unique (§1) | En cours | ce fichier, JOURNAL.md | — |
| R02 | Isolation absolue de la production (§2) | En cours | REPRISE.md §Isolation | — |
| R03 | Organisation : branche principale, suivi, liste exhaustive (§3) | En cours | ce fichier | — |
| R04 | Efficacité : tests ciblés puis globaux (§4) | En cours | — | — |
| R05 | Préservation de l'existant (§5) | En cours | — | — |
| R06 | Principes transversaux (§6) | En cours | — | — |
| R07 | Anciennes demandes : état, fin des développements validés, régressions (§7) | À faire | | inventaire « 23 demandes » introuvable : reconstitué |
| R07a | Capitalisation des noms et prénoms | À faire | | |
| R07b | Affichage sur iPhone | À faire | | |
| R07c | Budgets types | À faire | | |
| R07d | Musiciens / multi-instrumentistes | À faire | | |
| R07e | Frais d'émission des bulletins de paie | À faire | | voir R80 |
| R07f | Import des mails | À faire | | |
| R07g | Caractères mal affichés dans les mails | À faire | | |
| R07h | Textes tronqués | À faire | | |
| R07i | Ordre chronologique des échanges | À faire | | voir R35 |
| R07j | Rattachements des mails | À faire | | voir R38 |
| R07k | Informations présentes sur les factures | À faire | | |
| R07l | Correction et déverrouillage des factures | À faire | | |
| R08 | Suivi › « Lieu du concert » : recherche élargie automatique (§8) | Réalisé mais non vérifié en conditions réelles | `js/ui/autocomplete.js` (source `lieuxSuivi`), `js/views/suivi.js` ; essais `tests/e2e/lieu-suivi-v2.spec.js` (4), `lieu-suivi-v177`, `lieux-v1602` | Safari / iPhone réels non essayés ; géocodage simulé |
| R09 | Liens dans les éditeurs de mails et de modèles (§9) | Réalisé mais non vérifié en conditions réelles | `js/ui/richtext.js` (barre `.rt-linkpop`) ; essais `tests/e2e/liens-editeurs-v2.spec.js` (modèle + mail en cours), `liens-verif-v178`, `liens-glisser-v1665` | Safari réel non essayé (presse-papiers) |
| R10 | Cohérence factures / TVA / autoliquidation (§10) | À faire | | corrections historiques soumises à accord |
| R11 | Véhicules dans les Réglages (§11) | À faire | | |
| R12 | Prix du carburant (§12) | À faire | | |
| R13 | Calcul des trajets (§13) | À faire | | |
| R14 | Affectation des frais de transport aux budgets (§14) | À faire | | |
| R15 | Sécurité de l'application actuelle (§15) | À faire | | |
| R16 | Double authentification, profils et droits (§16) | À faire | | |
| R17 | Historique et corbeille (§17) | À faire | | |
| R18 | Sauvegardes indépendantes et déclenchement manuel (§18) | À faire | | |
| R19 | Préparation SaaS des nouveaux modules (§19) | À faire | | |
| R20 | Agenda Google : statuts Option et Confirmé seulement (§20) | À faire | | |
| R21 | Agenda Google : fonctionnement (§21) | À faire | | |
| R22 | Agenda Google : synchronisation (§22) | À faire | | |
| R23 | Ticketing source de référence (§23) | À faire | | |
| R24 | Catégories tarifaires (§24) | À faire | | |
| R25 | Saisie des ventes et historique des relevés (§25) | À faire | | |
| R26 | Indicateurs de billetterie (§26) | À faire | | |
| R27 | Frais de billetterie et encaissements (§27) | À faire | | |
| R28 | Break et partage des résultats (§28) | À faire | | |
| R29 | Plateformes de billetterie et import Excel / CSV (§29) | À faire | | |
| R30 | Messagerie : objectif Apple Mail (§30) | À faire | | |
| R31 | Messagerie multicomptes (§31) | À faire | | |
| R32 | Répondre avec une autre adresse (§32) | À faire | | |
| R33 | Organisation : dossiers, libellés, actions groupées (§33) | À faire | | |
| R34 | Affichage trois colonnes / smartphone (§34) | À faire | | |
| R35 | Ordre chronologique et préférences (§35) | À faire | | |
| R36 | Rédaction non bloquante (§36) | À faire | | |
| R37 | Recherche et historique (§37) | À faire | | |
| R38 | Rattachements multiples ; règle Kolybree / Montmartre (§38) | À faire | | |
| R39 | Synchronisation messagerie (§39) | À faire | | |
| R40 | Typologie des salles et festivals (§40) | Partiellement réalisé | migration `2026-12-03_v2_01_lieux.sql` ; `configOfShow` ; fiches lieu et date ; filtre Structures ; import / transfert Excel ; export des dates ; essais `lieux-configuration-v2.spec.js`, `static/import-regles.mjs` | reste : sélections de campagnes Brevo (avec R44) |
| R41 | Brevo : principe (§41) | À faire | | |
| R42 | Module Campagnes (§42) | À faire | | |
| R43 | Éditeur de newsletters (§43) | À faire | | |
| R44 | Destinataires des campagnes (§44) | À faire | | |
| R45 | Contacts et désabonnements (§45) | À faire | | |
| R46 | Expéditeurs Brevo (§46) | À faire | | |
| R47 | Statistiques et pixel de suivi (§47) | À faire | | |
| R48 | Tour Management : références Master Tour / Corbac (§48) | À faire | | |
| R49 | Organisation des tournées (§49) | À faire | | |
| R50 | Gestion des équipes (§50) | À faire | | |
| R51 | Planning dynamique (§51) | À faire | | |
| R52 | Feuilles de route (§52) | À faire | | |
| R53 | Hébergements (§53) | À faire | | |
| R54 | Repas et per diem (§54) | À faire | | |
| R55 | Transports de tournée (§55) | À faire | | |
| R56 | Cartographie (§56) | À faire | | |
| R57 | Gestion du matériel (§57) | À faire | | |
| R58 | Carnet ATA (§58) | À faire | | |
| R59 | Guest list (§59) | À faire | | |
| R60 | Visibilité et personnalisation (§60) | À faire | | |
| R61 | Publication et partage des feuilles de route (§61) | À faire | | |
| R62 | Communication de tournée (annonces) (§62) | À faire | | |
| R63 | Consultation mobile et hors connexion (§63) | À faire | | |
| R64 | Espace individuel : comptes (§64) | À faire | | |
| R65 | Droits par type de poste (§65) | À faire | | |
| R66 | Disponibilités (§66) | À faire | | |
| R67 | Dossier administratif (§67) | À faire | | |
| R68 | Prestataires (§68) | À faire | | |
| R69 | Notes de frais : objectif (§69) | À faire | | |
| R70 | Saisie des dépenses (§70) | À faire | | |
| R71 | Frais de déplacement (§71) | À faire | | |
| R72 | Constitution et validation d'une note (§72) | À faire | | |
| R73 | Avances de frais (§73) | À faire | | |
| R74 | PDF de note de frais, justificatifs dans l'ordre (§74) | À faire | | |
| R75 | Intégration financière des notes de frais (§75) | À faire | | |
| R76 | Paie / Movinmotion : objectif (§76) | À faire | | |
| R77 | Étude de faisabilité Movinmotion (§77) | À faire | | |
| R78 | Fonctionnement cible (§78) | À faire | | |
| R79 | Types de rémunération (§79) | À faire | | |
| R80 | Frais d'émission des bulletins : 20,30 € par salarié et par date (§80) | À faire | | |
| R81 | Solution alternative Movinmotion (§81) | À faire | | |
| R82 | Notifications : nouvelles catégories (§82) | À faire | | |
| R83 | Notifications : canaux et fréquences (§83) | À faire | | |
| R84 | Drive : préservation de l'existant (§84) | À faire | | |
| R85 | Drive : proposition de classement (§85) | À faire | | validation d'Anthony avant toute application |
| R86 | Cohérence financière générale (§86) | En cours | | |
| R87 | Validation humaine des opérations sensibles (§87) | En cours | | |
| R88 | Vérifications et relecture (§88) | À faire | | |
| R89 | Version de démonstration (§89) | À faire | | |
| R90 | Guide d'utilisation complet (PDF + Word) (§90) | À faire | | |
| R91 | Livret des règles métier (PDF + Word) + rapport d'incohérences (§91) | À faire | | |
| R92 | Registre Excel des règles métier (§92) | À faire | | |
| R93 | Qualité des documents (§93) | À faire | | |
| R94 | Compte rendu unique (§94) | À faire | | |
| R95 | Préparation de la mise en production (§95) | À faire | | |
| R96 | Autorisation finale : aucune mise en production sans feu vert (§96) | En cours | | |
| X | Chantiers exclus (partie 17) : éditeur de documents, signature électronique, subventions, refonte graphique, SaaS complet, applications natives, messagerie de groupe | Reporté conformément aux instructions | | |

# Chantier v2 — suivi exhaustif des demandes

Cahier des charges : `chantier-v2/CAHIER_DES_CHARGES_v2.txt` (reçu le 03/12/2026, 15 h 50). Branche : `dev/v2-evolutions-globales`, créée depuis `main` 8317e2c (v1.82.1).
**Production intouchable pendant le chantier** (§2 du cahier) : ni `main`, ni migration, ni fonction, ni script Google, ni donnée réelle, ni envoi réel. Une seule demande de fusion finale, après feu vert d'Anthony.

Reprise après une coupure de session : lire `chantier-v2/REPRISE.md`, puis ce fichier (colonne Statut), puis `chantier-v2/JOURNAL.md` (dernières entrées).

Statuts : `À faire` · `En cours` · `Réalisé et vérifié` · `Réalisé mais non vérifié en conditions réelles` · `Partiellement réalisé` · `Bloqué par une dépendance externe` · `En attente d'une décision métier` · `Reporté conformément aux instructions`.

| Réf. | Demande (cahier §) | Statut | Preuve / fichiers | Limite |
|---|---|---|---|---|
| R01 | Autonomie, compte rendu unique (§1) | Réalisé et vérifié | compte rendu unique (Projet claude.ai `chantier-v2/compte-rendu-final.md`) | — |
| R02 | Isolation absolue de la production (§2) | Réalisé et vérifié | aucune écriture en production : lectures SQL seulement (agrégats TVA, rattachements) ; aucune migration, fonction, script, mail, Drive, Pennylane, Brevo | — |
| R03 | Organisation : branche principale, suivi, liste exhaustive (§3) | Réalisé et vérifié | branche unique, ce suivi, journal | — |
| R04 | Efficacité : tests ciblés puis globaux (§4) | Réalisé et vérifié | tests ciblés puis suite complète : 583 / 583 sur 13bbfa2 ; CI GitHub au vert | — |
| R05 | Préservation de l'existant (§5) | Réalisé et vérifié | suite complète d’origine au vert ; règles existantes non modifiées hors demandes | — |
| R06 | Principes transversaux (§6) | Partiellement réalisé | principes appliqués aux modules livrés ; modules du lot C non développés | — |
| R07 | Anciennes demandes : état, fin des développements validés, régressions (§7) | Partiellement réalisé | `R07_anciennes_demandes.md` ; régressions : suite complète | inventaire « 23 demandes » introuvable : reconstitué |
| R07a | Capitalisation des noms et prénoms | Réalisé mais non vérifié en conditions réelles | `R07_anciennes_demandes.md` | |
| R07b | Affichage sur iPhone | Partiellement réalisé | `R07_anciennes_demandes.md` | |
| R07c | Budgets types | Réalisé et vérifié | `R07_anciennes_demandes.md` | |
| R07d | Musiciens / multi-instrumentistes | Réalisé et vérifié | `R07_anciennes_demandes.md` | |
| R07e | Frais d'émission des bulletins de paie | Réalisé et vérifié | voir R80 | |
| R07f | Import des mails | Réalisé mais non vérifié en conditions réelles | `R07_anciennes_demandes.md` | |
| R07g | Caractères mal affichés dans les mails | Réalisé mais non vérifié en conditions réelles | `R07_anciennes_demandes.md` | |
| R07h | Textes tronqués | Partiellement réalisé | `R07_anciennes_demandes.md` | |
| R07i | Ordre chronologique des échanges | Partiellement réalisé | `R07_anciennes_demandes.md` | voir R35 |
| R07j | Rattachements des mails | Partiellement réalisé | voir R38 | |
| R07k | Informations présentes sur les factures | Réalisé et vérifié | `R07_anciennes_demandes.md` | |
| R07l | Correction et déverrouillage des factures | Réalisé et vérifié | `R07_anciennes_demandes.md` | |
| R08 | Suivi › « Lieu du concert » : recherche élargie automatique (§8) | Réalisé mais non vérifié en conditions réelles | `js/ui/autocomplete.js` (source `lieuxSuivi`), `js/views/suivi.js` ; essais `tests/e2e/lieu-suivi-v2.spec.js` (4), `lieu-suivi-v177`, `lieux-v1602` | Safari / iPhone réels non essayés ; géocodage simulé |
| R09 | Liens dans les éditeurs de mails et de modèles (§9) | Réalisé mais non vérifié en conditions réelles | `js/ui/richtext.js` (barre `.rt-linkpop`) ; essais `tests/e2e/liens-editeurs-v2.spec.js` (modèle + mail en cours), `liens-verif-v178`, `liens-glisser-v1665` | Safari réel non essayé (presse-papiers) |
| R10 | Cohérence factures / TVA / autoliquidation (§10) | Réalisé mais non vérifié en conditions réelles | `js/tva-regles.js`, `js/tva.js`, `js/calc.js` (vatInfo, factureTtc) ; migration `2026-12-03_v2_02_tva.sql` ; `pennylane/index.ts` (relevé du TTC, TVA des nouvelles factures) ; essais `static/tva-regles.mjs` (24), `e2e/tva-autoliquidation-v2.spec.js` (2), `tests/outils/tva-pg.sh` (18) ; analyse `R10_TVA_analyse.md` | corrections historiques en attente d'accord (A1–A4) ; relevé Pennylane non essayé en réel |
| R11 | Véhicules dans les Réglages (§11) | Réalisé mais non vérifié en conditions réelles | réglage `vehicles` (nom, type, carburant, conso, catégorie de péage, places, coût kilométrique) ; véhicules par défaut d'un projet (`projects.default_vehicle_ids`) ; `js/trajets.js`, `js/trajets-regles.js` ; essais `e2e/trajets-v2.spec.js`, `static/trajets-regles.mjs` | migration v2_04 non appliquée |
| R12 | Prix du carburant (§12) | Partiellement réalisé | prix de référence par carburant (daté, auteur, historique) ; prix modifiable par trajet ; prix et conso copiés sur le trajet (référence historique) | actualisation automatique non faite : source publique gratuite à valider (A8) |
| R13 | Calcul des trajets (§13) | Réalisé mais non vérifié en conditions réelles | départ lieu habituel / concert précédent / adresse, étapes = dates, retour, plusieurs véhicules, km calculé (OSRM) ou saisi, formule du cahier, péages saisis, autres frais (stationnement, location, train, avion, taxi, transports locaux, autre) HT/TVA/TTC ; table `trajets` (migration `2026-12-03_v2_04_trajets.sql`, essais `tests/outils/trajets-pg.sh`) | péages automatiques impossibles sans source gratuite fiable (saisie) ; OSRM réel non appelé dans les essais ; nouvelle table : autorisation nécessaire |
| R14 | Affectation des frais de transport aux budgets (§14) | Partiellement réalisé | parts égales par défaut ou saisies ; ligne VHR « Trajet : … » par date en production (prévu = part, réel sur la même ligne, jamais supprimée si réel saisi) | interconnexion Tour Management et notes de frais : avec R48–R75 ; carburant estimé TTC (D8, A7) |
| R15 | Sécurité de l'application actuelle (§15) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R16 | Double authentification, profils et droits (§16) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R17 | Historique et corbeille (§17) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R18 | Sauvegardes indépendantes et déclenchement manuel (§18) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R19 | Préparation SaaS des nouveaux modules (§19) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R20 | Agenda Google : statuts Option et Confirmé seulement (§20) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R21 | Agenda Google : fonctionnement (§21) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R22 | Agenda Google : synchronisation (§22) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R23 | Ticketing source de référence (§23) | Réalisé mais non vérifié en conditions réelles | relevés dans Ticketing, repris dans le budget réel des dates produites (billets par tarif, invitations) et dans `tickets_sold` ; `js/ticketing-regles.js`, `js/billetterie.js`, `js/views/ticketing.js` ; migration `2026-12-03_v2_05_billetterie.sql` (essais `tests/outils/billetterie-pg.sh`, 8) ; `static/ticketing-regles.mjs` (17), `e2e/billetterie-v2.spec.js` (2) | accès depuis les autres modules : Production garde ses champs (lecture du même budget) ; nouvelle table : autorisation |
| R24 | Catégories tarifaires (§24) | Partiellement réalisé | tarifs = ceux du budget de production (prix TTC, quotas) ; TVA de la billetterie de la date ; frais par date | catégories pour les dates en cession (non produites) : relevés globaux seulement |
| R25 | Saisie des ventes et historique des relevés (§25) | Réalisé mais non vérifié en conditions réelles | cumul par relevé, évolution, rythme, courbe, dernière actualisation, corrections tracées par le serveur, annulation avec motif, saisie globale avec recette ESTIMÉE au prix moyen ; `js/ticketing-regles.js`, `js/billetterie.js`, `js/views/ticketing.js` ; migration `2026-12-03_v2_05_billetterie.sql` (essais `tests/outils/billetterie-pg.sh`, 8) ; `static/ticketing-regles.mjs` (17), `e2e/billetterie-v2.spec.js` (2) | comparaison entre dates : tableau Ticketing (vendus, remplissage) seulement |
| R26 | Indicateurs de billetterie (§26) | Partiellement réalisé | vendus, invitations, places restantes, remplissage commercial / occupation, recette brute et nette, frais, reste pour le break, encaissé / reste à recevoir | résultat prévisionnel / actualisé / réel : affichés dans le budget de production existant (non dupliqués) |
| R27 | Frais de billetterie et encaissements (§27) | Réalisé mais non vérifié en conditions réelles | frais fixe / % / forfait, public ou organisateur, remboursements, encaissements réels distincts des ventes | frais non encore intégrés au budget réel (affichés en Ticketing) — à décider (A12) |
| R28 | Break et partage des résultats (§28) | Partiellement réalisé | billets restant au panier moyen prévisionnel des ventes restantes ; règles existantes (break.js, coproduction, CNM, annulation) inchangées | calcul en recette du break non branché aux breaks calculés existants |
| R29 | Plateformes de billetterie et import Excel / CSV (§29) | Partiellement réalisé | étude `R29_plateformes_billetterie.md` ; import CSV / Excel avec aperçu, correspondance des colonnes, doublons | aucune connexion directe : Shotgun à vérifier par Anthony (message préparé), autres sans API organisateur |
| R30 | Messagerie : objectif Apple Mail (§30) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R31 | Messagerie multicomptes (§31) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R32 | Répondre avec une autre adresse (§32) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R33 | Organisation : dossiers, libellés, actions groupées (§33) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R34 | Affichage trois colonnes / smartphone (§34) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R35 | Ordre chronologique et préférences (§35) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R36 | Rédaction non bloquante (§36) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R37 | Recherche et historique (§37) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R38 | Rattachements multiples ; règle Kolybree / Montmartre (§38) | Partiellement réalisé | règle générale corrigée : migration `2026-12-03_v2_03_rattachement_mails.sql` (adresse = suggestion, jamais rattachement) ; « Valider la suggestion » (`js/mailbox.js`, `js/views/mails.js`) ; essais `tests/outils/rattachement-pg.sh` (5), `e2e/messagerie-v163.spec.js` (§38) | reste : rattachements MULTIPLES (nouvelle table, lot C avec R30–39) ; 92 anciens rattachements par adresse inchangés, 4 douteux à présenter (A5) |
| R39 | Synchronisation messagerie (§39) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R40 | Typologie des salles et festivals (§40) | Partiellement réalisé | migration `2026-12-03_v2_01_lieux.sql` ; `configOfShow` ; fiches lieu et date ; filtre Structures ; import / transfert Excel ; export des dates ; essais `lieux-configuration-v2.spec.js`, `static/import-regles.mjs` | reste : sélections de campagnes Brevo (avec R44) |
| R41 | Brevo : principe (§41) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R42 | Module Campagnes (§42) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R43 | Éditeur de newsletters (§43) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R44 | Destinataires des campagnes (§44) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R45 | Contacts et désabonnements (§45) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R46 | Expéditeurs Brevo (§46) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R47 | Statistiques et pixel de suivi (§47) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R48 | Tour Management : références Master Tour / Corbac (§48) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R49 | Organisation des tournées (§49) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R50 | Gestion des équipes (§50) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R51 | Planning dynamique (§51) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R52 | Feuilles de route (§52) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R53 | Hébergements (§53) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R54 | Repas et per diem (§54) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R55 | Transports de tournée (§55) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R56 | Cartographie (§56) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R57 | Gestion du matériel (§57) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R58 | Carnet ATA (§58) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R59 | Guest list (§59) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R60 | Visibilité et personnalisation (§60) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R61 | Publication et partage des feuilles de route (§61) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R62 | Communication de tournée (annonces) (§62) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R63 | Consultation mobile et hors connexion (§63) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R64 | Espace individuel : comptes (§64) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R65 | Droits par type de poste (§65) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R66 | Disponibilités (§66) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R67 | Dossier administratif (§67) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R68 | Prestataires (§68) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R69 | Notes de frais : objectif (§69) | Réalisé mais non vérifié en conditions réelles | saisie depuis l'onglet Frais (téléphone compris), valideurs configurables (Réglages) ; `js/ndf-regles.js`, `js/ndf.js` (onglet Frais) ; migration `2026-12-03_v2_07_notes_frais.sql` (`tests/outils/ndf-pg.sh`, 10 essais) ; `static/ndf-regles.mjs` (19), `e2e/notes-frais-v2.spec.js` (2) | saisie depuis l'espace individuel : avec R64 |
| R70 | Saisie des dépenses (§70) | Réalisé mais non vérifié en conditions réelles | date, personne, nature, fournisseur, description, HT / taux / TVA / TTC sur deux taux, TVA récupérable, remboursable, devise et conversion, justificatif, dates / projet / trajet, commentaire ; TVA jamais inventée | lecture automatique des justificatifs : non faite (aucune solution gratuite et confidentielle retenue, A16) |
| R71 | Frais de déplacement (§71) | Réalisé mais non vérifié en conditions réelles | essence et péages proposés d'abord ; indemnités au barème des Réglages (aucun barème inventé) ; même trajet jamais remboursé deux fois | — |
| R72 | Constitution et validation d'une note (§72) | Réalisé mais non vérifié en conditions réelles | regroupement par période ; brouillon → soumise → à corriger / validée / refusée → partiellement remboursée → remboursée ; lignes acceptées ou refusées avec motif ; historique, valideur, dates, compte et référence tenus par le serveur | — |
| R73 | Avances de frais (§73) | Réalisé mais non vérifié en conditions réelles | avances (valideurs), retenu, avances, remboursé, à rembourser ou à restituer | — |
| R74 | PDF de note de frais, justificatifs dans l'ordre (§74) | Partiellement réalisé | document imprimable en PDF : identification, période, tableau numéroté HT / TVA / TTC, totaux, avances, validation, puis une page par justificatif titrée « Ligne n » dans l'ordre des lignes ; export Excel | justificatifs PDF non intégrés dans le document (bibliothèque gratuite pdf-lib à autoriser, A15) ; photos intégrées |
| R75 | Intégration financière des notes de frais (§75) | Réalisé mais non vérifié en conditions réelles | dépenses validées reportées une seule fois dans le budget des dates (catégorie correspondante ; trajet : réel de la ligne du trajet recalculé) ; engagée / validée / remboursée distinctes | — |
| R76 | Paie / Movinmotion : objectif (§76) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R77 | Étude de faisabilité Movinmotion (§77) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R78 | Fonctionnement cible (§78) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R79 | Types de rémunération (§79) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R80 | Frais d'émission des bulletins : 20,30 € par salarié et par date (§80) | Réalisé et vérifié | existant avant le chantier (v1.57 / v1.67) : ligne « Commission bulletins de paie » par date = bulletins proposés d'après les lignes de salaire au cachet × réglage `movinmotion_payslip_cost` (20,30 € par défaut, coût figé sur la ligne), 0 pour une ligne sur facture, aucune répartition entre dates ; essais `budgets-cachet-facture-v167.spec.js`, `spectacles-v157.spec.js` | nature HT/TTC : HT comme toutes les lignes de budget (règle établie) ; distinction brut / coût employeur prévisionnel et définitif : avec R76–79 |
| R81 | Solution alternative Movinmotion (§81) | À faire | | voir `LOT_C_etat_et_plan.md` |
| R82 | Notifications : nouvelles catégories (§82) | Partiellement réalisé | catégories « alertes » et « autres » avec choix du canal ; les nouveaux modules du lot C ajouteront leurs catégories | modules non développés (tournées, notes de frais…) |
| R83 | Notifications : canaux et fréquences (§83) | Réalisé mais non vérifié en conditions réelles | `js/notif-canaux.js`, `js/notif-prefs.js`, `apps-script/Code.gs` (recapJob horaire, comptes configurés), migration `2026-12-03_v2_06_notifications_canaux.sql` (6 essais) ; `static/notif-canaux.mjs` (80), `e2e/notifications-canaux-v2.spec.js` | script Google non redéployé ; déclencheur horaire à créer |
| R84 | Drive : préservation de l'existant (§84) | Réalisé et vérifié | aucun fichier ni dossier Drive touché ; fonctionnement actuel relevé dans `R84_R85_drive_proposition.md` | — |
| R85 | Drive : proposition de classement (§85) | En attente d'une décision métier | `R84_R85_drive_proposition.md` | A10, A11 |
| R86 | Cohérence financière générale (§86) | Partiellement réalisé | TVA / autoliquidation (R10), billetterie (vendu ≠ encaissé), trajets (prévu / réel sans double compte) | |
| R87 | Validation humaine des opérations sensibles (§87) | Réalisé et vérifié | aucune correction historique appliquée ; propositions A1–A14 soumises | |
| R88 | Vérifications et relecture (§88) | Réalisé et vérifié | relecture indépendante (agent distinct) sur 13bbfa2 : 1 bloquant (B1, taux réel) corrigé en v1.86.1 ; suite complète 583/583 ; CI au vert ; essais SQL locaux | relecture du correctif : voir compte rendu |
| R89 | Version de démonstration (§89) | Partiellement réalisé | `tools/build_demo.mjs` : application + base simulée + données fictives (bandeau « démonstration ») ; archive `Matrice_demo.zip` ; vérifiée dans Chromium | hébergement à décider (A14) ; Safari Mac et iPhone non vérifiés |
| R90 | Guide d'utilisation complet (PDF + Word) (§90) | Partiellement réalisé | `Matrice_guide_utilisation.docx` / `.pdf` (modules et nouveautés v2) | guide synthétique, sans captures d'écran ; modules du lot C absents (non développés) |
| R91 | Livret des règles métier (PDF + Word) + rapport d'incohérences (§91) | Réalisé mais non vérifié en conditions réelles | `Matrice_livret_regles_metier.docx` / `.pdf` (89 règles, 38 incohérences) | relecture d'Anthony nécessaire |
| R92 | Registre Excel des règles métier (§92) | Réalisé et vérifié | `Matrice_registre_regles_metier.xlsx` (Règles, Incohérences, Synthèse ; formules recalculées, 0 erreur) | — |
| R93 | Qualité des documents (§93) | Partiellement réalisé | polices, en-têtes, pied de page numéroté, tableaux | sommaire automatique retiré (non rendu en PDF) |
| R94 | Compte rendu unique (§94) | À faire | | |
| R95 | Préparation de la mise en production (§95) | Réalisé mais non vérifié en conditions réelles | `PLAN_MISE_EN_PRODUCTION.md` (ordre, contrôles, retour arrière) | rien n’est appliqué avant feu vert |
| R96 | Autorisation finale : aucune mise en production sans feu vert (§96) | Reporté conformément aux instructions | aucune mise en production sans feu vert explicite | |
| X | Chantiers exclus (partie 17) : éditeur de documents, signature électronique, subventions, refonte graphique, SaaS complet, applications natives, messagerie de groupe | Reporté conformément aux instructions | | |

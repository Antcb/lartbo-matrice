# Chantier v2 — plan de mise en production et de retour arrière (cahier §95)

**Rien de ce plan n'est fait.** Il s'applique seulement après le feu vert explicite d'Anthony sur la version finale (§96), avec
l'autorisation de création des **nouvelles tables** listées ci-dessous (CLAUDE.md §3). Aucune migration ne modifie ni ne supprime
de donnée existante. Toutes ont été appliquées deux fois de suite sur une base PostgreSQL locale isolée (essais `tests/outils/*-pg.sh`).

## Nouvelles tables à autoriser
| Migration | Tables |
|---|---|
| v2_04 trajets | `trajets` |
| v2_05 billetterie | `ticket_releves` |
| v2_07 notes de frais | `ndf_notes`, `ndf_depenses`, `ndf_avances` |
| v2_08 tournées | `tournees`, `tournee_membres`, `tournee_regimes`, `tournee_evenements`, `tournee_hebergements`, `tournee_repas`, `tournee_transports`, `materiel`, `ata_carnets`, `guest_demandes`, `tournee_publications`, `tournee_liens`, `tournee_annonces` |
| v2_09 espaces | `espace_comptes`, `espace_dispos`, `dispo_demandes`, `dispo_reponses`, `espace_modifs`, `prestataire_factures` (+ espace de stockage `espace`) |
| v2_10 sécurité | `organisations`, `profils`, `utilisateur_profils`, `journal_modifs`, `corbeille` |
| v2_11 agendas | `agenda_liens`, `agenda_file` |
| v2_12 messagerie | `mail_comptes`, `mail_rattachements`, `mail_brouillons` |
| v2_13 campagnes | `campagnes_selections`, `campagnes_lettres` |
| v2_20 régisseur (05/12/2026) | `tournee_couts` (montants de la logistique de tournée, réservés à l'accès financier) |

v2_01, v2_02, v2_03, v2_06, v2_14, v2_15, v2_16, v2_17, v2_18, v2_19 : colonnes ajoutées (vides) et fonctions redéfinies seulement. v2_16 attribue en plus le profil « Administrateur » aux comptes de l'équipe existants (accès inchangé ; tout nouveau compte sans profil n'a aucun droit).

## Ordre
1. Vérifier la sauvegarde de la nuit (dépôt `lartbo-matrice-backup`) : récente et complète (CONVENTIONS §7.6).
2. Demande de fusion vers `main` (Rebase and merge) avec le commit relu ; contrôle `tests` et CodeQL au vert.
3. Migrations, dans l'ordre, par le mécanisme de migrations Supabase, **d'abord sur le projet de test** :
   `v2_01_lieux` → `v2_02_tva` (gardes v1.71 / v1.74) → `v2_03_rattachement_mails` (garde v1.61) → `v2_04_trajets` →
   `v2_05_billetterie` → `v2_06_notifications_canaux` → `v2_07_notes_frais` → `v2_08_tournees` → `v2_09_espaces` →
   `v2_10_securite` → `v2_11_agenda_ecriture` → `v2_12_messagerie_multicomptes` → `v2_13_campagnes` → `v2_14_paie` →
   `v2_15_notifications_modules` → `v2_16_droits_decisions` → `v2_17_messagerie_imap` → `v2_18_correctifs_relecture` (2026-12-04) → `v2_19_risques_calcul` → `v2_20_regisseur_logistique` (2026-12-05). Après chacune : requête de contrôle (tables / colonnes présentes, fonctions à jour, aucune
   ligne existante modifiée).
   - **v2_10 (sécurité)** : sans réglage `securite_2fa`, `is_team()` reste identique.
   - **v2_16 (droits)** : appliquer **dans la même opération** que v2_10 ; les deux comptes reçoivent le profil Administrateur.
     Contrôle immédiat : les deux comptes voient toujours toutes les données ; un compte ajouté sans profil ne voit rien.
   - **v2_19 (risques de calcul)** : redéfinit `payment_amount_for`, `project_mode_to_shows`, `result_lock_payments` (production
     actuelle relue le 05/12 en lecture seule). Contrôle : aucun montant de ligne existante modifié (comparer `payment_amount_now` de
     toutes les lignes AVANT / APRÈS dans un fichier local ; seules les lignes à cachet vide passent de 0 à « à renseigner »).
   - **v2_20 (régisseur)** : tables de tournée vides en production (vérifié le 05/12 : elles n'existent pas encore) ; la copie des
     montants ne touche donc aucune donnée réelle.
4. Fonctions serveur (contenu complet du fichier, puis vérifier que la version en ligne = dépôt) :
   - redéployer : `pennylane` (refus d'un montant inconnu), `backup-export` (nouvelles tables, dont `tournee_couts`) ;
   - nouvelles : `agenda-ecrire`, `brevo-campagnes`, `espace-inviter`, `mail-imap` (version du 05/12 : pièces jointes, brouillons, transferts), `sauvegarde-lancer` ;
   - envois programmés (v2_17) : adresse de `mail-imap` dans `private.sync_urls` (clé « mail-imap »), secret serveur `mail_envoi_hook` (saisi par Anthony) ; la tâche planifiée « mail-envois » ne fait rien sans eux.
5. Secrets du coffre (saisis par Anthony, jamais par Claude) : jeton GitHub de lancement de sauvegarde (`sauvegarde-lancer`) ; secret `mail_envoi_hook` (envois programmés) ;
   mots de passe des boîtes mail ajoutés depuis Réglages › Messagerie (enregistrés côté serveur).
6. Fusion = publication GitHub Pages ; vérifier `APP_VERSION` en ligne et `main^{tree}` = arbre du commit relu.
7. Scripts Google :
   - anthony@ (`Prospection.gs`, **v2.0.0** : réponse croisée et lecture d'un fichier Drive pour une pièce jointe, sans écriture) :
     « Copier le code à jour », coller, nouvelle version ; « Tester le script » doit renvoyer v2.0.0 ;
   - production@ (`Code.gs`) : « Copier le code à jour », coller, nouvelle version de déploiement ; créer le déclencheur horaire
     `recapJob` (catégories de notifications v2, dont « date confirmée à finaliser ») ;
   - **nouveau projet séparé** « Agenda — écriture » (`apps-script/agenda-ecriture/`), autorisation `calendar.events` ; à créer
     seulement après accord, l'écriture dans les agendas réels restant désactivée tant que le réglage n'est pas activé.
   Tant que ce n'est pas fait : « non vérifié en production ».
8. Supabase Auth : ajouter `espace.html` aux adresses de redirection autorisées (connexion par code des espaces individuels).
9. Première synchronisation Pennylane (lecture seule) : `invoiced_ttc` rempli ; l'exemple F-AB-2025-11-31 affiche 570 € TTC.
10. Activation progressive, chacune sur accord séparé : double authentification (comptes puis obligation), profils, invitations
    d'espaces, écriture d'agenda, comptes mail IMAP, listes Brevo depuis une sélection (A27).
11. Seulement après accord séparé : corrections de données historiques (rattachements de mails : `supabase/operations/2026-12-05_rattachements_correction.sql`, liste validée conversation par conversation, état AVANT gardé dans le document privé, retour : `…_retour.sql`) ; (A1 : autoliquidation « L'ArtBo → Ricardo », une par une
    ou en lot validé, jamais sur le nom ou le 0 % seul) ; règles de TVA du cahier (A2).

## Retour arrière
- Application : nouvelle demande de fusion qui rétablit l'arbre précédent (jamais de push forcé).
- Base : chaque migration indique son retour arrière en fin de fichier (fonctions d'avant recréées depuis leurs migrations ;
  colonnes ajoutées laissées vides ; règles RESTRICTIVES de v2_10 supprimables sans perte ; suppression de tables seulement
  après export et validation, CONVENTIONS §7.8). v2_19 : fonctions d'avant recréées depuis v2_18 / production (texte en fin de fichier) ;
  v2_20 : recopier `tournee_couts` dans les colonnes d'origine après retrait des déclencheurs, règles v2_18 rejouées (texte en fin de fichier).
- Script Prospection : redéployer v1.63.1 (fichier conservé dans l'historique Git).
- Scripts Google : redéployer la version précédente ; supprimer le déclencheur `recapJob` ; désactiver le projet d'écriture d'agenda.
- Fonctions serveur : redéployer la version précédente depuis le dépôt (`main` d'avant la fusion) ; les nouvelles fonctions
  peuvent être supprimées sans effet sur l'existant.

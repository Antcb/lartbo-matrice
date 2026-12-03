# Chantier v2 — plan de mise en production et de retour arrière (cahier §95)

**Rien de ce plan n'est fait.** Il s'applique seulement après le feu vert explicite d'Anthony sur la version finale (§96), avec les
autorisations de création de tables (CLAUDE.md §3) : `trajets` (v2_04) et `ticket_releves` (v2_05).

## Ordre
1. Vérifier la sauvegarde de la nuit (dépôt `lartbo-matrice-backup`) : récente et complète (CONVENTIONS §7.6).
2. Demande de fusion vers `main` (Rebase and merge) avec le commit relu ; contrôle `tests` et CodeQL au vert.
3. Migrations, dans l'ordre, par le mécanisme de migrations Supabase (aucune ne modifie de donnée existante) :
   `2026-12-03_v2_01_lieux.sql` → `v2_02_tva.sql` (gardes : versions v1.71 / v1.74 attendues) → `v2_03_rattachement_mails.sql`
   (garde v1.61) → `v2_04_trajets.sql` (**nouvelle table**) → `v2_05_billetterie.sql` (**nouvelle table**) → `v2_06_notifications_canaux.sql`.
   Après chacune : requête de contrôle (colonnes présentes, fonctions à jour, aucune ligne modifiée).
4. Fonctions serveur : redéployer `pennylane` (relevé du TTC facturé, TVA des nouvelles factures) et `backup-export` (tables
   `trajets`, `ticket_releves`) ; vérifier que la version en ligne est identique au dépôt.
5. Fusion = publication GitHub Pages ; vérifier `APP_VERSION` en ligne et `main^{tree}` = arbre du commit relu.
6. Script Google production@ : « Copier le code à jour », coller, nouvelle version de déploiement ; puis créer le déclencheur
   horaire `recapJob` (fréquences des récapitulatifs). Tant que ce n'est pas fait : « non vérifié en production ».
7. Première synchronisation Pennylane : contrôler que `invoiced_ttc` est rempli pour les factures émises et que l'exemple
   F-AB-2025-11-31 affiche 570 € TTC (lecture seule).
8. Seulement après accord séparé : corrections de données historiques (A1 : régime « autoliquidation » des 19 commissions,
   via « Déverrouiller pour corriger », une par une ou en lot validé) ; règles de TVA du cahier (A2).

## Retour arrière
- Application : nouvelle demande de fusion qui rétablit l'arbre précédent (jamais de push forcé).
- Base : chaque migration indique son retour arrière en fin de fichier (fonctions d'avant recréées depuis leurs migrations ;
  colonnes ajoutées laissées vides ; suppression de tables seulement après export et validation, CONVENTIONS §7.8).
- Script Google : redéployer la version précédente (gestion des déploiements Apps Script) et supprimer le déclencheur `recapJob`.
- Fonctions serveur : redéployer la version précédente depuis le dépôt (`main` d'avant la fusion).

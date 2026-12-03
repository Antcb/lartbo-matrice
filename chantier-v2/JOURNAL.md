# Chantier v2 — journal (décisions, étapes, points à arbitrer)

## Décisions techniques prises en autonomie
- **D1 (03/12)** — Inventaire des « 23 anciennes demandes » : aucun document du dépôt, du Projet claude.ai ni des conversations accessibles ne le contient. Il est reconstitué à partir des sujets cités au §7 du cahier (R07a à R07l) et de l'état du code ; à compléter si Anthony fournit la liste.
- **D3 (03/12)** — Lien date ↔ salle pour reprendre la configuration par défaut : il n'existe pas de clé entre une date et une salle ; la salle retenue est celle de la structure de la date dont le nom est celui du lieu de la date (comparaison sans accents ni majuscules). Calcul seulement, aucune écriture.
- **D4 (03/12)** — Export des dates : la configuration est une option à cocher (désactivée par défaut) pour ne pas changer les exports déjà envoyés aux artistes.
- **D2 (03/12)** — Base de développement : PostgreSQL 16 local et jetable pour les migrations ; base simulée du dépôt (`tests/fixtures/mock-supabase.js`) pour l'application et la démonstration. Pas de projet Supabase de test (règle d'Anthony du 01/12/2026).

## Étapes
- 03/12 — **R08 et R40** : v1.83.0. « Lieu du concert » : un seul champ, groupes « Salles et festivals de … », « Autres lieux connus », « Villes et adresses », « Nom libre » (titres non sélectionnables, sautés au clavier), doublons même nom + même ville retirés. Les cas d'essai v1.79 qui imposaient le clic préalable sont retirés (remplacés par le §8). Typologie : colonnes `configuration` (salles et dates) et `postal_code` (salles), vides par défaut.
- 03/12 — Branche créée depuis `main` 8317e2c (v1.82.1) ; cahier des charges, suivi et reprise versionnés.

## Points à arbitrer (regroupés pour le compte rendu final)
_(aucun pour l'instant)_

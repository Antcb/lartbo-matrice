# Chantier v2 — reprendre le travail

## Où en est-on
- Branche : `dev/v2-evolutions-globales` (jamais `main`). Statut de chaque demande : `SUIVI.md`. Décisions et étapes : `JOURNAL.md` (le plus récent en bas).
- Le cahier des charges complet est dans `CAHIER_DES_CHARGES_v2.txt` : le relire en entier avant toute reprise après une coupure longue.

## Isolation de la production (§2 du cahier) — vérifiée le 03/12/2026
- **Publication du site** : seule `main` publie GitHub Pages (contrôles `build` / `deploy` / `report-build-status` présents uniquement sur les commits de `main`). Pousser la branche du chantier ne publie rien.
- **CI** (`.github/workflows/tests.yml`) : lancé à chaque push, **aucun secret**, base simulée (`tests/fixtures/mock-supabase.js`) : aucun accès possible à Supabase, Google, Brevo, Pennylane.
- **Base** : aucune migration appliquée à la production. Les migrations du chantier s'essaient sur PostgreSQL 16 **local et jetable** (`pg_ctlcluster 16 main start`, bases créées puis supprimées par les scripts `tests/outils/*-pg.sh`). Pas de projet Supabase de test (règle d'Anthony).
- **Fonctions serveur, scripts Google** : modifiés dans le dépôt seulement, jamais déployés.
- **Production en lecture seule** : uniquement pour comprendre une structure ou un volume, sans copier de données personnelles. Aucune écriture.
- **Version de démonstration** : application servie avec la base simulée (aucun service réel), données fictives. Hébergement décidé dans `JOURNAL.md`.

## Outils de travail
- Tests : `cd tests && npm ci` (si `node_modules` absent) puis `npm test` ; contrôles statiques seuls : `npm run test:static`.
- Navigateurs Playwright : `PLAYWRIGHT_BROWSERS_PATH=<scratchpad>/pwb` (liens vers `/opt/pw-browsers/chromium-1243`, nommés 1194 comme l'attend Playwright 1.56). Si le dossier a disparu : recréer `pwb/chromium-1194/chrome-linux/chrome` → `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`, idem `chromium_headless_shell-1194`, `ffmpeg-1011`, et un fichier vide `INSTALLATION_COMPLETE` dans chaque dossier.
- Version : `python3 tools/bump_version.py patch|minor "…"` (jamais à la main). Une version par lot significatif du chantier.
- Port 4173 : serveur des essais navigateur.

## Règles du référentiel toujours applicables
`CLAUDE.md`, `CONVENTIONS.md`, `DESIGN_SYSTEM.md`, `QA_CHECKLIST.md` : pas de fenêtre native, pas de style en ligne, jetons de couleur uniquement, une règle corrigée partout, règles écrites deux fois modifiées des deux côtés, aucune règle métier inventée (ambiguïté → `JOURNAL.md` « À arbitrer », on continue le reste).

## État au 03/12/2026, 18 h 45 (reprise après le bilan intermédiaire)
- Dernier commit relu : `17f7ba6` (v1.86.1), relecture « Bloquants : aucun ». Instructions d'Anthony du 03/12 18 h 43 :
  poursuivre TOUT le cahier (lot C compris), corriger les points restants, démonstration accessible sans serveur (Mac / iPhone),
  livrables actualisés à la toute fin, aucune mise en production. Réponses : A1/A2 règle générale « L'ArtBo → Ricardo :
  autoliquidation » (préparer, ne reclasser aucune facture sur le seul nom ou le seul 0 %) ; A3 ne pas déduire le destinataire du
  nom de fichier, consigner l'ambiguïté ; A5 présenter les 4 rattachements douteux ; A6 consigner ce qui manque ; A9 tables
  autorisées dans l'environnement isolé ; A14 démonstration hébergée gratuitement, sans serveur à administrer.
- Ordre de travail : corrections (−100 %, essai trajets instable, réel / prévu des trajets, total du suivi) → notes de frais →
  profils et sécurité → Tour Management (tournées, équipe, feuilles de route, hébergements, repas, transports, matériel, ATA,
  guest list, partage) → espaces individuels → agenda Google → messagerie multicomptes (OVH) → Brevo campagnes → Movinmotion →
  notifications des nouveaux modules → documentation finale → démonstration publiée → relecture → compte rendu.
- Avancement détaillé : `SUIVI.md` ; décisions : `JOURNAL.md`.

## État au 03/12/2026, suite (après le bilan intermédiaire)
- Faits et poussés : v1.87.0 notes de frais (R69–R75) · v1.88.0 Tour Management (R48–R63) · v1.89.0 espaces individuels (R64–R68) ·
  v1.90.0 sécurité (R15–R19) · v1.91.0 agendas en écriture (R20–R22). Migrations v2_07 à v2_11 : environnement isolé seulement.
- Restant, dans cet ordre : messagerie multicompte / OVH (R30–R39) → Brevo campagnes (R41–R47) → Movinmotion (R76–R79, R81) →
  notifications des nouveaux modules (R82) → points partiels (R12, R24, R26–R28, R07…) → total du SUIVI (96) → documentation finale
  (guide, livret + exhaustivité, registre) → démonstration publiée (A14) → suite complète → relecture indépendante → compte rendu final.
- Essais SQL : `tests/outils/{ndf,tournees,espaces,securite,agenda,restauration}-pg.sh` (PostgreSQL local : `pg_ctlcluster 16 main start`).

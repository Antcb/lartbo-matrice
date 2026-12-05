---
title: "MATRICE — rapport de sécurité de la version 1.100.1"
subtitle: "05/12/2026 — §9 des consignes de finalisation. Rien n'est en production ; production lue en lecture seule."
---

# 1. Ce qui a été vérifié

| Contrôle | Méthode | Résultat |
|---|---|---|
| Droits des profils appliqués par la base | essais SQL sur base locale jetable (`securite-pg.sh`, `droits-v216-pg.sh`, `regisseur-v220-pg.sh`, migrations appliquées deux fois) | au vert |
| Régisseur sans accès financier (exigence du 05/12) | `regisseur-v220-pg.sh` (S1 à S3, deux comptes fictifs) + essai navigateur « §9 » | logistique lisible et modifiable ; aucun montant lisible ni modifiable ; publication possible ; versions lues sans finances ; lien « vision générale » refusé |
| Messagerie IMAP | serveur Dovecot de TEST avec certificat de test, faux SMTP (`messagerie-imap-reel.sh`, 20 essais) ; règles serveur (`mail-imap.mjs`, 47 cas) | au vert |
| Pièces jointes | lecture du stockage avec le compte de la personne (pas avec la clé serveur), espaces « suivi » et « artiste » seulement ; 30 pièces et 25 Mo au plus ; nom de fichier encodé (aucune injection d'en-tête) | essais P et mail-imap.mjs |
| Brouillons sur le serveur mail | seuls les brouillons créés par MATRICE (en-tête dédié) sont retirés | essai P |
| Fichier Drive joint à un mail | script v2.0.0 : lecture seule, 20 Mo au plus, liste signée exigée | `messagerie-regles.mjs` (script simulé) |
| Bibliothèque ajoutée | pdf-lib 1.17.1 copiée localement (licence MIT, comprend tslib Apache-2.0 et pako MIT), aucun service extérieur | licence jointe `js/vendor/pdf-lib.LICENSE.md` |
| Accessibilité des nouveaux écrans | essai `accessibilite-v2` : nom accessible de chaque bouton et champ, images décrites, identifiants uniques | au vert |
| Conseiller de sécurité Supabase (production, lecture seule) | `get_advisors` du 05/12/2026 | voir §3 |

# 2. Ce que la version 1.100.0 change pour la sécurité

- **Montants de tournée séparés** (`tournee_couts`, migration v2_20) : lisibles et modifiables seulement avec le module Tour Management
  ET l'accès financier. Les tables logistiques refusent tout montant (garde). Un coût supprimé suit son élément (aucun coût orphelin).
- **Versions publiées** : lecture directe réservée à l'accès financier ; fonction `tournee_publications_logistique` (contrôle du
  module et du projet) qui retire les rubriques financières ; numéro de version calculé par le serveur sur toutes les versions.
- **Liens privés** : création par le module Tour Management ; « vision générale » (qui contient les finances) réservée à l'accès financier.
- **Report de facture prestataire** (v2_19) : fonction serveur réservée à l'équipe avec l'accès financier ; garde contre la
  modification de la ligne ou du HT pendant le report.
- **Note de frais ↔ déplacement** : gardes en base (le lien n'est possible qu'avec un déplacement « payé par note de frais »).
- **Corrections de la relecture indépendante (1.100.1)** :
  - lecture d'un document Drive pour une pièce jointe : seulement un fichier joint à un modèle de mail ou une pièce d'une fiche artiste,
    contrôlé par le relais puis par le script (liste signée), et seulement par le titulaire de la boîte (avant : tout document lisible
    par le compte Google, pour tout compte de l'équipe) ;
  - historique : les lignes des tables financières (budgets, factures, règlements, notes de frais, factures de prestataires, montants
    de tournée) et administratives (salariés) ne sont lisibles qu'avec l'accès correspondant (avant : seulement notes de frais et
    factures de prestataires) ;
  - report de facture prestataire : seulement sur sa ligne rattachée, jamais une ligne automatique ; colonnes du report écrites par la
    seule fonction serveur ; facture reportée non supprimable ;
  - brouillons serveur : mise à jour versionnée (avant : refusée en silence par la base après la première copie).

# 3. Constats du conseiller Supabase sur la production actuelle (existants, non introduits par ce lot)

| Constat | Nombre | Lecture |
|---|---|---|
| Fonctions « security definer » appelables par un compte connecté | 61 | voulu : ce sont les actions contrôlées (annulation, règlement, report…) ; chacune vérifie `is_team()`. À revoir avec les droits des profils (v2_10) |
| Fonctions publiques à jeton appelables sans compte (`fiche_*`, `artist_*`, `rh_*`) | 10 | voulu (pages publiques à jeton) ; `brevo_contact_trg` et `shows_defaults` sont des fonctions de déclencheur : à retirer de l'accès public (**correction proposée, non faite** : modification de production) |
| Fonctions sans `search_path` fixé | 14 | dont `project_mode_to_shows` : **corrigé par v2_19** pour celle-ci ; les 13 autres à corriger dans un lot dédié |
| Tables avec RLS sans règle (donc fermées) | 7 | sans risque (aucun accès) ; 4 tables techniques `_…_job` / `_probe` à nettoyer **sur accord** |
| Extension `pg_net` dans le schéma public | 1 | sans risque immédiat ; déplacement à faire avec Supabase |
| Protection contre les mots de passe divulgués (Auth) | désactivée | réglage Supabase Auth à activer par Anthony (gratuit) |

# 4. Limites et non vérifié

- **CodeQL** : à lire sur la demande de fusion de la version 1.100.0 (voir le dossier final).
- Serveurs mail réels (OVH), Microsoft 365, Pennylane réel, Brevo réel, scripts Google réels, Safari et iPhone : **non vérifiés**.
- Audit de sécurité indépendant par un tiers : **non fait** (décision A23) — exigé avant d'ouvrir les espaces à des personnes extérieures.
- Relecture : autre instance de Claude, sans l'historique du développement (même famille de modèle, consignes rédigées par moi).

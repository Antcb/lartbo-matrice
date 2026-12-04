# Contrôle de complétude du livret et du guide (cahier §97) — 03/12/2026, version 1.95.1 (branche)

> **Document périmé (04/12/2026)** : le guide et le livret de la version 1.95.1 ont été refusés et refaits (manuel complet, livret `LIVRET_REGLES_v2.md` vérifié dans le code). Gardé pour l’historique.


Méthode : liste de tout ce que l'on voit dans MATRICE (14 onglets de `VIEWS`, js/constants.js ; 23 panneaux des Réglages,
titres `panel-title` de js/ ; 5 pages envoyées par lien) comparée au texte du guide et du livret générés.
Livret : 114 règles (sections de CONVENTIONS.md + 37 règles du chantier v2) et 38 incohérences ou écarts.

## Résultat
| Élément | Guide | Livret |
|---|---|---|
| 14 onglets (To Do → Frais) | tous décrits | tous couverts |
| Réglages : Agendas, Brevo, Budget type, Contrats, Délais et automatismes, Google, IA, Import, Notifications, Messagerie, Notes de frais, Pennylane, Pourcentages, Prospection, Pôles, Relances à vérifier, Sécurité, TVA, Tour Management, Véhicules | décrits (Budget type, Délais, Relances à vérifier ajoutés à ce contrôle) | couverts |
| Réglages « Modèles de mail » et « Partenaires / co-producteurs » | cités | **pas de section dédiée** : leurs règles sont réparties dans CONVENTIONS (§6 commission et part partenaire, coproduction ; table §8.4 « choix et remplissage des modèles ») et reprises dans les sections correspondantes du livret |
| Pages fiche.html, artiste.html, rh.html | section « Pages envoyées par lien » ajoutée | règles des pages publiques (CONVENTIONS, sécurité et saisies) |
| espace.html, route.html | décrites | règles V2-R60, V2-R64 à V2-R68 |

## Limites
- Contrôle par mots-clés et relecture, pas une preuve que chaque comportement de l'application a sa règle écrite.
- Aucune règle n'a été ajoutée au livret sans source (référentiel ou module du chantier v2) : les deux sujets sans section dédiée
  restent signalés plutôt que rédigés (CLAUDE.md §1 : ne jamais inventer une règle métier).

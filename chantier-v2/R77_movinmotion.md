# R76 à R81 — Movinmotion : étude de faisabilité et solution retenue (03/12/2026)

Sources publiques consultées (aucune prise de contact) : centre d'aide Movinmotion (« Import de recrutements via fichier Excel
[option Premium] », « Les abonnements mensuels BASIC / PREMIUM et leurs options », exports Excel des notes de frais et factures),
plaquette « Du contrat à la paie » et conditions financières de Movinmotion Social (décembre 2023).

| Point vérifié (§77) | Constat |
|---|---|
| API exploitable | **aucune API publique documentée** trouvée ; à demander (message préparé dans MATRICE : Salariés › Embauches et paie) |
| Modalités / conditions | non publiées pour une API ; l'import de recrutements est une **option Premium** (abonnement) |
| Import des recrutements | **oui, par fichier** : matrice Excel fournie sur demande, enregistrée en CSV (« ; »), import depuis Intermittents › Recrutements ; crée projets et recrutements, référence unique possible ; lignes en erreur non importées ; réimport = modification si une date est commune (avenant, DPAE complémentaire proposés) |
| Exports disponibles | exports Excel (notes de frais, factures, notes de droits d'auteur) ; **export des coûts employeurs par recrutement : non documenté** |
| Création / mise à jour des salariés | par l'import (invitation du salarié non inscrit, demande de partage sinon) |
| Embauches, éléments variables, contrats, contrats signés, suivi | dans Movinmotion seulement (aucune voie automatique documentée) |
| Coûts employeurs | à saisir ou importer d'un export (format à obtenir) |

## Décision appliquée (§81 : solution alternative)
Intégration directe impossible sans API ni accord commercial : MATRICE apporte le gain de temps immédiat, sans reconstruire Movinmotion :
- **récapitulatif des embauches** par date (lignes de salaire au cachet des budgets), salariés sur facture à part (aucun bulletin) ;
- **informations manquantes** (champs obligatoires du questionnaire RH, type et montant de rémunération) ;
- **rémunération** : cachet, heures, jours, mois, primes, heures supplémentaires, indemnités, répétitions, voyages, autres ; brut = nombre × montant (aucun barème social inventé) ;
- **suivi** : à embaucher → embauche faite → contrat envoyé → contrat signé → paie validée → payée (historique tenu par le serveur) ;
- **export** CSV une ligne par recrutement, référence unique `MATRICE-<ligne>` ; colonnes à aligner sur la matrice officielle dès réception (A28) ;
- **import des coûts employeurs définitifs** (référence + coût) → budgets actualisés, refus expliqués, aucun double comptage ;
- frais d'émission des bulletins : règle v1.67 conservée (20,30 € par salarié et par date, réglable, ligne distincte, aucune répartition).

## Gain de temps estimé et suite
Gain réel : préparation et contrôle (informations manquantes avant l'embauche), fin des ressaisies de coûts. L'intégration avancée
(création des embauches, contrats) reste **différée** jusqu'à une réponse de Movinmotion (API ou matrice d'import, A28).

# R10 — TVA des factures et autoliquidation (cahier §10) : analyse d'impact

> Dépôt **public** : ce document ne contient ni numéro de facture ni montant réel. Le tableau avant / après nominatif est remis à Anthony
> dans le compte rendu final (document privé). Relevés faits **en lecture seule** sur la production le 03/12/2026 (aucune écriture).

## 1. Cause de l'écart « 570 € HT affichés 684 € TTC »
Avant la v2, une TVA **absente** sur une ligne était **remplacée** par un taux par défaut : 20 % pour une commission, 5,5 % pour un cachet
(`payVat` en JS, `coalesce(vat_rate, 20)` en SQL). Une facture en autoliquidation (0 € de TVA) sans TVA notée était donc comptée à 20 %.
Les 19 commissions concernées de l'artiste dont la structure administrative est établie en Espagne ont été mises à 0 % le 01/12/2026
(`facture_corriger`, motif et journal) : elles affichent maintenant le bon TTC, mais comme « 0 % » et non comme « autoliquidation ».

## 2. Ce qui change (calcul, pas données)
| Domaine | Avant | Après (v2) |
|---|---|---|
| TVA absente | assimilée à 20 % / 5,5 % en silence | même taux pour les montants attendus (comportement inchangé) mais **signalée « TVA présumée »** |
| Autoliquidation | non représentable (0 % saisi) | régime distinct `vat_regime = autoliquidation` (0 € facturé, TVA due par le client) |
| Règle | aucune | **Réglages › TVA et autoliquidation** : émetteur × destinataire × nature ; appliquée aux factures **pas encore émises** |
| Facture émise | TTC recalculé | **TTC réellement facturé relevé dans Pennylane** (`invoiced_ttc`) = référence ; une règle ne change jamais une facture émise (simple « suggestion à qualifier ») |
| Nouvelle facture de commission Pennylane | `vat_rate ?? 20` | TVA de la base (`payment_vat_of` : régime, règle, sinon 20 %) |

## 3. Conséquences par domaine
- **Factures** : aucune modifiée. Le TTC affiché d'une facture émise devient celui de Pennylane dès la première synchronisation après mise en production.
- **Commissions / restant à percevoir / encaissements** : `reglement_couverture` (reste dû, date « Payée » d'après les encaissements) et `factureNetTtc` utilisent la TVA réelle → plus de faux « reste à percevoir » de 20 % sur une facture en autoliquidation non notée.
- **Comptes de tournée / budgets / résultats** : calculés en HT → **aucun changement**.
- **Sommes réellement sur les comptes bancaires** : non concernées (les encaissements enregistrés restent ceux de la banque / Pennylane). **Aucun écart bancaire constaté** n'est corrigé ni compensé ; aucune opération fictive.
- **Sommes théoriquement attendues** : TTC attendu juste pour les factures relevées ; signalées « présumées » sinon.
- **Annulations (booking)** : l'encaissé HT d'une commission en autoliquidation n'est plus divisé par 1,2 (`annulation_suivi`) → plus de faux blocage « commission ».
- **Exports** : montants HT inchangés.
- **Rapprochements Pennylane** : rapprochement par montant TTC inchangé ; le TTC relevé rend la comparaison exacte.

## 4. Classement des écarts
- **Corrections de calcul** (cette version) : §2.
- **Corrections de données** (soumises à l'accord d'Anthony, non faites) : qualifier en « autoliquidation » les 19 commissions à 0 % (régime seul, TTC inchangé) ; confirmer ou corriger les commissions booking émises sans TVA notée (6 lignes, destinataires français : 20 % probable, confirmé par le relevé Pennylane après mise en production).
- **Écarts bancaires réellement constatés** : aucun identifié par ces relevés.

## 5. Parts du partenaire
Les parts du partenaire portent des numéros de factures du partenaire adressées à L'ArtBoristerie (suffixe « LARTBO ») : elles sont
traitées comme **émises par le partenaire à L'ArtBoristerie** (décision D5, à confirmer) ; avec TVA (règle « Pyrprod factures avec TVA »).

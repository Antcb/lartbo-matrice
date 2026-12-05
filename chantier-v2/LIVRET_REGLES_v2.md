---
title: "MATRICE — livret des règles métier"
subtitle: "Version 1.100.1 (branche dev/v2-evolutions-globales) — état vérifié dans le code le 05/12/2026"
---

# Lire ce livret

Chaque règle est écrite simplement : **quand** elle s’applique, **ce qui est calculé ou décidé**, les **exceptions**, les **conséquences** et un **exemple**. Les références techniques (fichiers, fonctions) sont regroupées en annexe. Chaque règle a été relue contre le code de la version indiquée ; une règle qui ne correspond plus au code est classée « anomalie restante ».

| Statut | Signification | Nombre |
|---|---|---|
| Appliquée | règle en place, conforme au code | 96 |
| Corrigée | règle qui ne l’était pas, corrigée depuis | 11 |
| Anomalie restante | le code ne respecte pas encore la règle décidée | 3 |
| Décision en attente | la règle attend un arbitrage d’Anthony | 6 |
| Obsolète | règle remplacée, ne plus appliquer | 3 |
| **Total** | | **119** |

**Les 38 incohérences du livret précédent** : 7 corrigées, 30 restantes, 1 en attente de décision (détail au chapitre « Incohérences »). Le chiffre « 4 rattachements douteux sur 92 » de l’ancien livret est remplacé par **34 conversations sur 96 demandes analysées** (15 erreurs certaines, 19 suspicions, tableau privé séparé).

Le registre Excel joint contient exactement les mêmes règles, dans le même ordre, avec les mêmes textes.

Les conventions de développement (format du code, base de données, architecture, tests) restent dans CONVENTIONS.md : elles ne sont pas des règles métier. Leurs écarts encore ouverts figurent dans le chapitre « Incohérences ».

# Règles par domaine

## Commission

### F01 — Taux de commission de L’ArtBoristerie

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Toute date confirmée d’un artiste suivi par L’ArtBoristerie (booking ou production). |
| Calcul / décision | Le taux retenu est le premier renseigné dans cet ordre : 1) taux ou montant saisi sur la ligne de commission ; 2) taux de la date ; 3) taux de l’artiste (même pour une date booking d’un artiste habituellement en production) ; 4) taux par défaut des Réglages selon le mode de la date (booking 15 %, production 20 %). Commission = cachet HT × taux. |
| Exceptions | Coréalisation : la base est la rémunération brute (minimum garanti + part du résultat validée, voir F20). Les valeurs 15 et 20 ne servent que si le réglage est vide. |
| Conséquences | Le taux s’affiche partout de la même façon (date, factures, export artiste, mails) ; aucun taux n’est écrit en dur. |
| Exemple | Cachet 6 000 € HT, artiste à 15 %, date sans taux : commission 900 € HT. |

### F02 — Une commission facturée ou versée ne change plus

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Commission booking dont la facture a un numéro, une date d’envoi, un lien Pennylane ou une date de paiement ; commission de production dont un versement est noté. |
| Calcul / décision | Aucun recalcul : le montant est figé au moment de l’émission (booking) ou du premier versement (production). |
| Exceptions | Une modification reste possible à la main, explicitement, avec avertissement. |
| Conséquences | Changer le cachet, le taux, le mode ou un réglage ne modifie jamais une commission figée ; l’écart éventuel est seulement affiché. |
| Exemple | Cachet passé de 6 000 € à 7 000 € après facturation de la commission (900 €) : la commission reste 900 €. |

### F03 — Commission de production : un total dû et des versements

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date en production. |
| Calcul / décision | Une seule ligne de commission par date, montant total figé au premier versement. Chaque transfert réel vers L’ArtBo (y compris une retenue sur un acompte) est un versement daté. Déjà versé = somme des versements ; reste = total − versé ; « versée » quand le reste est nul. |
| Exceptions | Ce n’est jamais une facture : pas de Pennylane, pas de TVA, pas de « facture impayée ». |
| Conséquences | Compte artiste : seuls les versements sont déduits, le reste est « à venir ». Rappel « Commission à virer » sur le reste. |
| Exemple | Commission 1 200 € ; versements 500 € puis 700 € : versée en totalité à la date du second. |

## Acompte et solde

### F04 — Acompte par défaut

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Création des lignes de facturation d’une date en production (confirmation, « Valider les conditions »). |
| Calcul / décision | Acompte = celui de la date, sinon celui de l’artiste (fiche artiste, 0 = sans acompte), sinon le réglage « acompte par défaut » (50 %). Un réglage à 0 % est respecté : aucune ligne d’acompte, solde à 100 %. |
| Exceptions | 50 % n’est utilisé que si le réglage est vide, jamais s’il vaut 0. Changer l’acompte de l’artiste ne touche aucune date existante. |
| Conséquences | Un % modifié à la main sur une date n’est jamais rétabli automatiquement. |
| Exemple | Artiste sans acompte (0 %), réglage 50 % : nouvelle date créée sans acompte, solde 100 %. |

### F05 — Montant du solde

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Solde pas encore émis d’une date en production. |
| Calcul / décision | Solde = cession − tous les acomptes de la date (prévus et facturés, hors lignes « hors calcul ») ; % du solde = 100 − somme des % d’acompte. |
| Exceptions | Un montant saisi à la main fait foi. Un solde émis garde son montant figé. Plusieurs lignes de solde (anomalie) : la cession n’est jamais comptée deux fois et l’anomalie est signalée. |
| Conséquences | Le solde affiché, la fiche organisateur, le mail et le contrat donnent le même échéancier. |
| Exemple | Cachet 9 000 € HT ; acompte 50 % prévu → solde 4 500 € ; acompte passé à 30 % → solde 6 300 € ; acompte retiré → solde 9 000 €. |

### F05b — Ancienne règle du solde (cession − acomptes facturés seulement)

**Statut : Obsolète**

| | |
|:----|:-----------------------|
| Quand | Remplacée le 10/11/2026 par F05. |
| Calcul / décision | Le solde ne déduisait que les acomptes effectivement facturés. |
| Exceptions | — |
| Conséquences | Ne plus appliquer : un acompte prévu réduit désormais le solde. |
| Exemple | Ancien calcul : cession 10 000 €, acompte 30 % prévu non facturé → solde 10 000 €. |

### F06 — Acompte prévu non facturé

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Acompte d’une date en production sans numéro ni envoi. |
| Calcul / décision | Il reste dû et déjà déduit du solde, même si le solde est facturé avant lui ; il cesse d’être dû seulement quand on le retire (0 % ou 0 €). |
| Exceptions | Solde déjà facturé : l’acompte peut seulement être retiré ou émis ; tout autre changement de son % ou de son montant est refusé. |
| Conséquences | Rappel « Facture d’acompte à faire » tant qu’il n’est ni facturé ni retiré ; compte d’encaissement « à venir ». |
| Exemple | Solde facturé 4 500 €, acompte 4 500 € jamais facturé : l’acompte reste à facturer ; si on le retire, le total facturé affiche « de trop ». |

### F06b — Acompte « caduc » quand le solde est facturé

**Statut : Obsolète**

| | |
|:----|:-----------------------|
| Quand | Remplacée le 10/11/2026 par F06. |
| Calcul / décision | Un acompte non facturé devenait caduc (plus réclamé) dès que le solde était facturé. |
| Exceptions | — |
| Conséquences | Ne plus appliquer. |
| Exemple | — |

### F07 — Solde déjà envoyé : rien ne le modifie

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Solde avec date d’envoi, numéro ou lien Pennylane. |
| Calcul / décision | Montant figé. Aucun acompte ne peut être ajouté ni modifié d’une façon qui changerait ce solde ; la modification est refusée avec un message. |
| Exceptions | Un acompte non facturé peut seulement être retiré (0 %). Une correction exceptionnelle passe par « Déverrouiller pour corriger » (F09). |
| Conséquences | Une facture envoyée n’est jamais modifiée silencieusement (écran, base, synchronisation). |
| Exemple | Solde de 4 500 € envoyé ; tentative de passer l’acompte de 50 % à 30 % : refusée, message explicatif. |

## Factures

### F08 — Montant d’une facture émise = montant réellement facturé

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Acompte, solde ou autre ligne émis (numéro, envoi, paiement ou lien Pennylane). |
| Calcul / décision | Le montant est figé à l’émission ; relié à sa facture Pennylane, il prend le montant HT de cette facture. Le TTC relevé dans Pennylane fait référence pour le montant facturé (chantier v2). |
| Exceptions | Une facture groupée (plusieurs dates) n’est jamais reliée automatiquement. Une ligne historique émise sans montant n’est figée que par une régularisation validée ligne par ligne. |
| Conséquences | Changer le cachet, un % ou la TVA d’une date facturée : possible après avertissement si aucun montant émis ne change ; sinon refusé. |
| Exemple | Facture de solde Pennylane 4 480 € HT pour un solde calculé 4 500 € : la ligne affiche 4 480 €. |

### F09 — Déverrouiller pour corriger une facture émise

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Facture émise d’une date en production (payée comprise), dans MATRICE seulement. |
| Calcul / décision | Bouton « Déverrouiller pour corriger » : on peut corriger le montant HT, le % du cachet, la TVA et le régime de TVA de la ligne ; motif obligatoire (500 caractères au plus) ; la ligne se reverrouille aussitôt. |
| Exceptions | Jamais : type de ligne, date du concert, numéro, dates d’envoi et de paiement, lien Pennylane ; jamais une commission de production, une ligne hors calcul ni une facture d’une date booking. |
| Conséquences | Rien n’est modifié dans Pennylane (avoir puis nouvelle facture à faire par l’utilisateur si le document est faux). Trace : auteur, date, motif, avant / après, badge « corrigée ». |
| Exemple | Solde saisi 4 500 € alors que Pennylane a facturé 4 200 € : correction à 4 200 € avec motif « alignement sur la facture F-… ». |

### F10 — Jamais de seconde facture pour une ligne déjà émise

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Ligne déjà numérotée, envoyée ou payée (y compris une ancienne facture faite hors Pennylane). |
| Calcul / décision | Le bouton « Créer » n’apparaît pas (« Facture existante ») ; la fonction serveur refuse de créer un brouillon. |
| Exceptions | — |
| Conséquences | Aucune donnée n’est modifiée. |
| Exemple | Ancienne facture papier notée « F-2025-12 » : aucun bouton de création Pennylane. |

### F14 — Avoirs Pennylane

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Avoir créé par Anthony dans Pennylane, importé par « Synchroniser Pennylane ». |
| Calcul / décision | Rattaché seulement à la ligne dont la facture d’origine porte cet identifiant Pennylane (jamais par numéro, montant ou client). Un avoir réduit le reste dû (reste dû = montant − avoirs), il n’est ni un encaissement ni un remboursement. |
| Exceptions | Origine absente ou ambiguë : « À rattacher » (rattachement manuel avec motif, v1.71). MATRICE n’émet, ne modifie ni n’annule aucun avoir. |
| Conséquences | Facture soldée par avoir : sortie des impayées ; deux restes distincts : reste à encaisser du contrat et reste dû sur factures. |
| Exemple | Facture 1 000 € HT, avoir 300 € : reste dû 700 € ; le reste du contrat n’est pas changé par l’avoir. |

### F15 — Paiement repris de Pennylane

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Synchronisation Pennylane. |
| Calcul / décision | Un paiement n’est repris que sur preuve : virement entrant rapproché de la facture ; jamais sur le seul indicateur « payée », jamais sur le montant d’un avoir. |
| Exceptions | Remboursements automatiques (virements sortants) désactivés tant que leur format n’est pas confirmé. |
| Conséquences | La date d’envoi d’une facture se saisit toujours à la main. |
| Exemple | — |

### K10 — Rattachements manuels et virements groupés

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Avoir sans origine, facture réémise hors devis, virement couvrant plusieurs dates. |
| Calcul / décision | Rattachement, correction ou détachement par l’équipe (motif obligatoire pour corriger / détacher). Virement groupé : chaque part = encaissement de la ligne ; reste non attribué affiché. |
| Exceptions | Une correction n’efface ni ne duplique aucun encaissement ; le cumul des parts ne dépasse jamais le virement. |
| Conséquences | « Hors MATRICE / sans objet » possible avec motif. |
| Exemple | — |

## Cachet

### F11 — Changement du cachet

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Le cachet HT d’une date change, depuis n’importe quel écran (tableau Production, fiche de la date, « Valider les conditions »). |
| Calcul / décision | Lignes non envoyées en % : recalculées (le % reste, le montant suit). Ligne non envoyée dont le montant a été saisi à la main : l’application demande « Conserver le montant saisi ou recalculer ? ». |
| Exceptions | Lignes envoyées ou payées : jamais modifiées ; avertissement préalable si la date a des lignes émises. |
| Conséquences | Aucun écrasement automatique d’une saisie manuelle. |
| Exemple | Cachet 2 500 € → 3 000 €, acompte saisi à la main 1 000 € : question « Conserver 1 000,00 € ou recalculer 1 500,00 € ? ». |

## Encaissements

### F12 — Compte d’encaissement « Non renseigné »

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Acompte ou solde sans compte d’encaissement (compte dédié de l’artiste, L’ArtBo, artiste, autre). |
| Calcul / décision | Vide = « Non renseigné » ; aucune attribution automatique. Exclu des soldes par compte, mais compté et identifiable dans les encaissements de la date et les totaux de l’artiste (« dont X € — compte non renseigné »). |
| Exceptions | Le compte se renseigne uniquement à l’enregistrement du paiement ; les 225 lignes historiques sans compte se revoient une par une avec Anthony. |
| Conséquences | Quand une facture est marquée réglée sans compte, l’application le demande visiblement ; la synchronisation Pennylane ne choisit jamais. |
| Exemple | Solde 4 500 € payé, compte non renseigné : visible dans la date et le total artiste, absent du solde du compte dédié. |

### F13 — Encaissements et remboursements réels

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Facture émise suivie (production : acompte, solde, autre ; booking : commission). |
| Calcul / décision | Chaque encaissement ou remboursement est un mouvement en TTC (date, montant, compte, référence, source). Encaissement partiel : la facture reste due. Une facture n’est « payée » que si ses encaissements couvrent le net facturé après avoirs. |
| Exceptions | Paiements historiques lus tels quels (aucune ligne créée). Au-delà du reste dû : accepté après confirmation, excédent affiché. Saisie manuelle annulable avec motif tant qu’elle n’est pas rapprochée, jamais effacée. |
| Conséquences | Cinq montants distincts au pied des factures : reste contractuel, facturé net après avoirs, encaissé, remboursé, reste dû. |
| Exemple | Facture 1 200 € TTC, encaissement de 800 € : reste dû 400 €, facture non payée. |

## Modes

### F16 — Mode booking ou production d’une date

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Chaque date a un mode fixé à sa création depuis le mode de l’artiste. |
| Calcul / décision | Mode changé à la main sur une date : marqué « manuel », plus jamais modifié automatiquement. Quand l’artiste change de mode, seules les dates à venir (ou sans jour), sans opération financière enregistrée et non manuelles, suivent ; le message indique combien de dates gardent leur mode. |
| Exceptions | Date passée, date engagée (une ligne envoyée, payée, numérotée ou liée à Pennylane) ou date réglée à la main : son mode ne change pas. |
| Conséquences | Corrigé le 05/12/2026 (v1.100.0, migration v2_19, C3) : la base ne fait plus suivre les dates passées. |
| Exemple | Artiste passé de booking à production : une date de l’an dernier sans facture reste en booking ; une date du mois prochain passe en production. |

### F17 — Booking : L’ArtBoristerie n’est qu’agent

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date en mode booking. |
| Calcul / décision | L’ArtBo confirme la date, facture sa commission à l’artiste et suit son règlement. Les acomptes et soldes sont les factures de l’artiste à l’organisateur : gardés pour l’historique, ni affichés, ni comptés, ni relancés. |
| Exceptions | Aucun budget, aucun compte dédié, aucun devis de cession Pennylane. |
| Conséquences | Seule la commission est relancée. |
| Exemple | — |

### F18 — Production L’ArtBo : contrats Production et Co-Production

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Contrat de la date. |
| Calcul / décision | Seules les dates au contrat Production ou Co-Production ont un budget de production (billetterie, droits, résultat) et sortent du compte dédié de l’artiste. |
| Exceptions | La coréalisation garde le budget de tournée avec le partage au-delà du break. |
| Conséquences | Un seul test dans le code (isProductionShow). |
| Exemple | — |

## Indicateurs

### F19 — Trois indicateurs financiers jamais additionnés

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Vue Production. |
| Calcul / décision | 1) Reste à encaisser production = Σ (cession − encaissé) ; 2) factures émises impayées production (avoirs déduits) ; 3) commissions booking à encaisser. |
| Exceptions | Les factures de l’artiste sur les dates booking n’entrent dans aucun. |
| Conséquences | ① et ② se recoupent : ne jamais les additionner. |
| Exemple | — |

## Coréalisation

### F20 — Rémunération et commission en coréalisation

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Contrat de coréalisation. |
| Calcul / décision | Rémunération = minimum garanti (cachet HT, acquis) + part contractuelle du résultat net au-delà du break. Résultat net à partager = recettes HT des billets au-delà du break − charges déductibles du contrat. Commission = (MG + part validée) × taux. |
| Exceptions | Break à valider à la main avant tout calcul. Avant validation de la part : commission « provisoire » sur le MG seul. Une charge libellée « commission » est bloquante. |
| Conséquences | La part se prépare à la demande en ligne de facture ; rien n’est envoyé. |
| Exemple | MG 2 000 €, break 300 billets, 380 vendus, recette HT au-delà 1 600 €, charges 400 €, part 50 % → part 600 € ; commission 15 % sur 2 600 € = 390 €. |

## Coproduction

### F21 — Coproduction : résultat partagé et clôture

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Contrat de coproduction. |
| Calcul / décision | À la clôture, sur les montants réels : résultat global réparti selon les % du contrat (bénéfice ou perte) ; reversement = part due − position (ce que chacun a encaissé et payé). |
| Exceptions | Aucune facture de cession, acompte, solde ni commission générés. Le % des pertes ne se déduit jamais du % des bénéfices (absent → « information manquante »). Clôture bloquée tant qu’une dépense n’est pas payée, une recette non encaissée ou une ligne non qualifiée. |
| Conséquences | Clôture = montants verrouillés ; réouverture avec motif obligatoire, tracée. |
| Exemple | Résultat 4 000 €, L’ArtBo 60 % → 2 400 € ; L’ArtBo a encaissé la billetterie nette 10 000 € et payé 5 000 € (position 5 000 €) → reverse 2 600 €. |

### K14 — Recettes complémentaires de coproduction

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Lignes de Factures d’une coproduction. |
| Calcul / décision | Chaque ligne est qualifiée explicitement : recette complémentaire (comptée une fois, avec sa structure qui encaisse), hors calcul, ou déjà comptabilisée ailleurs. |
| Exceptions | Jamais de requalification automatique de l’historique. |
| Conséquences | Clôture bloquée tant qu’une ligne n’est pas qualifiée ou une recette non encaissée. |
| Exemple | — |

### K15 — Paiement d’une ligne hors calcul après clôture

**Statut : Anomalie restante**

| | |
|:----|:-----------------------|
| Quand | Ligne « hors calcul » sans montant saisi, notée payée après la clôture. |
| Calcul / décision | Le gel automatique du montant est refusé par le verrou de clôture. |
| Exceptions | Contournement : rouvrir le résultat (motif), noter le paiement, clôturer. |
| Conséquences | Anomalie connue depuis la v1.51 ; correction à décider. |
| Exemple | — |

## Taxe CNM

### F22 — Taxe CNM

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Spectacle en France. |
| Calcul / décision | Payant (prix libre compris) : taux × totalité des recettes de billetterie HT ; gratuit : taux × prix de cession HT. Taux de la date, sinon Réglages (3,5 %). |
| Exceptions | Coréalisation payante : structure qui supporte le coût à attribuer explicitement. Une dépense CNM réelle saisie remplace la charge calculée (jamais les deux). |
| Conséquences | Plus aucune ligne de facturation « Taxe CNM » créée automatiquement ; les anciennes sont « historiques ». |
| Exemple | Recettes HT 20 000 € → CNM 700 €. |

## Annulation

### G01 — Annuler une date engagée

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date engagée : contrat signé, facture émise, encaissement, commission versée ou dépense engagée. |
| Calcul / décision | Saisir le montant total dû après annulation (HT, acompte compris ; 0 € = sans frais), l’origine, le motif et la date de la décision. Les lignes non émises gardent seulement le reste à facturer (montant dû − facturé net) ; les autres « ne doivent plus être émises ». |
| Exceptions | Factures émises et paiements intacts. Booking : écran limité à la commission. Coproduction / coréalisation : sans partage ni reversement (G04). |
| Conséquences | Jamais d’avoir, de remboursement ni de document créé automatiquement ; « qui doit payer qui » est affiché ligne par ligne. |
| Exemple | Cachet 3 000 €, acompte 1 500 € facturé, accord à 1 000 € dû : 500 € d’avoir à émettre et remboursement à prévoir si l’acompte est encaissé. |

### G02 — Suivi et clôture des régularisations

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Fiche d’annulation ouverte. |
| Calcul / décision | Prévu / fait / reste pour la facturation (HT), l’encaissement (TTC), les avoirs et la commission. « Prêt à clôturer » quand tout est soldé → clôture confirmée, revérifiée par la base. |
| Exceptions | Un mouvement ultérieur qui fait réapparaître un reste rouvre automatiquement le dossier. |
| Conséquences | Rappels « Avoir à émettre » et « Remboursement à faire (date annulée) », un par type et par dossier. |
| Exemple | — |

### G03 — Commission et indemnité d’une date annulée

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date annulée. |
| Calcul / décision | Commission : à revoir, non due (0 €) ou maintenue (montant HT convenu, saisi librement). Indemnité : ligne distincte comprise dans le montant total dû. |
| Exceptions | Commission figée (versée ou facturée) : jamais modifiée ; si non due, restitution ou avoir à suivre. TVA de l’indemnité choisie au cas par cas (taux de la date, 20 %, 0 % hors champ), sans défaut. |
| Conséquences | Le dossier ne se clôture que commission régularisée. |
| Exemple | 1 000 € HT dus dont 300 € d’indemnité : 700 € sur les lignes de cession, 300 € sur la ligne d’indemnité. |

### G04 — Coproduction ou coréalisation annulée

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date en coproduction ou coréalisation annulée. |
| Calcul / décision | Montant dû d’après l’origine : nous annulons → 0 € (acompte encaissé remboursé) ; l’organisateur annule → montant convenu. |
| Exceptions | Ni solde, ni partage de résultat, ni reversement. |
| Conséquences | Suivi et clôture comme une cession. |
| Exemple | — |

### K11 — Avenant d’annulation

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Fiche d’annulation. |
| Calcul / décision | « Générer l’avenant… » copie le modèle Google Doc des Réglages dans le dossier de la date. |
| Exceptions | Aucun fichier existant écrasé. |
| Conséquences | Rien n’est envoyé. |
| Exemple | — |

## Report

### G05 — Reporter une date

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date confirmée engagée dont le jour change. |
| Calcul / décision | « Reporter la date… » : nouvelle date, motif obligatoire, lien de l’avenant de report. Une date sur plusieurs jours est décalée en gardant sa durée. |
| Exceptions | Date non engagée : changement direct. Le jour d’une date engagée ne change que par « Reporter » (refus de la base sinon). |
| Conséquences | Facture d’acompte inchangée (échéance initiale) ; solde non émis, rappels (J-7) et boucles suivent la nouvelle date. |
| Exemple | Concert du 12/03 reporté au 15/10 : rappel du solde au 08/10 au lieu du 05/03. |

## Rappels

### G06 — Délais des rappels et relances

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Rappels de contrat, de factures, de commission ; relances de prospection et tâches Booking. |
| Calcul / décision | Délais réglables dans Réglages › Délais et automatismes (10 jours par défaut) ; chaque modification indique les dossiers concernés et s’applique aux nouvelles dates seulement (par défaut). Week-end : un délai après une étape passe au lundi ; un rappel avant le concert au vendredi. |
| Exceptions | Solde : J-7 calendaire (samedi / dimanche → vendredi), règle fixe. Rappels propres à une date (suspension, report de relance) prioritaires. |
| Conséquences | Aucun nouvel automatisme ni envoi : l’action affichée est une notification, une tâche ou une préparation. |
| Exemple | Délai de relance passé de 10 à 7 jours le 01/12 : les dates créées avant gardent 10 jours. |

### G07 — Factures à envoyer et impayées

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Facture faite (numéro ou lien Pennylane). |
| Calcul / décision | « Facture à envoyer » 3 jours ouvrés après, maintenu jusqu’à la saisie de la date d’envoi ; pour un solde, jamais avant le jour du rappel J-7. « Paiement à vérifier » 10 jours après l’envoi ou la dernière relance, sans limite de durée, jusqu’au paiement intégral. |
| Exceptions | Suspension manuelle ligne par ligne (« Relances suspendues ») : la facture reste due. Booking : seule la commission est relancée. |
| Conséquences | Une même dette ne génère qu’une notification par échéance. |
| Exemple | — |

### G08 — Commission à virer

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date en production. |
| Calcul / décision | Le délai démarre au premier encaissement, même partiel, toutes lignes acompte / solde confondues. |
| Exceptions | — |
| Conséquences | Rappel sur le reste à verser (F03). |
| Exemple | — |

## Budgets

### G09 — Dépenses réelles et fichier COST€

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Dates en production (tous les artistes). |
| Calcul / décision | MATRICE devient la référence des dépenses réelles. Pendant la transition, le fichier COST€ reste tenu ; un écart est signalé, jamais corrigé en silence. |
| Exceptions | La fin de la transition est une décision d’Anthony, artiste par artiste. |
| Conséquences | Un justificatif déposé ne signifie jamais que la dépense est payée (la date de paiement se note à part). |
| Exemple | — |

### G10 — Coût à renseigner

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Ligne de budget saisie (ni automatique, ni solde artiste) avec une quantité mais sans prévu ni réel. |
| Calcul / décision | Signalée « coût à renseigner » ; un budget qui en contient est « incomplet ». |
| Exceptions | Les points d’équilibre et résultats ne sont pas présentés comme fiables tant qu’un coût manque (comptés 0 €). |
| Conséquences | Le break n’est pas calculé (G12). |
| Exemple | Ligne « Location salle × 1 » sans montant : budget incomplet. |

### G11 — Reports automatiques vers les budgets (sans double compte)

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Trajets estimés, repas de tournée, hébergements, déplacements de tournée, notes de frais validées, factures de prestataires. |
| Calcul / décision | Trajet : une ligne « Trajet : … » (VHR) par date, parts égales par défaut. Repas / hébergement : une ligne recalculée (jamais additionnée) sur la date desservie ; déplacement de tournée : seulement s’il est payé par L’ArtBoristerie. Note de frais validée : une ligne par dépense et par date. Facture de prestataire : report du HT en réel sur la ligne choisie, seulement à la demande. |
| Exceptions | Un déplacement relié à un trajet estimé n’est pas reporté (le trajet porte le coût), ni un déplacement payé par un membre et remboursé par note de frais (la note validée porte le coût), ni un déplacement payé par l’organisateur ; une dépense de note de frais liée à un trajet devient le réel de la ligne du trajet ; un réel déjà saisi n’est remplacé qu’après confirmation. |
| Conséquences | Lignes jamais supprimées automatiquement : un coût retiré remet la ligne à zéro. |
| Exemple | Train 120 € le jour du concert du 14/03 : ligne « Déplacement : Train … » de 120 € dans le budget du 14/03. |

### K04 — Budget type d’une date

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Premier remplissage du budget d’une date. |
| Calcul / décision | Budget type du spectacle, sinon de l’artiste, sinon des Réglages ; copié seulement dans un budget vide. |
| Exceptions | Le modifier ne change jamais les budgets existants. |
| Conséquences | Une ligne par personne du spectacle (tarif selon la jauge ouverte). |
| Exemple | — |

### K05 — Tarif selon la jauge ouverte (petite jauge ≤ 300 places)

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Tarif de cachet à deux niveaux. |
| Calcul / décision | Jauge = jauge OUVERTE pour la date (pas la capacité de la salle) ; petite jauge jusqu’à 300 places incluses. |
| Exceptions | Sans jauge : ligne posée sans tarif (« jauge à renseigner »). |
| Conséquences | — |
| Exemple | Salle de 600 places ouverte à 280 : tarif petite jauge. |

### K06 — Cachet ou facture, frais de bulletin

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Lignes de salaire. |
| Calcul / décision | Mode cachet (coût employeur charges comprises) ou facture (HT, sans bulletin). Frais Movinmotion séparés, un par ligne au cachet, figés sur la ligne à sa création ; nombre ajustable par date. |
| Exceptions | Une ligne sur facture ne génère aucun bulletin. |
| Conséquences | — |
| Exemple | — |

### K07 — CNM à renseigner

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | CNM supportée par L’ArtBo mais base inconnue (recettes non connues). |
| Calcul / décision | Ligne « CNM à renseigner », budget « incomplet ». |
| Exceptions | Jamais un 0 € présenté comme calculé. Un ancien budget sans ligne CNM ne la reçoit que si un paramètre CNM change réellement. |
| Conséquences | — |
| Exemple | — |

### V04 — État d’une ligne de budget

**Statut : Décision en attente**

| | |
|:----|:-----------------------|
| Quand | Toute ligne de budget d’une date. |
| Calcul / décision | Payé (date de paiement) ; réalisé (montant réel saisi) ; engagé (pièce numérotée, datée ou jointe, ou facture de prestataire validée, transmise ou réglée) ; prévu (seulement un prévu) ; inconnu (rien). Affiché sur chaque ligne ; aucun calcul ne change. |
| Exceptions | Une ligne calculée automatiquement suit son propre calcul. |
| Conséquences | Décision attendue : définition d’« engagé » (bon de commande signé ? devis accepté ?) — proposée ici à partir des pièces existantes. |
| Exemple | Ligne « Régie » avec facture 250 € validée, sans réel : « engagé ». |

### V05 — Le prévu est conservé au premier réel

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Première saisie d’un montant réel sur une ligne sans prévu enregistré (ligne non automatique). |
| Calcul / décision | Le prévu calculé jusque-là est enregistré en même temps : l’écart prévu / réel reste lisible. |
| Exceptions | Prévu déjà saisi : inchangé. |
| Conséquences | — |
| Exemple | Ligne prévue 200 € (calculée), réel saisi 230 € : prévu 200 € gardé. |

## Billetterie

### G12 — Break retenu

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Écran Ticketing. |
| Calcul / décision | Le break du contrat saisi sur la date fait référence. À défaut, pour une date produite : break calculé sur le budget prévu, répartition prévue entre les tarifs (lecture « résultat partagé » en coproduction), affiché « calculé ». |
| Exceptions | Jamais calculé en cession, coréalisation (break du contrat à part) ni « booking » ; budget incomplet ou équilibre non atteint : aucun break. |
| Conséquences | « Reste pour le break » et remplissage utilisent le break retenu. |
| Exemple | Aucun break saisi, budget prévu à l’équilibre à 212 billets : « calculé : 212 ». |

### G13 — Relevés des ventes et recettes

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date suivie en billetterie. |
| Calcul / décision | Un relevé = cumul à une date ; évolution par différence. Recette : par tarif si le relevé est ventilé, sinon estimée au prix moyen prévisionnel (signalée « estimée »). Vendu ≠ encaissé : frais (fixes, %, forfait) et encaissements réels notés à part. |
| Exceptions | Correction tracée ; annulation avec motif, jamais d’effacement ; un seul relevé par jour. |
| Conséquences | Date produite : le dernier relevé ventilé alimente les billets vendus du budget. |
| Exemple | 120 billets, prix moyen prévisionnel 21,67 € : recette estimée 2 600,40 €. |

### G14 — Résultats prévisionnel, actualisé et réel

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date produite (Production, Co-Production), écran Ticketing. |
| Calcul / décision | Prévisionnel = budget prévu. Actualisé = budget prévu avec les billets vendus du dernier relevé (par tarif, sinon répartis selon les quotas), coûts prévus. Réel = budget réel quand il est complet (billets vendus de chaque tarif, aucun coût seulement prévu). |
| Exceptions | Coproduction : résultat partagé. Budget incomplet signalé. Frais de billetterie à la charge de l’organisateur : déduits du résultat (ligne « Frais de billetterie » du budget), sauf si une ligne de budget « billetterie » a déjà un montant (jamais deux fois). |
| Conséquences | Mêmes formules que Production › Budget ; frais de billetterie ajoutés le 05/12/2026 (A12, v1.100.0) et figés à la clôture. |
| Exemple | — |

### G15 — Catégories tarifaires d’une date non produite

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date en cession (ou autre contrat non produit) suivie en billetterie. |
| Calcul / décision | Catégories saisies dans la billetterie de la date : libellé, prix TTC, quantité, TVA, frais. Elles servent à ventiler les relevés et estimer la recette de l’organisateur. |
| Exceptions | Information seulement : aucune recette n’entre dans les comptes de L’ArtBoristerie. |
| Conséquences | Une catégorie garde son identifiant tant que son libellé ne change pas. |
| Exemple | Plein 25 € × 20 + réduit 15 € × 10 : recette 650 €. |

## TVA

### G16 — TVA déterminée par les parties

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Facture (commission, cachet, part de partenaire…). |
| Calcul / décision | Règle des Réglages : émetteur × destinataire × nature ; la règle la plus précise s’applique. Autoliquidation distincte d’un taux à 0 % (TVA due par le client). |
| Exceptions | Jamais déduite du seul nom de l’artiste ou du seul 0 % ; une règle ajoutée après coup ne change jamais une facture émise. |
| Conséquences | TVA absente : 20 % (commission) ou 5,5 % (cachet) présumés et signalés « TVA présumée ». |
| Exemple | Commission en autoliquidation 570 € HT : facturé 570 € TTC (et non 684 €). |

### G17 — Corrections historiques de TVA (autoliquidation « L’ArtBo → Ricardo »)

**Statut : Décision en attente**

| | |
|:----|:-----------------------|
| Quand | Factures historiques en autoliquidation. |
| Calcul / décision | Règle préparée : « L’ArtBo → Ricardo » en autoliquidation, appliquée une facture à la fois ou en lot validé. |
| Exceptions | Jamais sur le nom ou le 0 % seul. |
| Conséquences | Aucune donnée corrigée sans accord (A1, A2). |
| Exemple | — |

### V03 — Taux de TVA vide sur une date

**Statut : Décision en attente**

| | |
|:----|:-----------------------|
| Quand | Date dont le taux de TVA n’est pas renseigné. |
| Calcul / décision | Le calcul applique 5,5 % (comportement existant, inchangé) et l’écran l’indique : badge « TVA par défaut 5,5 % ». |
| Exceptions | Dates non soumises à la TVA (ex. point 11 des 23 demandes) : à corriger une par une, sur accord. |
| Conséquences | Décision attendue : garder 5,5 % par défaut, ou exiger un taux avant toute facture (document des décisions, point « TVA par défaut »). |
| Exemple | 4 dates confirmées d’un artiste non soumis à la TVA : calculées à 5,5 % tant que le taux est vide. |

## Trajets

### G18 — Coût d’un trajet

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Trajet saisi (étapes, retour, véhicules). |
| Calcul / décision | Carburant = distance × consommation aux 100 km ÷ 100 × prix du carburant (copiés sur le trajet) + péages + autres frais ; réparti entre les dates à parts égales (le centime restant sur la dernière) ou selon des parts saisies totalisant 100 %. |
| Exceptions | Prix du carburant saisi et daté (source automatique : décision A8) ; TTC ou HT : décision A7. |
| Conséquences | Une ligne VHR par date en production ; le réel se saisit sur la même ligne ; supprimer un trajet garde les lignes qui ont un réel. |
| Exemple | 300 km, 8 l/100, 1,80 €/l : 43,20 € de carburant. |

### G19 — Prix du carburant automatique et HT / TTC

**Statut : Décision en attente**

| | |
|:----|:-----------------------|
| Quand | Prix du carburant. |
| Calcul / décision | Aujourd’hui saisi à la main, en TTC. |
| Exceptions | — |
| Conséquences | Décisions A7 (HT ou TTC) et A8 (source automatique). |
| Exemple | — |

## Répertoire

### H01 — Structure inactive

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Structure fermée (date d’inactivité). |
| Calcul / décision | Jamais supprimée : contacts, suivis, dates, documents gardés. Cachée par défaut, signalée « Inactive », proposée en dernier, question avant une prospection ou un nouveau suivi. |
| Exceptions | Réactivable à tout moment. |
| Conséquences | Contacts liés uniquement à des structures inactives : relances suspendues et hors prospection / Brevo (rien n’est désabonné). |
| Exemple | — |

### H02 — Exclusion de la prospection (liste d’opposition)

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Contact que l’équipe exclut (« Exclure de la prospection », motif obligatoire) ou qui n’est plus lié qu’à des structures inactives. |
| Calcul / décision | Exclu : ni prospection, ni export, ni Brevo. L’exclusion suit l’adresse : contact supprimé ou adresse retirée → adresse mémorisée ; un nouveau contact avec cette adresse redevient exclu. |
| Exceptions | Seul « Remettre en prospection » lève l’exclusion manuelle (confirmation si l’adresse est partagée). Aucune purge : c’est une liste d’opposition. |
| Conséquences | Le désabonnement Brevo n’est jamais touché. |
| Exemple | — |

### H03 — Contact rattaché à plusieurs structures

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Contact lié à plusieurs structures. |
| Calcul / décision | Une fonction propre à chaque structure (« Fonction ici ») ; fonctions générales du contact gardées. |
| Exceptions | Brevo : champ FONCTIONS envoyé seulement s’il a été créé dans Brevo par Anthony. |
| Conséquences | — |
| Exemple | « Festival B : Programmatrice ; Théâtre Z : Directrice ». |

### H04 — Lieu du concert : un seul champ

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Saisie du lieu d’une date ou d’un suivi. |
| Calcul / décision | Un seul champ « Lieu du concert » : salles et festivals de la structure, autres lieux connus, villes, ou nom libre ; code postal et configuration des salles repris. |
| Exceptions | — |
| Conséquences | Filtres, import / export et critères de campagne utilisent le même lieu. |
| Exemple | — |

### H05 — Import Excel des structures et contacts

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Import réservé aux comptes listés dans les Réglages. |
| Calcul / décision | Rapprochement : structure = nom + code postal ; contact = identifiant, sinon adresse nominative. Prévisualisation complète avant écriture, puis écriture après confirmation, par lots annulables. |
| Exceptions | Cas douteux « À vérifier », jamais importés d’office. Aucune écriture directe vers Brevo. |
| Conséquences | Les cellules CSV commençant par = + - @ sont neutralisées. |
| Exemple | — |

## Prospection

### H06 — Artistes d’une prospection

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Prospection, relance, nouveau suivi. |
| Calcul / décision | Les artistes du mail sont cochés explicitement ; le filtre d’affichage n’est jamais repris d’office. |
| Exceptions | Une relance garde les artistes du suivi. |
| Conséquences | — |
| Exemple | — |

### H07 — Relances de prospection

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Suivi en prospection. |
| Calcul / décision | Trois relances mail puis une tâche de relance téléphone, au délai réglé (G06). |
| Exceptions | Suivi Clos ou Confirmé : plus de relance. |
| Conséquences | — |
| Exemple | — |

## Mails

### H08 — Destinataires, copies et interlocuteur

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Mails des dates, prospection, relances. |
| Calcul / décision | Adresses en pastilles, sans doublon, adresse invalide refusée. L’interlocuteur (prénom des modèles) se choisit à part, jamais déduit des pastilles. |
| Exceptions | Confirmation : jamais le premier contact de la structure d’office (contact de la date, sinon du suivi lié, sinon rien et message). |
| Conséquences | Un texte retouché n’est jamais remplacé sans question. |
| Exemple | — |

### H09 — Rattachement des mails aux dossiers

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Synchronisation des mails. |
| Calcul / décision | Automatique seulement par identité : fil de prospection, ou réponse à un message déjà rattaché. Correspondance d’adresse, d’artiste, de lieu ou d’objet : suggestion à valider. |
| Exceptions | Une conversation déjà rattachée garde son suivi. |
| Conséquences | Ancienne règle d’adresse (rattachement automatique au seul suivi ouvert) : corrigée v1.85 ; 34 conversations douteuses relevées (15 erreurs certaines, 19 suspicions), non modifiées (A5). |
| Exemple | — |

### H10 — Vérification des liens avant l’envoi

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Aperçu d’un mail avant envoi. |
| Calcul / décision | Liste « Liens à vérifier » (texte et adresse réelle) ; pièces jointes ouvrables. |
| Exceptions | Aucun contrôle automatique des liens ni changement des partages. |
| Conséquences | — |
| Exemple | — |

### K12 — Boîte anthony@ réservée à son titulaire

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Messagerie intégrée. |
| Calcul / décision | Titulaire = compte Google qui exécute le script ; actions de boîte réservées à ce compte. |
| Exceptions | — |
| Conséquences | Gmail fait référence (libellés, lu / non lu, archive). |
| Exemple | — |

### V14 — Correction des rattachements historiques

**Statut : Décision en attente**

| | |
|:----|:-----------------------|
| Quand | Conversations rattachées avant la v2 au mauvais suivi (liste privée). |
| Calcul / décision | Procédure prête : état avant relevé, conversation déplacée vers le bon suivi ou remise « à rattacher », entrées du journal déplacées ou masquées (jamais effacées) ; retour arrière exact. |
| Exceptions | Rien n’est exécuté sans accord, conversation par conversation. |
| Conséquences | Décision A29. |
| Exemple | — |

## Brevo

### H11 — MATRICE fait référence pour Brevo

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Synchronisation des contacts vers Brevo. |
| Calcul / décision | Changement d’adresse = même fiche renommée ; conflit si l’adresse existe déjà. Une fiche désabonnée n’est jamais réabonnée par MATRICE (changement d’adresse bloqué). Fiche supprimée à la main dans Brevo : jamais recréée automatiquement. |
| Exceptions | Adresses protégées jamais touchées ; mode essai par liste blanche. |
| Conséquences | Seules les fiches créées par MATRICE peuvent être supprimées par elle. |
| Exemple | — |

## Agendas

### H12 — Lecture des agendas des artistes

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Agendas partagés avec production@. |
| Calcul / décision | Lecture seule par un script séparé ; affichage des indisponibilités. |
| Exceptions | Aucune incidence financière. |
| Conséquences | — |
| Exemple | — |

### H13 — Écriture dans les agendas des artistes

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Dates Option ou Confirmée, écriture activée dans les Réglages. |
| Calcul / décision | Événement journée entière « Statut — Lieu — Ville », sans donnée financière ni personnelle ; aperçu avant écriture. |
| Exceptions | Seuls les événements marqués MATRICE et appartenant au projet sont créés, modifiés ou supprimés : deux projets sur le même agenda ne touchent jamais les événements l’un de l’autre (A32). « Option Artiste » sur réglage (A24). |
| Conséquences | Script Google séparé à installer : non vérifié en réel. |
| Exemple | — |

## Fiche artiste

### H14 — Structure administrative de l’artiste = référence

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Informations légales et régime de TVA de l’artiste. |
| Calcul / décision | La structure liée fait référence ; la fiche artiste les reprend sans ressaisie. |
| Exceptions | Une valeur différente donnée par l’artiste n’est jamais appliquée : listée « À vérifier » et notifiée. |
| Conséquences | Date booking dont la structure n’est pas soumise à TVA et TVA ≠ 0 % : signalée « à vérifier (TTC = HT) ». |
| Exemple | — |

## Sécurité

### S01 — Profils et droits

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Tout compte de l’équipe. |
| Calcul / décision | Droits par module (consulter, créer, modifier, supprimer, importer, exporter, valider) + accès financier, administratif, projets autorisés et « éléments sans projet ». Appliqués par la base et par les fonctions serveur, pas seulement en masquant des boutons. |
| Exceptions | Un compte SANS profil n’a AUCUN droit (décision du 04/12/2026). Les deux comptes existants reçoivent explicitement le profil Administrateur à la mise en production (accès inchangé). |
| Conséquences | Un administrateur ne peut se retirer ses propres droits. Les projets autorisés s’appliquent aussi aux éléments reliés (paiements, tournées, notes). |
| Exemple | Nouveau compte « regisseur@… » ajouté sans profil : il ne voit rien tant qu’on ne lui attribue pas un profil. |

### S01b — Compte sans profil = tous les droits

**Statut : Obsolète**

| | |
|:----|:-----------------------|
| Quand | Remplacée le 04/12/2026 par S01. |
| Calcul / décision | Un compte sans profil gardait tous les droits (pour éviter toute coupure). |
| Exceptions | — |
| Conséquences | Ne plus appliquer. |
| Exemple | — |

### S02 — Éléments sans projet (A30)

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Élément sans projet (tâche, note, dépense…) pour un compte limité à certains projets. |
| Calcul / décision | Visible seulement si le profil a le droit « éléments sans projet ». |
| Exceptions | Aucun accès implicite aux informations confidentielles. |
| Conséquences | Profil Administrateur : droit accordé ; profils types : non par défaut. |
| Exemple | — |

### S03 — Confirmer une date sans droit financier (A31)

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Compte qui a le droit de valider dans Booking mais pas l’accès financier. |
| Calcul / décision | Il confirme la date ; les automatismes serveur créent les lignes de paiement ; les étapes financières (conditions, budget type, mail de confirmation) sont marquées « confirmation à finaliser » et notifiées, sans montant. |
| Exceptions | Un compte avec accès financier finalise : le budget type s’applique à l’ouverture. |
| Conséquences | Aucun montant visible par le compte non habilité. |
| Exemple | — |

### S04 — Montants des notes de frais confidentiels (A33)

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Notes de frais, dépenses, avances ; notifications ; historique. |
| Calcul / décision | Visibles par la personne concernée et par les comptes ayant le droit « notes de frais » avec l’accès financier ou le rôle de valideur, dans leurs projets. |
| Exceptions | Les notifications ne contiennent aucun montant. |
| Conséquences | — |
| Exemple | — |

### S05 — Paramètres opérationnels sans tous les Réglages (A34)

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Prix du carburant, véhicules, point de départ des trajets. |
| Calcul / décision | Modifiables avec le droit « Paramètres opérationnels », sans droit sur les autres Réglages. |
| Exceptions | Réglages sensibles : administrateurs seulement. |
| Conséquences | — |
| Exemple | — |

### S06 — Double authentification, historique, corbeille, sauvegarde

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Comptes de l’équipe ; toutes les fiches. |
| Calcul / décision | Code à 6 chiffres (obligation réglable). Historique : auteur, date, avant / après des champs modifiés, secrets masqués. Fiche supprimée copiée dans la corbeille (restauration par un administrateur). Sauvegarde manuelle et restauration vérifiée. |
| Exceptions | Sans réglage, accès identique à aujourd’hui. |
| Conséquences | — |
| Exemple | — |

### V11 — Régisseur sans accès financier

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Compte avec le module Tour Management, sans accès financier. |
| Calcul / décision | Logistique entièrement consultable et modifiable (planning, équipe, hébergements, repas, déplacements, matériel, feuilles de route) ; publication possible ; versions publiées lues SANS rubriques financières ; liens privés par personne. |
| Exceptions | Montants (coûts, per diem, cachet) : ni affichés, ni lisibles, ni modifiables (table séparée réservée à l’accès financier) ; lien « vision générale » réservé à l’accès financier ; budgets non alimentés par ce compte. |
| Conséquences | Une publication faite par ce compte ne contient pas de montants. |
| Exemple | — |

## Tour Management

### T01 — Journées, horaires et fuseaux

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Planning d’une tournée. |
| Calcul / décision | Événements indépendants par journée ; heure après minuit affichée « 01:30 (+1) » ; événement relatif à un autre (± écart) ; fuseau par événement, comparaisons en instants absolus. |
| Exceptions | — |
| Conséquences | Décalage groupé possible. |
| Exemple | Balance 18:00, concert « fin de la balance + 2 h » → 20:00. |

### T02 — Incompatibilités signalées

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Planning, transports, hébergements. |
| Calcul / décision | Chevauchement d’une personne, arrivée après l’événement suivant, temps de route insuffisant, chambre au-delà de sa capacité, personne logée deux fois, indisponibilité déclarée : signalés. |
| Exceptions | Jamais corrigés automatiquement. |
| Conséquences | — |
| Exemple | — |

### T03 — Documents, contacts et étapes

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Événements, journées, hébergements, matériel, carnets ATA, transports. |
| Calcul / décision | Documents déposés dans le stockage privé de l’équipe (jamais dans Drive) ; contacts locaux par événement ; étapes intermédiaires d’un transport. Repris dans la feuille de route (noms des documents, contacts selon la rubrique, « via » les étapes). |
| Exceptions | Retirer un document de la liste ne supprime pas le fichier. Les documents ne s’ouvrent pas depuis la page publique (noms seulement). |
| Conséquences | — |
| Exemple | — |

### T04 — Confidentialité des feuilles de route

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Feuilles de route publiées. |
| Calcul / décision | Rubriques finances et administratif confidentielles ; feuilles publiées et liens visibles seulement des comptes Tour Management avec l’accès financier ; droits par poste ; régimes réservés aux gestionnaires ; version publiée figée ; lien privé révocable ; consultation hors connexion. |
| Exceptions | — |
| Conséquences | — |
| Exemple | — |

### T05 — Repas, hébergements et déplacements vers les budgets

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Voir G11. Date desservie : date de concert du jour d’arrivée, sinon la suivante. |
| Calcul / décision | Une ligne par nature et par date, recalculée (jamais additionnée). Hébergement pris en charge par la production : coût prévu → prévu, coût réel → réel. Déplacement : payé par L’ArtBoristerie → son coût ; payé par un membre et remboursé par note de frais → le total des dépenses de NOTES VALIDÉES reliées à ce déplacement ; relié à un trajet estimé → 0 (le trajet porte le coût) ; organisateur / autre → hors budget. |
| Exceptions | Coût inconnu : réel « à renseigner » (vide), jamais 0 €. Une dépense de note de frais ne peut être reliée qu’à un déplacement « payé par note de frais » ; ce choix ne peut plus changer tant qu’une dépense y est reliée. |
| Conséquences | Corrigé le 05/12/2026 (C2) : plus de double compte tournée + note de frais ; prévu et réel des hébergements séparés. |
| Exemple | Train payé par un membre, note de 96 € validée : réel 96 € sur la date desservie, une seule fois. |

### V12 — Annonce et rappel par mail

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Nouvelle annonce cochée « Préparer aussi un mail », ou « Rappel par mail aux non-lecteurs ». |
| Calcul / décision | Fenêtre de rédaction ouverte PRÉREMPLIE (destinataires en copie cachée, objet, texte) ; l’envoi reste fait par la personne. |
| Exceptions | Personne sans adresse : signalée. Envoi entièrement automatique : décision A18. |
| Conséquences | — |
| Exemple | — |

## Espaces individuels

### E01 — Droits par poste et dossier administratif

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Page espace.html (connexion par code, sans mot de passe). |
| Calcul / décision | Droits réglés par Anthony pour chaque poste, ajustables par personne ; défaut prudent (feuilles de route, horaires, annonces, dossier, disponibilités). Modification sensible (identité, sécurité sociale, IBAN, mail) : validée par l’administration. |
| Exceptions | Une indisponibilité ne modifie jamais une décision de booking (conflit signalé). |
| Conséquences | Filtrage fait par le serveur. |
| Exemple | — |

### E02 — Factures des prestataires

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Facture déposée par un prestataire. |
| Calcul / décision | Déposée → transmise → validée / refusée → réglée. Rattachement par l’équipe à une tournée et à une ligne de budget ; « Ajouter au réel » AJOUTE le HT de la facture au réel de la ligne (jamais un remplacement), une seule fois, après confirmation montrant le calcul ; « Retirer le report » le soustrait (ligne vide avant le report : redevient vide). |
| Exceptions | Seulement une facture validée dont le HT est connu, avec l’accès financier. Tant que le report existe, ni la ligne ni le HT ne changent. Aucun paiement automatique. |
| Conséquences | Corrigé le 05/12/2026 (C1) : avant, le HT REMPLAÇAIT le réel déjà saisi. |
| Exemple | Ligne « Régie » réel 180 € + facture 250 € HT = 430 € ; retrait du report : 180 €. |

## Notes de frais

### N01 — Montants d’une dépense

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Dépense saisie. |
| Calcul / décision | Un ou plusieurs taux (HT / taux / TVA / TTC) ; un montant manquant se déduit si deux valeurs sont connues ; TVA absente jamais inventée (« non déterminée »). Devise : montant en euros = TTC × taux de conversion saisi. |
| Exceptions | Remboursable = TTC en euros par défaut, modifiable ; la TVA récupérable change le coût budgété (HT), pas le remboursement. |
| Conséquences | — |
| Exemple | TTC 120 €, taux 20 % → HT 100 €, TVA 20 €. |

### N02 — Déplacements sans double compte

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Frais de déplacement. |
| Calcul / décision | Essence et péages réels d’abord ; indemnités kilométriques au barème des Réglages seulement. |
| Exceptions | Frais réels et indemnités refusés ensemble sur un même trajet ; même dépense saisie deux fois signalée. |
| Conséquences | — |
| Exemple | — |

### N03 — Circuit de validation et avances

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Note de frais. |
| Calcul / décision | Brouillon → soumise → à corriger / validée / refusée → partiellement remboursée → remboursée ; une dépense ne s’ajoute qu’à une note de la même personne, encore en brouillon ou à corriger ; lignes acceptées ou refusées avec motif ; avances déduites ; reste à rembourser ou à restituer. |
| Exceptions | Note validée : non supprimable ; ses dépenses ne changent plus (sauf valideur). |
| Conséquences | Dépenses validées reportées au budget des dates (G11). |
| Exemple | — |

### V06 — Note de frais en un seul PDF

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Bouton « PDF complet » d’une note. |
| Calcul / décision | Page de la note (identification, période, tableau numéroté HT / TVA / TTC / retenu, totaux, avances, validation), puis les justificatifs dans l’ordre EXACT des lignes, chacun titré « Ligne n ». PDF repris page à page ; photo JPG / PNG sur une page. |
| Exceptions | Format non intégrable (HEIC, WEBP…), PDF protégé ou illisible : page « Ligne n » qui le signale, jamais omis en silence. |
| Conséquences | — |
| Exemple | Note de 3 dépenses dont une photo HEIC : 1 page de note + justificatifs 1 et 3 + page « Ligne 2 : format HEIC non intégrable ». |

## Paie

### P01 — Récapitulatif des embauches

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Lignes de salaire des budgets des dates. |
| Calcul / décision | Une ligne par salarié et par date ; brut = nombre × montant unitaire ; coût prévisionnel du budget, définitif saisi ou importé. |
| Exceptions | Personne sur facture : à part, sans bulletin. Aucun barème social calculé. Sélection possible par tournée. |
| Conséquences | Frais de bulletin : 20,30 € par salarié et par date (réglable), jamais répartis entre dates. |
| Exemple | — |

### P02 — Échanges avec Movinmotion

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Export et import. |
| Calcul / décision | Export par recrutement (référence MATRICE-<ligne>) ; réimport des coûts définitifs, jamais deux fois. |
| Exceptions | Pas d’API publique : colonnes à aligner sur la matrice officielle (A28). |
| Conséquences | Suivi à embaucher → … → payée ; aucun paiement automatique. |
| Exemple | — |

## Messagerie

### M01 — Comptes et confidentialité

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Comptes Gmail et IMAP / SMTP. |
| Calcul / décision | Identité proposée = adresse qui a reçu le message ; conversation commune à tous les comptes, sans doublon. Conversation d’un compte personnel visible de son titulaire ; rattachée à une fiche : lisible par ceux qui ont droit à la fiche, jamais modifiable ni supprimable par eux. |
| Exceptions | Microsoft 365 : OAuth obligatoire (A26). |
| Conséquences | Un brouillon plus récent n’est jamais écrasé. |
| Exemple | — |

### M02 — Comptes IMAP : dossiers, actions groupées, recherche, contenu

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Compte IMAP / SMTP (OVH et fournisseurs standards). |
| Calcul / décision | Contenu complet relu sur le serveur à l’ouverture (aucun corps de mail copié dans la base). Dossiers : création, renommage, suppression seulement d’un dossier vide sans rôle ; actions groupées (lu, étoile, déplacer, rattacher) ; recherche dans tout l’historique d’un dossier. |
| Exceptions | Jamais de message effacé : déplacement seulement. Boîte de réception et dossiers à rôle (Envoyés, Corbeille…) ni renommés ni supprimés. |
| Conséquences | Pièces jointes non encore prises en charge à l’envoi : l’envoi est refusé avec un message (rien ne part). |
| Exemple | Dossier « Festivals » avec 3 messages : suppression refusée. |

### M03 — Envoi programmé

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Mail écrit depuis un compte IMAP / SMTP. |
| Calcul / décision | Jour et heure de Paris ; enregistré, puis envoyé par le serveur (tâche planifiée chaque minute) ; chaque envoi n’est pris qu’une fois. |
| Exceptions | Au moins une minute à l’avance ; annulable jusqu’à l’heure d’envoi ; un mail parti ne se modifie plus. Gmail : utiliser « Programmer l’envoi » de Gmail. |
| Conséquences | Échec : état « non parti » avec le motif et une notification. |
| Exemple | 15/01 à 09:30 (heure d’hiver) = 08:30 UTC. |

### V07 — Pièces jointes et transferts depuis un compte IMAP

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Mail envoyé depuis un compte ajouté (IMAP / SMTP) : nouveau, réponse ou transfert. |
| Calcul / décision | Pièces jointes envoyées réellement (fichier du poste, de MATRICE ou de Drive, 30 pièces et 25 Mo au plus) ; transfert : pièces d’origine reprises ; copie dans « Envoyés » ; noms accentués conservés. |
| Exceptions | Au-delà des limites : refus expliqué AVANT l’envoi. |
| Conséquences | Le refus pur et simple d’une pièce jointe n’existe plus. |
| Exemple | Réponse avec un PDF de 2 Mo : envoyée avec la pièce, copie dans « Envoyés ». |

### V08 — Plusieurs rédactions et brouillons

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Rédaction d’un mail. |
| Calcul / décision | Plusieurs fenêtres ouvertes en même temps, chacune avec son brouillon ; brouillon gardé aussi sur le serveur (repris sur un autre appareil) ; compte IMAP : brouillon copié dans « Brouillons » et retiré à l’envoi. Liste « Brouillons » : reprendre ou supprimer. |
| Exceptions | Seuls les brouillons créés par MATRICE sont retirés du serveur mail. |
| Conséquences | — |
| Exemple | — |

### V09 — Déplacer un mail par glisser-déposer

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Compte IMAP, ordinateur. |
| Calcul / décision | Un mail glissé sur un dossier y est déplacé (même action que « Déplacer… »). |
| Exceptions | Téléphone : « Déplacer… ». |
| Conséquences | — |
| Exemple | — |

### V10 — Réponse croisée (fil d’un compte, envoi depuis l’autre boîte)

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Réponse à une conversation IMAP envoyée avec l’identité de la boîte Gmail (ou l’inverse). |
| Calcul / décision | Le mail part comme une réponse (en-têtes de réponse repris) et la conversation reste reliée au même suivi. |
| Exceptions | Script Google v2.0.0 à redéployer. |
| Conséquences | — |
| Exemple | — |

## Campagnes Brevo

### B01 — Sélection et envoi

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Campagnes depuis le répertoire. |
| Calcul / décision | Critères (fonctions, étiquettes, localisation, jauges, projets, statuts) + inclusions / exclusions ; une adresse = un envoi ; exclusions expliquées. Envoi par Brevo seulement après saisie de « ENVOYER ». |
| Exceptions | Un modèle Brevo existant n’est jamais écrasé (copie). Listes Brevo depuis une sélection : désactivé (A27). |
| Conséquences | Désabonnements appliqués par Brevo. |
| Exemple | — |

### V13 — Sélection MATRICE vers Brevo

**Statut : Décision en attente**

| | |
|:----|:-----------------------|
| Quand | Sélection de destinataires dans Communication. |
| Calcul / décision | Export CSV de la sélection (aucun transfert) ; « Créer une liste Brevo » : nouvelle liste créée par le serveur avec les adresses retenues. |
| Exceptions | Création de liste refusée tant que le réglage brevo_listes_campagnes n’est pas activé : elle ajoute des contacts existants à une liste Brevo. |
| Conséquences | Décision A27. |
| Exemple | — |

## Notifications

### O01 — Canaux, fréquences et catégories

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Toutes les notifications. |
| Calcul / décision | Canal par catégorie (MATRICE, mail, les deux ; aucune = désactivée) ; récapitulatif immédiat, quotidien ou hebdomadaire. Catégories des nouveaux modules (ATA, tournées, disponibilités, invitations, notes de frais, validations, date confirmée à finaliser). |
| Exceptions | Script Google à redéployer pour les mails. |
| Conséquences | — |
| Exemple | — |

## Fonctionnement

### X01 — Heure de référence : Paris

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Toute date métier (aujourd’hui, échéances, date d’un mail, d’une facture, d’une tâche faite). |
| Calcul / décision | « Aujourd’hui » = jour de Paris, dans l’application, les fonctions serveur et la base. |
| Exceptions | Un script Google lit encore l’année dans son propre fuseau (incohérence I01). |
| Conséquences | Entre minuit et 2 h, aucune échéance ne bascule sur la veille. |
| Exemple | — |

### X02 — Montants et pourcentages

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Tout affichage. |
| Calcul / décision | Montants en euros au format français ; pourcentages par une seule fonction (« 50 % ») ; arrondi au centime. |
| Exceptions | Quelques écrans gardent leur propre formatage (I05). |
| Conséquences | — |
| Exemple | 1 234,56 € ; 5,5 %. |

### X03 — Saisies obligatoires et messages

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Toute fenêtre de saisie. |
| Calcul / décision | Champ obligatoire marqué *, refus avec message « Indique … », la fenêtre reste ouverte ; aucun message technique brut. |
| Exceptions | Restent : nom d’artiste vide refusé sans message (I06), messages bruts sur des pages publiques (I10). |
| Conséquences | — |
| Exemple | — |

### X04 — Terminer, clore, annuler : 5 secondes pour revenir

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Tâche faite ou annulée, suivi clos ou confirmé, date annulée ou sans suite. |
| Calcul / décision | L’élément reste visible 5 s avec « Annuler ». |
| Exceptions | Pas encore depuis la fenêtre de suivi ni « clore sans réponse » (I14). |
| Conséquences | Tâche faite : date et heure réelles enregistrées. |
| Exemple | — |

### X05 — Suppression

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Suppression d’une fiche. |
| Calcul / décision | Confirmation nommant l’élément et ses conséquences ; copie dans la corbeille (v2) ; fichiers stockés effacés après la ligne. |
| Exceptions | Pas de délai d’annulation (I15). |
| Conséquences | — |
| Exemple | — |

### X06 — Aucune fenêtre native du navigateur

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Toute confirmation ou saisie. |
| Calcul / décision | Fenêtres de l’application seulement. |
| Exceptions | — |
| Conséquences | — |
| Exemple | — |

### X07 — Liens directs, filtres persistants, ordre des dates, recherche par contact

**Statut : Anomalie restante**

| | |
|:----|:-----------------------|
| Quand | Décisions Q25, Q27, Q28, Q29. |
| Calcul / décision | Chaque fiche devrait avoir une adresse propre ; tous les filtres devraient être gardés ; dates futures d’abord sur les fiches ; structures retrouvées par le nom de leurs contacts. |
| Exceptions | Seule la fiche structure a une adresse propre (#structure=…). |
| Conséquences | Non réalisé : incohérences I18, I20, I21, I22. |
| Exemple | — |

### X08 — Pôles par identifiant permanent

**Statut : Anomalie restante**

| | |
|:----|:-----------------------|
| Quand | Tâches et automatismes du pôle Booking. |
| Calcul / décision | Le pôle devrait avoir un identifiant indépendant de son nom. |
| Exceptions | Aujourd’hui reconnu par son nom : NE PAS RENOMMER « Booking ». |
| Conséquences | Incohérence I31. |
| Exemple | — |

## Dates

### K01 — Dates « Option Artiste » et « Confirmée Artiste »

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date posée directement par l’artiste, sans L’ArtBoristerie. |
| Calcul / décision | Visible partout dans le planning (Booking, carte, Ticketing, Communication, exports). |
| Exceptions | Jamais dans les montants de L’ArtBo (cachets confirmés, Production, factures, commissions, rappels). |
| Conséquences | — |
| Exemple | Concert « Confirmée Artiste » à 2 000 € : n’apparaît pas dans le total des cachets confirmés. |

### K02 — Dates en option dans Production

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Dates « Option Salle » ou « Option Festival ». |
| Calcul / décision | Listées dans Production avec leur statut ; budget prévisionnel préparable. |
| Exceptions | Jamais comptées comme confirmées (montants, nombre de dates, relances). |
| Conséquences | — |
| Exemple | — |

## Spectacles

### K03 — Spectacles d’un artiste

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Artiste avec plusieurs spectacles. |
| Calcul / décision | Une date peut être rattachée à un spectacle de son artiste ; nouvelle date : le seul spectacle actif, ou celui par défaut de l’artiste, est présélectionné. |
| Exceptions | Dates existantes : aucune attribution automatique. |
| Conséquences | Jamais de duplication d’artiste pour un spectacle. |
| Exemple | — |

## Exports

### K08 — Export Excel des suivis

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Suivi › Exporter. |
| Calcul / décision | Filtres actifs repris ; une ligne par personne destinataire ou en copie d’un mail du suivi ; sinon une adresse cherchée dans un ordre strict (contact étoilé, programmation…). |
| Exceptions | Contacts exclus de la prospection jamais exportés. |
| Conséquences | Statuts en français. |
| Exemple | — |

### K09 — Export des dates

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Booking › Exporter. |
| Calcul / décision | Filtres, format (.xlsx ou CSV), code postal et ville du lieu de représentation ; options « Cachet HT » et « Montant HT après commission ». |
| Exceptions | Un seul artiste à la fois (incohérence I24). |
| Conséquences | — |
| Exemple | — |

## Communication

### K13 — Boucle communication

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Date en production. |
| Calcul / décision | Date d’envoi de la boucle saisie, corrigée ou effacée à la main ; statut du mail préparé affiché à part. |
| Exceptions | Un brouillon ne vaut pas envoi ; saisir la date n’envoie rien. |
| Conséquences | — |
| Exemple | — |

## Montants inconnus

### V01 — Cachet inconnu : aucun montant calculé à 0 €

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Ligne de facturation dont le montant dépend du cachet (acompte ou solde en %, commission de L’ArtBo, part du partenaire) alors que le cachet est vide. |
| Calcul / décision | Montant « à renseigner » (vide), jamais 0 € ; avertissement sous les lignes de la date. La taxe CNM sans base reste « à renseigner ». |
| Exceptions | Montant saisi à la main : gardé tel quel. Pennylane refuse de créer une facture d’un montant inconnu. |
| Conséquences | Corrigé le 05/12/2026 (C5) : avant, un acompte de 30 % d’un cachet vide valait 0 €. |
| Exemple | Cachet vide, acompte 30 % : « à renseigner » ; cachet saisi 3 000 € : 900 €. |

## Montants figés

### V02 — Ligne hors résultat dont le montant est figé

**Statut : Corrigée**

| | |
|:----|:-----------------------|
| Quand | Résultat clôturé ; ligne de facturation marquée « hors résultat » ou « encaissée ailleurs ». |
| Calcul / décision | Le montant calculé peut être figé (enregistré à l’identique) même résultat clôturé ; toute autre modification reste refusée. |
| Exceptions | Montant différent du calcul : refusé. |
| Conséquences | Corrigé le 05/12/2026 (C4) : avant, figer ce montant était refusé après clôture. |
| Exemple | — |

## Interface

### V15 — Barre d’onglets qui défile

**Statut : Appliquée**

| | |
|:----|:-----------------------|
| Quand | Écran trop étroit pour tous les onglets. |
| Calcul / décision | Flèches ‹ › nommées pour faire défiler ; l’onglet actif est toujours ramené à l’écran. |
| Exceptions | — |
| Conséquences | — |
| Exemple | — |

# Ce qui reste à faire

## Anomalies restantes (le code ne respecte pas encore la règle)

- **K15 — Paiement d’une ligne hors calcul après clôture** : Anomalie connue depuis la v1.51 ; correction à décider.
- **X07 — Liens directs, filtres persistants, ordre des dates, recherche par contact** : Non réalisé : incohérences I18, I20, I21, I22.
- **X08 — Pôles par identifiant permanent** : Incohérence I31.

## Décisions en attente

- **V04 — État d’une ligne de budget** : Décision attendue : définition d’« engagé » (bon de commande signé ? devis accepté ?) — proposée ici à partir des pièces existantes.
- **G17 — Corrections historiques de TVA (autoliquidation « L’ArtBo → Ricardo »)** : Aucune donnée corrigée sans accord (A1, A2).
- **V03 — Taux de TVA vide sur une date** : Décision attendue : garder 5,5 % par défaut, ou exiger un taux avant toute facture (document des décisions, point « TVA par défaut »).
- **G19 — Prix du carburant automatique et HT / TTC** : Décisions A7 (HT ou TTC) et A8 (source automatique).
- **V14 — Correction des rattachements historiques** : Décision A29.
- **V13 — Sélection MATRICE vers Brevo** : Décision A27.

## Règles obsolètes (ne plus appliquer)

- **F05b — Ancienne règle du solde (cession − acomptes facturés seulement)** : Remplacée le 10/11/2026 par F05.
- **F06b — Acompte « caduc » quand le solde est facturé** : Remplacée le 10/11/2026 par F06.
- **S01b — Compte sans profil = tous les droits** : Remplacée le 04/12/2026 par S01.

# Incohérences : état au 04/12/2026

Les 38 incohérences du livret précédent (écarts relevés dans CONVENTIONS.md), revérifiées dans le code, puis les constats du chantier v2.

| Réf. | Sujet | Constat d’origine | État | Vérification du 04/12 | Règle |
|---|---|---|---|---|---|
| I01 | Fuseau (script Google) | Code.gs lit l’année avec new Date().getFullYear() (fuseau du projet Google). | Anomalie restante | Toujours présent (Code.gs, ligne 975). | X01 |
| I02 | Affichage des dates | 10 recodages manuels de dates et 3 toLocaleDateString. | Anomalie restante | Encore présents (budget.js, exports.js, fiche.js, forms.js, calendars.js…). | X01 |
| I03 | Date longue | prospection.js écrit « lundi 1 mars » (sans « 1er ») ; SQL avec majuscule. | Anomalie restante | Toujours présent (prospection.js, longDate). | X01 |
| I04 | Saisie des dates | Pages publiques : champs date natifs ; Salariés : dates tapées en ISO. | Anomalie restante | Toujours présent (rh.js ; employees.js « 2026-09-12_25 »). | X01 |
| I05 | Formatage des montants | contract.js et quelques vues comptables formatent à part. | Anomalie restante | Toujours présent (contract.js). | X02 |
| I06 | Nom d’artiste vide | La fiche artiste refuse un nom vide sans message. | Anomalie restante | Toujours présent (forms.js, editProject : return false sans toast). | X03 |
| I07 | Champs RH obligatoires | Obligatoires sur la page publique, ignorés dans la fenêtre Salarié. | Anomalie restante | Toujours présent (seul le compteur les utilise). | X03 |
| I08 | Clé des brouillons | Toutes les « Nouvelle tâche » partagent le même brouillon ; trois mécanismes coexistent. | Anomalie restante | Toujours présent (drafts.js). | X03 |
| I09 | Brouillons à risque moyen | Rattacher la conversation, réponse / transfert, prospection d’une même structure… | Anomalie restante | Liste d’Anthony, non traitée. | X03 |
| I10 | Messages bruts | Messages techniques affichés tels quels (fiche, RH, artiste, Réglages). | Anomalie restante | Toujours présent (fiche.js, rh.js, artiste.js : error.message). | X03 |
| I11 | Échecs silencieux | removeWhere, suppression de liens, refreshFor sans message d’échec. | Anomalie restante | Toujours présent (data.js removeWhere). | X03 |
| I12 | Deux voies de création | Deux voies pour un suivi, deux formulaires de contact. | Anomalie restante | Toujours présent. |  |
| I13 | Statut de suivi | Annuler et relances restaurées seulement depuis le sélecteur. | Anomalie restante | Toujours présent (fenêtre de suivi sans saveLinger). | X04 |
| I14 | Annulation 5 s | Fenêtre de suivi et « clore sans réponse » sans « Annuler ». | Anomalie restante | Toujours présent. | X04 |
| I15 | Suppression | Artiste et date : nettoyage non vérifié ; aucun délai d’annulation. | Anomalie restante | Délai toujours absent ; la corbeille v2 (non en production) garde une copie. | X05 |
| I16 | Éléments orphelins | Membres, journal d’un artiste, événements d’une structure restent après suppression. | Décision en attente | Nettoyage à décider. | X05 |
| I17 | Navigation | Plusieurs actions changent d’écran sans go() ; retour navigateur sans nettoyage du brouillon. | Anomalie restante | Toujours présent (actions.js : S.view = …). | X07 |
| I18 | Liens directs | Aucune adresse propre par fiche (Q25). | Anomalie restante | Seule la fiche structure a une adresse (#structure=…). | X07 |
| I19 | Recherche | tagpicker.js a sa propre normalisation. | Anomalie restante | Toujours présent. |  |
| I20 | Recherche des structures | Pas de recherche par contact, tag, téléphone (Q29). | Anomalie restante | Toujours présent. | X07 |
| I21 | Filtres persistants | Seuls année, artistes, inactifs et « Pour » sont gardés (Q27). | Anomalie restante | Toujours présent. | X07 |
| I22 | Ordre des dates sur les fiches | Tout est décroissant (Q28 : futures d’abord). | Anomalie restante | Toujours présent. | X07 |
| I23 | Listes longues | Suivi coupe à 500 sans message. | Anomalie restante | Toujours présent (views/suivi.js). |  |
| I24 | Export des dates | exportShows n’accepte qu’un artiste. | Anomalie restante | Toujours présent. |  |
| I25 | Acompte après solde envoyé | Un acompte pouvait être modifié après l’envoi du solde. | Corrigée | Corrigé v1.61.1 (changeBlocked : retrait seulement). | F07 |
| I26 | Cachet changé dans le tableau | Le tableau Production remettait à zéro les montants saisis. | Corrigée | Corrigé (afterFeeChange : question conserver / recalculer). | F11 |
| I27 | Compte d’encaissement vide | Affiché « L’ArtBo » et compté sur le compte dédié. | Corrigée | Corrigé (« Non renseigné », compté à part). | F12 |
| I28 | Mode des dates passées | Le changement de mode de l’artiste fait suivre toutes les dates non manuelles. | Corrigée | Corrigé le 05/12/2026 (v1.100.0, v2_19 C3) : seules les dates à venir non engagées et non manuelles suivent. | F16 |
| I29 | Délais en dur | 10 jours écrits en dur à 4 endroits. | Corrigée | Corrigé v1.64 (délais réglables). | G06 |
| I30 | Pôles | Pôle reconnu par son nom (« Booking »). | Anomalie restante | Toujours présent : ne pas renommer « Booking ». | X08 |
| I31 | Clés étrangères | 8 liens sans clé étrangère dans la base. | Anomalie restante | Toujours présent ; migration à valider (§7.8). |  |
| I32 | Protections base | Fonctions sans search_path ; pg_net dans public ; mots de passe compromis non bloqués. | Anomalie restante | Non revérifié en production (lecture des réglages Auth par Anthony, R15). |  |
| I33 | Secrets | Déplacement des secrets dans le coffre non fait. | Anomalie restante | Plans S2 / S3 (R15_securite.md). |  |
| I34 | Historique des migrations | Dépôt et historique Supabase non alignés ; schema.sql incomplet. | Anomalie restante | Toujours présent. |  |
| I35 | Architecture | Cycle d’imports entre modules. | Anomalie restante | Toujours présent. |  |
| I36 | Doublons de code | r2, num, addDays, esc… recopiés. | Anomalie restante | Toujours présent. |  |
| I37 | Version des scripts Google | ping ne renvoyait que le compte. | Corrigée | Corrigé (ping renvoie SCRIPT_VERSION, indicateur dans Réglages). |  |
| I38 | Tests | Scripts de test hors dépôt. | Corrigée | Corrigé : tests dans le dépôt (tests/), contrôle GitHub « tests ». |  |
| V1 | TVA des commissions | TVA absente remplacée sans le dire par 20 % (570 € affichés 684 €). | Corrigée | Calcul corrigé v1.84 ; 19 commissions historiques à qualifier (A1). | G16 |
| V2 | TVA des parts partenaire | 15 parts sans TVA notée. | Décision en attente | Règle « partenaire → L’ArtBo : 20 % » à décider (A2, A3). | G17 |
| V3 | Commissions françaises sans TVA | 6 commissions booking émises sans TVA notée. | Décision en attente | À confirmer par le TTC de Pennylane après mise en production. | G16 |
| V4 | Rattachement des mails | La règle d’adresse rattachait au seul suivi ouvert de la structure. | Corrigée | Règle corrigée v1.85 ; 34 conversations douteuses (15 erreurs certaines, 19 suspicions) non modifiées (A5). | H09 |
| V5 | Inventaire des 23 demandes | Déclaré introuvable par erreur. | Corrigée | Retrouvé dans les pièces jointes ; contrôle fait (R07). |  |
| V6 | Comptes sans profil | « Sans profil = tous les droits ». | Corrigée | Décision du 04/12 : aucun droit sans profil ; comptes existants : profil Administrateur (v1.96). | S01 |
| V7 | Agendas partagés | Deux projets sur un même agenda pouvaient modifier les événements l’un de l’autre. | Corrigée | Corrigé v1.96 (marque du projet, A32). | H13 |

# Carte de couverture : demandes du cahier → règles

Chaque demande citée par au moins une règle, avec les règles qui la décrivent. Une demande absente de cette carte n’a pas de règle métier propre (fonction d’interface, document, essai) : voir le tableau de suivi des 96 demandes.

| Demande | Règles |
|---|---|
| R08 | H04 |
| R10 | F08, G16 |
| R11 | G18 |
| R12 | G18 |
| R13 | G18 |
| R14 | G11, G18, T05 |
| R15 | S06 |
| R16 | S06 |
| R17 | S06, X05 |
| R18 | S06 |
| R19 | S06 |
| R20 | H13 |
| R21 | H13 |
| R22 | H13 |
| R23 | G13 |
| R24 | G13, G15 |
| R25 | G13 |
| R26 | G13, G14 |
| R27 | G13, G14 |
| R28 | G12 |
| R31 | M01 |
| R32 | M01 |
| R33 | M01, M02 |
| R34 | M01 |
| R35 | M01 |
| R36 | M01, M03 |
| R37 | M01, M02 |
| R38 | H09, M01 |
| R39 | M01, M02 |
| R40 | H04 |
| R41 | B01 |
| R42 | B01 |
| R43 | B01 |
| R44 | B01 |
| R45 | B01 |
| R46 | B01 |
| R47 | B01 |
| R49 | T01 |
| R50 | T02 |
| R51 | T03 |
| R52 | T03 |
| R53 | T03 |
| R54 | T03 |
| R55 | T03, T05 |
| R56 | T03 |
| R57 | T03 |
| R60 | T04 |
| R64 | E01 |
| R65 | E01 |
| R66 | E01 |
| R68 | G11, E02 |
| R69 | N01 |
| R70 | N01 |
| R72 | N02 |
| R73 | N03 |
| R76 | P01 |
| R77 | P01 |
| R78 | P01 |
| R79 | P01, P02 |
| R80 | P01 |
| R82 | O01 |
| R83 | O01 |

# Annexe — références techniques

| Réf. | Règle | Références |
|---|---|---|
| F01 | Taux de commission de L’ArtBoristerie | showCommissionPct, payAmount (js) ; payment_amount_for, on_show_confirmed (SQL) ; pctCommission (fonction pennylane) — CONVENTIONS §6.3 ; corrigé v1.46 (plus de 15 / 0 en dur). |
| F02 | Une commission facturée ou versée ne change plus | freezeOnEmit, changeBlocked (js/calc.js) ; show_payments_freeze (SQL) — §6.3, §6.4. |
| F03 | Commission de production : un total dû et des versements | commissionState, transfersOf (js) ; commission_transfers (SQL, migration v1.43) — §6.3 lot D1. |
| F04 | Acompte par défaut | defaultAcompte (js) ; default_acompte_for (SQL) — §6.4 ; décisions Q3, Q4 et 04/11/2026. |
| F05 | Montant du solde | soldeDue, payAmount, rebalanceSolde (js) ; payment_amount_for (SQL) ; montantAttendu (pennylane/regles.ts) — décision du 10/11/2026 (v1.61.1). |
| F05b | Ancienne règle du solde (cession − acomptes facturés seulement) | CONVENTIONS §6.4 « règle remplacée ». |
| F06 | Acompte prévu non facturé | acompteRetire, changeBlocked (js) ; reminder_candidates (SQL) — v1.61.1. |
| F06b | Acompte « caduc » quand le solde est facturé | CONVENTIONS §6.4 « règle remplacée ». |
| F07 | Solde déjà envoyé : rien ne le modifie | changeBlocked (js/calc.js) ; shows_frozen_guard, show_payments_emitted_guard (SQL). Anomalie « acompte modifiable après envoi du solde » de §6.4 : corrigée (v1.61.1). |
| F08 | Montant d’une facture émise = montant réellement facturé | freezeOnEmit, figerMontant (js) ; show_payments_freeze (SQL) — §6.4 lot D1 ; R10 (v1.84). |
| F09 | Déverrouiller pour corriger une facture émise | canFixInvoice, fixInvoice (js) ; facture_corriger, facture_corrections (SQL) — v1.68 ; régime de TVA v1.84. |
| F10 | Jamais de seconde facture pour une ligne déjà émise | isInvoiced (js) ; pennylane action invoice (« emise ») — corrigé v1.45.2. |
| F14 | Avoirs Pennylane | pennylane_avoirs (SQL) ; fonction pennylane sync — v1.69 (L1), v1.71 (L2b). |
| F15 | Paiement repris de Pennylane | fonction pennylane (regles.ts) — §6.23, §6.24. |
| K10 | Rattachements manuels et virements groupés | §6.25 (v1.71). |
| F11 | Changement du cachet | afterFeeChange (js/actions.js, crochet change:shows.fee_ht) — anomalie « le tableau Production remet à zéro » de §6.5 : corrigée. |
| F12 | Compte d’encaissement « Non renseigné » | accountOf (js/budget.js, unassignedDone / unassignedTodo) ; écran Factures « Non renseigné » — anomalie §6.6 corrigée. |
| F13 | Encaissements et remboursements réels | reglements, reglement_annuler (SQL) ; mouvementsOf, resteDu (js) — v1.70 (L2a). |
| F16 | Mode booking ou production d’une date | project_mode_to_shows (SQL, v2_19) ; message « N dates gardent leur mode » (js/forms.js) — §6.7, décision Q10 ; essai tests/outils/risques-v219-pg.sh (C3). |
| F17 | Booking : L’ArtBoristerie n’est qu’agent | tracked (js) — §6.7 lot C1. |
| F18 | Production L’ArtBo : contrats Production et Co-Production | isProductionShow (js/production-budget.js) — §6.7 Q11. |
| F19 | Trois indicateurs financiers jamais additionnés | financeOf (js) — §6.11. |
| F20 | Rémunération et commission en coréalisation | corea.js, commissionBase (js) ; payment_amount_for (SQL) ; baseCommission (pennylane) — §6.12. |
| F21 | Coproduction : résultat partagé et clôture | productionBudget, coprodSplit, coprodClose (js) ; close_result, reopen_result (SQL) — §6.12, §6.19. |
| K14 | Recettes complémentaires de coproduction | §6.12 (28/10/2026). |
| K15 | Paiement d’une ligne hors calcul après clôture | §6.12 anomalie 2. |
| F22 | Taxe CNM | cnmDue, cnmRate (js) — §6.13. |
| G01 | Annuler une date engagée | annulations, annulations_journal (SQL) ; annulation-regles.js — §6.26 (v1.72, L3). |
| G02 | Suivi et clôture des régularisations | annulation_cloturer, annulation_suivi (SQL) — §6.27 (v1.73). |
| G03 | Commission et indemnité d’une date annulée | §6.28, §6.29 (v1.74, L5, L6). |
| G04 | Coproduction ou coréalisation annulée | §6.31 (v1.74, L8). |
| K11 | Avenant d’annulation | §6.32 (v1.74, L9). |
| G05 | Reporter une date | shows_report_guard (SQL) — §6.30 (v1.74, L7). |
| G06 | Délais des rappels et relances | DELAY_RULES, WEEKEND_RULES (js/reminders.js) ; delais_dossier, reminder_candidates (SQL) — v1.64 ; ancienne anomalie « 10 jours en dur à 4 endroits » : corrigée. |
| G07 | Factures à envoyer et impayées | sendDue, paidTitle (js) ; generate_reminders (SQL) — §6.8. |
| G08 | Commission à virer | §6.8 Q14 ; corrigé côté serveur v1.46. |
| G09 | Dépenses réelles et fichier COST€ | §6.9, Q8, Q9. |
| G10 | Coût à renseigner | isMissingCost, missingCostLines (js/budget.js) — 07/11/2026. |
| G11 | Reports automatiques vers les budgets (sans double compte) | trajets.js, tournees.js (transportBudget, upsertBudget), ndf.js (reporterBudget), espaces.js (espRattacher) — R14, R68 (04/12/2026). |
| K04 | Budget type d’une date | §6.18. |
| K05 | Tarif selon la jauge ouverte (petite jauge ≤ 300 places) | §6.18 ; décision du 04/11 (point 10 des 23 demandes). |
| K06 | Cachet ou facture, frais de bulletin | §6.18 v1.67. |
| K07 | CNM à renseigner | §6.18 (25/11/2026). |
| V04 | État d’une ligne de budget | etatLigne, ETATS_LIGNE (js/budget.js). |
| V05 | Le prévu est conservé au premier réel | gardePrevu (js/budget.js). |
| G12 | Break retenu | breakRetenu, productionBreaks (js/break.js) — R28 (04/12/2026) ; §6.19. |
| G13 | Relevés des ventes et recettes | ticketing-regles.js, billetterie.js — R23–R27 (v1.86). |
| G14 | Résultats prévisionnel, actualisé et réel | resultatsBilletterie (js/billetterie.js), fraisBilletterie (js/production-budget.js) — R26, R27. |
| G15 | Catégories tarifaires d’une date non produite | tarifsDe, lireCategories (js/billetterie.js) — R24 (04/12/2026). |
| G16 | TVA déterminée par les parties | tva-regles.js ; R10 (v1.84). Corrections historiques : décisions A1, A2. |
| G17 | Corrections historiques de TVA (autoliquidation « L’ArtBo → Ricardo ») | Journal des décisions A1, A2 ; 09_TVA_corrections_proposees. |
| V03 | Taux de TVA vide sur une date | js/views/production.js (data-tva-defaut). |
| G18 | Coût d’un trajet | trajets-regles.js, trajets.js — R11–R14 (v1.85). |
| G19 | Prix du carburant automatique et HT / TTC | Journal A7, A8. |
| H01 | Structure inactive | structures.inactive_at ; onlyInactive, relancesSuspended (js/selectors.js) — §6.15, §6.17. |
| H02 | Exclusion de la prospection (liste d’opposition) | set_prospection, prospection_memoire (SQL) — §6.15 (09/11/2026). |
| H03 | Contact rattaché à plusieurs structures | contact_structures (SQL) — §6.15. |
| H04 | Lieu du concert : un seul champ | R08, R40 (v1.83). |
| H05 | Import Excel des structures et contacts | import-regles.js — §6.36 (v1.81). |
| H06 | Artistes d’une prospection | §6.14, §6.17. |
| H07 | Relances de prospection | cancelAutoRelances (js) — §6.8. |
| H08 | Destinataires, copies et interlocuteur | recipients.js — §6.16, §6.17. |
| H09 | Rattachement des mails aux dossiers | mail_link_thread (SQL) — R38 (v1.85) ; tableau privé 08. |
| H10 | Vérification des liens avant l’envoi | §6.35 (v1.78). |
| K12 | Boîte anthony@ réservée à son titulaire | §6.22. |
| V14 | Correction des rattachements historiques | supabase/operations/2026-12-05_rattachements_correction.sql et _retour.sql — essais R8-1 à R8-7. |
| H11 | MATRICE fait référence pour Brevo | brevo-sync/regles.ts — §6.15 (16/11/2026). |
| H12 | Lecture des agendas des artistes | cal-sync — §6.21. |
| H13 | Écriture dans les agendas des artistes | agenda-ecrire/regles.ts, AgendaEcriture.gs — R20–R22 (v1.91), A32 (v1.96). |
| H14 | Structure administrative de l’artiste = référence | §6.20 (v1.60). |
| S01 | Profils et droits | mes_droits, droit, projets_ok (SQL v2_10, v2_16) ; droits-regles.js. Ancienne règle « sans profil = tous les droits » : obsolète (S01b). |
| S01b | Compte sans profil = tous les droits | v1.90 → v1.96. |
| S02 | Éléments sans projet (A30) | projets_ok (SQL v2_16) ; projetAutorise (js). |
| S03 | Confirmer une date sans droit financier (A31) | shows_confirmer_guard, confirmation_a_finaliser (SQL v2_16) ; confirm-flow.js. |
| S04 | Montants des notes de frais confidentiels (A33) | politiques ndf_* et journal_modifs (SQL v2_16). |
| S05 | Paramètres opérationnels sans tous les Réglages (A34) | reglage_operationnel (SQL v2_16) ; REGLAGES_OPERATIONNELS (js). |
| S06 | Double authentification, historique, corbeille, sauvegarde | R15–R19 (v1.90). |
| V11 | Régisseur sans accès financier | tournee_couts, tournee_publications_logistique (SQL v2_20) ; js/tournees.js — essais S1–S3 (regisseur-v220-pg.sh) et e2e §9. |
| T01 | Journées, horaires et fuseaux | tournees-regles.js — R49 (v1.88). |
| T02 | Incompatibilités signalées | conflits, controleTransport, controleChambres — R50. |
| T03 | Documents, contacts et étapes | tournees.js, feuille-rendu.js — R51–R57 (v1.97). |
| T04 | Confidentialité des feuilles de route | R60 (v1.88). |
| T05 | Repas, hébergements et déplacements vers les budgets | montantTransport, montantsHebergement (js/tournees-regles.js), reelNdfLie (js/ndf-regles.js) ; gardes SQL v2_19 — R55, R14. |
| V12 | Annonce et rappel par mail | mailAnnonce (js/tournees.js). |
| E01 | Droits par poste et dossier administratif | R64–R66 (v1.89). |
| E02 | Factures des prestataires | prestataire_facture_reporter (SQL, v2_19) ; reportAjoute (js/espace-regles.js) — R68. |
| N01 | Montants d’une dépense | ndf-regles.js — R69, R70 (v1.87). |
| N02 | Déplacements sans double compte | R72. |
| N03 | Circuit de validation et avances | ndf_notes_guard (SQL) — R73. |
| V06 | Note de frais en un seul PDF | construirePdfNote (js/ndf-pdf.js, pdf-lib 1.17.1 MIT) — essais N74 (tests/static/ndf-pdf.mjs). |
| P01 | Récapitulatif des embauches | paie-regles.js — R76–R80 (v1.94, v1.98). |
| P02 | Échanges avec Movinmotion | R79. |
| M01 | Comptes et confidentialité | R31–R39 (v1.92). |
| M02 | Comptes IMAP : dossiers, actions groupées, recherche, contenu | mail-imap (index.ts, regles.ts) ; messagerie-imap.js ; v2_17 — R33, R37, R39 (v1.99.0). |
| M03 | Envoi programmé | mail_brouillons, mail_envois_dus (SQL v2_17) — R36 (v1.99.0). |
| V07 | Pièces jointes et transferts depuis un compte IMAP | mail-imap (regles.ts, index.ts) — essais P1–P19 (Dovecot de test), mail-imap.mjs. |
| V08 | Plusieurs rédactions et brouillons | compose, brouillonServeur (js/mailbox.js) ; table mail_brouillons. |
| V09 | Déplacer un mail par glisser-déposer | deplacerVers (js/messagerie-imap.js). |
| V10 | Réponse croisée (fil d’un compte, envoi depuis l’autre boîte) | compose_ mode « croise » (Prospection.gs), enTetesReponse (js/messagerie-multi.js). |
| B01 | Sélection et envoi | R41–R47 (v1.93). |
| V13 | Sélection MATRICE vers Brevo | campSelectionCsv, campSelectionListe (js/campagnes.js) ; brevo-campagnes « liste_depuis_selection ». |
| O01 | Canaux, fréquences et catégories | R82, R83 (v1.86, v1.95, v1.96). |
| X01 | Heure de référence : Paris | today() (js/utils.js) — §1.2. |
| X02 | Montants et pourcentages | eur, eur2, pct (js/utils.js) — §2. |
| X03 | Saisies obligatoires et messages | §3.2, §3.6. |
| X04 | Terminer, clore, annuler : 5 secondes pour revenir | saveLinger — §4.3, Q17. |
| X05 | Suppression | §4.4 ; corbeille R17. |
| X06 | Aucune fenêtre native du navigateur | §4.5 (0 occurrence, contrôle statique). |
| X07 | Liens directs, filtres persistants, ordre des dates, recherche par contact | §4.8, §5. |
| X08 | Pôles par identifiant permanent | §6.10, Q16. |
| K01 | Dates « Option Artiste » et « Confirmée Artiste » | viaArtbo (js/constants.js) — §6.14. |
| K02 | Dates en option dans Production | §6.18 v1.67. |
| K03 | Spectacles d’un artiste | defaultSpectacleId (js/selectors.js) — §6.18. |
| K08 | Export Excel des suivis | §6.33 (v1.75). |
| K09 | Export des dates | §6.34 (v1.76). |
| K13 | Boucle communication | §6.8 (v1.56.8). |
| V01 | Cachet inconnu : aucun montant calculé à 0 € | payAmount (js/calc.js), payment_amount_for (SQL v2_19), fonction pennylane — essais C5 (risques-v219-pg.sh) et risques-calcul-v2. |
| V02 | Ligne hors résultat dont le montant est figé | result_lock_payments (SQL v2_19) — essai C4. |
| V15 | Barre d’onglets qui défile | ongletsVisibles (js/app.js) — essais accessibilite-v2. |

# R07 — Les 23 anciennes demandes (cahier §7) : contrôle point par point au 04/12/2026

Source : « MATRICE — Inventaire des 23 demandes (v1.64.0) », 19/11/2026, fourni par Anthony (pièce jointe de la conversation ;
déclaré introuvable à tort le 03/12, retrouvé le 04/12). État d'alors repris, mis à jour avec les versions v1.64 à v1.95.1.
« Non-régression » : la suite complète des essais automatiques (601 essais, v1.95.1) passe, essais d'origine compris.

| N° | Demande | État 19/11 (v1.64) | État 04/12 (v1.95.1) | Preuve | Reste |
|---|---|---|---|---|---|
| 1 | Majuscule automatique à chaque mot (nom, prénom, société) | Absente | **Réalisée** | v1.66.6, v1.66.7, v1.66.8 (lettre corrigée respectée, Safari) ; `e2e/majuscules-v1666.spec.js` | Safari / iPhone réels non vérifiés |
| 2 | Rattacher depuis une structure un contact d'une autre structure | Réalisée | Réalisée | v1.54.0 ; `structures-contacts-v154` | — |
| 3 | Projets les plus utilisés en premier dans les sélections | Réalisée | Réalisée | v1.39, v1.56 ; `suite-v156` | les listes de l'onglet Projets et de Production restent alphabétiques (ce sont des listes, pas des sélections) |
| 4 | Structures fermées : « Inactif » sans suppression | Réalisée | Réalisée | v1.54, v1.56, v1.60.2 | — |
| 5 | Budget de production type ; « Où est mon break ? » | Réalisée | Réalisée | v1.57, v1.58 ; `spectacles-v157`, `breaks-v158` | v2 : break repris dans Ticketing (R28, en cours) |
| 6 | Copies : adresses de la structure et adresses saisies | Réalisée | Réalisée | v1.55, v1.60.2, v1.60.3 | — |
| 7 | « Option / Confirmée artiste » hors des finances | Réalisée | Réalisée | v1.53 ; `corrections-v153` | — |
| 8 | Désélectionner l'artiste ; aucun artiste imposé d'un onglet à l'autre | Réalisée (Q26) | Réalisée | v1.53, v1.56 | filtre propre à chaque onglet : contraire à Q26, non fait |
| 9 | Défauts visuels déjà signalés | Impossible à vérifier | Corrections v1.56, v1.60.2, **v1.68.1** (police des mails sur Safari) | `visuel-v1602` | **liste des signalements à fournir** pour dire ce qui reste |
| 10 | Budget type par artiste ; coût du bulletin ; artiste / technicien ; musicien / multi-instrumentiste ; jauge ≤ ou > 300 | Partielle | **Réalisée** | v1.57, **v1.67** (rôles, cachet ou facture, bulletins Movinmotion ajustables) ; petite jauge = jusqu'à 300 places incluses (décision du 04/11/2026) ; `budgets-cachet-facture-v167` | budget type des Réglages : ancien modèle conservé à côté du modèle par spectacle |
| 11 | Pogo Tango (non soumise à la TVA) : HT = TTC à la confirmation | Partielle | Règle réalisée (TVA par parties, R10) | v1.84 ; `tva-autoliquidation-v2` | 4 dates confirmées en base avec un taux vide calculé à 5,5 % : **donnée réelle à corriger sur accord** |
| 12 | % d'acompte par artiste | Réalisée | Réalisée | v1.59 | pas de liste récapitulative des % par artiste |
| 13 | Structure administrative déjà rattachée reprise dans la fiche artiste | Réalisée | Réalisée | v1.60.0, v1.60.1 | — |
| 14 | Filtre des types de structures en « OU » | Réalisée | Réalisée | v1.53 | — |
| 15 | Import d'un .eml par glisser-déposer depuis Mail | Partielle | Réalisée (essai simulé) | v1.66.4, v1.66.5 (« Retrouver un mail » quand Safari ne transmet que l'objet) | **essai réel depuis l'application Mail** à faire par Anthony |
| 16 | Ville et code postal sur les factures de commission | Partielle | Partielle | v1.60.2 : ville et département | **décision** : code postal complet ou département |
| 17 | Destinataires et copies depuis les contacts | Réalisée | Réalisée | v1.55 | — |
| 18 | Onglet Notes dans chaque date | Réalisée | Réalisée | v1.53 | — |
| 19 | Confirmation adressée à la personne du suivi | Réalisée | Réalisée | v1.55 | — |
| 20 | Plusieurs lieux : choisir celui de l'événement, placé sur la carte | Réalisée | Réalisée | v1.60.2 ; v2 : R08 (« Lieu du concert » en un champ) | — |
| 21 | Plusieurs pièces jointes en une fois | Réalisée | Réalisée | champs de fichiers multiples | — |
| 22 | Fichiers JPG non pris en compte | Réalisée | Réalisée | v1.60.2 (JPG, PNG, HEIC) | aucun usage réel constaté depuis |
| 23 | Déverrouiller une facture | Absente (à arbitrer) | **Réalisée** | **v1.68.0** : « Déverrouiller pour corriger » (motif obligatoire, historique, Pennylane jamais touché) ; `correction-facture-v168` | — |

**Bilan au 04/12** : 19 réalisées, 1 réalisée avec essai réel manquant (15), 1 partielle sur décision (16), 1 règle faite mais données
réelles à corriger (11), 1 impossible à conclure sans la liste des défauts (9).

## Sujets du cahier §7 (reconstitution du 03/12, conservée)
| Réf. | Sujet | État |
|---|---|---|
| R07a | Capitalisation des noms | = point 1 |
| R07b | Affichage sur iPhone | partiel : iPhone réel jamais vérifié ; refonte UX séparée |
| R07c | Budgets types | = point 10 |
| R07d | Musiciens / multi-instrumentistes | = point 10 |
| R07e | Frais d'émission des bulletins | = point 10 ; R80 |
| R07f | Import des mails | = point 15 |
| R07g | Caractères mal affichés dans les mails | v1.65.0, v1.68.1 (point 9) |
| R07h | Textes tronqués | journal : texte intégral (v1.66.0) ; autres écrans : refonte UX |
| R07i | Ordre chronologique des échanges | v1.65 ; messagerie v2 (R35) |
| R07j | Rattachements des mails | v1.61, v1.63 ; v2 : R38 ; historique : A29 |
| R07k | Informations sur les factures | v1.21, v1.60.2 ; v2 : R10 ; point 16 |
| R07l | Correction des factures | = point 23 |

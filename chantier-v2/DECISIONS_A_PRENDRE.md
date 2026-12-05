---
title: "MATRICE — les décisions qui restent à prendre"
subtitle: "Version 1.100.1 (05/12/2026) — un seul document, en langage simple. Rien n'est en production."
---

# Comment lire ce document

Chaque point dit **ce qu'il faut décider**, **ce que fait MATRICE en attendant** et **ce que je propose**. Une réponse de ta part
(« oui », « non », « option b ») suffit. Aucune réponse n'autorise une mise en production : elle se fera seulement après ton feu vert
sur une version précise.

Les montants et noms réels des points financiers sont dans le document privé du Projet claude.ai
« chantier-v2/rapport_financier_PRIVE.md » (jamais dans le dépôt public).

# 1. Classement des 36 points du journal (A1 à A36)

| Classement | Points | Ce que ça veut dire |
|---|---|---|
| **Déjà tranchés et appliqués** | A1, A2, A3, A5, A6, A9, A14, A30, A31, A32, A33, A34, comptes sans profil | rien à faire |
| **Réalisés en 1.100.0 selon ma recommandation** (à confirmer d'un mot) | A12 (frais de billetterie au résultat), A15 (bibliothèque gratuite pdf-lib, licence MIT), A17 (droits par poste du Tour Management : réglables), A19 (droits des espaces : réglables), A35 (plusieurs fenêtres de mail), A36 (glisser-déposer vers un dossier) | le comportement est en place ; tu peux le refuser |
| **Actions de mise en production** (pas des décisions) | A13 (récapitulatif des notifications), A20 (invitations aux espaces), A22 (code de connexion), A25 (script d'écriture des agendas) | se font le jour de la mise en production, avec toi |
| **Vraies décisions ouvertes** | A4, A7, A8, A10, A11, A16, A18, A21, A23, A24, A26, A27, A28, A29 | détaillées en partie 2 |

# 2. Les décisions ouvertes

## Argent et TVA

1. **D1 — Commission après un avenant qui baisse le cachet.** Une facture de commission a été émise sur le cachet signé ; un avenant a
   ensuite baissé le cachet. Faut-il un avoir (commission recalculée sur le nouveau cachet) ou garder la facture telle quelle ?
   *En attendant* : MATRICE et la facture ne disent pas la même chose (écart relevé, rien corrigé). *Proposition* : te laisser trancher,
   la règle s'appliquera ensuite à tous les avenants.
2. **D2 — Circuit inversé avec le partenaire.** Sur une date, le partenaire a facturé l'artiste et L'ArtBoristerie a facturé le
   partenaire. MATRICE ne sait pas représenter ce sens. Comment l'inscrire, et sur quelle(s) date(s) ?
3. **D3 — Corrections de données relevées** (une part du partenaire absente, deux dates de facture erronées, taux de TVA du partenaire
   vide sur 64 lignes). Accord pour une correction contrôlée, ligne par ligne, avec retour arrière préparé ?
4. **TVA par défaut à 5,5 %.** Quand le taux d'une date est vide, MATRICE calcule à 5,5 % (comportement ancien) ; l'écran l'indique
   désormais par un badge. Garder ce défaut, ou exiger un taux avant toute facture ? *Proposition* : exiger le taux (aucun montant TTC
   sans taux choisi).
5. **A4 — Mention d'autoliquidation dans Pennylane.** Vérifier que le modèle de facture Pennylane affiche la mention légale. Rien à
   faire dans MATRICE si c'est le cas.
6. **Définition d'« engagé »** pour l'état des lignes de budget (payé / réalisé / engagé / prévu / inconnu). *En place* : engagé = une
   pièce numérotée, datée ou jointe, ou une facture de prestataire validée. Faut-il aussi un devis accepté ou un bon de commande ?
7. **A7 — Carburant en TTC ou en HT.** *Proposition* : HT pour les véhicules que tu marques « TVA récupérable », TTC sinon.
8. **A8 — Prix du carburant automatique.** *Proposition* : moyenne nationale du jour (données publiques gratuites), toujours modifiable.
9. **Point 16 des 23 anciennes demandes** : sur les factures de commission, code postal complet ou seulement le département ?

## Mails

10. **A29 — Conversations rattachées au mauvais suivi.** La procédure de correction est prête et réversible (essayée sur une base de
    test). Liste privée : 15 erreurs établies, 14 doutes, 7 suivis sans artiste. Valides-tu la liste, conversation par conversation ?
11. **A26 — Microsoft 365.** Brancher une boîte Microsoft oblige à inscrire une application chez Microsoft (création de compte). D'accord ?
12. **A18 — Annonces de tournée envoyées automatiquement.** *En place* : la fenêtre de mail s'ouvre préremplie (et un rappel aux
    personnes qui n'ont pas lu), tu envoies toi-même. Veux-tu un envoi sans relecture ?

## Communication et partenaires

13. **A27 — Créer une liste Brevo depuis une sélection MATRICE.** La création ajoute des contacts déjà présents dans Brevo à une
    nouvelle liste (elle modifie Brevo). *En place* : export CSV toujours possible ; création refusée tant que tu n'actives pas le réglage.
14. **A28 — Movinmotion.** Envoyer le message préparé (accès à leur interface, option Premium pour importer les recrutements) ?

## Drive et documents

15. **A10 — Classement des notes de frais** : « exercice › personne › mois » pour les nouvelles notes seulement ?
16. **A11 et propositions P1 à P4** (document privé « drive_arborescence ») : sous-dossiers ajoutés seulement aux **nouveaux** dossiers
    (feuilles de route, factures des prestataires, tournées). Rien n'est touché dans l'existant.
17. **A16 — Lecture automatique des justificatifs** par l'IA : la pièce partirait vers un service externe. *Proposition* : non par défaut.

## Sécurité, sauvegarde, agendas

18. **A21 — Copie de sauvegarde indépendante.** Il faut créer un jeton GitHub limité (saisi par toi) et choisir où garder la copie
    (Drive de L'ArtBo ou ton disque).
19. **A23 — Audit de sécurité indépendant** avant d'ouvrir les espaces à des personnes extérieures (2 à 3 jours).
20. **Publication d'une feuille de route par un régisseur sans accès financier.** Elle est possible et ne contient aucun montant ; la
    version « vision générale » publiée devient alors sans montants jusqu'à la prochaine publication par un compte qui a l'accès
    financier. Est-ce acceptable, ou réserver la publication aux comptes avec l'accès financier ?
21. **Coût de location du matériel** : le champ « coût de location » d'une fiche matériel reste visible par un régisseur sans accès
    financier (la valeur du matériel sert au carnet ATA). Le masquer aussi, comme les autres montants de tournée ?
22. **Document Drive joint à un mail envoyé depuis un compte IMAP** : pour la sécurité, seul le titulaire de la boîte anthony@ peut
    le faire, et seulement pour un fichier d'un modèle de mail ou d'une fiche artiste. Les autres comptes joignent le fichier depuis
    leur poste ou depuis MATRICE. Est-ce acceptable ?
23. **A24 — « Option Artiste » dans les agendas des artistes** : les écrire comme des options ? *En place* : exclues.

# 3. Ce qui ne dépend pas d'une décision mais d'une intervention

- Redéployer les scripts Google (Prospection v2.0.0, Code.gs) : toi, le jour de la mise en production.
- Déployer les fonctions serveur (mail-imap, pennylane, brevo-campagnes, espace-inviter…), appliquer les migrations v2_04 à v2_20 :
  après ton feu vert, dans l'ordre du plan de mise en production.
- Essais réels : serveurs mail OVH, Safari et iPhone, application Mail (import .eml), Pennylane : non vérifiés à ce jour.

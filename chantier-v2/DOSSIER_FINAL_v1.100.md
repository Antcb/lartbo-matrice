---
title: "MATRICE — dossier final du chantier v2"
subtitle: "Version 1.100.2 — branche dev/v2-evolutions-globales — 06/12/2026. Rien n'est en production."
---

# 1. En une phrase

La version **1.100.2** termine le cahier des 96 demandes dans l'environnement isolé. Tous les contrôles automatiques sont au vert et la
relecture indépendante conclut « bloquants : aucun ». **Elle n'est pas prête pour la production** tant que tu n'as pas tranché
les décisions de `DECISIONS_A_PRENDRE.md` et que les essais sur les vrais services (partie 6) n'ont pas été faits. **Aucune mise en
production n'a eu lieu.**

# 2. Ce qui n'a pas été touché

- **Production** : aucune migration, aucune fonction déployée, aucun script Google remplacé, aucune donnée modifiée. Lectures SQL seulement
  (structures, conseiller de sécurité).
- **Drive** : lu seulement ; rien créé, déplacé, renommé, partagé ni supprimé.
- **Pennylane, Brevo, boîtes mail** : jamais appelés.
- **Fusion** : la demande de fusion n° 85 est en **brouillon**, ouverte pour les contrôles et pour ta lecture. Ne pas la fusionner.

# 3. Les 96 demandes

| État | Nombre |
|---|---|
| Réalisées, non vérifiées sur les vrais services | 71 |
| Réalisées et vérifiées | 11 |
| Partielles (chacune dépend d'une décision ou d'une intervention extérieure) | 12 |
| En attente d'une décision | 1 |
| Reportée (mise en production, conformément aux consignes) | 1 |

Détail : `SUIVI.md` (tableau des 96 demandes, annexe des 23 anciennes demandes).

# 4. Ce qui a été fait le 05 et le 06/12

| Domaine | Réalisé |
|---|---|
| Risques de calcul (§6, migration v2_19) | report de facture prestataire **ajouté** au réel (jamais remplacé), avec retrait ; montant inconnu jamais à 0 € (cachet, notes de frais, transports) ; changement de mode limité aux dates à venir ; montant hors résultat figeable après clôture ; pas de double compte tournée + note de frais |
| Contrôles financiers (§4–5) | rapport privé (Projet) : écarts relevés, aucun écart bancaire ; décisions D1 à D3 |
| Messagerie (§7) | pièces jointes et transferts réels depuis IMAP ; plusieurs fenêtres ; brouillons serveur ; glisser-déposer ; réponse croisée |
| Rattachements historiques (§8) | revérification objet ET contenu (document privé) ; procédure de correction et de retour prête, non exécutée |
| Sécurité (§9, migration v2_20) | régisseur sans accès financier ; historique des montants réservé ; lecture Drive limitée ; rapport `RAPPORT_SECURITE_v1.100.md` |
| Fonctions partielles (§10) | note de frais en un seul PDF ; frais de billetterie au résultat ; annonces et rappels par mail préparés ; sélection Brevo (export, liste sur accord) ; état des lignes de budget |
| Drive (§11) | arborescence relevée en lecture seule, 4 propositions (document privé) |
| Accessibilité (§12) | essai automatique des écrans nouveaux et de chaque onglet de tournée ; barre d'onglets défilante |
| Documents (§13–15, §17) | manuel (Word + PDF, captures en 1.100) ; livret de 119 règles et registre Excel identiques ; plan de mise en production et de retour |

# 5. Vérifications

- **Suite navigateur** : 630 / 630 sur 1.100.0 et sur 1.100.1 ; sur 1.100.2 : voir le compte rendu de la conversation.
- **Contrôles statiques** : au vert. **19 scripts SQL** sur base locale jetable (migrations appliquées deux fois) : au vert.
- **Serveur mail de test** (Dovecot, certificat de test) : 20 / 20.
- **Relecture indépendante** (autre instance de Claude, sans l'historique, même famille de modèle, consignes rédigées par moi) :
  3 bloquants sur 1.100.0, corrigés ; « bloquants : aucun » sur 1.100.1 ; delta 1.100.2 revérifié (voir conversation).
- **CodeQL** : 3 alertes « élevées » sur la demande n° 85 (adresse d'un lien, aperçu d'un bloc de lettre, rôle d'un dossier IMAP) ;
  toutes déjà échappées à l'affichage, mais corrigées dans le code en 1.100.2 ; résultat de la nouvelle analyse : voir conversation.
- **Démonstration** republiée (données fictives).

# 6. Non vérifié (à faire avant toute mise en production)

- Vrais serveurs mail (OVH), Microsoft 365, Pennylane, Brevo, scripts Google redéployés, envois programmés.
- Safari et iPhone réels ; application Mail (import .eml).
- Gros volumes, temps réel entre deux comptes.
- Audit de sécurité indépendant par un tiers (A23).

# 7. Ce qui te revient

1. Lire `DECISIONS_A_PRENDRE.md` et répondre point par point (23 points, réponses courtes).
2. Contrôler le registre Excel : colonne « Décision d'Anthony » (À contrôler → Validée / À corriger / À discuter).
3. Quand tout est tranché : feu vert explicite sur une version précise, puis le plan `PLAN_MISE_EN_PRODUCTION.md`, étape par étape.

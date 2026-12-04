---
title: "MATRICE — chantier v2 : demandes partiellement réalisées"
subtitle: "Mis à jour le 04/12/2026 au soir (version 1.99.0, branche dev/v2-evolutions-globales — rien en production)"
---

# Où en est-on

Ce matin : **31** demandes partiellement réalisées (23 annoncées le 03/12, plus 8 reclassées après vérification — erreur de ma part).
Depuis, tout ce qui ne demandait ni décision ni intervention extérieure a été développé (versions 1.96.0 à 1.99.0). **Il en reste 14.**

**Terminées aujourd’hui (17)** : R14, R24, R26, R28, R33, R37, R39, R51, R52, R53, R55, R57, R68, R78, R90 (manuel), R91 (livret),
R93 (sommaire). Elles passent en « réalisé, non vérifié en conditions réelles » (essais automatiques au vert, aucun essai sur les vrais
services), sauf R93 vérifié à l’ouverture des documents.

Classement de ce qui reste :

- **F — faisable sans personne** : plus aucun point, sauf deux choix techniques que je n’ai pas faits volontairement (R36, glisser-déposer) ;
- **D — décision d’Anthony** (numéro A… du journal des décisions) ;
- **E — intervention extérieure** : compte chez un prestataire, essai réel, information détenue par Anthony.

# Les 14 demandes restantes

| Réf. | Demande | Ce qui manque exactement | Pourquoi | Ce qui débloque | Type |
|---|---|---|---|---|---|
| R07 | 23 anciennes demandes | point 9 : défauts visuels ; point 11 : 4 dates La Pigñata ; point 15 : essai Apple Mail ; point 16 : code postal des factures | information ou accord d’Anthony ; données réelles | liste des défauts ; accord sur les 4 dates ; essai réel ; décision | D, E |
| R12 | Prix du carburant | mise à jour automatique du prix | source gratuite à valider (data.economie.gouv.fr), règle (national ou régional) | A8 | D |
| R15 | Sécurité | relecture des réglages Supabase Auth ; secrets encore lus par le navigateur (S2 / S3) ; audit indépendant ; registre RGPD à valider | réglages visibles seulement par Anthony ; audit = prestataire | lecture des réglages ; A23 ; relecture du registre | D, E |
| R18 | Sauvegardes indépendantes | copie hors GitHub (S1-b) | emplacement de la copie à choisir ; jeton GitHub à créer | A21 ; jeton saisi par Anthony | D, E |
| R19 | Préparation SaaS | isolation entre entreprises | reportée par décision | décision ultérieure | D |
| R29 | Plateformes de billetterie | connexion directe | aucune plateforme n’offre d’accès organisateur gratuit documenté ; Shotgun à vérifier | demande d’accès Shotgun (message préparé) | E |
| R30 | Messagerie « comme Apple Mail » | dépend de R31 et R36 | voir ces lignes | — | D, E |
| R31 | Messagerie multicomptes | Microsoft 365 / Outlook ; essai avec la vraie boîte OVH | OAuth Microsoft à inscrire ; fonction non déployée | A26 ; essai réel après mise en production | D, E |
| R36 | Rédaction non bloquante | plusieurs fenêtres de rédaction ouvertes en même temps ; envoi programmé depuis Gmail | la fenêtre de rédaction est unique dans toute l’application (la réécrire touche tous les mails) ; Gmail a son propre « Programmer l’envoi » | ton accord pour réécrire la fenêtre (risque sur tous les mails) | D |
| R43 | Éditeur de newsletters | modifier visuellement un modèle Brevo existant | aucune conversion fidèle possible (perte de mise en forme) | — (limite expliquée) | D |
| R44 | Destinataires des campagnes | liste Brevo depuis une sélection | contraire à la règle « un contact déjà dans Brevo n’est jamais modifié » | A27 | D |
| R62 | Communication de tournée | annonces et rappels de départ par mail | envoi de mails automatiques non autorisé | A18 | D |
| R74 | PDF de note de frais | justificatifs PDF intégrés dans le document | nécessite la bibliothèque gratuite pdf-lib | A15 (accord pour la bibliothèque) | D |
| R86 | Cohérence financière | carburant estimé TTC ou HT | règle fiscale à choisir | A7 | D |

**Glisser-déposer d’un mail vers un dossier (R33)** : remplacé par « Déplacer… » (sélection multiple) ; le glisser-déposer peut s’ajouter
plus tard sans changer les règles (aucun effacement).

# Essais et limites des développements du jour

- Essais automatiques : contrôles statiques, essais navigateur et 16 scripts SQL sur base locale jetable (dont v2_16 et v2_17 appliquées deux
  fois).
- Non vérifié : serveurs IMAP / SMTP réels (OVH), tâche planifiée des envois programmés, scripts Google (agenda, notifications), Safari et
  iPhone réels.

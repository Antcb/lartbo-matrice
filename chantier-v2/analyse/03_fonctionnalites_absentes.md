---
title: "MATRICE — chantier v2 : fonctionnalités réellement absentes"
subtitle: "État au 04/12/2026, mis à jour en version 1.99.0 — ce qui n'existe pas du tout, même partiellement"
---

# Définition

Une fonctionnalité est « absente » quand **rien** ne la réalise dans la version 1.95.1 : ni écran, ni calcul, ni automatisme.
Les fonctions présentes mais incomplètes sont dans le document « demandes partiellement réalisées ». Rien de ce chantier n'est en
production : toutes les fonctions décrites comme réalisées n'existent que dans la branche de développement.

# 1. Absentes le matin du 04/12, développées depuis (aucune décision ni intervention extérieure nécessaire)

Toutes ces lignes sont réalisées dans la branche (versions 1.96.0 à 1.99.0), essayées par les tests automatiques, **non vérifiées en conditions réelles**, sauf les deux points marqués « reste ».

| Fonction | Demande | Pourquoi elle manquait | État |
|---|---|---|---|
| Droit « Éléments sans projet » dans les profils | A30 | décidée le 04/12 | fait 1.96.0 |
| Confirmation d'une date sans accès financier, lignes de facturation créées par le serveur | A31 | décidée le 04/12 | fait 1.96.0 |
| Écriture d'agenda limitée aux événements du même projet dans un agenda partagé | A32 | défaut relevé par la relecture, décidé le 04/12 | fait 1.96.0 (script Google à installer) |
| Montants des notes de frais masqués (notifications comprises) hors personne concernée et droits | A33 | décidée le 04/12 | fait 1.96.0 |
| Habilitation « Paramètres opérationnels » (carburant, véhicules…) | A34 | décidée le 04/12 | fait 1.96.0 |
| Nouveaux comptes sans aucun droit implicite | Profils | décidée le 04/12 | fait 1.96.0 |
| Dépôt de documents dans le Tour Management (événement, journée, hébergement, matériel) | R51–R53, R57 | champs prévus, écrans non faits | fait 1.97.0 |
| Saisie des étapes intermédiaires d'un transport | R55 | champ prévu, écran non fait | fait 1.97.0 |
| Rattachement d'une facture de prestataire à une tournée et à une ligne de budget | R68 | champs prévus, écrans non faits | fait 1.97.0 |
| Transports de tournée et dépenses de notes de frais vers les budgets des dates | R14 | modules développés après les trajets | fait 1.98.0 (dépenses de notes de frais : déjà en place) |
| Catégories tarifaires des dates en cession | R24 | pas de budget de production pour ces dates | fait 1.98.0 |
| Résultats prévisionnel / actualisé / réel dans Ticketing | R26 | affichés seulement dans le budget | fait 1.98.0 |
| Break calculé repris dans Ticketing quand le break contractuel manque | R28 | non relié | fait 1.98.0 |
| Dossiers IMAP personnalisés, création / suppression de dossiers, glisser-déposer, actions groupées | R33 | non développé | fait 1.99.0, sauf glisser-déposer (reste : menu « Déplacer… » à la place) |
| Plusieurs rédactions de mail ouvertes en même temps ; envoi programmé | R36 | non développé | envoi programmé fait 1.99.0 ; plusieurs fenêtres simultanées : reste (la fenêtre de rédaction de MATRICE est unique ; la réécrire touche tous les mails de l'application) |
| Recherche dans tout l'historique d'une boîte IMAP | R37 | non développé | fait 1.99.0 |
| Contenu complet des messages IMAP, tâche planifiée IMAP | R39 | non développé | fait 1.99.0 |
| Sélection des embauches depuis une tournée | R78 | non développé | fait 1.98.0 |
| Sommaire automatique des documents | R93 | non rendu dans la première version | fait (Word et PDF) |
| Registre RGPD des traitements (projet) | R15 | non rédigé | projet rédigé (R15_registre_rgpd_incidents.md), à valider |
| Manuel d'utilisation complet avec captures | R90 | guide court refusé | fait (65 pages, 64 captures) |

# 2. Absentes, en attente d'une décision d'Anthony

| Fonction | Décision |
|---|---|
| Actualisation automatique du prix du carburant | A8 |
| Carburant estimé HT pour les véhicules à TVA récupérable | A7 |
| Frais de billetterie comme ligne du budget réel | A12 |
| Justificatifs PDF intégrés dans le document de note de frais | A15 (bibliothèque pdf-lib) |
| Lecture automatique des justificatifs (photo de ticket) | A16 |
| Envoi automatique par mail des annonces et rappels de tournée | A18 |
| Écriture des « Option Artiste » dans les agendas | A24 |
| Diffusion d'une sélection MATRICE comme liste Brevo | A27 |
| Écran de revue des 96 anciens rattachements par adresse | A29 |
| Nouveau classement Drive des notes de frais ; sous-dossiers des dates | A10, A11 |
| Code postal complet sur les factures de commission | point 16 des 23 demandes |

# 3. Absentes, qui exigent une intervention extérieure

| Fonction | Ce qu'il faut |
|---|---|
| Messagerie Microsoft 365 / Outlook | application inscrite chez Microsoft (A26) |
| Connexion directe à une plateforme de billetterie | accès organisateur Shotgun ou autre (R29) |
| Transmission directe à Movinmotion | API ou matrice d'import de Movinmotion (A28) |
| Modification visuelle d'un modèle Brevo existant dans MATRICE | impossible : l'éditeur de Brevo ne s'intègre pas ailleurs (R43) |
| Copie de sauvegarde indépendante de GitHub | emplacement et jeton (A21) |
| Isolation entre plusieurs entreprises (commercialisation) | reportée par décision (R19) |

# 4. Jamais vérifié en conditions réelles (présent, mais non éprouvé)

Ce n'est pas « absent », mais rien ne garantit le fonctionnement réel : Safari et iPhone réels ; code de connexion avec une vraie
application d'authentification ; invitations et connexion des espaces (Supabase Auth) ; boîtes IMAP / SMTP réelles (OVH) ; API Brevo
réelle ; scripts Google (non redéployés) ; fonctions serveur (non déployées) ; relevé Pennylane réel ; itinéraires réels ; glisser-
déposer depuis l'application Mail ; analyse CodeQL (non lisible par mes outils).

# R15 — Projet de registre des traitements (RGPD) et procédure d'incident

**Statut : projet à relire et valider par Anthony.** Rédigé le 04/12/2026 à partir du code de la branche `dev/v2-evolutions-globales`
(tables, formulaires, fonctions serveur). Ce n'est pas un avis juridique ; les durées de conservation proposées sont des usages
courants à confirmer (expert-comptable, conseil). Aucune donnée réelle n'est citée ici.

Responsable du traitement : L'ArtBoristerie Productions (à compléter : forme, SIRET, adresse, représentant).
Outil : MATRICE (application interne) ; hébergement de la base : Supabase (région à vérifier dans le tableau de bord) ;
pages publiées par GitHub Pages ; scripts Google Workspace (Gmail, Agenda, Drive) ; Pennylane (factures) ; Brevo (lettres).

## 1. Registre des traitements

| # | Traitement | Finalité | Personnes concernées | Données | Base légale (proposée) | Destinataires / sous-traitants | Conservation proposée |
|---|---|---|---|---|---|---|---|
| T1 | Prospection et booking | Proposer et vendre des dates de concert | Programmateurs, contacts des structures | Nom, fonction, mail, téléphone, structure, échanges | Intérêt légitime (B2B) | Équipe ; Gmail ; Brevo (si lettre) | 3 ans après le dernier contact |
| T2 | Lettres d'information (Brevo) | Informer les programmateurs | Contacts des listes | Mail, nom, structure, ouverture / clic | Intérêt légitime B2B, opposition à chaque envoi | Brevo | Jusqu'à désinscription ; statistiques 3 ans |
| T3 | Contrats, factures, encaissements | Gestion commerciale et comptable | Structures, artistes, partenaires | Identité légale, adresses, montants, coordonnées de facturation | Obligation légale / contrat | Pennylane, expert-comptable | 10 ans (pièces comptables) |
| T4 | Dossiers RH des intermittents (fiche RH, rh.html) | Embauche et paie | Artistes, techniciens | Identité, naissance, adresse, n° de sécurité sociale, Congés Spectacles, IBAN / BIC, pièce d'identité, permis | Obligation légale / contrat de travail | Movinmotion (paie), équipe habilitée | Durée légale des documents de paie (à confirmer : 5 ans après fin de contrat pour l'essentiel) |
| T5 | Notes de frais | Rembourser les frais avancés | Équipe, artistes, techniciens | Dépenses, justificatifs, trajets, montants | Contrat / obligation comptable | Valideurs habilités | 10 ans (pièces comptables) |
| T6 | Tour Management et feuilles de route | Organiser les tournées | Membres de tournée, contacts locaux | Nom, poste, téléphone, régime alimentaire, chambres, horaires, documents de voyage | Contrat / intérêt légitime | Membres de la tournée selon leurs droits ; liens privés révocables | Fin de tournée + 1 an (documents de voyage : à purger plus tôt) |
| T7 | Espaces individuels (espace.html) | Disponibilités, dossier administratif, factures de prestataires | Artistes, techniciens, prestataires | Mail, disponibilités, factures, modifications de dossier | Contrat | Équipe habilitée | Durée de la collaboration + 3 ans ; factures 10 ans |
| T8 | Messagerie intégrée | Lire et rattacher les mails aux dossiers | Correspondants | Contenu des mails, adresses | Intérêt légitime | Gmail / serveurs IMAP | Selon la boîte d'origine ; rattachements supprimables |
| T9 | Comptes de l'équipe, historique, corbeille | Sécurité et traçabilité | Utilisateurs de MATRICE | Mail, connexions, modifications | Intérêt légitime (sécurité) | Supabase | Historique : 1 an proposé ; corbeille : 30 jours proposé |
| T10 | Sauvegardes | Restaurer en cas d'incident | Toutes les personnes ci-dessus | Copie de la base | Intérêt légitime | Dépôt privé de sauvegarde (GitHub) | 30 sauvegardes glissantes proposées |

Données sensibles au sens de l'article 9 : **aucune recherchée**. Le régime alimentaire (T6) peut révéler une information de santé
ou religieuse : à saisir seulement avec l'accord de la personne, visible des seuls membres qui en ont besoin (droit « régimes » du
Tour Management).

## 2. Mesures de sécurité en place (branche v2, non encore en production)
- Accès réservé à l'équipe (`is_team()`), profils et droits par module appliqués par la base ; un compte sans profil n'a aucun droit (A30–A34).
- Champs secrets (n° de sécurité sociale, IBAN, pièces d'identité, permis) masqués à l'écran et réservés aux droits « administratif ».
- Code de connexion à 6 chiffres (double authentification), historique des modifications, corbeille, sauvegarde et restauration vérifiée.
- Pages publiques par jeton révocable ; aucune donnée personnelle dans les adresses (URL).
- À faire (voir `R15_securite.md`) : réglages Supabase Auth vérifiés par Anthony, secrets encore lus côté navigateur (plans S2 / S3), audit indépendant.

## 3. Droits des personnes
- Demande reçue par mail (production@) ; réponse sous **1 mois**. Vérifier l'identité sans demander de copie de pièce d'identité si ce n'est pas nécessaire.
- Accès / copie : export des lignes de la personne (répertoire, RH, notes de frais, tournées) ; rectification depuis les écrans ; effacement
  sauf obligation légale de conservation (paie, comptabilité) ; opposition à la prospection : retirer des listes Brevo et marquer le contact.
- Tenir un journal des demandes (date, personne, réponse) — hors de la base de production tant qu'aucune table n'est autorisée.

## 4. Procédure en cas d'incident (fuite, perte, accès non autorisé)
1. **Constater et contenir (immédiat)** : révoquer les accès en cause (désactiver le compte, révoquer les liens publics et les jetons,
   changer les mots de passe et clés concernés — par Anthony, jamais par Claude) ; ne rien effacer (les traces servent à l'analyse).
2. **Évaluer (dans les 24 h)** : quelles données, combien de personnes, depuis quand, risque pour les personnes (faible, élevé).
   Sources : historique des modifications MATRICE, journaux Supabase (Auth, base, fonctions), journaux Google.
3. **Notifier la CNIL sous 72 h** après la découverte si l'incident présente un risque pour les personnes (formulaire en ligne de la CNIL).
   En cas de risque **élevé** (ex. IBAN ou n° de sécurité sociale exposés), informer aussi les personnes concernées sans tarder.
4. **Restaurer** si nécessaire depuis la dernière sauvegarde vérifiée (procédure de restauration testée, `R15_securite.md`).
5. **Corriger** la cause (correctif relu et testé, procédure de publication habituelle) et **consigner** l'incident (date, faits,
   données, décisions, notification ou non et pourquoi) — obligation de documenter même sans notification.
6. **Prévenir les sous-traitants** concernés (Supabase, Google, Brevo, Pennylane, Movinmotion) si l'incident les touche.

## 5. Points à décider par Anthony
- Durées de conservation de chaque traitement (tableau §1).
- Désignation de la personne qui reçoit les demandes et les incidents.
- Contrats de sous-traitance (DPA) à vérifier : Supabase, Google Workspace, Brevo, Pennylane, Movinmotion, GitHub.
- Mention d'information à ajouter aux formulaires publics (fiche RH, espace individuel, fiche de la date).

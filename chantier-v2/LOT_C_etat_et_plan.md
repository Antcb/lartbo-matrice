# Lot C — chantiers non développés dans cette session : état réel et plan (03/12/2026)

> **Document périmé (04/12/2026)** : ces chantiers ont été développés depuis (versions 1.88.0 à 1.99.0). État à jour : `SUIVI.md` et `analyse/02_demandes_partielles.md`. Gardé pour l’historique.


Ces demandes n'ont **pas** été développées dans la branche. Elles ne sont pas présentées comme faites. Pour chacune : ce qui existe
déjà dans la Matrice (lecture du code), ce qui manque, ce qui bloque, l'ordre proposé. Statut dans `SUIVI.md` : « À faire »
ou « En attente d'une décision métier ».

| Réf. | Sujet | Existe déjà | Manque | Bloquant / décision | Taille |
|---|---|---|---|---|---|
| R15 | Sécurité de l'application | RLS `is_team()` sur toutes les tables, secrets hors navigateur (v1.47), CodeQL, fonctions à jeton pour les pages publiques | audit complet des politiques (liste des tables sans RLS stricte), en-têtes CSP à revoir | aucun | M |
| R16 | Double authentification, profils et droits | connexion Supabase (Google), équipe = `app_users` | 2FA (TOTP Supabase Auth), profils (admin, équipe, artiste, technicien) et droits par module | **création de profils = nouvelle table + RLS par profil** ; activer la 2FA dans le projet Supabase (Anthony) | L |
| R17 | Historique et corbeille | journaux existants : `finance_log`, `facture_corrections`, `show_deletions`, `annulations_journal`, `rattachements_journal` | corbeille générale (restauration) pour fiches non financières | choix des tables concernées | M |
| R18 | Sauvegardes et déclenchement manuel | sauvegarde quotidienne `backup-export` + dépôt `lartbo-matrice-backup`, déclenchement manuel v1.60.7 | sauvegarde indépendante de GitHub (2e destination) | choix du stockage (gratuit) | S |
| R19 | Préparation SaaS | — | identifiant d'organisation sur les nouvelles tables | exclu en partie (partie 17 : SaaS complet) | — |
| R20–R22 | Agenda Google (Option / Confirmé) | lecture seule des agendas des artistes (v1.62) | écriture d'événements Option / Confirmé, mise à jour à chaque changement de statut | **écriture dans un calendrier réel interdite pendant le chantier** ; calendrier cible à choisir | M |
| R30–R37, R39 | Refonte de la messagerie (multicomptes, répondre avec une autre adresse, dossiers, 3 colonnes, recherche) | boîte anthony@ (v1.61–v1.63), réponse, brouillons, libellés, archive, corbeille | multicomptes (production@, autres), choix de l'adresse d'envoi, vue 3 colonnes, recherche plein texte | scripts Google par boîte ; aucune synchronisation réelle pendant le chantier | L |
| R38 (reste) | Rattachements multiples d'un message | un rattachement par conversation | table de liens message ↔ suivis / structures / projets / dates | nouvelle table (autorisation) | M |
| R40 (reste), R41–R47 | Brevo : campagnes, éditeur, destinataires, désabonnements, expéditeurs, statistiques | synchronisation des contacts Brevo (v1.64), registre, désabonnements respectés | module Campagnes (création via API Brevo), sélections par typologie de lieu | **aucune modification dans Brevo pendant le chantier** ; envoi réel interdit | L |
| R48–R63 | Tour Management (feuilles de route, équipes, planning, hébergements, repas, transports, carte, matériel, carnet ATA, guest list, partage, mobile) | trajets (R11–R14, cette branche), budgets, contacts, carte des dates | tout le module tournée | maquette à valider avant développement (référence Master Tour / Corbac) | XL |
| R64–R68 | Espace individuel artistes / techniciens | pages publiques à jeton (fiche artiste, RH) | comptes individuels, droits par poste, disponibilités, dossier administratif | dépend de R16 (profils) | L |
| R69–R75 | Notes de frais | dépôt d'une note de frais et rangement Drive (exercice › mois › personne, modèle copié) | saisie des dépenses, validation, avances, PDF avec justificatifs dans l'ordre, intégration au budget | classement Drive (A10) ; règles d'avance | L |
| R76–R79, R81 | Paie / Movinmotion | import Movinmotion des salariés, lignes au cachet / sur facture, frais de bulletin (R80) | étude API Movinmotion, récapitulatif des embauches, export des éléments de paie | **aucune prise de contact externe sans accord** ; Movinmotion ne publie pas d'API ouverte connue (à vérifier auprès d'eux) | M |

Ordre proposé après validation de cette version : R16 (profils, préalable à R64–R68) → R69–R75 (notes de frais, gain de temps
immédiat) → R48–R63 (Tour Management, sur maquette validée) → R30–R39 → R41–R47 → R20–R22.

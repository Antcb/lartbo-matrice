---
title: "MATRICE — manuel d’utilisation"
subtitle: "L’ArtBoristerie Productions — version 1.100.1 (branche de travail, non publiée) — 05/12/2026"
---

# Lire ce manuel

Ce manuel décrit **toutes les fonctions de MATRICE**, celles de la version en service et celles ajoutées par le chantier v2 (encore dans
l’environnement isolé, non publiées). Il remplace le manuel court « Matrice (LARTBOTRICE) · Manuel » (v1.24) ; son contenu (réglages
Google, Brevo, Pennylane, prospection, budget) est repris et mis à jour dans les chapitres correspondants.

Pour chaque fonction :

- **À quoi ça sert** ;
- **Où la trouver** ;
- **Pas à pas** ;
- **Informations à saisir** ;
- **Boutons et options** ;
- **Conséquences** (ce qui change dans MATRICE) ;
- **Automatismes déclenchés** (notifications, rappels, synchronisations) ;
- **Erreurs fréquentes et solutions**.

Les captures viennent de la **démonstration** (données fictives : artistes, salles et montants inventés). Les règles de calcul sont
détaillées dans le **livret des règles métier** (références F01, G06… citées entre parenthèses).

Repères :

- **Nouveau v2** : fonction du chantier v2, disponible après la mise en production ;
- **Réservé** : fonction soumise à un droit (profil) ou à un compte autorisé.

# Premiers pas

## Se connecter

**À quoi ça sert** : accéder à MATRICE avec son compte de l’équipe.

**Où** : l’adresse de MATRICE (GitHub Pages), sur ordinateur ou téléphone (ajoutable à l’écran d’accueil).

**Pas à pas** :

1. Ouvrir l’adresse de MATRICE.
2. Saisir son adresse et son mot de passe, ou demander un lien de connexion.
3. **Nouveau v2** : si la double authentification est activée pour le compte, saisir le **code à 6 chiffres** de l’application
   d’authentification (Google Authenticator, Authy…).

**Conséquences** : MATRICE charge les données que le **profil** du compte autorise (voir « Sécurité et profils »).

**Erreurs et solutions** :

- *« Code incorrect »* : vérifier l’heure du téléphone (les codes dépendent de l’heure), attendre le code suivant.
- *Aucun onglet visible* (**Nouveau v2**) : le compte n’a pas encore de profil ; un administrateur doit lui en attribuer un (Réglages ›
  Sécurité). Un compte sans profil n’a aucun droit.
- *Version ancienne affichée après une mise à jour* : recharger sans cache — ⌘⇧R (Mac) ou Ctrl+Maj+R (PC) ; sur téléphone, fermer
  complètement l’application puis la rouvrir ; vérifier le numéro dans le menu à son nom (en haut à droite).

## Se repérer

![Écran To Do (ordinateur)](img/01_todo.png)

- **Barre des onglets** : To Do, Booking, Suivi, Mails, Production, Ticketing, Communication, Structures, Contacts, Projets, Salariés,
  et (**Nouveau v2**) Tournées, Espaces, Frais. Seuls les onglets permis par le profil apparaissent. Quand ils ne tiennent pas sur
  l’écran, des **flèches ‹ ›** font défiler la barre ; l’onglet ouvert est toujours ramené à l’écran (1.100.0).

![Barre d’onglets avec flèche de défilement](img/32_onglets_fleches.png)
- **Filtre artistes** (en haut) : limite l’affichage aux artistes choisis. Il n’est **jamais repris d’office** dans une nouvelle
  prospection ou un nouveau suivi.
- **Cloche** : notifications (rappels, réponses, validations).
- **Menu à son nom** : version, Réglages, déconnexion.
- **Recherche** : chaque liste a son champ de recherche (tous les mots, sans tenir compte des accents ni des majuscules).

![Sur téléphone](img/30_telephone_todo.png){width=35%}

## Règles communes à tous les écrans

- **Enregistrement** : une fenêtre s’enregistre par son bouton principal ; un champ obligatoire est marqué « * » et un message
  « Indique … » explique ce qui manque (la fenêtre reste ouverte).
- **Brouillons** : une saisie non enregistrée est gardée et revient à la réouverture de la même fenêtre (« Effacer le brouillon »
  pour repartir de zéro).
- **Terminer, clore, annuler** : une tâche faite, un suivi clos, une date annulée restent visibles **5 secondes** avec **Annuler**.
- **Suppression** : toujours confirmée par une fenêtre qui nomme l’élément et ses conséquences. **Nouveau v2** : copie gardée dans la
  **corbeille** (restauration par un administrateur).
- **Dates** : saisie au format jj/mm/aaaa ou au calendrier ; l’heure de référence est celle de **Paris**.
- **Montants** : en euros, au centime ; HT et TTC toujours indiqués.

## Notifications

**À quoi ça sert** : être prévenu des rappels (factures, contrats, relances), des réponses aux mails, des validations à faire.

**Où** : cloche en haut ; préférences dans **Réglages › Mes préférences · Notifications**.

![Préférences de notifications](img/15_Mes_preferences_Notifications.png){width=70%}

**Pas à pas (préférences)** :

1. Réglages › Mes préférences · Notifications.
2. Pour chaque catégorie, choisir le **canal** : dans MATRICE, par mail, les deux, ou aucun (désactivée).
3. Choisir la **fréquence** du récapitulatif par mail : immédiat, quotidien, hebdomadaire.

**Conséquences** : une catégorie « aucune » n’apparaît plus ; les autres arrivent par le canal choisi.

**Automatismes** : la tâche planifiée du serveur prépare chaque matin (5 h UTC) les rappels ; le script Google envoie les
récapitulatifs par mail (**à redéployer** pour les catégories v2 : tournées, disponibilités, invitations, notes de frais, validations,
« date confirmée à finaliser »).

**Erreurs** : *pas de mail reçu* — vérifier le canal de la catégorie, puis que le script Google est à jour (Réglages › Google : état
« À jour »).

# To Do — les tâches

**À quoi ça sert** : la liste des choses à faire de l’équipe (relances, contrats, factures, tâches libres).

**Où** : onglet **To Do**.

**Pas à pas — créer une tâche** :

1. **Nouvelle tâche**.
2. Remplir les informations, puis **Enregistrer**.

![Nouvelle tâche](img/21_fenetre_nouvelle_tache.png){width=60%}

**Informations** : titre*, pôle (Booking, Production…), personne, échéance, priorité, artiste(s), structure, suivi lié, notes.

**Boutons et options** :

- case à cocher : tâche **faite** (5 s pour annuler) ;
- **Tout afficher** : montre aussi les tâches des autres ;
- **Structure ↗**, **Suivi ↗** : ouvrent la fiche liée ;
- **Pas de réponse : clore le suivi** (tâche de relance téléphone) : termine la tâche et clôt le suivi.

**Conséquences** : une tâche faite enregistre sa date et son heure réelles ; une tâche de relance faite arrête les relances
automatiques du suivi si celui-ci est clos.

**Automatismes** : les tâches de relance de prospection (J+10 par défaut, délai réglable) sont créées par MATRICE ; les tâches du pôle
**Booking** prennent l’échéance par défaut du pôle.

**Erreurs** : *ne renommez pas le pôle « Booking »* : il est encore reconnu par son nom (anomalie connue, livret X08).

# Structures, contacts, lieux

## Structures

**À quoi ça sert** : le répertoire des salles, festivals, programmateurs, partenaires, avec leurs contacts, lieux, suivis, dates et tâches.

**Où** : onglet **Structures** ; une ligne ouvre la **fiche structure**.

![Liste des structures](img/08_structures.png)

**Pas à pas — créer une structure** :

1. **Nouvelle structure**.
2. Saisir nom*, types (salle, festival, SMAC…), adresse, code postal, ville, département, e-mail et téléphone génériques, site, étiquettes.
3. **Enregistrer**.

![Nouvelle structure](img/22_fenetre_nouvelle_structure.png){width=60%}

**Fiche structure** : onglets **Accueil** (coordonnées, contacts, salles et festivals, notes), **Suivi**, **Dates**, **Tâches**,
journal et fichiers.

![Fiche structure](img/08b_fiche_structure.png)

**Boutons et options** :

- **Modifier la fiche** ; **Nouveau contact** ; **Rattacher un contact existant** (le contact garde ses autres structures) ;
  **Modifier la fonction dans cette structure** (« Fonction ici », propre à chaque structure) ;
- **Ajouter un festival, une salle ou un événement** : lieux de la structure, avec **code postal** et **configuration** (jauge
  assise, debout…) — **Nouveau v2** ;
- **Nouveau suivi**, **Prospection**, **Nouvelle date**, **Nouvelle tâche** ;
- **Marquer inactive** / **Réactiver** ;
- **Copier le lien** : lien direct vers la fiche ;
- liste : filtres par type (un type coché au moins = OU), étiquettes, département, **Chercher autour** d’une ville ; cases de sélection,
  **Tout désélectionner**, **Exporter pour transfert**, **Importer (.xlsx)** (Réservé).

**Conséquences** :

- **Structure inactive** : jamais supprimée ; cachée par défaut (case « Afficher les structures inactives »), signalée « Inactive »,
  proposée en dernier ; une prospection ou un nouveau suivi demandent confirmation. Ses contacts liés uniquement à des structures
  inactives ne sont plus relancés ni envoyés à Brevo (règle H01).
- Supprimer une structure (confirmation) : ses rattachements sont retirés ; ses dates et suivis restent.

**Automatismes** : chaque contact créé ou modifié est synchronisé avec **Brevo** (sauf exclusion) ; adresses et téléphones sont nettoyés
par la base.

**Erreurs** :

- *« Indique le nom de la structure »* : nom obligatoire.
- *Adresse e-mail refusée* : format invalide ; corriger l’adresse (elle n’est jamais déplacée d’un champ à l’autre).

## Contacts

**À quoi ça sert** : les personnes (programmateurs, régisseurs, administrateurs…).

**Où** : onglet **Contacts**, ou depuis une fiche structure.

![Contacts](img/09_contacts.png)

**Informations** : prénom, nom, fonctions générales, mail 1, mail 2, téléphones, structures (avec fonction propre à chacune), notes,
étoile (contact principal).

**Boutons et options** : **Nouveau contact** ; dans la fiche : **Exclure de la prospection** / **Remettre en prospection** (motif
obligatoire) ; **Fonctions du contact**.

**Conséquences** :

- **Exclure de la prospection** : le contact n’est plus proposé en prospection, n’est plus exporté, n’est plus envoyé à Brevo. L’exclusion
  **suit l’adresse** : si le contact est supprimé puis recréé avec la même adresse, il est de nouveau exclu (règle H02).
- **Remettre en prospection** : lève l’exclusion ; si l’adresse est partagée avec d’autres contacts exclus, MATRICE les liste et demande
  une confirmation (tous sont remis).

**Erreurs** : *contact introuvable dans une prospection* — il est peut-être exclu ou lié seulement à des structures inactives : la
recherche des destinataires le propose « sur demande ».

## Import et export du répertoire

**À quoi ça sert** : importer un fichier Excel de structures et de contacts ; exporter une sélection pour la prospection ou pour un
transfert.

**Où** : Structures › **Importer (.xlsx)** (Réservé : comptes listés dans Réglages › Import de masse) ; **Exporter** /
**Exporter pour transfert**.

![Import de masse](img/15_Import_de_masse.png){width=70%}

**Pas à pas — importer** :

1. Télécharger le modèle (une feuille « Structures et contacts », une ligne par structure, contacts en colonnes).
2. Remplir puis **Importer (.xlsx)**.
3. Lire la **prévisualisation** : créations, compléments, mises à jour, conflits, doublons, « À vérifier », rejets, détail ligne par ligne
   avec avant / après.
4. Confirmer : MATRICE écrit le lot (annulable).

**Conséquences** : une structure est retrouvée par **nom + code postal** ; un contact par identifiant, sinon par adresse nominative.
Les cas douteux restent « À vérifier » et ne sont jamais importés d’office.

**Automatismes** : Brevo est mis à jour par le circuit habituel (désabonnements et protections respectés).

**Erreurs** : *« Import réservé »* — demander à un compte autorisé de vous ajouter à la liste (Réglages › Import de masse).

# Suivi et prospection

## Suivis

**À quoi ça sert** : suivre chaque démarche auprès d’une structure (mail envoyé, intérêt, option, confirmé, clos) jusqu’à la date.

**Où** : onglet **Suivi** ; une ligne ouvre l’**espace de suivi**.

![Suivi](img/03_suivi.png)

![Espace de suivi](img/03b_espace_suivi.png)

**Pas à pas** :

1. **Nouveau suivi** (ou depuis une fiche structure).
2. Choisir la structure (les inactives sont proposées sur demande), le ou les artistes (**cochés explicitement**), le contact.
3. Dans l’espace de suivi : journal (appel, mail, rendez-vous, note), lieu du concert (**Choisir le lieu du concert** : salles et festivals
   de la structure, autres lieux, villes, nom libre — **Nouveau v2**), tâches, mails liés, **Poser une date**.

**Statuts** : Mail envoyé, Intérêt, Option, Confirmé, Clos.

**Boutons et options** : **Relance** ; **Pas de réponse : clore** ; **Ajouter au journal** ; **Poser une date** ; **Détacher du suivi** ;
**Mettre à jour avec l’IA** (résumé) ; **Copier pour ChatGPT** ; **Exporter** (Excel des suivis, filtres repris) ; **Rétablir…**
(relances).

**Conséquences** : un suivi **Clos** ou **Confirmé** n’a plus de relance automatique (5 s pour annuler).

**Automatismes** : après une prospection, MATRICE crée la tâche de relance (J+10 par défaut) ; trois relances mail puis une tâche de
relance téléphone.

**Erreurs** : *liste limitée à 500 suivis sans message* (anomalie connue I23) : affiner la recherche ou les filtres.

## Envoyer une prospection

**Où** : fiche structure › **Prospection** (ou depuis un suivi).

**Pas à pas** :

1. Choisir l’**expéditeur** (anthony@ ou production@), le ou les **artistes**, le **modèle**, les **destinataires** (pastilles) et
   l’**interlocuteur** (prénom utilisé par le modèle, choisi à part).
2. Relire le texte ; vérifier la liste « **Liens à vérifier** » et les pièces jointes (**Ouvrir ↗**).
3. **Brouillon** ou **Envoyer**.

**Informations** : objet, texte, pièces jointes (vraies pièces, jamais un lien ; « Ajouter depuis un projet / spectacle »).

**Conséquences** : le suivi est créé ou complété (Mail envoyé), l’envoi est noté au journal, la signature suit l’expéditeur.

**Automatismes** : tâche de relance (délai réglable) ; la **relance** part en réponse dans le même fil Gmail, depuis la boîte qui a
envoyé.

**Erreurs** :

- *Adresse refusée* : format invalide, elle n’est pas ajoutée (message sous le champ).
- *Brouillon disparu de Gmail* : rien ne part, message explicite ; recommencer depuis MATRICE.
- *Texte retouché* : MATRICE ne le remplace jamais sans demander (changement de modèle ou de contact).

# Booking — les dates

**À quoi ça sert** : le planning de toutes les dates (intérêts, options, confirmées, annulées) de tous les artistes.

**Où** : onglet **Booking** (liste ou **Carte et trajets**).

![Booking](img/02_booking.png)

**Pas à pas — créer une date** :

1. **Nouvelle date** (ou depuis un suivi : **Poser une date**, ou depuis une fiche structure).
2. Saisir les informations, **Enregistrer**.

![Nouvelle date](img/20_fenetre_nouvelle_date.png){width=60%}

**Informations** : artiste*, spectacle (présélectionné s’il n’y en a qu’un actif, ou celui par défaut de l’artiste), statut*, jour (ou
plusieurs jours), structure, **lieu du concert*** (un seul champ — **Nouveau v2**), ville, code postal, type de contrat (Cession,
Production, Co-Production, Co-Réalisation), cachet HT, TVA, jauge ouverte, notes.

**Statuts** : Intérêt / Option / Confirmée (Salle, Festival), « Option Artiste » et « Confirmée Artiste » (dates de l’artiste sans
L’ArtBoristerie : dans le planning, jamais dans les montants — K01), Annulée, Sans suite.

**Boutons et options** : filtres (artistes, année, statuts), **Exporter** (Excel ou CSV : colonnes, code postal et ville du lieu,
options « Cachet HT » et « Montant HT après commission »), **Carte et trajets** (Départ A / Arrivée B, distances), **Restaurer**
(dates archivées).

**Conséquences** :

- Passer une date en **Confirmée** déclenche la **confirmation** (voir ci-dessous).
- Le **mode** booking / production vient de l’artiste ; il ne change plus dès qu’une facture de la date est émise (F16).
- Changer le jour d’une date confirmée **engagée** passe obligatoirement par **Reporter la date** (voir Production).

**Automatismes** : écriture dans l’agenda Google de l’artiste si elle est activée (**Nouveau v2**, voir « Agendas ») ; rappels de
contrat et de factures.

## Confirmer une date

**Pas à pas** :

1. Passer le statut à « Confirmée Salle » ou « Confirmée Festival » (Booking, Production, fiche de la date).
2. MATRICE ouvre **Valider les conditions** : cachet, acompte (%), commission (%), TVA, compte d’encaissement prévu.
3. Valider : les lignes de facturation sont créées (acompte, solde, commission), le **budget type** est posé (production), le mail de
   confirmation est préparé (destinataire = contact de la date, sinon du suivi lié ; jamais le premier contact d’office).

**Nouveau v2 — compte sans accès financier (A31)** : un compte qui a le droit de valider dans Booking mais pas l’accès financier peut
confirmer : la date passe « Confirmée », les lignes de paiement sont créées par le serveur, mais les étapes financières (conditions,
budget type, mail) sont marquées **« confirmation à finaliser »** et notifiées (sans montant) à un compte habilité, qui les finalise.

**Erreurs** : *« Choisis le destinataire de la confirmation »* : plusieurs contacts possibles ou aucun identifié ; le choisir.

# Production — dossiers des dates

**À quoi ça sert** : gérer chaque date confirmée (et les options) : conditions, contrat, factures, encaissements, budget, notes,
annulation, report.

**Où** : onglet **Production** ; un clic sur une date l’ouvre.

![Production](img/05_production.png)

## Conditions

![Conditions](img/05_prod_conditions.png){width=90%}

**Informations** : cachet HT, TVA de la date, % d’acompte(s), % de commission, structure qui encaisse les recettes (coproduction),
break (billets) et texte du break (coréalisation), « Booking uniquement sur cette date ».

**Conséquences** : changer le **cachet** recalcule les lignes en % non envoyées ; une ligne dont le montant a été saisi à la main
déclenche la question « Conserver ou recalculer ? » (F11). Si des factures sont émises : avertissement, montants émis inchangés.

## Suivi administratif

![Suivi administratif](img/05_prod_suivi.png){width=90%}

Étapes : Conf + FT + kit, pré-contrat complété, contrat envoyé, contrat signé, boucle technique, **Boucle communication** (date d’envoi
saisie à la main ; un brouillon ne vaut pas envoi — K13). Boutons : **Générer le contrat**, **Contrat ↗**, **Fiche de renseignements**,
**Vérifier la fiche**, **Ouvrir le dossier Drive**, **Créer le dossier** / **Lier un dossier**.

**Automatismes** : un rappel s’affiche (en rouge) et une notification part quand une étape attend depuis le délai réglé (G06).

## Factures et encaissements

![Factures](img/05_prod_factures.png){width=90%}

**À quoi ça sert** : acomptes, solde, commission, autres lignes ; leur facturation (Pennylane), leur envoi, leurs encaissements.

**Pas à pas — facturer** :

1. **Créer le devis** (Pennylane) pour la cession, puis **Facturer depuis le devis ↗** pour l’acompte et le solde.
2. **Synchroniser Pennylane** : numéro, montant, lien, PDF rangé dans le Drive.
3. Noter la **date d’envoi** (toujours à la main).
4. À réception : **Ajouter un encaissement** (date, montant TTC, **compte d’encaissement**, référence), ou **Noter payée**.

**Boutons et options** : **Ajouter un acompte**, **Autre ligne**, **Déverrouiller pour corriger** (facture émise ; motif obligatoire —
F09), **Remboursement à faire** / **Remboursement fait**, **Virement groupé…** (un virement réparti entre plusieurs dates), **Rattacher…**,
**Qualifier…**, **Hors MATRICE…**, **Réémise…**, **Détacher…** (avoirs et factures réémises — K10), « Relances suspendues ».

**Conséquences** :

- Le **solde** prend ce qui reste (cession − tous les acomptes) tant qu’il n’est pas émis (F05) ; une facture émise est figée (F08).
- Solde envoyé : aucun acompte ne peut plus le modifier (F07).
- **Compte d’encaissement** non renseigné : « Non renseigné », compté à part (F12).
- Au pied du tableau, cinq montants : reste contractuel, facturé net après avoirs, encaissé, remboursé, reste dû (F13).
- **Nouveau v2 — TVA** : la TVA vient des règles émetteur × destinataire × nature (Réglages › TVA) ; une TVA absente est « présumée »
  et signalée ; l’autoliquidation est distincte du 0 % (G16).

**Automatismes** : « Facture à faire », « Facture à envoyer » (3 jours ouvrés après la facture), « Paiement à vérifier » (10 jours
après l’envoi, sans limite), « Commission à virer » (dès le premier encaissement) ; avoirs Pennylane importés et déduits du reste dû.

**Erreurs** :

- *« Changement refusé : une facture émise en dépend »* : utiliser « Déverrouiller pour corriger » (montant HT, %, TVA) ou corriger dans
  Pennylane (avoir puis nouvelle facture).
- *« Facture existante »* au lieu de « Créer » : la ligne a déjà un numéro ou une date d’envoi : MATRICE ne crée jamais de seconde facture.
- *Avoir « À rattacher »* : son origine n’est pas indiquée dans Pennylane ; **Rattacher…** avec motif.

## Montants inconnus et TVA par défaut (1.100.0)

- **Cachet vide** : acompte et solde en %, commission et part du partenaire restent **« à renseigner »** (jamais 0 €) ; un avertissement
  s’affiche sous les lignes ; Pennylane refuse une facture d’un montant inconnu.
- **Taux de TVA vide** : le calcul applique 5,5 % (comportement existant) et le badge **« TVA par défaut 5,5 % »** le signale.
- **Changement de mode de l’artiste** : seules les dates **à venir**, sans opération financière et non réglées à la main, suivent ; le
  message dit combien de dates gardent leur mode.

## Budget de la date

![Budget](img/05_prod_budget.png){width=90%}

**À quoi ça sert** : budget prévisionnel et réel (dépenses, recettes de billetterie, droits et taxes, résultat, points d’équilibre).

**Pas à pas** :

1. Le **budget type** (spectacle, sinon artiste, sinon Réglages) est copié dans un budget vide (K04).
2. Ajouter / modifier les lignes : catégorie, libellé, quantité, prix unitaire, **prévu**, **réel**, payeur, date de paiement, pièce.
3. Glisser une facture, un bulletin ou une note de frais : MATRICE lit la pièce, propose la ligne et range le fichier ; **un justificatif
   ne signifie jamais « payé »** (date de paiement à part).

**Informations propres aux dates produites** : tarifs (prix TTC, quotas, TVA billetterie, frais), invitations, jauge ouverte (petite
jauge ≤ 300 places — K05), lignes de salaire au cachet ou sur facture, frais Movinmotion, CNM (« à renseigner » si la base manque — K07).

**Conséquences** : résultat prévisionnel, réel, partagé (coproduction) ; points d’équilibre calculés (trois scénarios) ; « budget
incomplet » tant qu’un coût manque (G10).

**État de chaque ligne (1.100.0)** : *payé* (date de paiement), *réalisé* (réel saisi), *engagé* (pièce numérotée, datée ou jointe, ou
facture de prestataire validée), *prévu*, *inconnu*. À la première saisie d’un réel, le prévu calculé est gardé (l’écart reste lisible).
La définition d’« engagé » attend ta confirmation (document des décisions).

**Frais de billetterie (1.100.0)** : les frais à la charge de l’organisateur sont déduits du résultat (ligne « Frais de billetterie »),
sauf si une ligne de budget « billetterie » a déjà un montant ; ils sont figés à la clôture.

**Automatismes (Nouveau v2)** : lignes reportées sans double compte — trajets, repas, hébergements, déplacements de tournée, dépenses
validées des notes de frais, factures de prestataires (sur demande) (G11).

## Notes

Onglet **Notes** : texte libre de la date (même contenu que la fenêtre de la date).

## Annuler une date

**Où** : Production › statut « Annulée » (ou **Annuler la date…**) ; onglet **Annulation** de la date.

**Pas à pas** :

1. Indiquer l’**origine** (artiste, organisateur, décision commune, autre), le **montant total dû après annulation** (HT, acompte compris ;
   0 € = sans frais), le motif et la date de décision, le justificatif (lien ou référence).
2. Régler la **commission** (à revoir, non due, maintenue) et, s’il y en a une, l’**indemnité d’annulation** (TVA choisie au cas par cas).
3. Suivre les régularisations (prévu / fait / reste) ; **Générer l’avenant…** ; **Clôturer…** quand tout est soldé.

**Conséquences** : factures émises et paiements intacts ; lignes non émises ramenées au reste à facturer ; « qui doit payer qui » affiché.
Aucun avoir ni remboursement créé automatiquement (G01–G04).

**Automatismes** : rappels « Avoir à émettre » et « Remboursement à faire (date annulée) » ; un mouvement ultérieur rouvre le dossier.

## Reporter une date

**Où** : Production › **Reporter la date…** (ou changement du jour d’une date engagée).

**Pas à pas** : nouvelle date, motif*, lien de l’avenant de report ; valider.

**Conséquences** : facture d’acompte inchangée ; solde non émis, rappels (J-7) et boucles suivent la nouvelle date (G05).

**Erreurs** : *« Utilise Reporter la date »* : la date est engagée, son jour ne se change pas directement.

# Ticketing et billetterie

**À quoi ça sert** : suivre les ventes des dates confirmées : jauge, break, billets vendus, recettes, frais, encaissements, résultats.

**Où** : onglet **Ticketing** ; sous chaque date, « **Relevés, recettes et indicateurs** » (Nouveau v2).

![Ticketing](img/06_ticketing.png)

![Billetterie d’une date](img/06b_billetterie.png){width=90%}

## Relevés des ventes (Nouveau v2)

**Pas à pas** :

1. **Nouveau relevé** : jour du relevé, **total vendu (cumul)**, invitations, et, si connu, le **détail par tarif**.
2. **Enregistrer**.

**Conséquences** :

- évolution, rythme (billets par jour sur 7 jours), courbe ;
- recette : par tarif si le relevé est ventilé, sinon **estimée** au prix moyen prévisionnel (signalée) ;
- date produite : le dernier relevé ventilé devient les billets vendus du budget.

**Boutons** : **Corriger** (tracé), **Annuler** (motif obligatoire, le relevé reste barré), **Frais et encaissements** (frais fixes, %,
forfait ; à la charge du public ou de l’organisateur ; remboursements ; encaissements réels), **Importer des relevés (CSV / Excel)**
(aperçu, correspondance des colonnes, doublons repérés), **Catégories tarifaires** (dates non produites).

**Erreurs** : *« Un relevé existe déjà ce jour-là »* : corriger celui-ci ; *« Le détail par tarif ne correspond pas au total »* :
compléter le détail (enregistrable après confirmation).

## Break et résultats (Nouveau v2)

- **Break** : le break du contrat saisi fait référence ; sans break saisi, pour une date produite, MATRICE affiche le break **calculé**
  (« calculé : 212 ») à partir du budget prévu (G12). « Reste pour le break » et le remplissage l’utilisent.
- **Résultats** (dates produites) : prévisionnel (budget prévu), actualisé (billets vendus, coûts prévus), réel (quand le budget réel est
  complet) — mêmes calculs que Production › Budget (G14).

## Catégories tarifaires d’une date en cession (Nouveau v2)

**Pas à pas** : **Catégories tarifaires** › une ligne par catégorie : « libellé ; prix TTC ; quantité ; TVA % ; frais » › **Enregistrer**.

**Conséquences** : les relevés peuvent être ventilés par catégorie et la recette de l’organisateur estimée ; **rien n’entre dans les
comptes de L’ArtBoristerie** (G15).

**Erreurs** : *« Ligne 2 : nombres positifs attendus »* : vérifier les séparateurs « ; » et les nombres.

**Limite** : aucune connexion directe à une plateforme de billetterie (A29 : accès Shotgun à demander par Anthony) ; l’import CSV / Excel
la remplace.

# Communication

**À quoi ça sert** : suivre la communication de chaque date (boucle com, visuels, annonces) et, **Nouveau v2**, les **campagnes Brevo**.

**Où** : onglet **Communication** › **Communication des dates** / **Campagnes Brevo**.

![Communication](img/07_communication.png)

## Sélection de destinataires vers Brevo (1.100.0)

Dans Destinataires : **Exporter (CSV)** télécharge la sélection (aucun envoi) ; **Créer une liste Brevo** crée une nouvelle liste avec
les adresses retenues — refusé tant que le réglage n’est pas activé (décision A27), avec le message qui l’explique.

## Campagnes Brevo (Nouveau v2)

![Campagnes Brevo](img/07b_campagnes.png)

**Pas à pas** :

1. **Destinataires** : créer une **sélection** depuis le répertoire (fonctions, étiquettes, localisation, jauges, configuration,
   projets, statuts de suivi), inclusions et exclusions manuelles ; chaque exclusion est expliquée.
2. **Lettres** : composer une lettre par blocs (titre, texte, image, bouton…) ; un modèle Brevo existant n’est jamais modifié (copie).
3. **Campagnes** : choisir la lettre et la sélection, **envoyer un test**, puis **envoyer** en tapant « ENVOYER ».

**Conséquences** : une adresse = un envoi ; désabonnements appliqués par Brevo ; indicateurs (ouvertures, clics) relus dans Brevo.

**Automatismes** : aucun envoi sans la saisie de « ENVOYER » ; jamais en mode essai.

**Erreurs** : *« Brevo : clé absente »* : Réglages › Brevo ; *liste Brevo depuis une sélection* : désactivée tant qu’Anthony ne l’a pas
décidé (A27).

# Mails — messagerie intégrée

**À quoi ça sert** : lire, écrire, ranger les mails des boîtes de l’équipe et les **rattacher** aux suivis, dates et structures.

**Où** : onglet **Mails**.

![Mails](img/04_mails.png)

**Pas à pas — répondre** :

1. Ouvrir une conversation (boîte unifiée, réception, non lus, étoilés, à rattacher).
2. **Répondre**, **Répondre à tous** ou **Transférer** ; l’**identité** proposée est l’adresse qui a reçu le message (modifiable).
3. Relire les « Liens à vérifier », **Envoyer** (ou garder en brouillon).

**Boutons et options** : **Nouveau mail**, **Actualiser**, **Archiver**, **Corbeille** / **Retirer de la corbeille**, **Marquer non lu**,
**Libellés**, **Chercher dans Gmail**, **Programmer une relance**, **Valider la suggestion** (rattachement proposé), **Afficher les images**.

![Fenêtre de rédaction](img/27_fenetre_mail.png){width=70%}

**Rédiger (1.100.0)** :

- **plusieurs fenêtres** de rédaction ouvertes en même temps (réduire l’une avec « Réduire », en ouvrir une autre) ; chacune a son brouillon ;
- **brouillons** gardés aussi sur le serveur : bouton **Brouillons** pour reprendre ou supprimer, y compris depuis un autre appareil ;
  sur un compte IMAP, le brouillon est aussi copié dans le dossier « Brouillons » et retiré à l’envoi ;
- **pièces jointes depuis un compte IMAP** : fichier du poste, de MATRICE ou de Drive (30 pièces et 25 Mo au plus) ; un **transfert**
  reprend les pièces d’origine ; copie dans « Envoyés » ;
- **réponse croisée** : répondre à une conversation d’un compte en envoyant depuis l’autre boîte garde le fil et le rattachement ;
- **glisser-déposer** (ordinateur) : un mail glissé sur un dossier y est rangé (même effet que « Déplacer… »).

**Comptes (Nouveau v2)** : Réglages › Messagerie : comptes et identités — Gmail (script existant) et IMAP / SMTP (OVH et fournisseurs
standards ; mot de passe saisi par le titulaire, gardé côté serveur).

![Messagerie : comptes](img/15_Messagerie_comptes_et_identites.png){width=70%}

**Conséquences** :

- une conversation est commune à tous les comptes, sans doublon ;
- **rattachement** automatique seulement par identité (fil de prospection, réponse à un message rattaché) ; sinon **suggestion à valider**
  (H09) ;
- conversation d’un compte personnel visible de son titulaire ; rattachée à une fiche, lisible par ceux qui ont droit à la fiche, jamais
  modifiable par eux.

**Erreurs** : *message trop lourd (Gmail : 25 Mo)* — rien n’est parti, retirer des pièces ; *Microsoft 365* : non pris en charge tant
que la connexion OAuth n’est pas décidée (A26).

# Agendas des artistes

**À quoi ça sert** : voir les indisponibilités des artistes (lecture) et, **Nouveau v2**, écrire les dates Option / Confirmée dans leur
agenda Google.

**Où** : Réglages › Agendas des artistes ; planning de Booking.

![Agendas](img/15_Agendas_des_artistes_lecture_seule_.png){width=70%}

**Pas à pas (écriture, Nouveau v2)** : activer l’écriture pour l’agenda du projet ; **Aperçu** des événements qui seront créés,
modifiés ou supprimés ; **Appliquer**.

**Conséquences** : événement journée entière « Statut — Lieu — Ville », sans montant ni donnée personnelle ; seuls les événements
**MATRICE du projet** sont touchés : deux projets partageant le même agenda ne modifient jamais les événements l’un de l’autre (A32).

**Automatismes** : lecture toutes les 5 minutes par un script séparé (lecture seule).

**Limite** : le script d’écriture (projet Google séparé) n’est pas encore installé : non vérifié en réel.

# Tour Management — tournées (Nouveau v2)

**À quoi ça sert** : organiser une tournée ou une date isolée de bout en bout : équipe, planning de chaque journée, hébergements, repas,
transports, matériel, carnets ATA, invitations, feuilles de route publiées et annonces.

**Où** : onglet **Tournées** ; une tournée s’ouvre par son nom. Réservé aux **gestionnaires de tournée** (Réglages › Tour Management ;
par défaut anthony@ et production@).

![Tournées](img/12_tournees.png)

## Créer une tournée

**Pas à pas** :

1. **Nouvelle tournée**.
2. Choisir l’artiste, le nom, les **dates de Booking** qui la composent (ou « date isolée »).
3. **Enregistrer** : l’équipe du projet (membres de l’artiste) est reprise ; les journées sont créées.

![Nouvelle tournée](img/26_fenetre_tournee.png){width=60%}

**Boutons** : **Dates et séquences** (journées sans concert, voyages), **Publier** (feuilles de route), **← Tournées**.

## Planning

![Planning](img/12_tm_planning.png)

**Pas à pas** : sur chaque journée, **Événement** : type (départ, balance, concert, démontage, interview…), début, fin, lieu,
participants, **contacts locaux** (« nom ; fonction ; téléphone », un par ligne), **documents** (dépôt de fichiers), visibilité.

**Options** : heure relative à un autre événement (« fin de la balance + 2 h ») ; heure après minuit affichée « 01:30 (+1) » ; fuseau par
événement ; **Décaler** (décalage groupé), **Dupliquer**, **Journée type**, **Compléments** (accès, technique, documents de la journée).

**Conséquences** : chevauchements, arrivée tardive, temps de route insuffisant et indisponibilités sont **signalés** (jamais corrigés seuls).

## Équipe

![Équipe](img/12_tm_equipe.png)

**Informations** : nom, mail, téléphone, postes (musicien, technicien, chauffeur, tour manager…), périodes de présence, absences, droits
de consultation (par poste, ajustables), régime alimentaire (réservé aux gestionnaires).

**Conséquences** : l’indisponibilité déclarée dans l’espace individuel d’une personne est signalée sur les jours concernés.

## Hébergements

![Hébergements](img/12_tm_hebergements.png)

**Pas à pas** : **Ajouter un hébergement** : nom, adresse, arrivée, départ, petit-déjeuner, parking, informations, prise en charge
(production ou autre), coût prévu et réel, **documents de réservation** ; puis **chambres** (type, numéro, occupants).

**Conséquences** : chambre au-delà de sa capacité ou personne logée deux fois : signalé. Prise en charge « production » : coût reporté au
budget de la date de concert du jour d’arrivée (ligne recalculée).

**Erreurs** : *« Coût non reporté : aucune date de concert »* — l’hébergement n’est rattaché à aucune date : vérifier les dates.

## Repas

![Repas](img/12_tm_repas.png)

**Pas à pas** : **Saisir des repas** (jour, moment, pris en charge par la production ou per diem, nombre, montant) ; **Reporter dans les
budgets** : une ligne par nature et par date produite, recalculée (jamais additionnée deux fois).

## Transports

![Transports](img/12_tm_transports.png)

**Pas à pas** : **Ajouter un déplacement** : type (véhicule, vol, train, local, autre), libellé, jour, heures, fuseau, départ, arrivée,
**étapes intermédiaires** (« lieu ; heure », une par ligne), véhicule, chauffeur, passagers, référence, **coût**, **payé par** (L’ArtBoristerie, un
membre remboursé par note de frais, l’organisateur, autre), **trajet estimé** lié, **billets et justificatifs**.

![Déplacement](img/25_fenetre_deplacement.png){width=60%}

**Conséquences** :

- contrôles : places du véhicule, arrivée après l’événement suivant d’un passager ;
- **coût** reporté au budget de la date desservie (concert du jour d’arrivée, sinon le suivant) sur une ligne « Déplacement : … »,
  recalculée, **seulement s’il est payé par L’ArtBoristerie** ; payé par un membre et remboursé par note de frais, c’est la note de frais
  validée qui porte le coût (jamais deux fois) ; relié à un **trajet estimé**, c’est le trajet ; supprimer le déplacement
  remet sa ligne à zéro (jamais supprimée) (G11) ; un coût inconnu reste « à renseigner » (jamais 0 €) ;
- une dépense de note de frais peut être **reliée** à un déplacement « payé par note de frais » ; ce choix ne peut plus changer tant
  qu’une dépense y est reliée (1.100.0).

**Erreurs** : *« Heure au format HH:MM »* ; *« Coût non reporté : aucune date de concert pour ce déplacement »*.

## Carte

![Carte](img/12_tm_carte.png)

Itinéraire de la tournée (lieux des journées, hébergements), liens vers les cartes.

## Matériel et carnets ATA

![Matériel](img/12_tm_materiel.png)

**Matériel** : inventaire par projet (désignation, quantité, valeur, provenance, état, documents), affecté à la tournée et au véhicule ;
**liste de chargement** (déchargement en ordre inverse).

![Carnets ATA](img/12_tm_ata.png)

**Carnets ATA** : documents préparatoires (liste générale, pays, dates) ; échéances de validité et de retour signalées ; valeur absente =
« à indiquer ». Le carnet officiel est délivré par la CCI.

## Invitations

![Invitations](img/12_tm_invitations.png)

**Pas à pas** : demandes d’invitations par représentation (demandeur, nombre, statut) ; quota de la date ; dépassement signalé.

## Feuilles de route et annonces

![Feuilles de route](img/12_tm_feuilles.png)

**Pas à pas** :

1. Vérifier les **rubriques** (horaires, contacts locaux, documents, hébergement, transports… ; finances et administratif confidentiels).
2. **Publier** : une version figée par personne et une vision générale.
3. **Lien privé** (révocable) à envoyer à chaque personne : consultation sans compte, **hors connexion** sur téléphone.

**Conséquences** : chacun ne voit que ce que ses droits permettent ; une publication ultérieure crée une nouvelle version.

**Limite** : les documents apparaissent par leur nom ; ils ne s’ouvrent pas depuis la page publique (« disponibles auprès de la production »).

![Annonces](img/12_tm_annonces.png)

**Annonces** : message ciblé (équipe, postes, personnes), confirmations de lecture. **(1.100.0)** Cocher « Préparer aussi un mail »
ouvre une fenêtre de rédaction **préremplie** (destinataires en copie cachée) ; **Rappel par mail aux non-lecteurs** fait de même pour
ceux qui n’ont pas confirmé. Rien ne part sans toi (envoi automatique : décision A18).

## Régisseur sans accès financier (1.100.0)

Un compte qui a le module Tour Management **sans l’accès financier** voit et modifie toute la logistique (planning, équipe,
hébergements, repas, déplacements, matériel, invitations, feuilles de route), peut **publier** et créer les liens **par personne**.
Il ne voit **aucun montant** : colonnes et champs de coût masqués, montants gardés à part par la base, versions publiées affichées sans
les rubriques financières ; le lien « vision générale » lui est refusé. Une publication faite par ce compte ne contient pas de montants.

# Espaces individuels (Nouveau v2)

**À quoi ça sert** : donner à chaque artiste, technicien ou prestataire une page personnelle (espace.html) : feuilles de route,
horaires, annonces, disponibilités, dossier administratif, notes de frais, factures.

**Où** : onglet **Espaces** (équipe) ; la personne utilise **espace.html** (connexion par code reçu par mail, sans mot de passe).

![Espaces](img/13_espaces.png)

## Créer et inviter

**Pas à pas** :

1. **Nouvel espace** : nom, adresse mail, **postes** (musicien, technicien…), **projets**.
2. **Inviter** : la personne reçoit un mail avec le lien et se connecte par code.

![Nouvel espace](img/24_fenetre_espace.png){width=60%}

**Boutons** : **Droits par poste** (ce que chaque poste voit : feuilles de route, horaires, annonces, dossier, disponibilités, notes
de frais, factures…), droits ajustables par personne, **Demande de disponibilité** (dates, destinataires).

**Conséquences** : défaut prudent ; tout le reste est désactivé jusqu’à décision (A19). Les droits sont appliqués par le serveur.

## Ce que fait la personne dans son espace

- **Disponibilités** : indisponible / disponible par période, réponses aux demandes ; une indisponibilité **ne modifie jamais** une
  décision de booking (elle est signalée comme conflit dans les tournées).
- **Dossier administratif** : identité, coordonnées, sécurité sociale, IBAN… ; une modification **sensible** attend la validation de
  l’administration (Espaces › « Valider » / « Refuser »).
- **Notes de frais** (si autorisé) : dépenses et justificatifs.
- **Factures de prestataire** (si autorisé) : dépôt du PDF.

## Factures des prestataires

**Pas à pas (équipe)** : **Valider** / **Refuser** (motif) → **Noter le règlement** (date) ; **Rattacher** : tournée et ligne de
budget ; **Ajouter au réel** (facture validée, accès financier) ; **Retirer le report** pour l’annuler.

**Conséquences (1.100.0)** : le HT de la facture **s’ajoute** au réel de la ligne, une seule fois, après une confirmation qui montre le
calcul (ex. « 180,00 € + facture 250,00 € = 430,00 € HT ») ; « Retirer le report » le soustrait (ligne vide avant : redevient vide) ;
tant que le report existe, ni la ligne ni le HT de la facture ne changent ; aucun paiement automatique (E02).

**Erreurs** : *« Montant HT de la facture non indiqué : rien n’est reporté »*.

# Notes de frais (Nouveau v2)

**À quoi ça sert** : saisir les dépenses avancées, les regrouper en notes, les faire valider et rembourser, et les reporter aux budgets.

**Où** : onglet **Frais** (et espace individuel). Valideurs : Réglages › Notes de frais.

![Frais](img/14_frais.png)

**Pas à pas** :

1. **Nouvelle dépense** : personne, date, nature (carburant, péage, train, repas, hébergement…), fournisseur, description, montants
   (deux valeurs suffisent : TTC et taux, ou HT et TVA ; jusqu’à deux taux), devise et taux de conversion, TVA récupérable, dates
   concernées, trajet lié, kilomètres (indemnités au barème), justificatif.
2. **Nouvelle note** : regrouper ses dépenses (une note ne reçoit que des dépenses de la même personne, tant qu’elle est en brouillon ou à corriger), **Soumettre**.
3. Valideur : accepter ou refuser chaque ligne (motif), **Valider** la note ; enregistrer les **avances** et les **remboursements**.

![Nouvelle dépense](img/23_fenetre_depense.png){width=60%}

**Conséquences** :

- une TVA absente n’est jamais inventée (« non déterminée ») ;
- essence et péages réels d’abord ; indemnités kilométriques au barème des Réglages seulement ; frais réels et indemnités refusés
  ensemble sur un même trajet ; dépense saisie deux fois signalée ;
- note validée : dépenses reportées au budget des dates (une fois) ; liée à un trajet : réel de la ligne du trajet ;
- montants visibles seulement par la personne et les comptes habilités, y compris dans les notifications (A33).

**Automatismes** : notifications de soumission et de validation (sans montant) ; document imprimable de la note.

**PDF complet (1.100.0)** : un seul fichier — page de la note (tableau numéroté HT / TVA / TTC / retenu, totaux, avances, validation)
puis les justificatifs **dans l’ordre des lignes**, chacun titré « Ligne n ». Un justificatif HEIC, WEBP ou un PDF protégé n’est jamais
omis : une page « Ligne n » le signale (à joindre à part). Une dépense « déplacement de tournée payé par note de frais » se relie au
déplacement : la note validée porte alors son coût dans le budget (V06, T05).

**Erreurs** : *« Une TVA absente n’est jamais inventée »* : saisir au moins deux valeurs lisibles du justificatif ; *note validée non
modifiable* : seul un valideur peut encore changer ses dépenses.

# Salariés, embauches et paie

**À quoi ça sert** : fiches salariés (questionnaire RH), documents, et récapitulatif des embauches à transmettre à Movinmotion.

**Où** : onglet **Salariés** › **Salariés** / **Embauches et paie**.

![Salariés](img/11_salaries.png)

## Fiches salariés

**Pas à pas** : créer la fiche, **envoyer le questionnaire RH** (page rh.html, lien personnel) ; la personne remplit identité, adresse,
sécurité sociale, Congés Spectacles, IBAN / BIC, pièces d’identité, permis ; les documents arrivent dans sa fiche.

**Conséquences** : le compteur indique les champs obligatoires remplis ; les données secrètes sont masquées et réservées au droit
« administratif ».

**Erreurs** : *champs obligatoires ignorés dans la fenêtre Salarié* (anomalie connue I07) : vérifier avec le compteur.

## Embauches et paie (Nouveau v2)

![Embauches et paie](img/11b_paie.png)

**Pas à pas** :

1. Choisir éventuellement une **tournée** (liste « Tournée ») pour limiter le récapitulatif à ses dates.
2. Compléter la **Rémunération** de chaque ligne (cachet, heures, jours ; nombre × montant brut, ou brut total).
3. Suivre le traitement (à embaucher → embauché → … → payée).
4. **Export pour Movinmotion** (CSV, référence MATRICE-<ligne>).
5. Après la paie : **Importer les coûts définitifs** (CSV Movinmotion) → budgets actualisés.

**Conséquences** : une personne payée sur facture n’a pas de bulletin ; frais de bulletin séparés (20,30 € par salarié et par date) ;
aucun barème social calculé par MATRICE ; un import n’est jamais appliqué deux fois.

**Erreurs** : *« Colonnes Référence et Coût introuvables »* : vérifier l’en-tête du fichier ; *lignes refusées* : référence inconnue
(motif affiché).

# Projets et artistes

**À quoi ça sert** : la fiche de chaque artiste : aperçu, dates, suivis, budget et compte, membres, spectacles, fiche artiste,
administratif, documents, journal.

**Où** : onglet **Projets** ; un artiste s’ouvre par son nom.

![Projets](img/10_projets.png)

![Fiche artiste](img/10b_fiche_artiste.png)

**Informations** : nom*, actif, mode (booking / production), % de commission, % d’acompte (0 = sans acompte), co-producteur par défaut,
structure administrative (référence légale et TVA), compte dédié, couleur, photo.

**Boutons** : **Modifier**, **Nouveau spectacle** (budget type par personne : rôle, cachet ou facture, tarif), **Ajouter un membre**,
**Créer le dossier Drive (modèle artiste)**, **Copier le lien de la fiche artiste** (page publique artiste.html), **Exporter** (budget et
compte pour l’artiste), **Importer un export Movinmotion**.

**Conséquences** :

- changer le **mode** de l’artiste fait suivre ses dates futures non engagées (voir F16 : anomalie sur les dates passées) ;
- changer le % d’acompte ou de commission ne modifie aucune date existante ;
- la fiche artiste publique reprend les informations de la structure administrative ; une réponse différente de l’artiste est listée
  « À vérifier », jamais appliquée.

**Erreurs** : *nom vide refusé sans message* (anomalie connue I06).

# Pages publiques

| Page | Pour qui | À quoi elle sert |
|---|---|---|
| fiche.html | organisateur d’une date | fiche de renseignements (lieu, horaires, contacts, accueil) ; lien à jeton |
| artiste.html | artiste | fiche artiste (administratif, technique) ; lien à jeton |
| rh.html | salarié | questionnaire RH et documents ; lien personnel |
| espace.html (v2) | artiste, technicien, prestataire | espace individuel, connexion par code |
| route.html (v2) | membre d’une tournée | feuille de route publiée, hors connexion ; lien révocable |

**Erreurs** : *« Dossier indisponible »* — lien expiré ou révoqué : en demander un nouveau à la production.

# Réglages

**Où** : menu à son nom › **Réglages** (Réservé : droit « Réglages » ; les réglages sensibles sont réservés aux administrateurs ;
**Nouveau v2** : le droit « Paramètres opérationnels » donne accès seulement aux préférences et à « Véhicules et carburant »).

![Réglages](img/15_reglages.png)

## Pourcentages par défaut

![Pourcentages](img/15_Pourcentages_par_defaut.png){width=70%}

Acompte (% du cachet ; 0 = sans acompte), commission booking et production, taxe CNM, coût Movinmotion par bulletin.
**Conséquences** : appliqués aux **nouvelles** dates confirmées ; **Appliquer … aux acomptes et soldes pas encore envoyés** met à jour les
dates existantes (jamais une facture émise ; bouton masqué si l’acompte est 0 %).

## TVA et autoliquidation (Nouveau v2)

![TVA](img/15_TVA_et_autoliquidation.png){width=70%}

Règles émetteur × destinataire × nature (commission, cachet, part de partenaire) → taux ou **autoliquidation**. La règle la plus
précise s’applique ; une règle ajoutée ne change jamais une facture émise (les lignes concernées sont signalées « à qualifier »).

## Véhicules et carburant (Nouveau v2)

![Véhicules](img/15_Vehicules_et_carburant.png){width=70%}

Véhicules (nom, type, carburant, consommation aux 100 km, classe de péage, places), **prix du carburant** daté (saisi à la main ; source
automatique : décision A8), point de départ des trajets. Le prix et la consommation sont copiés sur chaque trajet (référence historique).

## Notes de frais, Tour Management (Nouveau v2)

![Notes de frais](img/15_Notes_de_frais.png){width=70%}

Valideurs des notes de frais, barème des indemnités kilométriques. **Tour Management** : gestionnaires de tournée, droits par poste.

![Tour Management](img/15_Tour_Management.png){width=70%}

## Délais et automatismes

![Délais](img/15_Delais_et_automatismes.png){width=70%}

**Pas à pas** : modifier un délai (relance commerciale, rappels administratifs, factures, tâches) ou la règle des week-ends ; MATRICE
affiche l’ancienne et la nouvelle valeur, les dossiers concernés, les nouvelles échéances, les rappels dus tout de suite ; choisir
« nouvelles dates seulement » (par défaut) ou « toutes les dates » ; **Enregistrer**.

**Conséquences** : aucun nouvel automatisme ni envoi ; une version illisible est ignorée (la précédente reste, signalée).

## Sécurité et profils (Nouveau v2)

![Sécurité](img/15_Securite.png){width=70%}

**À quoi ça sert** : décider qui voit et fait quoi.

**Pas à pas** :

1. **Profils** : partir d’un des 10 profils types (Administrateur, Booking, Production, Comptabilité, Tour manager…) ou en créer un.
2. Pour chaque **module** : consulter, créer, modifier, supprimer, importer, exporter, valider ; plus **accès financier**, **accès
   administratif**, **projets autorisés**, **éléments sans projet**.
3. **Attribuer** un profil à chaque compte.
4. **Double authentification** : l’activer pour un compte, puis la rendre obligatoire.
5. **Historique** des modifications ; **Corbeille** (restaurer, supprimer définitivement : administrateurs) ; **Sauvegarde** manuelle.

**Conséquences** :

- **un compte sans profil n’a aucun droit** ; les deux comptes actuels (anthony@, production@) reçoivent le profil Administrateur à la mise
  en production : leur accès ne change pas ;
- les droits sont appliqués par la base et les fonctions serveur (un bouton masqué n’est pas la seule protection) ;
- un administrateur ne peut pas se retirer ses propres droits ;
- un compte avec « valider » dans Booking mais sans accès financier peut **confirmer** une date ; les étapes financières sont finalisées par
  un compte habilité (A31) ;
- les montants des notes de frais ne sont visibles que de la personne et des comptes habilités (A33).

**Erreurs** : *« Droit insuffisant »* : demander à un administrateur ; *compte bloqué après changement de téléphone* : un administrateur
réinitialise la double authentification.

## Messagerie : comptes et identités (Nouveau v2)

![Messagerie](img/15_Messagerie_comptes_et_identites.png){width=70%}

**Pas à pas — ajouter un compte OVH ou IMAP** :

1. **Ajouter un compte** : fournisseur, adresse, nom affiché, serveurs (pré-remplis pour OVH), partage avec d’autres membres, identités
   d’expédition, signature.
2. **Mot de passe** : saisi par le **titulaire** seulement, rangé dans le coffre du serveur (jamais affiché).
3. **Tester**, puis **Synchroniser**.

**Erreurs** : *« Mot de passe du compte à enregistrer »* ; *« Connexion au serveur de messagerie impossible »* : vérifier serveur et port
(993 / 465) ; Microsoft 365 : non disponible (A26).

## Intégrations

### Pennylane

![Pennylane](img/15_Pennylane.png){width=70%}

1. Pennylane › Paramètres › Connectivité › Développeurs › Générer un jeton API (lecture et écriture : Clients, Factures clients, Devis).
2. Réglages › Pennylane : coller le jeton (**par Anthony**), puis **Tester**.
3. Format utilisé : Projet = artiste ; Date de réalisation = date du concert ; Titre = artiste ; Description = « date • Ville (CP) • Salle ».

**Règles** : MATRICE ne modifie jamais une facture envoyée ; les avoirs sont créés dans Pennylane par Anthony et importés.

### Google : Drive et Gmail (scripts)

![Google](img/15_Google_Drive_et_Gmail.png){width=70%}

Script de **production@** (Drive, Gmail, notifications) et script de **prospection** (boîte anthony@). Ils ne se mettent **pas à jour
seuls** : Réglages › Google indique « À jour » ou « Mise à jour nécessaire ».

**Mettre à jour le script de production@** :

1. Ouvrir le projet sur script.google.com, connecté en production@.
2. Réglages › Google › **Copier le code à jour** ; dans Code.gs, tout sélectionner, coller, enregistrer.
3. Déployer › Gérer les déploiements › crayon › Version : « Nouvelle version » › Déployer (l’adresse …/exec ne change pas).
4. Si Google demande des autorisations : Autoriser (compte production@ › Paramètres avancés › Accéder au projet).

**Mettre à jour le script de prospection (anthony@)** : Réglages › Prospection › **Copier le code du script** ; coller sur
script.google.com (anthony@) ; nouvelle version de déploiement ; **Tester** (doit afficher anthony@).

**Nouveau v2 à installer après accord** : déclencheur horaire `recapJob` (récapitulatifs de notifications) ; projet séparé « Agenda —
écriture » (autorisation calendar.events).

### Brevo

![Brevo](img/15_Brevo.png){width=70%}

1. Brevo › SMTP & API › Clés API › Générer : copier la clé (xkeysib-…).
2. Brevo › Paramètres › Sécurité › IP autorisées : désactiver le blocage des IP inconnues.
3. Réglages › Brevo : coller la clé (**par Anthony**) et le numéro de liste.
4. **Envoyer tous les contacts** une fois ; ensuite chaque contact part seul. Un contact désabonné n’est jamais réabonné par MATRICE.

### Agendas des artistes, prospection, import, budget type, modèles, contrats

![Prospection](img/15_Prospection.png){width=70%}

- **Prospection** : expéditeurs, signatures (Anthony, Chloé), adresse du script.
- **Import de masse** : comptes autorisés à importer.
- **Budget type** : budget posé sur chaque nouvelle date en production (rôles, tarifs par jauge, cachet / facture).
- **Modèles de mail** et **Contrats** (modèles Google Doc ; jamais écrasés ni supprimés).

![Budget type](img/15_Budget_type.png){width=70%}

# Parcours par profil

## Administrateur (Anthony)

1. **Chaque matin** : cloche (rappels), To Do, Production › « Anciens éléments à traiter ».
2. **Prospection** : fiche structure › Prospection (anthony@) ; relances depuis le suivi ; réponses dans Mails, rattachées au suivi.
3. **Confirmer une date** : statut « Confirmée » › Valider les conditions › mail de confirmation ; finaliser les « confirmations à
   finaliser » faites par un compte sans accès financier.
4. **Contrat** : Production › Suivi admin › Générer le contrat › envoi › contrat signé.
5. **Facturation** : devis Pennylane › facture d’acompte, puis de solde › dates d’envoi › encaissements (compte d’encaissement).
6. **Budget** : budget type › pièces glissées › dépenses réelles payées (date de paiement) ; comparer avec COST€ pendant la transition.
7. **Tournée** : Tournées › planning, équipe, hébergements, transports › Publier les feuilles de route.
8. **Équipe** : Réglages › Sécurité › profils et comptes ; Espaces › droits par poste ; validation des modifications sensibles.
9. **Fin de date** : relevés de billetterie › résultat réel › clôture (coproduction) ; notes de frais validées ; paie (export / import
   Movinmotion).
10. **Mises à jour** : scripts Google à redéployer quand Réglages › Google indique « Mise à jour nécessaire ».

## Collaborateur (booking, production, comptabilité)

Selon son profil :

- **Booking** : Booking, Suivi, Structures, Contacts, Mails ; il peut confirmer une date (droit « valider ») ; sans accès financier, les
  conditions et le budget sont finalisés par un collègue habilité.
- **Production** : Production (conditions, suivi admin, budget), Tournées, Frais, « Paramètres opérationnels » (carburant, véhicules).
- **Comptabilité** : Factures, encaissements, avoirs, notes de frais (validation), paie.

Il ne voit que les **projets autorisés** par son profil et, si le droit est donné, les éléments sans projet.

## Artiste

1. Reçoit le **lien de sa fiche artiste** (artiste.html) : complète l’administratif et la technique ; une valeur différente de la
   structure administrative est vérifiée par l’équipe.
2. Reçoit l’invitation à son **espace individuel** (espace.html, connexion par code) : feuilles de route, horaires, annonces,
   disponibilités ; selon ses droits, dossier administratif et notes de frais.
3. Reçoit le **lien de sa feuille de route** (route.html), consultable hors connexion en tournée.
4. Si l’écriture est activée : ses dates Option / Confirmée apparaissent dans son agenda Google (sans montant).

## Technicien

1. Questionnaire **RH** (rh.html) pour l’embauche.
2. **Espace individuel** : disponibilités (réponses aux demandes), feuille de route, annonces (confirmation de lecture), notes de frais
   si autorisées.
3. **Prestataire sur facture** : dépôt de la facture dans son espace ; suivi déposée → transmise → validée → réglée.

# Erreurs fréquentes et solutions

| Message ou situation | Cause | Solution |
|---|---|---|
| Aucun onglet après connexion | compte sans profil (v2) | un administrateur attribue un profil |
| « Indique … » | champ obligatoire vide | compléter le champ ; la fenêtre reste ouverte |
| « Changement refusé : une facture émise en dépend » | cachet, %, TVA d’une date facturée | « Déverrouiller pour corriger » ou avoir Pennylane |
| « Facture existante » au lieu de « Créer » | ligne déjà numérotée ou envoyée | rien à faire : MATRICE ne crée jamais de doublon |
| Avoir « À rattacher » | origine absente dans Pennylane | « Rattacher… » avec motif |
| « Utilise Reporter la date » | date engagée | Production › Reporter la date… |
| Compte d’encaissement « Non renseigné » | paiement noté sans compte | choisir le compte sur la ligne |
| « Budget incomplet » | coût ou CNM à renseigner | compléter la ligne signalée |
| Break « calculé » | aucun break du contrat saisi | saisir le break du contrat s’il existe |
| « Un relevé existe déjà ce jour-là » | deux relevés le même jour | corriger le relevé existant |
| « Coût non reporté : aucune date de concert » | hébergement / déplacement hors dates | vérifier les jours de la tournée |
| « Une TVA absente n’est jamais inventée » | justificatif illisible | saisir deux valeurs lisibles |
| « Pièces jointes : pas encore prises en charge pour un compte IMAP » | envoi IMAP avec pièce jointe | envoyer depuis la boîte Gmail ou sans pièce |
| « Envoi programmé : seulement depuis un compte IMAP / SMTP » | programmation depuis Gmail | utiliser « Programmer l’envoi » de Gmail |
| « Une dépense ne s’ajoute qu’à une note de la même personne » / « Note transmise ou validée » | dépense ajoutée à la note d’un autre ou à une note déjà soumise | créer la dépense hors note, ou demander au valideur de remettre la note « à corriger » |
| « Droit « Messagerie » insuffisant » | profil sans le module Messagerie | demander un profil adapté à un administrateur |
| « Dossier non vide » | suppression d’un dossier IMAP | déplacer d’abord ses messages |
| « Mot de passe du compte à enregistrer » | compte IMAP sans mot de passe | Réglages › Messagerie › Mot de passe (titulaire) |
| « Message trop lourd » | plus de 25 Mo (Gmail) | retirer des pièces |
| « Dossier indisponible » (page publique) | lien expiré ou révoqué | demander un nouveau lien |
| Script Google « Mise à jour nécessaire » | code modifié dans MATRICE | copier le code, nouvelle version de déploiement |
| Version ancienne affichée | cache du navigateur | ⌘⇧R / Ctrl+Maj+R ; sur téléphone, fermer et rouvrir |

# Ce qui n’est pas encore possible

- Connexion directe aux plateformes de billetterie (import CSV / Excel à la place ; Shotgun à demander).
- API Movinmotion (export / import à la place).
- Comptes Microsoft 365 / Outlook (connexion OAuth à décider, A26).
- Plusieurs fenêtres de rédaction de mail ouvertes en même temps (une fenêtre réductible à la fois).
- Pièces jointes et brouillons serveur pour les comptes IMAP ; envoi programmé depuis la boîte Gmail.
- Ouverture des documents depuis la feuille de route publique (noms seulement).
- Prix du carburant automatique (A8) ; listes Brevo depuis une sélection (A27).

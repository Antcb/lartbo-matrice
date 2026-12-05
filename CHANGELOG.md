# Journal des versions — Matrice Booking L'ArtBoristerie

Numérotation : **majeur.mineur.correctif**. Un correctif répare quelque chose, une version mineure ajoute une fonctionnalité, une version majeure change profondément l'outil.
Pour publier une nouvelle version : `python3 tools/bump_version.py minor "Ce qui change"` (voir README).

<!-- nouvelles versions ci-dessous -->

## 1.100.2 — 06/12/2026
- Alertes CodeQL corrigées : adresse d'un lien affichée en texte, aperçu des blocs de lettre sans nettoyage par expression régulière, rôle des dossiers IMAP


## 1.100.1 — 05/12/2026
- Corrections de la relecture indépendante : lecture d'un document Drive limitée aux pièces autorisées et au titulaire, historique des montants réservé à l'accès financier, brouillons serveur mis à jour à chaque frappe, report de facture prestataire limité à sa ligne, marqueur de brouillon IMAP, licences intégrées


## 1.100.0 — 05/12/2026
- Finalisation du chantier v2 : risques de calcul (report ajouté, coûts inconnus jamais à 0, transports de tournée et notes de frais), messagerie (pièces jointes IMAP, transfert, plusieurs fenêtres, brouillons serveur, glisser-déposer), note de frais en PDF complet, frais de billetterie au résultat, état des lignes de budget, régisseur sans accès financier, annonces de tournée par mail, sélection Brevo, accessibilité, barre d'onglets


## 1.99.1 — 04/12/2026
- Corrections de la relecture : feuilles de route publiées, liens, disponibilités, agendas, campagnes et notifications soumis aux droits des profils ; aucune dépense ajoutée à la note d’une autre personne ou à une note transmise ; déplacement de tournée au budget seulement s’il est payé par L’ArtBoristerie (jamais en double avec la note de frais) ; envoi programmé interrompu signalé ; droits Messagerie vérifiés par le serveur


## 1.99.0 — 04/12/2026
- Messagerie IMAP : contenu complet des messages relu sur le serveur, dossiers personnalisés (création, renommage, suppression d’un dossier vide), actions groupées, recherche dans tout l’historique du serveur, envoi programmé annulable ; pièces jointes refusées clairement pour un compte IMAP (R33, R36, R37, R39)


## 1.98.0 — 04/12/2026
- Budgets et billetterie : coût des déplacements de tournée au budget de la date desservie, break calculé dans Ticketing, résultats prévisionnel / actualisé / réel, catégories tarifaires des dates en cession ; paie : sélection depuis une tournée ; projet de registre RGPD (R14, R15, R24, R26, R28, R78)


## 1.97.0 — 04/12/2026
- Tour Management : documents (événements, journées, hébergements, matériel, carnets ATA), contacts locaux et étapes de transport dans la feuille de route ; factures de prestataires rattachées à une tournée et à une ligne de budget, report du HT en réel sur demande (R51–R57, R68)


## 1.96.0 — 04/12/2026
- décisions A30 à A34 : nouveaux comptes sans droits implicites (profil Administrateur explicite pour les comptes existants), éléments sans projet, confirmation d'une date sans accès financier, agendas partagés entre projets, montants des notes de frais protégés, paramètres opérationnels


## 1.95.1 — 03/12/2026
- chantier v2 — corrections de la relecture : droits (administrateur, réglages, projets reliés, fonctions serveur), messagerie (rattachements en lecture seule, adresses SMTP contrôlées), Brevo (test et programmation), notes de frais, tournées, cache hors connexion


## 1.95.0 — 03/12/2026
- chantier v2 — notifications des nouveaux modules (R82) : tournées et feuilles de route, disponibilités, invitations, notes de frais, validations et documents, échéances ATA ; mêmes préférences, canaux et fréquences


## 1.94.0 — 03/12/2026
- chantier v2 — embauches et paie (R76–R81) : récapitulatif des embauches, informations manquantes, types de rémunération, suivi, export pour Movinmotion, import des coûts employeurs définitifs ; étude de faisabilité


## 1.93.0 — 03/12/2026
- chantier v2 — campagnes Brevo (R41–R47) : campagnes, modèles copiés sans les modifier, lettres par blocs, destinataires (une adresse = un envoi, exclusions expliquées), expéditeurs, test, programmation, envoi après confirmation, statistiques


## 1.92.0 — 03/12/2026
- chantier v2 — messagerie multicomptes (R30–R39) : comptes IMAP / SMTP (OVH…) et identités d'expédition, réponse depuis une autre adresse dans le même fil, boîte unifiée en trois colonnes, rédaction non bloquante, rattachements multiples, ordre des messages, confidentialité des boîtes personnelles


## 1.91.0 — 03/12/2026
- chantier v2 — agendas Google des artistes (R20–R22) : dates Option et Confirmé écrites en journée entière (aperçu et validation de la première synchronisation, file de resynchronisation, aucun doublon, événements de l'artiste intacts)


## 1.90.0 — 03/12/2026
- chantier v2 — sécurité (R15–R19) : double authentification (obligation par entreprise ou par compte), profils et droits appliqués par la base, historique des modifications et corbeille, entreprise propriétaire des données


## 1.89.0 — 03/12/2026
- chantier v2 — espaces individuels (R64–R68) : comptes sur invitation, droits par type de poste réglés par Anthony, disponibilités et demandes, dossier administratif (modifications sensibles validées), notes de frais et factures des prestataires depuis l'espace


## 1.88.0 — 03/12/2026
- chantier v2 — Tour Management (R48–R63) : tournées et dates isolées, équipe, planning dynamique (relatif, après minuit, fuseaux, conflits), hébergements et chambres, repas / per diem, transports, carte, matériel et carnets ATA (préparatoires), invitations, feuilles de route publiées, liens privés révocables, annonces ciblées, consultation mobile hors connexion


## 1.87.0 — 03/12/2026
- Chantier v2 — notes de frais : dépenses (plusieurs taux de TVA, devise, justificatif, trajets et indemnités kilométriques sans double compte), notes, validation et refus motivés, avances, remboursements, document et export, report au budget (R69–R75)


## 1.86.2 — 03/12/2026
- Chantier v2 — TVA : jamais de taux réel sur une facture à 0 € HT, client réel relevé dans Pennylane, part du partenaire à destinataire inconnu ; trajets : prévu et réel consultables par date


## 1.86.1 — 03/12/2026
- Chantier v2 — relecture : taux de TVA réel calculé sur le HT relevé dans Pennylane (arrondi au dixième) ; relevés et trajets sans vidage global


## 1.86.0 — 03/12/2026
- Chantier v2 — billetterie : relevés des ventes, évolution, recettes estimées ou ventilées, frais, encaissements, import CSV / Excel, reprise dans le budget (R23–R29) ; notifications : canal et fréquence du récapitulatif par compte (R82–R83)


## 1.85.0 — 03/12/2026
- Chantier v2 — rattachement des mails par identité seulement, correspondance d'adresse en suggestion à valider (R38) ; véhicules, prix du carburant, trajets et répartition dans les budgets (R11–R14)


## 1.84.0 — 03/12/2026
- Chantier v2 — TVA et autoliquidation (R10) : règles par parties dans les Réglages, régime d'autoliquidation distinct d'un taux à 0 %, TTC réellement facturé comme référence des factures émises, TVA présumée signalée, factures émises à qualifier


## 1.83.1 — 03/12/2026
- Chantier v2 (non publié) : liens des éditeurs de mails et de modèles — clic sur un lien : adresse complète, Ouvrir, Modifier (texte, gras, variables gardés), Copier, Retirer (texte ou image gardés) ; bouton Lien sur un lien existant le modifie


## 1.83.0 — 03/12/2026
- Chantier v2 (en cours, non publié) : « Lieu du concert » d'un suivi sans bouton (lieux de la structure au clic, recherche élargie automatique en groupes dès la saisie) ; salles et festivals avec code postal et configuration (intérieur, plein air, mixte) reprise par défaut sur les dates, filtre des structures, import/transfert Excel et export des dates


## 1.82.1 — 02/12/2026
- Notifications personnalisables : réactiver une catégorie ne ramène pas ce qui est arrivé pendant la coupure (coupures gardées par le serveur) ; Suivi › Relances à vérifier, consultables et rétablissables par toute l'équipe même si la notification est coupée


## 1.82.0 — 02/12/2026
- Notifications personnalisables : Mes préférences › Notifications, chaque compte active ou désactive ses catégories (contrats à confirmer, à envoyer, à signer, réponses aux mails, relances de prospection, échéances financières, rappels de production, formulaires reçus) ; réglage gardé sur le serveur ; alertes de sauvegarde et de facture sur date archivée toujours reçues ; récapitulatif quotidien par mail filtré par compte


## 1.81.4 — 02/12/2026
- Transfert entre espaces : une même réf. de structure sur des lignes aux champs différents (ligne copiée puis modifiée) passe « À vérifier » au lieu d'être fondue dans la première structure


## 1.81.3 — 02/12/2026
- Transfert entre espaces : champs complets des structures (notes, jauges, tarification, région, coordonnées, informations administratives dont la TVA) ; deux structures identiques de l'espace d'origine jamais fusionnées ; bilan avec les contacts comptés une fois et les rattachements à part, « Déjà à jour » au rejeu


## 1.81.2 — 02/12/2026
- Transfert entre espaces : la fiche contact passe entière (seconde adresse, second numéro, fonctions de la fiche) ; une réf. transfert portée par deux personnes différentes est signalée « À vérifier »


## 1.81.1 — 02/12/2026
- Import Excel : un seul format (une ligne par structure, ses contacts « Contact 1, 2… » et ses salles / festivals sur la même ligne, aucun identifiant à saisir) pour le modèle et pour le transfert d'un espace MATRICE à un autre (« Exporter pour transfert », réimport tel quel, sans doublon)


## 1.81.0 — 01/12/2026
- Partie I, priorité 01 — import Excel des structures, contacts et salles / festivals (modèle, prévisualisation, rapprochement, compléter ou mettre à jour, lignes à vérifier ou rejetées, récapitulatif daté, synchronisation Brevo par le mécanisme existant : synchronisé / en attente / échec ; relance après interruption sans doublon) ; export prospection depuis Structures (.xlsx recommandé ou CSV protégé contre les formules ; contacts exclus de la prospection jamais exportés, y compris en repli) ; e-mail et téléphone génériques ; lien direct vers une fiche structure


## 1.80.0 — 01/12/2026
- Production : les dates annulées (avec ou sans fiche d'annulation) apparaissent dans la liste avec les autres dates de l'artiste, sur fond rouge pâle avec une étiquette ; dans les chiffres, une date annulée sans fiche ne compte que ses lignes émises ou payées (demande d'Anthony du 01/12/2026)


## 1.79.0 — 30/11/2026
- pertinence des recherches (point 15) : structures — nom identique sans article d'abord (« Naute » → « La Naute »), puis début du nom, mots du nom, milieu d'un mot, autres champs, dans la liste et les suggestions ; lieu du concert d'un suivi — « Rechercher un autre lieu ou une ville » proposé quand aucun lieu de la structure ne correspond


## 1.78.4 — 30/11/2026
- fenêtres de rédaction (mail de confirmation, prospection, messagerie) : la fenêtre défile de nouveau quand le mail dépasse l'écran, « Envoyer » atteignable ; téléphone : fenêtre calée au-dessus du clavier — urgence du 30/11


## 1.78.3 — 30/11/2026
- liens à vérifier : aperçu reconnu aussi par le chemin du fichier ; téléchargement sans aperçu ouvert hors de l'onglet de MATRICE — relecture, point 09


## 1.78.2 — 30/11/2026
- liens à vérifier : pièce jointe sans aperçu (.docx, .xlsx…) signalée et téléchargée directement — relecture B1, point 09


## 1.78.1 — 30/11/2026
- liens à vérifier : documentation et contrôle de version


## 1.78.0 — 30/11/2026
- vérification des liens avant l'envoi : liens des aperçus de mails et de documents ouvrables dans un nouvel onglet, pièces jointes ouvrables, brouillon intact — point 09


## 1.77.2 — 30/11/2026
- lieu du suivi : « Le concert a lieu à cette adresse » non proposé quand le département de la date diffère de celui de la structure — point 12


## 1.77.1 — 30/11/2026
- lieu du suivi : « Lieu à confirmer » cliquable aussi dans les bulles de la carte du suivi ; confirmation refusée pour une date qui a son propre code postal — relecture point 12


## 1.77.0 — 30/11/2026
- lieu du concert d'un suivi : lieux de la structure par défaut, recherche élargie sur clic (ville seule possible), « Lieu à confirmer » cliquable avec deux actions, « Adresse du lieu à préciser » — point 12


## 1.76.2 — 30/11/2026
- export des dates : commission inconnue → montant après commission vide (commission à 0 → net = cachet) — point 14


## 1.76.1 — 29/11/2026
- export des dates : cachet et montant après commission repris de la fiche de la date (showBudget, commissionAmount) — relecture B1, point 14


## 1.76.0 — 29/11/2026
- export des dates : code postal (texte) et ville du lieu de représentation ; options « Cachet HT » et « Montant HT après déduction de la commission » — point 14


## 1.75.3 — 29/11/2026
- export des suivis : repli « Direction » — toute fonction de direction technique ou d'assistanat exclue, quelle que soit la formulation (« Directeur-technique », « Directeur adjoint technique », « Assistante à la direction ») — point 06


## 1.75.2 — 29/11/2026
- export des suivis : recherche saisie dans Suivi reprise ; directeur technique et assistante de direction exclus du repli « Direction » (restent exportés s'ils sont destinataires) — décisions du 29/11, point 06


## 1.75.1 — 29/11/2026
- export des suivis : destinataires des mails envoyés depuis la Matrice (prospection, relance, mails d'une date) pris en compte ; « programme » n'est plus confondu avec la programmation (relecture B1)


## 1.75.0 — 29/11/2026
- export Excel des suivis : filtres actifs repris, téléchargement direct, une ligne par personne destinataire ou en copie des mails liés, sinon contact de repli (étoilé, programmation, direction, première adresse) — point 06


## 1.74.3 — 29/11/2026
- Rétablir une date annulée : refusé si une restitution de commission est enregistrée ; pas de TRUNCATE sur les nouvelles tables (relecture)


## 1.74.2 — 29/11/2026
- Point 02, décisions du 29/11 : coréalisation et coproduction annulées sans solde, partage ni reversement (montant dû d'après l'origine), restitution de commission enregistrée à la main, report sur plusieurs jours (durée gardée)


## 1.74.1 — 29/11/2026
- Avenant d'annulation : espace des montants converti comme dans les contrats (alerte CodeQL)


## 1.74.0 — 29/11/2026
- Point 02, lots L5 à L9 : commission d'une date annulée (à revoir, non due, maintenue ; production et booking, reliée à la clôture), indemnité d'annulation sur sa propre ligne (TVA choisie), « Reporter la date » (historique, avenant de report), coréalisation avec montant dû et coproduction close par son résultat, avenant d'annulation généré depuis le modèle de Réglages › Contrats


## 1.73.2 — 28/11/2026
- L4 : « Remettre à rattacher… » garde l'avoir sur sa date quand sa facture d'origine l'identifie sans ambiguïté : il reste visible sur la fiche, bloque la clôture et rouvre un dossier régularisé


## 1.73.1 — 28/11/2026
- L4 : avoir « à rattacher » lié à la date affiché dans le suivi avec sa résolution (rattacher, Hors MATRICE) ; sans lien établi, il ne bloque pas la clôture


## 1.73.0 — 28/11/2026
- L4 : suivi des régularisations d'une date annulée — prévu, fait et reste (facturation, encaissement, avoirs, remboursements), avenant signé, clôture revérifiée par la base, réouverture automatique, rappels « Avoir à émettre » et « Remboursement à faire »


## 1.72.4 — 28/11/2026
- L3 (relecture) : « Qui doit payer qui » comparé en HT ; montants TTC seulement si toutes les lignes ont la TVA de la date, sinon « TTC à vérifier » ; migration arrêtée devant une table d'annulation antérieure


## 1.72.3 — 28/11/2026
- L3 : fiche d'annulation avec l'origine (artiste, organisateur, décision commune, autre) saisie à part des conditions convenues (montant dû, commission « à revoir » ou « non due ») ; récapitulatif « Qui doit payer qui » (facture à émettre, paiement attendu, avoir, remboursement TTC et bénéficiaire, commission à régulariser) ; « Facture à faire » dès l'annulation pour chaque ligne recalculée


## 1.72.2 — 28/11/2026
- L3 : relances « Facture de solde à faire » et « Facture à envoyer » rétablies pour le solde recalculé d'une date annulée (sauf facture au-delà du montant retenu) ; ajout d'acompte, de solde ou d'« Autre ligne » refusé sur une date annulée (application et base)


## 1.72.1 — 28/11/2026
- L3, relecture : pas de devis Pennylane sur une date annulée ; fonctions internes d'annulation réservées à la base


## 1.72.0 — 28/11/2026
- L3 du point 02 : « Annuler la date » pour une date engagée — fiche d'annulation (conditions initiales figées, montant dû après annulation, motif, date, justificatif), lignes non émises recalculées ou « ne doivent plus être émises », commission à revoir, « Annulées à régulariser » dans Production, relances limitées à l'impayé encore dû, correction et rétablissement tracés ; aucun avoir ni remboursement automatique


## 1.71.2 — 27/11/2026
- L2b : migration rejouable sur une base déjà en v1.71.0 ; écart d'un rattachement manuel calculé sur les seules réémissions actives (même règle que le serveur)


## 1.71.1 — 27/11/2026
- L2b, ajustements : PDF de la facture réémise rangé à côté de l'ancien, identifiant Pennylane exigé pour un virement groupé, montant d'un virement jamais sous le total attribué, rattachement manuel contredit par Pennylane signalé « À vérifier »


## 1.71.0 — 27/11/2026
- L2b : rattachements manuels — avoirs et documents sans origine (rattacher, corriger, détacher, Hors MATRICE, qualifier), facture réémise suivie par la ligne (option B), virements groupés répartis sans dépasser le virement


## 1.70.4 — 26/11/2026
- Reprise : une facture entièrement couverte par ses encaissements mais sans date « Payée » (écriture en échec) se note payée d'un clic, sans ressaisie


## 1.70.3 — 26/11/2026
- Point 3 L2a : une facture avec encaissements enregistrés n'est payée que s'ils couvrent son reste dû (date du dernier), jamais à la main ; remboursements automatiques Pennylane inactifs tant que le format n'est pas confirmé


## 1.70.2 — 26/11/2026
- Relecture L2a (B1-bis) : la facture n'est rouverte que si l'annulation d'un encaissement génère un reste dû ; l'annulation d'un remboursement ne la rouvre jamais


## 1.70.1 — 26/11/2026
- Relecture L2a : annuler un encaissement qui avait soldé une facture la rouvre si un reste dû apparaît (paiement historique jamais rouvert) ; ligne payée : plus d'encaissement, refusé aussi par la base


## 1.70.0 — 26/11/2026
- Encaissements et remboursements réels (L2a du point 02) : un mouvement par encaissement ou remboursement, en TTC, saisi à la main ou repris des virements Pennylane sans jamais de doublon ; paiements partiels ; remboursements à faire puis faits ; cinq montants distincts par date ; paiements historiques lus tels quels


## 1.69.1 — 26/11/2026
- Avoirs (L1) : un virement entrant rapproché, de montant et d'affectation établis, est compté même avec un avoir (base TTC Pennylane) ; virement partiel signalé pour L2 ; un virement jamais compté deux fois ; écart persistant si Pennylane change la facture d'origine d'un avoir ; reste du contrat et reste dû après avoir affichés séparément ; lecture seule du format d'un avoir


## 1.69.0 — 26/11/2026
- Avoirs Pennylane (L1 du point 02) : import sans doublon, rattachement à la facture d'origine par son identifiant Pennylane, « À rattacher » si ambigu ; facture soldée par avoir hors impayés et relances ; avoir partiel déduit du reste dû ; plus aucun encaissement repris de Pennylane sans virement rapproché ni sur une ligne couverte par un avoir


## 1.68.3 — 26/11/2026
- Brouillons propres à leur objet : fiche de renseignements, mails de date, compte d'arrivée d'un paiement (anciens brouillons partagés ignorés)


## 1.68.2 — 26/11/2026
- Brouillons des fenêtres propres à leur objet : rattachement d'une facture Pennylane, rattacher une pièce, copier les lignes d'une autre date, pièce déjà dans le Drive


## 1.68.1 — 26/11/2026
- Point n°9 : cadre de lecture des mails — texte sans police déclarée en Helvetica Neue (au lieu de Times sur Safari) ; polices des messages et signatures gardées


## 1.68.0 — 26/11/2026
- Point n°23 : « Déverrouiller pour corriger » une facture émise dans MATRICE (montant, %, TVA, type), motif obligatoire, reverrouillage et historique ; Pennylane jamais touché


## 1.67.0 — 25/11/2026
- Budgets : personnes au cachet ou sur facture (spectacle nominatif, rôles musicien / multi-instrumentiste / technicien, tarif unique ou selon la jauge), bulletins Movinmotion ajustables, CNM dans le budget, net après commission, options dans Production (point n°10)


## 1.66.8 — 25/11/2026
- Majuscule automatique seulement au début d'un nouveau mot : une lettre tapée au début d'un mot existant est respectée (« IBoat » → « iBoat » par Retour arrière ; point n°1)


## 1.66.7 — 25/11/2026
- Safari : la correction volontaire de la première lettre d'un nom (« IBoat » → « iBoat ») est respectée ; champs de noms sans correction automatique du système (point n°1)


## 1.66.6 — 24/11/2026
- Prénom, Nom et nom de structure : majuscule à chaque mot pendant la frappe (contacts, structures, équipe d'un artiste, fiche RH ; point n°1)


## 1.66.5 — 23/11/2026
- Liens cliquables dans le texte des mails du journal (mots liés et adresses en clair) ; « Retrouver un mail dans la messagerie » quand Safari ne transmet que l'objet du mail (n°15)


## 1.66.4 — 23/11/2026
- Import d'une conversation : un mail déjà au journal (même identifiant Gmail, ex. prospection envoyée depuis la Matrice) est réutilisé au lieu d'être recréé ; seul le .eml manquant est joint (n°15)


## 1.66.3 — 23/11/2026
- Choix d'artistes et de projets : classés par activité des 30 derniers jours (dates, tâches à la main, suivis, journal), puis historique, puis nom


## 1.66.2 — 22/11/2026
- Pièces jointes d'un suivi : une conversation entière glissée depuis Apple Mail est acceptée au survol et un message dit de glisser l'un de ses mails


## 1.66.1 — 21/11/2026
- Journal : « Lire en entier » masqué quand le texte intégral est affiché ; l'extrait d'un mail importé ne réapparaît plus en « Note » (liens <…> ignorés)


## 1.66.0 — 20/11/2026
- Journal des suivis : texte intégral de chaque mail dans son entrée, sans clic ni limite, sans l'historique cité (mails synchronisés, importés, envoyés depuis MATRICE) ; extrait signalé quand la source est introuvable ; reprise des entrées existantes


## 1.65.2 — 20/11/2026
- Journal : heure réelle seulement si elle tombe le jour affiché (date changée à la main : horodatage d'origine gardé, repli) ; « Message inaccessible depuis ce compte » quand la boîte n'est pas établie ; reprises sauvegardées dans la base, second passage des apostrophes refusé même sans la ligne de réglage


## 1.65.1 — 20/11/2026
- Relecture v1.65 : reprise des extraits limitée à une seule fois (marque), fenêtre de lecture plein écran sur téléphone, état du glisser remis à zéro au dépôt


## 1.65.0 — 20/11/2026
- Journal des suivis : « Lire en entier » (mail complet à sa source), chronologie à l'heure réelle avec .eml rangés avec leur mail, apostrophes des extraits Gmail, dépôt hors zone signalé et issue des imports notée, champ Artiste des mails classé par utilisation


## 1.64.0 — 16/11/2026
- Brevo : MATRICE fait référence (registre des fiches gérées, changement d'adresse sans doublon, suppression contrôlée, adresses protégées et partagées, fiches supprimées dans Brevo jamais recréées d'elles-mêmes, import en masse aux mêmes règles)


## 1.63.3 — 15/11/2026
- Sauvegarde JSON : lecture de l'état de synchronisation de la messagerie (sans colonne id), qui aurait arrêté tout l'export


## 1.63.2 — 15/11/2026
- Messagerie : au transfert, les PDF joints depuis Apple Mail sont bien listés (ils étaient déjà envoyés)


## 1.63.1 — 15/11/2026
- Messagerie : ouverture d'une conversation et pièces jointes reçues (le service Gmail rend des octets, pas du base64) ; tests de la messagerie, des délais, du solde et des agendas ajoutés au contrôle GitHub


## 1.63.0 — 15/11/2026
- Messagerie intégrée de la boîte anthony@ (lecture des conversations complètes, réponse, transfert, brouillons, modèles et signatures, pièces jointes des projets, rattachement aux structures et suivis, libellés Gmail, relances suspendues sur une vraie réponse) ; Brevo : rattachements par structure, champ FONCTIONS, exclusions automatiques et manuelles distinctes, désabonnements préservés


## 1.62.0 — 15/11/2026
- Détacher une date de son suivi sans rien supprimer ; solde affiché à sa part prévue dès le départ (cession − acomptes prévus et facturés, se réadapte si l'acompte change) ; calendriers des artistes en lecture seule (indisponibilités dans Booking, repères « Show » sur la carte, avertissements de conflit) ; script de prospection protégé par un code secret dédié et pièces jointes limitées aux fichiers de la Matrice


## 1.61.0 — 10/11/2026
- Réglages › Délais : délais des rappels et des tâches réglables (activation, nombre de jours, nouvelles dates seulement ou toutes), politique des week-ends réglable, relances de prospection désactivables, délais Pennylane (paiement des brouillons, validité des devis) réglables ; obligations de plus de 120 jours visibles dans Production › « Anciens éléments à traiter »


## 1.60.8 — 10/11/2026
- Mail glissé depuis Apple Mail : toute la conversation Gmail est importée dans le suivi (messages reçus et envoyés, ordre chronologique, un .eml par message, pièces jointes), immédiatement et sans confirmation, avec progression puis bilan ; un nouveau dépôt n'ajoute que les messages manquants ; conversation déjà rattachée à un autre suivi signalée avec accès, jamais déplacée ; « synchronisation en cours » et nouveaux essais bornés si le message n'est pas encore visible chez Google


## 1.60.7 — 09/11/2026
- Sauvegardes : démarrage réel des sauvegardes (verrou, connexion du rôle de sauvegarde ouverte 45 min au plus et refermée à la fin, fermeture de secours, contrôle d'absence à 13:07 UTC avec notification), lecture de private.mailbox_owners par la sauvegarde complète, présence des secrets (nom + empreinte) — migration 2026-11-09_v1.60.7_sauvegarde_declenchement.sql et fonction serveur sauvegarde-fenetre, à installer (supabase/operations/2026-11-09_sauvegarde_installation.md)


## 1.60.6 — 09/11/2026
- Facture de solde : le rappel « Facture à envoyer » d'un solde ne tombe plus avant le jour ouvré de J-7 (il tombait 3 jours après la facture faite, quelle que soit la date du concert) — même règle côté serveur (migration préparée, non appliquée)


## 1.60.5 — 08/11/2026
- date confirmée ouverte directement dans Production depuis les fiches (bouton « Modifier » distinct), fenêtres de mail sur une ligne par champ (libellé à gauche, au-dessus sur téléphone), nom du compte « Payé par » lisible en entier, cas d'essai isolé « ESSAI promo » (scripts de création et de nettoyage, non appliqués)


## 1.60.4 — 08/11/2026
- v1.60.4 : message glissé depuis Apple Mail dans un suivi — si seul le lien « message: » arrive, son Message-ID sert à retrouver CE message dans les boîtes Google (anthony@ puis production@, lecture seule, correspondance exacte), joint après confirmation ; même traitement pour un .eml transmis : original conservé, entrée de journal lisible (objet, date, De/À/Cc, texte), pièces jointes du mail extraites ; doublon refusé (clé msgid vérifiée en base) ; message clair si introuvable ; diagnostic de chaque dépôt sans contenu privé


## 1.60.3 — 07/11/2026
- v1.60.3 : saisie et spectacles (sélection des champs numériques, cachets sur 3 lignes sans défilement horizontal à 1 280 px et plus, spectacle par défaut), coproduction et promotion locale, suivi administratif (boucle communication, confirmation avant de modifier une date de suivi), destinataires et copies en champ unique, message Apple Mail glissé dans un suivi, budgets (jauge, coûts à compléter, CNM, points d'équilibre), suppression et archivage contrôlés d'une date, question exacte avant le renommage Drive


## 1.60.2 — 07/11/2026
- Pièces jointes du Suivi : glisser depuis Apple Mail accepté, photos (JPG, PNG, HEIC) enregistrées avec leur vrai type, message clair si rien n'est joignable
- Lieux : choix d'un lieu connu (adresse, code postal) dans une date et lieu de concert propre à un suivi ; carte placée sur le lieu réel ; nouvelles factures de commission avec la ville, le département et le lieu
- Structures inactives : relances de suivi suspendues et contacts liés uniquement à des structures inactives écartés de la prospection et de Brevo, sans suppression ni désabonnement ; réactivation rétablie
- Destinataires : un contact est trouvé par n'importe laquelle de ses adresses et toutes ses adresses sont proposées
- Journal : changer la date d'un échange ne réenregistre plus le mail ; corrections visuelles de l'en-tête de la fiche artiste et des tarifs par jauge


## 1.60.1 — 06/11/2026
- Structure administrative (relecture v1.60.0) — une réponse de l'artiste différente de la structure reste dans la fiche et n'est plus remplacée en silence lors d'un enregistrement ; le lien public ne reçoit que les champs de la fiche ; rappel TVA dans la fenêtre des mails


## 1.60.0 — 06/11/2026
- Structure administrative de l'artiste = référence (décision du 05/11/2026) — la fiche artiste (lien public et onglet) reprend ses informations légales sans ressaisie ; une valeur différente est signalée, jamais appliquée ; TVA d'une date en booking à vérifier quand la structure n'est pas soumise ; champ N° RNA


## 1.59.0 — 05/11/2026
- Acompte par défaut propre à un artiste (priorité date > artiste > Réglages, décision du 04/11/2026) — fiche artiste, « Valider les conditions », création des lignes à la confirmation, fiche publique et mails ; « Appliquer aux dates à venir » ne touche pas les artistes qui ont le leur


## 1.58.1 — 05/11/2026
- Points d'équilibre (relecture v1.58.0) — clôture enregistrée avant la v1.58 en perte : % de l'époque affiché ; production avec un partenaire de commission : L'ArtBo porte la perte ; parts de L'ArtBo hors 0–100 % refusées à la saisie ; trois lectures aussi pour une production dont la part de L'ArtBo est inférieure à 100 %


## 1.58.0 — 05/11/2026
- Points d'équilibre calculés (production, coproduction, coréalisation ; cas de travail du 04/11 et du 05/11/2026) — billet par billet dans les quotas, fourchette ; coproduction : résultat partagé, part de L'ArtBo, résultat global distincts, promotion à la charge d'une seule partie retirée une seule fois ; partage des pertes saisi selon le contrat, jamais déduit du partage des bénéfices (information manquante sinon) ; coréalisation : équilibre du spectacle non calculable, break du contrat à part, équilibre de L'ArtBo selon ses conditions


## 1.57.0 — 05/11/2026
- Spectacles d'un artiste (lot 1a) — budget type par spectacle (jauge ouverte ≤ 300 places, coût employeur, brut indicatif), spectacle choisi sur chaque nouvelle date, coût Movinmotion figé à la création de la ligne, suppression d'un artiste qui a des spectacles refusée avant toute modification, sauvegarde JSON de la nouvelle table
## 1.56.9 — 07/11/2026
- Pennylane : une facture faite depuis le devis n'est jamais reliée automatiquement au solde quand elle a le montant d'un acompte déjà noté à la main sur la date ; jamais de rapprochement sur le seul montant quand plusieurs factures ou plusieurs lignes correspondent (facture signalée « à rattacher »)
- Pennylane : action « Rattacher… » / « Corriger » sur la date — document, montant et lien affichés, ligne d'acompte ou de solde choisie explicitement, motif obligatoire pour une correction, confirmation, historique des rattachements ; aucun document Pennylane modifié, aucune facture en double ; le choix est gardé aux synchronisations suivantes
- Pennylane : signalements « à rattacher » fermés automatiquement quand la facture est reliée ou annulée ; n° noté à la main reconnu sans tenir compte des tirets et espaces ; solde calculé affiché « calculé, non facturé », distinct d'un solde facturé
- Base (migration 2026-11-07) : tables des signalements et de l'historique (lecture équipe, écriture par la fonction de rattachement seulement), unicité d'une facture d'acompte ou de solde, exception étroite de la protection des factures émises pour la seule correction d'un rattachement ; tables ajoutées à la sauvegarde


## 1.56.8 — 06/11/2026
- Production : date d'envoi de la boucle communication affichée et modifiable sous le bouton (même donnée que l'onglet Communication), distincte du mail préparé dans L'ArtBotrice


## 1.56.7 — 05/11/2026
- Fonction dans une structure (relecture v1.56.6) — juste après un avertissement « modifiée ailleurs », une Entrée réflexe ne remplace rien ; « Fonctions du contact » n'efface pas une fonction modifiée ailleurs entre-temps


## 1.56.6 — 05/11/2026
- Fonction dans une structure — la saisie en cours survit aux réaffichages automatiques (sans être enregistrée) ; une fonction modifiée ailleurs entre-temps n'est jamais écrasée en silence (écriture conditionnelle, avertissement, nouvel « Enregistrer » explicite)


## 1.56.5 — 05/11/2026
- Fonction dans une structure : enregistrement explicite (Enregistrer ou Entrée), Annuler / Échap / Tab / geste interrompu n'enregistrent rien, cibles de 40 px au doigt


## 1.56.4 — 05/11/2026
- Fonction dans une structure : « Annuler » et Échap n'enregistrent rien, Entrée valide (relecture v1.56.3)


## 1.56.3 — 05/11/2026
- Fonction d'un contact dans une structure : fonctions du contact affichées par défaut, fonction propre seulement si besoin, retour à la référence


## 1.56.2 — 04/11/2026
- Relecture V1.56.1 : dates de tableau entières dans toutes les polices (largeur d'origine), prix unitaire du budget entier


## 1.56.1 — 04/11/2026
- Relecture V1.56 : largeurs des champs indépendantes de la police (montants, dates), jauges à 5 chiffres entières sur téléphone


## 1.56.0 — 04/11/2026
- Suite du 04/11 : structures inactives hors des nouvelles sélections de suivi, artiste sélectionné visible et désélectionnable, textes saisis jamais remplacés sans question, montants lisibles dans les factures et le budget d'une date


## 1.55.1 — 04/11/2026
- Destinataires : relecture V1.55 — pastilles fiables après un brouillon restauré, composant de pastille commun et cible tactile de 40 px


## 1.55.0 — 04/11/2026
- Destinataires (lot V1.55) — sous Destinataire et Copie : adresses des contacts de la structure d’un clic, recherche dans toute la base, plusieurs adresses sans doublon ; confirmation : plus jamais le premier contact d’office (contact de la date, sinon celui du suivi lié, sinon choix demandé) ; circuits d’envoi inchangés


## 1.54.0 — 04/11/2026
- Structures et contacts (lot V1.54) — structure marquée inactive au lieu d’être supprimée (gardée avec tout son historique, cachée par défaut, retrouvée par un filtre, réactivable) ; contact existant rattaché à une autre structure sans copie, avec sa fonction propre à chaque structure (migration : colonne structures.inactive_at)


## 1.53.0 — 04/11/2026
- Corrections (lot V1.53) — dates « Option / Confirmée Artiste » hors des montants de L’ArtBoristerie (Booking, fiche artiste), prospection sans artiste coché d’office, filtre des types de structures en OU, onglet Notes dans chaque date, pièces jointes choisies en plusieurs fois gardées et bilan des fichiers ajoutés / refusés ; test intermittent de clôture corrigé


## 1.52.1 — 28/10/2026
- Prospection sur iPhone (V1.52.1) — fenêtre de mail plein écran en une colonne : le choix du modèle n’est plus hors de l’écran, tout le contenu défile, boutons Envoyer / Brouillon / Annuler toujours visibles en bas, cibles tactiles de 40 px ; fiche de suivi sans défilement horizontal. Interface seulement : aucun circuit d’envoi modifié


## 1.52.0 — 28/10/2026
- Délivrabilité des e-mails (lot V1.52) — pièces jointes du modèle non cochées au premier mail de prospection, taille affichée et question au-delà de 5 Mo, zones « à compléter » contrôlées en prospection, version texte des mails qui garde les liens (scripts Google à redéployer) ; relances inchangées (historique entier) ; test de contacts stabilisé ; anomalies connues de la V1.51 consignées


## 1.51.0 — 27/10/2026
- Coréalisation, coproduction, taxe CNM (lot V1.51) — tarifs et partage au-delà du break (MG + part du résultat net), clôture du résultat d'une coproduction avec reversements, taxe CNM calculée dans le budget (taux par date, structure qui la supporte, plus de ligne de facturation automatique)


## 1.50.1 — 27/10/2026
- Doublons de contacts : avertissement seulement à la création ou quand une adresse est ajoutée ou modifiée (plus quand on change seulement le téléphone ou les notes)


## 1.50.0 — 27/10/2026
- Contacts (lot V1.50a) — mail au mauvais format refusé avec un message sous le champ partout (fenêtres, tableaux, pages publiques) ; doublon de contact par mail : avertissement et accès à la fiche existante, sans fusion ; contacts_clean ne déplace plus jamais un mail


## 1.49.0 — 27/10/2026
- Dates et formats (lot V1.49) : jour de Paris partout (aujourd'hui, horodatages, mails, factures Pennylane), une seule fonction d'ajout de jours et de mois, rappel de la boucle accueil à 4 mois calendaires (vendredi si week-end), pourcentages « 50 % » et montants aux formats officiels, y compris dans les mails


## 1.48.0 — 27/10/2026
- Fenêtres (lot V1.48) : plus aucune fenêtre native du navigateur — questions de l'application qui nomment l'élément et ce qui part avec lui, saisies dans la fenêtre (mot de passe masqué), rapport Pennylane et copie de secours dans une fenêtre


## 1.47.0 — 27/10/2026
- Sécurité (lot V1.47) : codes secrets illisibles par le navigateur (scripts Google appelés par un relais serveur, clé Brevo saisie côté serveur), clé IA hors des adresses, messages d'erreur du serveur en français, politique de sécurité (CSP) sur toutes les pages


## 1.46.1 — 27/10/2026
- Tâches (lot V1.46b) : fenêtre de dialogue de l'application pour les suppressions (« Annuler » ne supprime plus jamais une relance téléphone), date de réalisation notée depuis la fenêtre de tâche avec 5 s pour annuler, fichiers stockés effacés avec la tâche ou le suivi supprimé


## 1.46.0 — 27/10/2026
- Finances (lot V1.46a) : rappel « Facture à envoyer » 3 jours après la facture faite, impayés relancés sans limite avec suspension possible, acompte par défaut à 0 % respecté, commission par défaut de l'artiste ou des Réglages (plus de 15 ni de 0 en dur), compte d'encaissement choisi seulement au paiement, justificatif de dépense jamais marqué payé


## 1.45.2 — 27/10/2026
- Pennylane : plus de bouton « Créer » sur une facture déjà émise hors Pennylane (ex. Tout Se Chante) ; la fonction serveur refuse aussi ce cas


## 1.45.1 — 27/10/2026
- relecture indépendante D1 : v1.45 vérifie ses droits par comparaison (compatible avec la suspension des écritures), coproduction devenue production : lignes réelles recréées, historique des migrations enregistré


## 1.45.0 — 27/10/2026
- lot D1 : coproductions sans « reste artiste » prévisionnel dans le compte artiste ; droits TRUNCATE retirés aux rôles de l'API (migration v1.45)


## 1.44.2 — 27/10/2026
- relecture D1 : le classement « hors calcul » n'est possible que sur une ligne artificielle d'import d'une coproduction (jamais sur une opération réelle)


## 1.44.1 — 27/10/2026
- Coproductions : une commission réelle reste possible à côté d'une ligne importée ; plus d'avertissement « acomptes manquants »


## 1.44.0 — 27/10/2026
- Coproductions : aucune ligne de facturation ni commission générée ; lignes importées gardées hors calcul ; versements historiques aux dates bancaires


## 1.43.4 — 27/10/2026
- Régularisations des commissions et acomptes facturés resserrées (relecture)


## 1.43.3 — 27/10/2026
- Régularisation contrôlée des acomptes facturés à un autre % (La Puce, La MOBA) et retour arrière de la commission partielle tracé comme tel


## 1.43.2 — 27/10/2026
- Journal financier : écriture retirée aux fonctions serveur, seuls les déclencheurs l'alimentent


## 1.43.1 — 27/10/2026
- Commissions de production : droits d'accès du journal et des versements restreints, date engagée dès un versement, versements non modifiables


## 1.43.0 — 27/10/2026
- Lot D1 : commission de production = total dû + historique des versements (versements partiels, reste à transférer, rappels sur le reste)


## 1.42.4 — 26/10/2026
- Lot D1 : relecture — journal de régularisation limité au cas prévu, TVA alignée sur la base, cumul d'acomptes Pennylane au montant réel


## 1.42.3 — 26/10/2026
- Lot D1 : mode et TVA des dates engagées protégés, retour arrière contrôlé des régularisations, journal dans la sauvegarde, acompte relié figé sur la facture Pennylane


## 1.42.2 — 26/10/2026
- Lot D1 : relecture — droits d'exécution explicites des fonctions de calcul pour l'application et la fonction Pennylane


## 1.42.1 — 26/10/2026
- Lot D1 : relecture — avertissement limité aux lignes concernées, montants figés au centime


## 1.42.0 — 26/10/2026
- Lot D1 : montants figés dès l'émission ou le versement, avertissement avant de changer le cachet ou un % d'une date déjà facturée, journal des modifications financières, artiste sans compte dédié


## 1.41.5 — 26/10/2026
- Lot C1, relecture du déploiement : la synchronisation Pennylane ne fige plus le montant d'un solde déjà émis et signale toute écriture refusée au lieu de la compter comme faite


## 1.41.4 — 26/10/2026
- Lot C1 : migration acompte caduc — verrou par date contre la facturation simultanée d'un acompte et d'un solde (décision d'Anthony)


## 1.41.3 — 26/10/2026
- Lot C1 : plusieurs soldes — aucun solde figé automatiquement (jamais à 0 €)


## 1.41.2 — 26/10/2026
- Lot C1 : acompte caduc protégé aussi côté base (migration préparée), cession jamais comptée deux fois en cas de plusieurs soldes (anomalie signalée), commission booking : paiement repris sans rangement Drive, typage Deno vérifié


## 1.41.1 — 26/10/2026
- Lot C1, relecture : protection côté base à la suppression d'une date booking, échéancier contractuel conservé dans Conditions et le mail, acompte caduc non facturable, mode figé quand un acompte ou solde est émis, cession vide jamais figée à 0


## 1.41.0 — 26/10/2026
- Lot C1 : booking — seules la commission et les parts partenaires sont suivies (factures de l'artiste hors suivi, relances, devis et rattachements) ; production — solde = cession − acomptes effectivement facturés, figé à l'émission, acomptes non facturés caducs ; commission de production suivie par son versement ; trois indicateurs distincts ; règles Pennylane testées


## 1.40.9 — 25/10/2026
- A2 : fiche publique d'une date booking présentée en « Échéancier prévu au contrat » (%, échéances, sans montant par ligne ; migration serveur préparée, non appliquée ; page compatible avec le serveur actuel) ; une date avec des pièces à rattacher ne se supprime pas ; pièces d'une date absente listées dans Production


## 1.40.8 — 24/10/2026
- A2 (arbitrages du 24/10) : facture de vente sans correspondance sûre gardée dans « Pièces à rattacher » puis rattachée à la main ; un montant seul ne rattache plus à une ligne d'un autre type ; facture envoyée impayée relancée aussi en booking (migration serveur préparée, non appliquée) ; budget de la date : « dont X € — compte non renseigné »


## 1.40.7 — 24/10/2026
- V1-A lot A2 : encaissements sans compte « Non renseigné » (hors solde des comptes, compte demandé au paiement), lignes booking jamais facturées hors « Reste à encaisser », factures émises sur date booking visibles et signalées, date annulée : mouvements faits gardés dans le compte, pièce rattachée sans date de paiement inventée


## 1.40.6 — 24/10/2026
- Facture émise : son numéro, ses dates d’envoi et de paiement et son identifiant Pennylane ne s’effacent plus (pas de déverrouillage) ; protection doublée côté base (déclencheur) ; le mode d’une date facturée ne suit plus automatiquement l’artiste


## 1.40.5 — 24/10/2026
- Facture émise (envoyée, payée, numérotée ou dans Pennylane) verrouillée par un garde-fou unique : ni montant, ni %, ni TVA, ni cachet, ni mode booking/production qui la modifierait, ni suppression de la ligne ou de sa date (refus avec message) ; acompte saisi en euros conservé ; changement de cachet : question conserver / recalculer depuis le tableau, la fiche de la date et « Valider les conditions »


## 1.40.4 — 24/10/2026
- Factures émises verrouillées partout (envoyée, payée, numérotée ou dans Pennylane) ; acompte saisi en euros conservé ; le cachet ne réécrit plus un montant saisi sans le demander


## 1.40.3 — 22/10/2026
- S0-R8 : brouillons, file des résumés IA et préférences séparés entre la vraie Matrice et l'espace de test ; pages publiques dans l'environnement de leur propre lien ; liens créés en test marqués « test » ; messages de l'espace de test corrigés


## 1.40.2 — 22/10/2026
- Bibliothèques (Supabase JS 2.45.4, Leaflet 1.9.4, ExcelJS 4.4.0) chargées depuis des copies locales vérifiées au lieu de services tiers, mêmes versions


## 1.40.1 — 22/10/2026
- Mails du journal : nettoyage du HTML par DOMPurify 3.4.16 (liens et attributs dangereux neutralisés, mise en page conservée)


## 1.40.0 — 21/10/2026
- Budget : résumé prévu / à jour cohérent, lignes rangées par catégorie, orange réservé aux calculs remplacés, remboursement d'avance lisible ; onglets Production dans l'ordre du travail ; dossier artiste : copie complète en plusieurs fois


## 1.39.2 — 21/10/2026
- Résumé IA : un seul passage d'essais à la fois


## 1.39.1 — 21/10/2026
- Résumé IA : abandon sur erreur durable, essais après chargement ; factures : rangement complet ou nouvel essai


## 1.39.0 — 21/10/2026
- Artistes les plus utilisés en premier, mail .eml au journal, menu Types compact, en-têtes alignés, recherche structures par nom d'abord, factures Pennylane rangées dans le Drive, relances J+10 au lundi, recherche sélectionnée au clic, résumé IA réessayé automatiquement


## 1.38.2 — 21/10/2026
- Pennylane : « Facturer depuis le devis » et « Facture ↗ » ouvrent directement la page du devis / de la facture


## 1.38.1 — 21/10/2026
- Relecture : synchro Pennylane lit toutes les pages ; paiements rechargés sans perdre les changements en direct


## 1.38.0 — 21/10/2026
- Pennylane : acompte et solde facturés depuis le devis (comme avant) ; la synchro reprend seule leur numéro et leur paiement


## 1.37.3 — 20/10/2026
- Téléphone : notifications et menu du compte (Réglages) s'ouvrent sous les icônes


## 1.37.2 — 20/10/2026
- Relecture : rechargement partiel par pages stables, rejeu limité à la table rechargée


## 1.37.1 — 20/10/2026
- Relecture : lieu vérifié dans le bon pays ; paiements au passage en production respectent « sans acompte » ; rechargements partiels complets et sans perte


## 1.37.0 — 20/10/2026
- Tags : liste dans la fiche qui se ferme, anciens tags proposés ; lieu d'une structure remplacé en entier ; recherche par mail de contact ; téléphone : calendrier et choix des artistes


## 1.36.2 — 20/10/2026
- Relecture : nombre illisible refusé partout ; une seule ligne Movinmotion par date ; acompte et solde ajoutés quand une date passe en production


## 1.36.1 — 20/10/2026
- Contacts toujours propres (mails, téléphones) ; Brevo réessaie quand il est saturé


## 1.36.0 — 20/10/2026
- Dates qui suivent le mode de l'artiste, Movinmotion ajouté dès qu'il y a un salarié, pôles en français, nombres à la virgule, tableaux alignés au cordeau


## 1.35.2 — 20/10/2026
- Relecture : « Annuler » sur un suivi clos remet aussi ses relances


## 1.35.1 — 20/10/2026
- Relecture : brouillon de mail restauré sans écrasement ; suivi confirmé ou clos = relances automatiques retirées


## 1.35.0 — 20/10/2026
- Audit : design system (hauteurs, titres, espacements, flèches), en-tête commun, dates JJ/MM/AAAA, statuts en français, tablette en fiches, rien ne déborde


## 1.34.2 — 20/10/2026
- Relecture : tags et budget type fiables


## 1.34.1 — 20/10/2026
- Relecture : tags gardés au brouillon et à l'enregistrement, budget type sans écrasement, migration budget_template


## 1.34.0 — 20/10/2026
- Budget type prérempli, tags des structures, nouvelle structure ouverte, acompte 50 % par défaut, budget et To Do allégés, mobile sans débordement


## 1.33.6 — 20/10/2026
- Rappel « commission à te verser » dès le premier encaissement, même sans acompte


## 1.33.5 — 19/10/2026
- Production : pas de TVA sur la commission L'ArtBo (elle n'est pas facturée)


## 1.33.4 — 19/10/2026
- Corrections relecture (rappel de commission, affichage mobile)


## 1.33.3 — 19/10/2026
- Production : plus de « facture de commission » — la commission L'ArtBo est « à te verser » (date de versement seulement), rappels et notifications compris
- Commission : les commissions déjà versées ou facturées ne changent pas quand on change le % de l'artiste


## 1.33.2 — 19/10/2026
- Commission : le % se modifie aussi depuis le budget de la date ; quand on change la commission d'un artiste, ses dates suivent (après confirmation)


## 1.33.1 — 19/10/2026
- Budget : un montant sans date de versement compte comme « encore à verser » ; facture de l'artiste visible sur le versement


## 1.33.0 — 19/10/2026
- Budget d'une date : le solde artiste sort du tableau des dépenses ; un bloc « Reste pour l'artiste » (calculé) + versements + écart pour toi (négatif = tu perds, positif = tu gagnes)
- Export du budget d'une date pour l'artiste (page à imprimer / PDF)
- Compte dédié : détail de tous les mouvements comptés, avec le solde après chacun, pour pointer avec la banque


## 1.32.1 — 19/10/2026
- Corrections relecture : fiche salarié (dates des questions masquées), Brevo (liste des mails créés jamais écrasée)


## 1.32.0 — 19/10/2026
- Dates début / fin cohérentes partout (calendrier de fin ouvert sur le début, fin avant début refusée, la fin suit le début)
- Production : plus d'alerte « conditions pas encore validées » sur une date passée ou déjà confirmée par mail
- Contacts : 2 mails et 2 téléphones partout (création rapide comprise), les 2 mails partent dans Brevo et dans les mails


## 1.31.8 — 19/10/2026
- IA (résumé de suivi, lecture des pièces) : si les modèles Gemini les plus récents sont saturés, on passe automatiquement aux suivants


## 1.31.7 — 19/10/2026
- Fiches organisateur, salarié et artiste : les grandes cases de texte s'adaptent à la longueur du texte


## 1.31.6 — 19/10/2026
- Fiche artiste : cases de fichier plus petites ; la présentation et la stratégie s'agrandissent avec le texte


## 1.31.5 — 19/10/2026
- Fiche artiste : une case = un fichier, bouton court dans les petites cases ; l'onglet Fiche artiste n'écrase plus une correction faite dans Administratif ou Membres


## 1.31.4 — 19/10/2026
- Pages publiques : choix de fichier en français, bouton et nom du fichier bien alignés


## 1.31.3 — 19/10/2026
- Onglet « Fiche artiste » : une correction met aussi à jour la structure administrative et l'onglet Membres ; une modification non enregistrée reste affichée avec « Réessayer » ; anciennes réponses reprises ; commission par défaut aussi appliquée par la base aux dates confirmées


## 1.31.2 — 19/10/2026
- Fiche artiste : « + Ajouter un logo » et « + Ajouter une photo » pour en déposer autant que nécessaire


## 1.31.1 — 19/10/2026
- Projet : bloc « Accueil » (personnes, montage, chambres, commission) modifiable directement dans l'Aperçu


## 1.31.0 — 19/10/2026
- Onglet « Fiche artiste » : toutes les réponses modifiables (enregistrées toutes seules), « Copier » sur chaque champ et « Copier toute la fiche » ; équipe pro : structure + prénom et nom + mail + téléphone ; téléphone des membres ; une case par titre audio ; commission par défaut selon le type de suivi (booking 15 %, production 20 %), réglable dans Réglages


## 1.30.3 — 19/10/2026
- Fiche artiste : équipe professionnelle avec structure + prénom et nom + mail + téléphone ; téléphone des membres ; une case par titre audio


## 1.30.2 — 19/10/2026
- Fiche artiste : titres audio en MP3 ou WAV (3 minimum)


## 1.30.1 — 19/10/2026
- Fiche artiste : une structure déjà en base (même SIRET) n'est jamais modifiée par l'artiste, elle est signalée « à relier » ; l'artiste complète seulement ce qui manque sur sa structure ; noms des membres corrigés ; seuls les MP3 comptent ; reprise des anciennes réponses « structure administrative »


## 1.30.0 — 19/10/2026
- Fiche artiste : jusqu'à 3 formules, membres de l'équipe (poste, nom, prénom, naissance, mail, ville et pays de résidence) ajoutés dans l'onglet Membres, structure administrative créée / complétée dans la base et reliée au projet, 3 MP3 minimum, plan de scène avec la fiche technique ; nouveau projet : case « Créer son dossier Drive à son nom » et bouton « Créer son dossier Drive » en haut de la fiche projet


## 1.29.0 — 19/10/2026
- Fiche artiste : département, dernières sorties (EP / album / single), répétitions et accompagnement (lieu, accompagnement en cours, dispositifs déjà suivis), personnes non-genrées dans l'équipe, équipe professionnelle (manager, booker, label, RP, éditeur, CM, structure administrative), photos récentes en carré / 300×400 / 400×300 ; vérification des mails et liens ; sauvegarde des fichiers en attente ; rangement Drive fichier par fichier


## 1.28.1 — 19/10/2026
- Fiche artiste : mise en page des choix (boutons ronds) corrigée, équipe sur 3 colonnes


## 1.28.0 — 19/10/2026
- Fiche artiste : un lien propre à chaque artiste (fiche projet › « Copier le lien de la fiche artiste ») ; l'artiste remplit infos, présentation, actualités, dates, équipe, référent, liens, prestation live et dépose ses fichiers, rangés automatiquement dans son dossier Drive ; ses réponses s'affichent dans l'onglet « Fiche artiste »


## 1.27.4 — 19/10/2026
- Diagnostic : une erreur du site est affichée et notée pour correction (table client_errors)


## 1.27.3 — 19/10/2026
- Suivis « Confirmed » rangés avec les suivis clos partout (Suivi, fiche structure, fiche artiste, To Do, relances)


## 1.27.2 — 19/10/2026
- Correctif : pages longues (To Do, tâches terminées…) 8 fois plus rapides, plus de blocage de Safari ; échéance d'un acompte déjà facturé enregistrée ; la fiche de renseignements affiche les acomptes avec leurs échéances


## 1.27.1 — 19/10/2026
- To Do : filtres en cours rappelés au-dessus de la liste avec « Tout afficher » ; bandeau « Nouvelle version — Recharger » quand le site est mis à jour


## 1.27.0 — 19/10/2026
- Plusieurs acomptes : chaque acompte a son échéance (le 1er : à la signature du contrat) et sa ligne dans le mail de confirmation.
- Réglages › Google : « Copier le code à jour » (Code.gs) et « Tester le script » ; message clair quand le script de production@ n'est pas à jour.


## 1.26.2 — 19/10/2026
- Mise à jour automatique : rien n'est perdu pendant un rechargement après une coupure


## 1.26.1 — 19/10/2026
- Corrections de la relecture Greptile : limite des acomptes avec les factures déjà envoyées, « 0 acompte » respecté dans le mail et la fiche, pop-up de confirmation depuis la fiche de la date, mise à jour automatique plus fiable (réglages, liens contacts, reconnexion, sans doublon), contrat regénérable, envoi bloqué s'il manque une pièce jointe, solde artiste prévu / réel, Communication suit le filtre des inactifs, double envoi impossible


## 1.26.0 — 19/10/2026
- Mise à jour automatique : ce que fait un collègue (date validée, échange, tâche…) apparaît tout seul, sans recharger.
- Artistes inactifs masqués partout (Booking, Production, carte, Ticketing, Communication, To Do, Suivi), bouton « Afficher les inactifs ».
- Filtre artistes en haut des pages : un ou plusieurs artistes, la liste reste ouverte entre deux choix.
- Date passée en « Confirmée » : proposition d'envoyer la confirmation tout de suite → conditions à valider (contrat, cachet, TVA, nombre et % des acomptes…) → mail.
- Mails des dates (confirmation, boucles) : « Envoyer maintenant » depuis production@ (date d'envoi notée dans le suivi), signature de Chloé, destinataire / copie / objet sur toute la largeur, pièces jointes par glisser-déposer ; boutons Gmail retirés.
- Date en production : actions (confirmation, boucles, fiche, contrat, Drive) en haut, puis onglets Conditions / Factures / Budget / Suivi admin ; budget en prévu / réel / écart.
- Correctif : la position de défilement est de nouveau gardée après un enregistrement.


## 1.25.2 — 18/10/2026
- Brouillons de mail rouverts : l'adresse, l'objet et le texte écrits restent ; déplier une section garde la position des tableaux ; invitation : le concert ne compte que pour un modèle d'invitation


## 1.25.1 — 18/10/2026
- Corrections de la 3e relecture Greptile : limite des acomptes avec solde envoyé, montant saisi prioritaire, taxe CNM selon le département du concert, défilement, suivi de la To do, artiste de l'invitation, brouillons, modèles partagés gardés à la suppression d'un artiste, script Drive plus sûr


## 1.25.0 — 18/10/2026
- Mise en forme des mails (police, taille, couleur, lien), Helvetica Neue 14 par défaut ; modèles pour plusieurs artistes, artistes cochés selon le modèle ; émojis gardés dans Gmail ; brouillons jamais perdus et échanges modifiables partout ; mail mis en forme dans le journal, « Marquer envoyé » ; résumé IA à chaque échange ou pièce ; dossier Drive d'un nouvel artiste ; booking : pas de fiche de renseignements ; fenêtre de prospection, To do et choix des artistes plus clairs ; budget de production (Production / Co-Production)


## 1.24.1 — 18/10/2026
- Relecture Greptile : relances en brouillon revérifiées, prochaine relance à J+10 de l'envoi réel, factures Pennylane reconnues par leur identifiant, remplacement d'une pièce sans risque, migrations sûres


## 1.24.0 — 18/10/2026
- Facturation : % ↔ HT ↔ TTC liés, solde automatique, 100 % max, total des factures face au cachet, montants au centime ; taxe CNM seulement si la date est concernée ; défilement gardé dans les tableaux ; To do : accès direct structure et suivi ; {{contact}} = prénom seul ; prospection depuis production@ avec la signature de Chloé ; invitation remplie depuis une date confirmée


## 1.23.0 — 18/10/2026
- Modèles de prospection (Nova Noir, Rosters 2027, Invitation, MaMA, Réponse Tryo) ; modèles de mail rangés par type dans des groupes dépliables


## 1.22.0 — 18/10/2026
- Relecture Greptile corrigée (formulaire salariés, réglages, sauvegarde complète, budget, relances, adresses tapées) ; pièces rangées dans le Drive de la date avec détection des doublons


## 1.21.1 — 18/10/2026
- Synchroniser Pennylane (factures payées → « Payée »), dépenses déduites du compte The Locos, solde Martigny reçu


## 1.21.0 — 18/10/2026
- Pennylane au format de tes factures (artiste, description date • ville • lieu, Projet et Date de réalisation, produits Cession / Coréalisation / Commission, acompte en quantité) ; avances de L'ArtBo remboursées par le compte dédié ; cachet Carcassonne corrigé


## 1.20.0 — 17/10/2026
- Tâches rattachées à un suivi (lien depuis To Do), relances : après 3 relances par mail la tâche devient une relance téléphone ; pas de réponse = suivi clos ; dates des relances notées dans le journal


## 1.19.0 — 17/10/2026
- Budget par date (prévu / réel, pièces lues par l'IA, qui paie), compte dédié de l'artiste en temps réel, case « booking uniquement » par date, devis et factures en brouillon dans Pennylane, import du budget Excel The Locos


## 1.18.1 — 17/10/2026
- Espace de test (?test) : copie séparée de la Matrice pour faire tester le site


## 1.18.0 — 17/10/2026
- Prospection depuis une structure (modèles, brouillon ou envoi depuis anthony@, suivi + journal + date en Intérêt + tâche de relance) et relance en réponse dans le même fil Gmail


## 1.17.2 — 13/10/2026
- Glisser une pièce jointe depuis Mail dans la fenêtre du mail ; retour arrière au glissement du doigt


## 1.17.1 — 13/10/2026
- Correctif fenêtre des modèles de mail


## 1.17.0 — 13/10/2026
- Bandeau réordonné ; tâches Booking à J+10 ; filtre Pour qui dans To Do ; artistes d'un suivi en cases à cocher ; pincement pour zoomer la carte ; {{cp}} = 2 chiffres ; pièces jointes Gmail dans les brouillons ; abréviations retirées ; même fiche structure partout ; recherche de ville plus rapide


## 1.16.5 — 13/10/2026
- IA : clés Google au nouveau format AQ.


## 1.16.4 — 13/10/2026
- IA : demandes envoyées depuis Paris (règles européennes de Google)


## 1.16.3 — 13/10/2026
- Réglages › IA : clé Google AI Studio (Gemini) pour les résumés de suivi


## 1.16.2 — 13/10/2026
- Brevo : vérification de la clé API et du n° de liste


## 1.16.1 — 13/10/2026
- Brevo : n'ajoute que les nouveaux mails, ne modifie jamais un contact déjà dans Brevo (désabonnés compris)


## 1.16.0 — 13/10/2026
- Structures : festivals/salles avec dates, jauge, tarif et prix moyen (résumé sur l'accueil), dates annulées repliées, toujours ouvertes sur l'Accueil ; Brevo ; recherche avec apostrophes ; / automatiques dans les dates ; choix de l'artiste au clavier ; pièces jointes dans le fil du suivi ; export booking simplifié ; lien vers la structure depuis Production


## 1.15.6 — 12/10/2026
- Tableau de renommage rangé dans « - Temp » ; nouvel exercice comptable copié depuis le modèle


## 1.15.5 — 12/10/2026
- Noms Drive : département du lieu de la date (plus celui du siège de la structure), versions de contrats V1/V2, pré-contrats et locations ignorés, rattachement des dossiers à la date confirmée


## 1.15.4 — 12/10/2026
- Exports nommés « 2026-10-12 Tour The Locos 2026 » et « 2026-10-12 Suivis The Locos »
- Bulletins de paie rangés dans 01_Finance › exercice › E - Sociale › AAAA-MM ; notes de frais dans 01_Finance › exercice › B - Notes de Frais › AAAA-MM › NOM Prénom (dossier type copié, fichier modèle renommé)


## 1.15.3 — 12/10/2026
- Renommage des contrats : « • Signed » quand l’organisateur a signé, « • Co-signed » quand les deux parties ont signé ; nomenclatures récapitulées dans le README


## 1.15.2 — 12/10/2026
- Nomenclatures corrigées : dossier de date « MM-DD • Ville • Salle (79) » et contrat « Artiste • AAAA-MM-JJ • Ville (79) • Salle • CC/CR », avec les 2 premiers chiffres du code postal (2A/2B en Corse, 971… outre-mer, pays à l’étranger)
- Vérification des noms : seuls les fichiers contenant « contrat » sont considérés comme des contrats (hors avenants, contrats techniques, fiches)


## 1.15.1 — 12/10/2026
- Glisser-déposer partout : un fichier lâché près de n’importe quel bouton « Ajouter un fichier » (modèles de mail, préparation d’un mail, fiche salarié, questionnaire…) est pris en compte, avec la zone surlignée pendant le survol


## 1.15.0 — 12/10/2026
- Modèles de mail : balises {{horaire}} (heure de passage) et {{duree_set}} (durée du set), remplies depuis la date, la fiche validée ou la fiche de l’organisateur ; heure de passage et durée du set modifiables dans Production
- Raccourcis clavier partout : ⌘B gras, ⌘I italique, ⌘U souligné (mails), ⌘K lien, ⌘Entrée pour enregistrer (journal, formulaires) — Ctrl sur PC


## 1.14.0 — 12/10/2026
- Modèles de mail : pièces jointes déposées directement (sans passer par le Drive) ou liens Drive, et pièces jointes ajoutées au moment d’envoyer
- Modèles de mail : variante en nom libre, règle « Proposé en premier pour » (salle, festival, co-réalisation, cession, toutes) et bouton « Dupliquer » pour créer une variante


## 1.13.2 — 12/10/2026
- Vérifier les noms : le tableau s’ouvre sans être bloqué par le navigateur, il est partagé avec anthony@ et un bouton « Ouvrir le dernier tableau » le retrouve dans Réglages


## 1.13.1 — 10/10/2026
- Salariés : nouveau fonctionnement — l’export Movinmotion remplit la fiche, le lien envoyé au salarié ne demande que les infos complémentaires (permis 4a/4b, permis B, cartes SNCF, Flying Blue, scan du permis) et range tout
- Salariés : « Créer la fiche RH » génère le Google Sheet depuis le modèle Fiche RH 2026 dans son dossier
- Suivi : dates sans suite, annulées ou d’autres artistes repliées


## 1.13.0 — 10/10/2026
- Booking : un clic sur une pastille de statut sous la carte la masque / l’affiche ; enchaînements repliés par défaut ; export des dates (un artiste, année complète ou période, statuts, avec ou sans cachets)
- Exports en Excel aux couleurs de L’ArtBoristerie (logo, titre, en-têtes) pour les partenaires, ou CSV brut : dates et suivis
- Co-réalisation : l’organisateur peut proposer le break dans la fiche ; le break validé devient celui de la date
- Fiche projet : personnes sur la route (repas), chambres single / twin, mise à disposition (heures) reprises dans les contrats et les balises de mail ; modèles de contrat propres à chaque artiste
- Salariés : deux questionnaires (fiche RH avec CNI, carte vitale, RIB, permis… et infos complémentaires avec carte grise, cartes de voyage) ; bulletins de paie et notes de frais rangés dans leurs propres dossiers
- Suivis : seules les tâches du pôle Booking de la structure apparaissent ; une tâche créée depuis un suivi est en Booking
- Projet JACO créé ; dossiers Drive des artistes rattachés (FAV = dossier « FAV »)


## 1.12.0 — 10/10/2026
- Nouvel onglet Salariés : fiche complète (état civil, coordonnées, paie, pièces d’identité, déplacements), pièces reçues, dossier Drive « NOM Prénom » ; les 16 dossiers existants sont déjà rattachés
- Questionnaire salarié en ligne (rh.html) : le salarié complète sa fiche et envoie RIB, carte vitale, pièce d’identité… depuis son téléphone ; les numéros sensibles déjà connus ne sont jamais réaffichés
- Pièces rangées dans le Drive par le script Google avec les bons noms : « RIB - NOM Prénom », « BDS-NOM Prénom AAAA-MM-JJ », « NDF-AAAA-MM NOM Prénom »
- Import de l’export Movinmotion depuis l’onglet Salariés (ou un projet) : crée ou met à jour les fiches salariés et les relie au projet
- Réglages › Google : vérification des noms des dossiers de dates et des contrats dans un Google Sheet (rien n’est renommé sans validation), puis renommage des lignes cochées


## 1.11.0 — 10/10/2026
- Fiche de renseignements alignée sur les formulaires Contrat de Cession / Contrat de Coréalisation (TVA oui/non, signataire, lieu, horaire, durée, billetterie…) avec la mention d’engagement et le % d’acompte
- Validation par l’équipe : les réponses de l’organisateur restent « à valider » ; écran de comparaison (réponse / valeur retenue), recopie sur la structure et « Pré-contrat complété » seulement après validation
- Contrat : génération du Google Doc depuis le modèle CC ou CR dans le dossier de la date (01_Legal), balises remplies, montants TTC et en lettres, acompte / solde, date de solde, invitations ; export PDF au nom « Artiste • AAAA-MM-JJ • Ville (CP) • Salle • CC/CR »
- Production : invitations producteur, % après break et break pour les co-réalisations


## 1.10.0 — 10/10/2026
- Modèles de mail par artiste (confirmations CC / CC Club / CC Festival / CCR Club, boucles accueil & technique et communication) avec balises remplies automatiquement : Réglages et onglet « Modèles de mail » du projet
- Production : « Préparer la confirmation » et les boucles — vérification du cachet, de la TVA, du contrat et des acomptes, choix du destinataire, aperçu modifiable, brouillon Gmail (ou copie du mail)
- Fiche de renseignements en ligne (fiche.html) propre à chaque date : conditions à jour et verrouillées, l’organisateur remplit ses coordonnées (enregistrées sur la structure) ; pré-contrat coché et notification à l’envoi ; réponses consultables et modifiables
- Script Google : brouillons Gmail, dossiers nommés « MM_DD • Ville • Salle (CP) », rattachement des dossiers existants, chemin Finder, brouillons automatiques des boucles et récap quotidien par mail


## 1.9.0 — 10/10/2026
- Notes d'échange gardées en brouillon (même en cliquant ailleurs ou en quittant la page) ; un nouveau suivi n'est plus supprimé tant qu'il contient quelque chose
- Échanges du journal modifiables (sans changer leur date)
- Choix de l'artiste : les projets inactifs se déplient dans la même liste
- Pièces jointes d'une nouvelle tâche : retirer un fichier avant d'enregistrer
- Photo de projet réellement recadrée en carré à l'enregistrement
- Booking : tracé du trajet A → B, fiche du point au survol, carte fixe pendant le défilement des enchaînements, point mis en avant au survol d'une date
- Statut d'une date modifiable d'un clic partout (Booking, Production, Suivi, Structures, Projets)
- Production : HT et TTC, TVA par date et par ligne (5,5 % cachet, 20 % commissions), date de relance, le solde suit l'acompte (50 / 50 par défaut), facturation en pleine largeur
- Suivi : cachet HT et période complète des dates, tâches liées au suivi (cocher, changer l'échéance), suivis clos repliés dans les structures
- Structures : tâches sur l'accueil
- Communication : dates passées repliées, artistes inactifs masqués
- To Do : onglet « Terminées » (30 derniers jours)


## 1.8.0 — 08/10/2026
- Police Geist et bleu L'ArtBo #283C63
- Réglages : pôles des tâches modifiables ; bouton pour appliquer le nouvel acompte / solde aux factures pas encore envoyées
- Listes d'artistes : seulement les actifs, avec « Projets inactifs… » pour ouvrir les autres
- Adresses avec suggestions partout (coordonnées administratives, membres, livraison des affiches, villes des événements)
- Recherche de date : toutes les années (tape le lieu, l'artiste, la ville ou la date)
- Pièces jointes des tâches : suppression réparée
- Booking : départ / arrivée du trajet depuis la carte, enchaînements repliables, panneau de droite qui défile
- Ticketing : les données de break de Notion sont revenues (elles étaient dans l'ancienne colonne « Invit. »)
- Projets : photo avec zoom et recadrage, aperçu par exercice (01/10 → 30/09), commissions nettes, export CSV des suivis du projet
- Suivi : nouveau suivi ouvert directement dans l'espace de prospection, résumé IA au-dessus du journal (partout), dates du suivi modifiables et rattachables, carte : rayon réglable jusqu'à un an après la date + dates du monde entier à ±5 jours, distance et temps de route au clic
- Export CSV des suivis : filtre sur la période du dernier échange
- Membres : import Movinmotion réglé sur le vrai export, fiche complète par membre, réimport = mise à jour


## 1.7.0 — 08/10/2026
- Nouveau nom et logo : L'ArtBoristerie Productions
- Nouvelle charte : boutons harmonisés, textes lisibles en entier, couleurs de statut (festival en bleus, salle en verts, artiste gris/noir, annulée rouge, sans suite marron)
- App beaucoup plus rapide (index en mémoire, plus de listes de 8 000 contacts dans les tableaux)
- Réglages : le solde suit l'acompte (acompte + solde = 100 %)
- Dates : saisie au clavier avec tout le texte sélectionné ou calendrier, partout
- Recherche avec suggestions et création (structure, contact, date) dans les tâches, les suivis, les dates, la communication
- Annulée / sans suite, tâche faite, suivi clos : 5 s avec « Annuler » avant de disparaître
- Booking : deux colonnes, carte carrée, plus aucun trait, enchaînements réels (au plus un jour off), filtres hors du bandeau
- Suivi : espace de prospection (planning de l'artiste, carte et distances autour de la date négociée, poser une date ou une tâche), export CSV, nouveau suivi avec création de structure et de contact
- Structures : titres avec « • », adresse auto-complétée, onglets Accueil / Suivi / Dates / Tâches / Festivals-événements / Coordonnées administratives, glisser-déposer des fichiers
- To Do : pôle visible et filtrable, « Pour » Anthony / Chloé, pièces jointes
- Projets : photo carrée recadrable, inactifs repliés, onglets Aperçu (commissions par année) / Dates / Suivis / Tâches / Échanges / Liens / Drive / Administratif / Membres (import CSV Movinmotion), mode Production ou Booking seul
- Ticketing et Communication : par artiste et par date, seulement les dates concernées, break et taux de remplissage
- Production : par artiste et par date, recherche, pré-contrat, relances en rouge, mode booking seul, créer ou lier le dossier Drive
- Notifications : cloche dans l'en-tête, rappels créés chaque matin


## 1.6.0 — 08/10/2026
- Code réorganisé en fichiers séparés (un fichier par onglet, réglages, calculs, carte…), comme la Matrice Production AccessFac
- Numéro de version affiché dans l'app (en-tête et onglet Réglages) et rechargement automatique des fichiers à chaque version
- Journal des versions (ce fichier)
- Sauvegarde quotidienne de la base et des pièces jointes dans un dépôt privé

## 1.5.1 — 08/10/2026
- Tâches terminées et suivis clos masqués par défaut, avec un bouton pour les afficher

## 1.5.0 — 08/10/2026
- Tâches : nom modifiable directement dans la liste, plusieurs projets par tâche
- Reprise des tâches multi-projets de Notion (185 tâches)

## 1.4.0 — 08/10/2026
- Structures : recherche par nom, ville, code postal, département, région, type ; recherche « autour de » une ville avec rayon
- Localisation automatique des structures (1 157 avec coordonnées, 1 003 avec département)
- Suivi : plusieurs artistes par suivi (127 suivis Notion restaurés), pièces jointes dès la création
- Envoi de pièces jointes depuis l'iPhone
- Plus de suggestion de mot de passe dans les champs de recherche

## 1.3.0 — 08/10/2026
- Version téléphone : tableaux en fiches, bascule Liste / Carte en Booking, formulaires plein écran
- Fiche structure : boutons Nouvelle date et Nouvelle tâche

## 1.2.1 — 07/10/2026
- Carte : fond OpenStreetMap (CARTO exige désormais une clé)

## 1.2.0 — 07/10/2026
- Suivi : filtres artiste + statut combinés
- Résumé par IA (Gemini ou Claude, clé à configurer) et bouton « Copier pour ChatGPT »

## 1.1.0 — 07/10/2026
- Suivi complet importé de Notion : résumés, journal des échanges, 199 PDF de mails
- Page structure : contacts, suivi, dates, tâches

## 1.0.0 — 07/10/2026
- Lancement : Booking (carte, trajets), Production (suivi admin, facturation, commissions L'ArtBo / Pyrprod), Ticketing, Communication, Projets, To Do, Contacts, Structures, Réglages
- Import de l'espace Notion (dates, structures, contacts, projets, suivis, tâches)

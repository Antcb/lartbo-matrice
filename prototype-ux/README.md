# MATRICE — prototype UX/UI V15.2 « Booking, Suivi et Répertoire »

Branche `ux/refonte-uxui`, créée depuis `main` au commit `ee1f806` (v1.68.3, 26/11/2026). `main` inchangée depuis.
Référentiel graphique sur cette branche : **cahier des charges UX/UI v1.0** (arbitrage A2). `DESIGN_SYSTEM.md` reste celui de `main`.


## Aperçu sans claude.ai (ChatGPT, partage)
Le prototype interactif sur claude.ai n'est pas lisible par ChatGPT. À chaque version, le dossier `apercu/` est régénéré
(`node outils/apercu.mjs <playwright/index.mjs> <Chrome> <version> <commit>`, serveur local lancé) et poussé sur la branche :
captures Mac et iPhone de chaque écran et texte affiché, lisibles sans JavaScript.
Lien stable : https://github.com/Antcb/lartbo-matrice/blob/ux/refonte-uxui/prototype-ux/apercu/README.md

## Site public indépendant
https://antcb.github.io/matrice-prototype/ — dépôt public `Antcb/matrice-prototype` (GitHub Pages), distinct du site de production.
À chaque version : `sh outils/publier-site.sh <clone de matrice-prototype> <version> <commit>`, puis commit et push du dépôt du site.

## Isolation

- Dossier autonome : **aucun fichier de l'application n'est modifié** (`index.html`, `js/`, `css/`, `supabase/`, `apps-script/` intacts).
- **Données fictives** uniquement (`js/data.js`) : aucun artiste, lieu, contact ni montant réel.
- Aucune connexion : ni Supabase, ni Google, ni Pennylane, ni Brevo. Aucun appel réseau.
- Préférences gardées dans le stockage local du navigateur, sous une clé propre (`matrice-proto.prefs.v1`), conformément à l'arbitrage A12.
- GitHub Pages ne publie que `main` : ce dossier n'est pas en ligne depuis le dépôt. La démonstration est hébergée à part (lien transmis dans le compte rendu).

## V16.2 (04/12/2026) — Accueil : taille du texte
- Texte courant de l’Accueil à 14 px (`--fs-body`) : intitulés des tâches, relances, dates, billetterie et messages, compteurs et libellés.
- 13 px (`--fs-list`) réservé aux métadonnées secondaires : projet et pôle, structure et ville, statuts, échéances, heures, mois, notes.
- Titres et chiffres en vedette inchangés ; chiffres alignés toujours en IBM Plex Mono.
- Exceptions conservées : jour abrégé sous la date (10 px), valeurs au-dessus des barres des suivis, libellés d’indicateurs sur iPhone (4 sur une ligne), initiales des pastilles.
- Captures 390 et 901 px, clair et sombre, plus WebKit : `captures/v16-2-accueil-texte/`.

## V16.1 (04/12/2026) — Accueil : finition
- Titres de section sans numéro : « À traiter », « Ce qui arrive », « À reprendre ».
- « Terminées · 30 j » passe en retrait sous la liste des tâches (même taille de texte, chiffre et libellé insécables) : les tâches ouvertes et les relances se lisent en premier.
- Correctif `rln-*` des Structures conservé. Captures et comparaisons mises à jour dans `captures/v16-accueil/` (plus deux captures WebKit, 901 et 390 px).

## V16 (03/12/2026) — Accueil : à traiter, ce qui arrive, à reprendre
- Trois sections nommées et numérotées (Space Grotesk) : **01 À traiter** (Tâches, Relances prioritaires), **02 Ce qui arrive** (Prochaines dates, Billetterie), **03 À reprendre** (Messagerie, Suivis actifs, Finances). Ce sont les trois colonnes existantes, renommées : la personnalisation (ordre, colonne, blocs masqués, réinitialisation) est inchangée ; un ordre personnalisé est conservé, l’ancien ordre par défaut passe au nouveau.
- Blocs sans cadre, séparés par des filets ; titres de bloc en Space Grotesk, pictogrammes de bloc masqués.
- Bandeau d’indicateurs sobre (plus de vague) ; « saison 2026-2027 » écrite une seule fois.
- Compteurs secondaires (Tâches, Messagerie) ramenés à une ligne de texte, chiffres en IBM Plex Mono ; zones tactiles conservées (≥ 44 px sur iPhone).
- 901 px : deux sections côte à côte, « À reprendre » en dessous sur deux colonnes ; 390 px : une colonne.
- Correction : les classes de la ligne de relation des Structures (V15) entraient en collision avec la liste « Relances prioritaires » de l’Accueil (textes superposés, en ligne depuis la V15.1) ; renommées `rln-*`.
- Raccourcis de la barre latérale non modifiés. Captures et comparaisons : `captures/v16-accueil/`.

## V15.2 (03/12/2026) — Répertoire : correction typographique (non publiée ; le site reste en V15.1)
- Geist pour le texte courant, les libellés, le contexte, les boutons et les noms de mois ; Space Grotesk pour les titres et les noms ; IBM Plex Mono réservé aux chiffres qui s'alignent (nombres, compteurs, montants, jours, années de saison, repères 01 / 02, téléphones).
- Compositions, couleurs, contenus, règles et interactions inchangés. Captures : `captures/v15-2-typographie/`.

## V15.1 (03/12/2026) — finition du Répertoire « instrument » (non publiée ; le site reste en V13.1)
- Une seule surface claire par fiche : l'« écran » de l'instrument (frise, ligne de relation, carte du contact) ; le reste est posé sur le fond, colonnes séparées par des filets ; onglets typographiques ; listes en registre sans feuille blanche.
- Projets : la frise se lit comme une table — une ligne par statut (Confirmées, Options, Intérêts, avec leur nombre), une colonne par mois, mois courant et trait « aujourd'hui » en accent.
- Structures : la ligne de relation a deux pistes nommées, « Dates » et « Échanges », passé hachuré, « aujourd'hui » au centre.
- Contacts : la carte du contact (identité, actions, Écrire / Appeler) en colonne gauche ; structures, prospection et notes à droite.
- Captures : `captures/v15-1-repertoire/`.

## V15 (03/12/2026) — Répertoire « instrument » (non publiée ; le site reste en V13.1)
- Famille : surfaces plates à filets, noms en Space Grotesk, chiffres et étiquettes courtes en IBM Plex Mono, sections numérotées 01, 02…, une seule couleur active.
- Projets « la saison » : frise de l'exercice (01/10 → 30/09) en 12 mois ; chaque date est une marque dont la forme dit le statut (plein = confirmée, contour = option, trait = intérêt). Compacte dans la liste, détaillée dans l'en-tête de la fiche.
- Structures « la relation dans le temps » : ligne de relation centrée sur aujourd'hui (échanges passés, dates à venir), fiche technique du lieu ; ordre des cartes validé en V9.3.1 conservé.
- Contacts « le carnet » : index alphabétique affirmé, touches Écrire / Appeler, numéros en chiffres alignés, structures rattachées numérotées.
- Aucune photo, aucune donnée ni règle nouvelle. Captures : `captures/v15-repertoire/`.

## V14 (02/12/2026) — Répertoire « calme » (non publiée ; le site reste en V13.1)
- Fin du bandeau sombre et des très grands titres : une en-tête claire par fiche (nom ≈ 26 px, sections 16 px, dates ≈ 20 px), le contenu regroupé dans une ou deux surfaces à filets.
- Mises en page pilotées par la largeur réellement disponible (barre latérale ouverte ou réduite) : Projets, Structures et Contacts passent en une colonne ou deux sans colonne étroite qui déborde.
- Projets : prochaine date à droite de l'en-tête ; « À l'affiche » + « En cours / Derniers échanges » dans une même surface (au-dessus de l'agenda quand la place manque) ; liste avec une date par ligne.
- Structures : lieu, relation et contact principal dans une seule en-tête ; historique sans texte tronqué.
- Contacts : en-tête avec identité, actions et coordonnées ; structures à gauche, prospection et notes à droite.
- Outil : `outils/controle-repertoire.mjs` (débordements et textes coupés, 256 vues). Captures : `captures/v14-repertoire/`.

## V13.1 (02/12/2026) — Répertoire : ajustements ciblés (non publiée)
- Projets à 901 px : agenda et colonne « En cours / Derniers échanges » côte à côte.
- Structures : le lieu et sa relation forment un seul en-tête (nom en grand, ville, relation en chapeau), contact principal en haut à droite ; aucun bloc ni couleur ajouté.
- Contacts : largeur de fiche bornée sur grand écran pour garder « Retirer » près de la structure. Captures : `captures/v13-1-repertoire/`.

## V13 (02/12/2026) — Répertoire : trois compositions, une famille (non publiée)
- Projets « l'affiche » : liste en line-up (nom en grand, 3 prochaines dates comme des billets) ; fiche avec bandeau de scène (nom, prochaine date en grand), agenda « À l'affiche » lu comme un programme, derniers échanges et en cours en colonne.
- Structures « le lieu » : nom du lieu plus grand, relation en une phrase (remplace le bandeau de 4 chiffres), contact principal dans un encart, historique allégé (points neutres, dates en clair).
- Contacts « la carte de visite » : identité et coordonnées dans une carte à gauche, structures rattachées en colonne principale (nom, fonction, type, ville, prochaine date dans la structure), prospection et notes dessous.
- Texte courant à 14 px minimum dans le Répertoire (étiquettes à 13 px), aucun texte tronqué. Captures : `captures/v13-repertoire/` (avant = V12, après).

## V12 (02/12/2026) — Répertoire : identité visuelle commune (non publiée)
- Direction « registre » pour Projets, Structures et Contacts : en-têtes de fiche posés sur la page (filet fort), bandeau de chiffres à filets, listes en registre sur une seule feuille, sections de fiche séparées par des filets au lieu de grands panneaux blancs.
- Projets : registre d'artistes avec les 3 prochaines dates ; fiche avec bandeau d'activité et « Derniers échanges » (repris de l'onglet Échanges).
- Structures : guide de lieux (lieu, relation, date sur une ligne) ; fiche centrée sur le lieu (sans pastille d'initiales) et le contact.
- Contacts : coordonnées visibles avec icônes dans la liste ; fiche avec les coordonnées en premier plan (Écrire / Appeler + valeur).
- Données, règles, textes et actions inchangés. Captures avant / après : `captures/v12-repertoire/`.

## V11 (02/12/2026) — Répertoire › Projets (non publiée)
- Module repris de `main` (js/views/projects.js, forms.js editProject) : liste des artistes (actifs en cartes, inactifs repliés, Nouveau projet), fiche avec les 11 onglets (Aperçu, Dates, Suivis, Tâches, Échanges, Liens, Fiche artiste, Drive, Modèles de mail, Administratif, Membres), formulaire Projet et suppression (texte de `main`).
- Données partagées : PROJECTS et SPECTACLES de Booking (complétés), dates, suivis et tâches des autres modules, structures du Répertoire. « Nouvelle date » ouvre la fenêtre Booking préremplie (artiste + spectacle par défaut, règle de `main`).
- Non simulés et signalés à l’écran : Drive, Agenda Google, import Movinmotion, champs de la fiche artiste, budgets types, éditeur de modèles de mail, colonne « Commissions L’ArtBo nettes ».
- Captures : `captures/v11-projets/`. Compte rendu : projet claude.ai `refonte-ux/prototype-11_projets_compte-rendu.md`.

## V10.2 (01/12/2026) — Contacts : fiche « carte de visite » (non publiée)
- Fiche : un seul bloc de largeur contenue ; identité compacte (avatar 52 px, nom 24 px, postes sur la même ligne) avec mail et téléphone juste dessous ; actions compactes à côté ; structures en lignes serrées (nom et fonction sur une ligne) ; prospection et notes côte à côte en pied. Aucune information retirée.
- Liste : lignes resserrées ; colonne des raccourcis de largeur fixe (corrige le décalage des structures quand un contact n'a pas de téléphone).
- Présentation seulement. Captures : `captures/v10-2-contacts-avant-apres/` (dont WebKit à 901 px) et `captures/v10-contacts/`.

## V10.1 (01/12/2026) — Contacts : passe visuelle (site public et artefact non mis à jour)
- Liste : lettre en marge, nom en premier plan, structures en texte simple, coordonnées regroupées à droite et en retrait ; plus d'en-tête de tableau. iPhone inchangé dans sa composition.
- Fiche : identité sur le fond de page (grand nom, postes), actions plus grandes ; un seul plan (structures au centre, coordonnées / prospection / notes à côté) ; fonction propre mise en avant ; aides repliées sous une icône ; section « Postes » et libellés redondants retirés. Parcours, données et règles inchangés. Captures : `captures/v10-1-contacts-avant-apres/` et `captures/v10-contacts/` (mises à jour).

## V10 (30/11/2026) — Répertoire › Contacts (site public et artefact non mis à jour)
- Nouvel écran `js/contacts.js` repris de main (lecture seule) : liste (recherche sur nom, mails, téléphones, postes, structures ; ordre alphabétique ; 300 premiers ; « Aucun contact ne correspond. »), fiche (coordonnées, postes, structures rattachées avec fonction propre, prospection, notes), formulaire de editContact (Prénom, Nom, Poste(s), ★, Mail, Mail 2, Téléphone, Téléphone 2, Structures, Notes ; au moins un nom ; doublon de mail sans fusion ; suppression).
- Rattacher / retirer une structure depuis la fiche ; « Nouveau contact » et noms de contacts de la fiche Structure branchés sur Contacts ; recherche globale.
- Données partagées (`js/repertoire.js`) : prénom / nom séparés, notes, un contact fictif sans structure (Emma Laurent). Captures : `captures/v10-contacts/`.

## V9.3.1 (30/11/2026) — cartes Structures sobres (site public et artefact non mis à jour)
- Cartes de la liste Structures : type, nom et ville, contact (avec mail et téléphone), puis une ligne discrète (prochaine date à venir, sinon dernière date passée, sinon « Aucune date »). Plus aucun statut coloré (date ou suivi) sur les cartes. Types conservés. Captures : `captures/v9-3-1-cartes-avant-apres/`.

## V9.3 (30/11/2026) — Structures allégées, Suivi rythmé, Accueil recomposé (site public non mis à jour)
- Cartes Structures : nom et ville d'abord, contact ensuite (raccourcis mail/téléphone conservés), une seule information de date (prochaine date à venir avec son statut, sinon dernière date passée) ; statut du suivi seulement sans date à venir ; ancienneté retirée de la carte. Types conservés.
- Fiche Structure : adresse complète seulement dans « Lieu » (en-tête : ville, département, région, site) ; « Contact principal » affiché seulement pour un contact marqué ★, sinon « Contact » (premier contact rattaché) avec la mention correspondante.
- Suivi : indicateurs en une ligne avec barre de répartition par statut ; « À traiter » en un seul plan à trois couloirs (compte, libellé, éléments) ; rail de statut sur chaque ligne, ancienneté en clair au-dessus de la date.
- Accueil : chaque colonne devient un plan continu, sections séparées par des filets, titres de section plus grands, compteurs en ligne (tâches, messagerie, finances) au lieu de pavés.
- Booking : inchangé. Captures avant/après : `captures/v9-3-avant-apres/`.

## V9.2 (29/11/2026) — reprise de la couche visuelle
- Booking : points de couleur par artiste retirés ; Cachet HT rapproché (Date, Lieu, Artiste, Statut, Cachet HT, puis Ville, Contrat, Trajet) — visible sans défilement à 901 px.
- Suivi : « À traiter » = En retard, Cette semaine (échéance dans les 7 jours, hors retard), Sans relance planifiée (suivis ouverts sans tâche à échéance future, du plus ancien dernier échange au plus récent) ; totaux et « Voir les n » (2 affichés sur iPhone, 3 sur Mac). Jauge d'ancienneté retirée (« il y a 12 j » seul).
- Fiche Suivi : en-tête de pilotage (statut et artistes, dernier échange, prochaine action) ; historique des échanges en tête de la colonne principale, saisie en dessous ; structure et lieu passent à droite.
- Structures : liste en fiches de lieu (type, nom, localisation, contact principal avec mail/téléphone, prochaine ou dernière date, suivis, ancienneté de l'échange) avec bascule Fiches / Tableau ; fiche recomposée (en-tête identité + localisation, carte « Contact principal », chiffres de la relation, historique au centre, contacts et lieu dans un panneau unique). Carte de France retirée.
- Captures avant/après : `captures/v9-2-avant-apres/`.

## V9.1 (29/11/2026) — une signature visuelle par module
- Couleur propre à chaque module (cuivre Booking, sarcelle Suivi, bleu ardoise Structures) : pastille d'icône devant le titre, onglet et navigation actifs. Clair et sombre.
- Booking : barre de répartition intérêts / options / confirmées, mois en intertitres, jour en grand, rail de couleur du statut sur chaque date, repère de couleur par artiste, montants affirmés, dates hors jeu barrées.
- Suivi : bandeau « À traiter » (En retard, Cette semaine, Sans nouvelles), prochaine tâche sous chaque structure, ancienneté du dernier échange (« il y a 12 j » + jauge), statuts teintés.
- Structures : monogramme, ville repérée, contact principal ; fiche avec en-tête d'identité (adresse, carte de situation), bandeau relation (dates confirmées, prochaine date, dernier échange, contacts) et historique (dates + échanges).
- Tableaux trop larges (ex. 901 px) : bord estompé et bouton « n colonnes à droite ». Captures avant/après : `captures/v9-1-avant-apres/`.

## V9 (29/11/2026) — Répertoire › Structures
- Nouvel écran `js/structures.js` repris de `js/views/structures.js` de main (lecture seule) : liste (Structure, Ville, Département · région, Jauge, Contacts, Suivi ; colonnes communes `MX_GRID`), recherche sur nom, festivals, adresse, ville, département, région, pays, types **et contacts (nom, mails, téléphones)** avec mention « Contact : … », types en OU, « Autour de » (20–300 km, structures localisées), structures inactives masquées par défaut.
- Fiche : Prospection / Relance (simulées), Modifier la fiche, Créer (date → fiche Booking préremplie, suivi → Suivi, tâche simulée), Marquer inactive / Réactiver ; onglets Accueil (fiche, festivals, contacts, fonction propre à la structure, rattacher un contact existant, tâches), Suivi, Dates, Tâches, Festivals / salles, Coordonnées administratives (20 champs de main).
- Données communes `js/repertoire.js` (22 structures, 15 contacts, liens, 10 festivals/salles fictifs) utilisées aussi par Booking et Suivi. Contacts et Projets : hors périmètre.

## V8.2.3 (28/11/2026) — en-tête et « Suivis clos »
- En-tête de page (Mac) : « Exporter » et le bouton de création ne rétrécissent plus et passent sous le titre si la place manque ; les blocs de la page ne s'élargissent plus avec un tableau large.
- Suivi : « n suivis clos masqués » n'est affiché que lorsque les suivis clos sont effectivement masqués.

## V8.2.2 (28/11/2026) — page vide entre 761 et 1023 px (Safari en demi-fenêtre)
- Cause : la règle `.side{position:relative}` (ajoutée en V4/V5 pour le verre) l'emportait sur `position:fixed` du mode tiroir ; la barre latérale reprenait sa place dans la grille à une colonne et repoussait l'espace de travail sous l'écran (hauteur nulle). Touchait tous les navigateurs de 761 à 1023 px, Chrome compris.
- Correction : `position:relative` limité à ≥ 1024 px. Diagnostic provisoire de la V8.2.1 retiré.

## V8.2 (28/11/2026) — corrections ciblées
- Booking, regroupements à deux niveaux : en-tête principal dominant (38 px, 15 px gras, filet marqué), sous-groupes en retrait, plus petits, filet partiel ; regroupement à un niveau et défaut « Mois » inchangés.
- Suivi : « Suivis clos » (Confirmé + Clos) désactivé et expliqué quand des statuts sont cochés (sans effet), sans pastille ni puce ; repris à la réinitialisation des statuts.
- Téléphone : indicateurs sur deux rangées, libellés sur une ligne, chiffres en dessous (Booking : trois compteurs puis cachets ; Suivi : actifs et statuts puis relances en retard).
- Barre du bas de Suivi : recouvrement de la dernière carte non reproduit (barre hors de la zone de défilement) ; aucune modification.

## V8.1 (28/11/2026) — corrections Booking et Suivi
- Composant commun `js/grid.js` : colonnes (largeur, ordre, visibilité, épinglage, tri par en-tête) utilisées par Booking et Suivi.
- Booking : groupes sans fond coloré (typographie, retrait, filets fins), alternance plus discrète et désactivable ; « Regrouper par » toujours visible (Mac et iPhone), regroupement ponctuel distinct du regroupement par défaut (Préférences › Tableaux).
- Suivi, liste : tri (dernière modification, dernier échange, création, structure, artiste, statut) dans les deux sens, par en-tête sur Mac et sélecteur sur iPhone, tri par défaut personnalisable ; statuts en sélection multiple ; colonnes personnalisables ; textes complets (infobulle, préférence) ; marqueurs de statut au lieu des jauges.
- Suivi, fiche : artistes en liste déroulante à sélection multiple ; espace « Pièces jointes et mails » (glisser-déposer, .eml au journal avec anti-doublon, texte seul → retrouver le mail, retrouver un mail) ; date rattachée distincte d'une date de même structure et artiste.
- iPhone : champs à 16 px (cause du zoom automatique), commandes compactes à zone tactile conservée, indicateurs sur une ligne.
- Tableau de bord calculé sur les données de Booking et Suivi. Correction : la barre latérale ne s'inverse plus d'un écran à l'autre.

## V8 (28/11/2026) — écran Suivi (`js/suivi.js`)
Repris de main en lecture seule (`js/views/suivi.js`, `forms.js`, `actions.js`, `prospection.js`), données fictives, aucune connexion.
- Liste : colonnes de main (structure, artiste(s), statut, dernier échange, journal, fichiers, résumé), tri par dernier échange ; recherche, statut, artistes, menu « Affichage » (inactifs, suivis clos) ; indicateurs des suivis actifs ; Exporter et Nouveau suivi dans l'en-tête.
- Espace de prospection : structure, contacts et lieu du concert ; statut (clos ou confirmé : 5 s avec « Annuler », relances automatiques retirées) ; état du mail de prospection et des relances ; résumé (IA simulée, modification, copie pour ChatGPT) ; tâches ; journal avec brouillon, pièces jointes, « Marquer envoyé », « Lire en entier » ; autres notes ; suppression.
- Dates de ce suivi (modifier, centrer, détacher, rattacher), date en négociation (libre / pas libre), rayon 0–300 km, carte, 5 jours avant / après, rayon jusqu'à un an après, planning (45 jours ou 12 mois). « Poser une date » ouvre la fiche de Booking préremplie.
- iPhone : liste compacte, filtres en plein écran, espace en deux volets (Échanges / Dates et carte).

## V7.1 (28/11/2026) — corrections de Booking
- Indicateurs : libellé au-dessus, valeur plus grande, séparateurs fins.
- Barre : recherche, année, Artistes (pastille du nombre choisi), menu « Affichage » (inactifs, annulées / sans suite, archivées) ; Exporter et Nouvelle date passent dans l'en-tête ; « Tous les artistes » n'apparaît plus.
- « Regrouper par » : Mois, Artiste, Artiste puis mois, Mois puis artiste ; dates chronologiques ; groupes et sous-groupes repliables, « Tout replier / déplier » ; nombre de dates par groupe ; choix mémorisé (préférence `bkGroup`) ; sans effet sur les filtres, colonnes et indicateurs.
- Groupes : fond légèrement teinté et filet d'accent (niveau 1), retrait (niveau 2), 26 px ; alternance recalculée par groupe.
- Panneau : sections en blocs distincts, champs et sélecteurs de même hauteur avec flèche commune, champs date stabilisés pour Safari ; largeur réglable sur Mac (poignée à gauche, souris ou flèches, double-clic = par défaut), conservée ; navigation réduite automatiquement à l'ouverture (désactivable dans Préférences › Navigation).
- Carte et trajets : la carte occupe toute la largeur à droite de la liste, France mise à l'échelle.
- Navigation : accordéon par défaut ; « Garder plusieurs modules ouverts » dans les préférences ; la liste défile au-dessus du pied de la barre latérale.

## V7 (28/11/2026) — écran Booking, corrections résiduelles

- **Booking** (`js/booking.js`, données fictives) reprend les fonctionnalités de Booking sur `main` (lecture seule de `js/views/booking.js`, `js/forms.js`, `js/exports.js`, `js/actions.js`) :
  - Mac : tableau de référence (en-tête fixe, séparateurs fins, alternance désactivable, colonnes redimensionnables, réorganisables, masquables, épinglables) ; groupes mensuels ; indisponibilités Google intercalées ; statut modifiable sur la ligne ; trajet A/B ;
  - indicateurs, recherche, année, artistes, inactifs, annulées / sans suite, archivées ; filtres actifs en puces ;
  - fiche de la date dans le panneau latéral (plein écran sur iPhone), protection des modifications, validations de main, suppression / archivage et restauration en fenêtre centrale ;
  - carte et trajets (fond schématique, distances estimées), enchaînements, export ;
  - iPhone : liste compacte, actions rapides, filtres en plein écran.
- Tableau de bord : ordre et colonne des blocs de nouveau personnalisables, marqueurs « Par défaut » / « Personnalisé », restauration de la disposition.
- Préférences : codes hexadécimaux retirés, chaque ensemble indique s'il est personnalisé et se rétablit seul.
- Bandeau Booking : couches de profondeur floutées, lumière diffuse, reflet en volume.

## V6.1 (27/11/2026) — finitions ciblées

- Bandeau Booking : vraie vague organique en trois couches colorées (teintes de la palette), volume et reflet de crête ; contraste ≥ 5:1 sous les lettres.
- Colonne centrale toujours Tâches > Relances prioritaires > Suivis actifs : correction de la reprise des préférences (une ancienne préférence locale inversait l'ordre) ; ordre fixé par la grille, blocs seulement masquables.
- Messagerie : trois tuiles identiques (Non lus, À répondre, À rattacher). Suivis actifs : barres élargies.
- Barre latérale Mac en clair : verre plus naturel, halo turquoise atténué.
- Menu Modules : tableau de bord visible et assombri au-dessus ; fond opaque limité à la surface du menu.
- Barre du bas iPhone : « Modules » n'est plus jamais sélectionné ; un point signale une page hors barre.
- iPhone : bouton « Afficher 4 dates de plus » et sélecteur graphique/tableau allégés, zones tactiles de 44 px conservées.

## V6 (27/11/2026) — Bento, Liquid Flow, Liquid Glass

- Mac : bandeau Booking pleine largeur puis 3 colonnes indépendantes (31 / 27 / 42 %) : Prochaines dates + Billetterie ; Tâches + Relances prioritaires + Suivis actifs ; Finances + Messagerie. Bloc Modules retiré du tableau de bord.
- Bandeau Booking « Liquid Flow » : dégradé plus profond, ruban translucide à liseré lumineux, seconde courbe discrète ; contraste ≥ 5,3:1 mesuré sous les lettres.
- Liquid Glass sur la barre latérale, la barre flottante et le menu Modules (posé sur un voile opaque) ; lentille sur l'élément actif ; menus et recherche opaques car posés sur des données.
- Menu Modules : supports neutres, accent réservé au module actif, un seul contour fin.
- Marqueur pictographique teinté par section ; titres de section en Geist.
- iPhone : 4 prochaines dates puis « Afficher N dates de plus ». Histogramme corrigé (barres identiques, base commune, libellés alignés). Messagerie : « à répondre » affiché avec une valeur fictive, sans règle.

## V5 (27/11/2026) — tableau de bord « Backstage »

- Fonds clairs au choix (Préférences › Apparence › Fond clair) : Blanc Apple `#F5F5F7`, Blanc glacier `#EFF3F5` (défaut), Argent minéral `#E8EBED` ; graphite `#1E1F22` en sombre. Indépendants de la palette et du mode.
- Une composition par section : Booking (bloc signature en dégradé, courbe translucide, 4 indicateurs sur une ligne), Prochaines dates (timeline par mois, statut complet), Tâches (4 compteurs en grille 2 × 2, liste prioritaire, case « Marquer comme faite »), Finances (chiffre d'affaires HT, courbe réalisé / prévisionnel, périodes 1M à Tout, 3 indicateurs TTC dont l'échu non soldé), Billetterie (jauges fines avec repère du break), Suivis actifs (histogramme par statut actif), Relances prioritaires, Messagerie (non lus, à rattacher, avatars), Modules (carrés dégradés, aussi dans la feuille Modules sur iPhone).
- Verre retravaillé (translucidité, reflet, liseré lumineux, ombre diffuse), réservé à la navigation, désactivable.
- Densité : titres, marges, en-têtes et commandes réduits ; réglages de densité et de confort conservés.
- Préférences des versions précédentes reprises (blocs convertis, palette conservée).

## V4 (27/11/2026) — rupture artistique

- Surfaces de référence : ivoire `#F5F2ED` (clair) et graphite `#1E1F22` (sombre).
- Deux identités chromatiques, centralisées dans `css/tokens.css` (une seule interface) : **Electric Lagoon** (défaut, `#247E91` → `#72C9B4`) et **Opal** (`#78B9AD` → `#A6B5E8` → `#D8A4C5`), chacune en clair et en sombre. Choix dans Préférences › Apparence › Identité chromatique, appliqué immédiatement, mémorisé localement, indépendant du mode.
- Marqueurs identitaires : MATRICE `///` en dégradé, courbe en dégradé dans l'en-tête du tableau de bord (jamais derrière des données), tuile d'indicateur mise en avant en dégradé (au choix : toucher une tuile), filet dégradé de l'élément actif, interrupteurs et jauges en dégradé.
- Graphique : courbes lissées par interpolation monotone (passent exactement par chaque valeur, sans bosse ni creux inventés), aire en dégradé, réalisé en trait plein, prévisionnel en pointillés, point choisi lumineux, vue tableau conservée.
- Statuts : couleurs fonctionnelles inchangées ; sur téléphone, libellé court (étape) visible, libellé complet lu par les lecteurs d'écran.

## V3 (26/11/2026) — direction artistique

- Trame de points supprimée ; fond clair neutralisé (`#F3F3F1`, sans dominante verte) ; palette sombre inchangée ; teintes tertiaires V2 conservées.
- Verre sans motif de fond : translucidité, reflet supérieur (sur l'élément vitré seulement), liserés de 0,5 px, ombre de séparation en deux plans. Désactivable.
- Sauge renforcée sur les éléments actifs : lentille sauge fine dans la navigation et la barre du bas, ligne sélectionnée avec filet sauge.
- Mac : cartes à la hauteur de leur contenu (plus de vides dans Tâches et Billetterie) ; panneau : statut et lieu dans l'en-tête, faits clés, listes à filets, note distincte.
- iPhone : barre du bas affinée (50 px), libellés courts des indicateurs sans coupure de mot (libellé complet lu par les lecteurs d'écran), en-têtes de cartes et lignes plus compacts, feuille « Modules » en deux colonnes par module sans répéter la barre du bas, contrôles segmentés affinés (zone tactile de 44 px conservée), interrupteur Animations verrouillé et décoché quand le système impose la réduction.

## V2 (26/11/2026) — après consultation sur Mac et iPhone

- **Couches** : socle minéral avec trame de points de précision (sans dégradé) · surfaces métier opaques · navigation en verre · panneaux et menus.
- **Verre** : barre latérale flottante, barre du bas, menus, recherche et feuille « Modules » en verre (flou + saturation, liseré lumineux, ombre diffuse). La trame du socle rend le flou perceptible **sans qu'aucune donnée ne passe derrière**. Désactivable (Préférences › Effets).
- **Mac** : barre latérale détachée ; mode réduit = rail de 60 px avec sous-onglets en menu flottant et contenu élargi ; panneau de consultation **ancré et non bloquant** (l'espace de travail se resserre, Échap ferme) ; préférences en colonnes fluides ; indicateurs en IBM Plex Mono 30 px avec libellés techniques ; graphique : prévisionnel en aplat léger, réalisé en graphite, repère « aujourd'hui ».
- **iPhone** : navigation unique (barre du bas en verre + feuille « Modules », plus de menu hamburger) ; 4 indicateurs sur une ligne (2 × 2 si texte ≥ 112 % ou écran trop étroit), montants abrégés avec bouton « Afficher les montants exacts » ; actions d'en-tête réduites à leur icône ; les listes passent à la ligne au lieu de couper (aucune information masquée) ; panneau en feuille haute.
- **Accessibilité** : textes des statuts et priorités en couleur neutre (couleur sur l'icône seulement) ; teinte tertiaire assombrie ; lien « Aller au contenu » ; contrastes vérifiés automatiquement (axe-core).

## Contenu

| Élément testé | Où |
|---|---|
| Palette Minéral & Sauge, mode sombre Graphite doux | partout ; Préférences › Apparence |
| Polices réelles, hébergées localement : Space Grotesk, Geist, IBM Plex Mono | `assets/fonts` |
| Navigation modulaire (architecture validée, 8 modules) | barre latérale, tiroir sur tablette, barre du bas et feuille « Modules » sur téléphone |
| Raccourcis personnalisables | étoile « Raccourci » sur chaque écran ; Préférences › Raccourcis |
| Modules dépliables, réorganisables, masquables | barre latérale ; Préférences › Modules |
| Profils métier (configuration de départ, pas des droits) | Préférences › Profil métier |
| Modes clair, sombre, système, horaires | Préférences › Apparence |
| Densité compacte, standard, confort (par type d'appareil) | Préférences › Densité |
| Taille du texte, graisse, interligne, espacement, contraste, alternance | Préférences › Confort de lecture |
| Effets de verre et animations désactivables | Préférences › Effets |
| Tableau de bord personnalisable : 4 indicateurs, 6 blocs | Tableau de bord › Personnaliser |
| Graphiques : barres réel / prévisionnel, remplissage billetterie, vue tableau | Tableau de bord |
| Panneau latéral de consultation | clic sur une date |
| Recherche globale Cmd/Ctrl + K (inactive dans les éditeurs de texte, A11) | partout |
| Représentation des 11 statuts sans dépendre de la couleur (A4) | Booking ; Préférences |
| Mails masqué hors titulaire (A8) | Préférences › Compte de démonstration |

Les autres onglets affichent « Écran non prototypé à ce stade », avec l'existant de MATRICE 1.68 et les accès transversaux conservés. Aucun module futur (subventions, tour management) n'apparaît dans la navigation.

## Fichiers

```
index.html          page unique
css/tokens.css      jetons : couleurs, typographie, rayons, densité, durées (source unique)
css/app.css         composants et mise en page
js/data.js          structure de navigation + données fictives
js/app.js           comportement (JavaScript natif, sans framework)
js/icons.js         icônes Lucide copiées localement (généré par outils/generer-icones.mjs)
assets/             polices et licences (SIL OFL 1.1 ; Lucide : ISC)
```

Consulter en local (développeur) : `python3 -m http.server` dans ce dossier, puis http://localhost:8000.

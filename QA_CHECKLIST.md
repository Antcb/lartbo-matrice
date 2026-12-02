# QA_CHECKLIST.md — Contrôles obligatoires après chaque développement

À remplir pour **chaque** développement, avant la demande de fusion vers `main`, et à joindre au compte rendu à Anthony.
Règles de référence : [`CONVENTIONS.md`](CONVENTIONS.md) (« C § ») et [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) (« DS § ») ; décisions Q0–Q38 (21/10/2026).

**Adapter les contrôles aux parties réellement modifiées** : une section entière peut être NA si le développement ne la touche pas — mais les contrôles de **régressions transversales** (section Z) et les tests (section T) ne sont jamais tous NA.

## Statuts possibles (un seul par contrôle)
| Code | Signification |
|---|---|
| **V** — Validé | contrôle **réellement effectué**, résultat conforme (dire comment : test automatique, capture, requête SQL, lecture du code) |
| **É** — Échec | contrôle effectué, non conforme → corriger avant mise en ligne, ou le signaler explicitement à Anthony |
| **NA** — Non applicable | le développement ne touche pas ce point (raison en quelques mots si ce n'est pas évident) |
| **NV** — Non vérifié | contrôle applicable mais **pas effectué** (outil indisponible, script Google non redéployé, rendu non ouvert…) |

**Un contrôle non effectué est NV, jamais V.** Un rendu visuel n'est V que s'il a été réellement affiché (navigateur ou capture) ; une capture avec données simulées le précise. Toute ligne **É** ou **NV** est recopiée dans le compte rendu final.

## Modèle de compte rendu
```
Version : vX.Y.Z — Sujet : …
Parties modifiées : …   Décisions concernées : Qn, Qm
Contrôles : V n · É n · NA n · NV n
É / NV : <ID> — <raison>
À faire par Anthony : (ex. redéployer Code.gs)
```

---

## A. Analyse préalable
| ID | Contrôle |
|---|---|
| A1 | Sections concernées des trois documents relues. |
| A2 | Toutes les occurrences de la logique modifiée recherchées (vues, fenêtres, tableaux, pages publiques, SQL, fonctions edge, Apps Script) et traitées de la même façon. |
| A3 | Si la modification touche plus d'un module : impacts analysés par la relecture indépendante (section Q), sinon NA. |
| A4 | Les décisions Q0–Q38 concernées sont respectées ; aucune règle métier nouvelle n'a été inventée ; toute ambiguïté a été posée à Anthony avant de coder. |
| A5 | Correction faite au titre de Q0 (bug évident) : les 5 conditions de `CLAUDE.md` §8 sont remplies (règles métier, données historiques, pas de suppression/migration destructive, impacts vérifiés, tests). |

## D. Design system (DS)
| ID | Contrôle |
|---|---|
| D1 | Aucun nouveau `style="…"` dans le JS hors exceptions DS §10 (`git diff \| grep 'style="'`). |
| D2 | Aucune nouvelle couleur, taille de police, rayon, ombre ou hauteur hors jetons / échelle (DS §1, §3, §6, §7). |
| D3 | Composants officiels réutilisés (DS §9, §9.1) ; aucun nouveau bouton, menu, champ, pastille ou fenêtre qui duplique l'existant. |
| D4 | Titres : grands bleus pour les sections principales, petits gris pour les sous-sections (DS §3.2, Q32) ; textes secondaires avec la classe de leur rôle (DS §3.3). |
| D5 | Une seule action principale (`.btn.primary`) par zone ; ordre des classes `btn sm variante`. |
| D6 | Règles CSS modifiées dans leur section d'origine, pas ajoutées en fin de fichier pour en écraser une autre. |
| D7 | Couleurs selon leur sens (Q31) : vert/jaune/rouge/bleu par signification ; **échéance du jour en violet**, distincte d'un retard (rouge) et d'une erreur de saisie. |
| D8 | Sélection (Q33) : filtre actif en bleu plein, élément choisi dans une liste en bleu pâle. |
| D9 | Mise en page à deux colonnes : 50/50 ou 66/33 ; toute autre proportion justifiée en commentaire (Q34). |

## L. Alignements et espacements
| ID | Contrôle |
|---|---|
| L1 | Montants et nombres alignés à droite (`td.num`, `.num`). |
| L2 | Champs de tableau alignés sur le texte des cellules voisines et sur le titre de colonne (DS §5). |
| L3 | Espacements avec les utilitaires (`.mt`, `.mb`…) ou les valeurs autorisées (DS §2) ; bloc principal 18, sous-bloc 12. |
| L4 | En-tête de page : actions à droite du titre sur ordinateur, quelle que soit la longueur du titre. |

## F. Formulaires et saisies (C §3)
| ID | Contrôle |
|---|---|
| F1 | Fenêtres via `openModal` ; dates via `dateInput` ; nombres via `input[type=number]` (numfield). |
| F2 | Champ obligatoire : `*`, message qui nomme le champ, pas de refus silencieux ; même règle partout où le champ est saisi. |
| F3 | Valeurs par défaut lues dans Réglages ou `constants.js` ; une valeur modifiée par l'utilisateur n'est jamais rétablie automatiquement (Q3, Q5). |
| F4 | Enregistrement : la valeur reste après rechargement ; refus de Supabase → ancienne valeur + message. |
| F5 | Brouillon : fermer sans enregistrer puis rouvrir restaure la saisie, sans écraser le pré-remplissage d'une autre fiche. |
| F6 | **Mails** (Q23) : `abc`, `abc@`, `abc@domaine` sont refusés avec un message en français, dans la fenêtre, le tableau **et** les pages publiques ; une adresse n'est jamais déplacée dans les notes ou un autre champ (vérifier aussi le trigger `contacts_clean`). |
| F7 | **Téléphones** (Q24) : `+33 6 12 34 56 78`, `0612345678`, `+41 79 123 45 67`, `(212) 555-0100` acceptés ; seuls espaces superflus et caractères invisibles retirés ; chiffres et préfixe identiques avant/après enregistrement. |
| F8 | Pages publiques (fiche, artiste, rh) testées aussi si le champ ou le formulaire y existe. |

## H. Dates et heures (C §1)
| ID | Contrôle |
|---|---|
| H1 | Affichage `JJ/MM/AAAA` via `fmtDate` / `fmtShort` ; aucun format ISO visible, aucun `split('-').reverse()` ajouté. |
| H2 | « Aujourd'hui » via `today()` (client) ou Europe/Paris (serveur) ; aucun `toISOString().slice(0,10)` ajouté. |
| H3 | Horodatage affiché via `fmtDate(horodatage complet)`, jamais `.slice(0,10)`. |
| H4 | **Cas minuit** : action simulée entre 00 h et 02 h heure de Paris (horloge simulée : `page.clock` ou date injectée) — date du jour, échéance, date d'envoi, date de facture, date de réalisation d'une tâche = jour de Paris. |
| H5 | **Week-end** : échéance J+n un samedi/dimanche → lundi (client et SQL) ; boucle technique un samedi/dimanche → **vendredi précédent** (Q12). |
| H6 | Dates limites : 29 février (+1 an), 31 → mois de 30 jours (boucle J-4 mois), changement d'année, date de fin avant début refusée. |
| H7 | Saisie clavier (`10/03`, `10/03/27`, `100327`) et calendrier ; sur écran tactile, calendrier accessible. |
| H8 | **Date longue** (Q21) : `lundi 1er mars 2027` (minuscules, « 1er ») identique dans l'app, les mails, le contrat et le SQL ; majuscule seulement en début de phrase ; jour de la semaine vérifié contre la date réelle (ex. 01/03/2027 = lundi). |

## M. Montants et calculs financiers (C §2, §6)
| ID | Contrôle |
|---|---|
| M1 | **Centimes** (Q22) : contextes comptables (factures, paiements, budgets, comptes, exports, mails de facturation) en `eur2` (`1 200,00 €`) ; contextes indicatifs en `eur` (`1 200 €`, mais `1 200,50 €`). Valeur stockée exacte, jamais arrondie par l'affichage. |
| M2 | **Virgule** : saisir `12,5`, `1 200,50`, `0,5` → enregistré `12.5`, `1200.5`, `0.5` ; saisie illisible refusée avec message. |
| M3 | Arrondi au centime ; totaux = somme des montants affichés (pas d'écart de 0,01 €). |
| M4 | Montants calculés uniquement par les fonctions officielles (C §2.5) ; HT partout sauf billetterie TTC ; pourcentages affichés `15 %`. |
| M5 | **Commission** (Q1, Q2) : cas testés — ligne facture saisie ; % sur la date ; % sur l'artiste (y compris date Booking d'un artiste en Production → % de l'artiste) ; aucun % → réglage du mode. Une commission **facturée** (envoyée, numérotée ou payée) n'est jamais recalculée (changer cachet, %, mode, réglage). |
| M6 | **Acompte** (Q3) : réglage à 0 % → aucune ligne d'acompte créée / acompte 0 ; réglage vide → 50 % ; un % modifié à la main n'est jamais rétabli. |
| M7 | **Solde** (Q4) : avant envoi, recalculé quand un acompte change ; **après envoi** (`sent_at`, n° ou Pennylane) : montant figé, ajout ou modification d'acompte qui changerait le solde **bloqué avec message**, aucune modification silencieuse par l'écran, un trigger ou la synchronisation ; aucune procédure de régularisation développée sans validation. |
| M8 | **Cachet** (Q5) : changer le cachet depuis le tableau Production, la fiche de la date **et** « Valider les conditions » → lignes en % recalculées ; ligne saisie à la main non envoyée → **question** « conserver / recalculer » ; lignes envoyées/payées inchangées. |
| M9 | **Compte d'encaissement** (Q6) : ligne sans compte affichée « Non renseigné » ; exclue des soldes par compte (compte dédié, avance L'ArtBo) ; clairement identifiable dans les encaissements de la date et dans les totaux par artiste (« dont X € — compte non renseigné ») ; marquer une facture réglée sans compte (à la main et par la synchronisation Pennylane) → demande visible du compte. |
| M10 | Résumé de budget « Prévu / à jour / écart » cohérent avec ses lignes (reste = cachet − commission − dépenses). |
| M11 | **Avoirs Pennylane** (C §6.23, v1.69) : avoir visible sous sa facture d'origine ; facture soldée par avoir hors impayés et sans « Paiement à vérifier » / « Facture à envoyer » (application **et** `reminder_candidates`) ; avoir partiel = seule la part couverte déduite ; paiement déjà noté conservé ; aucun encaissement ni remboursement créé par un avoir ou par `paid = true` sans virement rapproché ; avoir « À rattacher » ou disparu jamais compté ; synchronisation rejouée → aucun doublon. |
| M12 | **Encaissements et remboursements** (C §6.24, v1.70) : encaissement partiel enregistré, facture toujours due, compté dans les indicateurs, comptes, budgets et la commission à virer (application **et** `reminder_candidates`) ; ligne couverte → « Payée » à la date du dernier encaissement ; au-delà du reste dû → confirmation, aucun remboursement créé ; remboursement à faire puis fait ; annulation avec motif, ligne gardée barrée ; annulation d'un encaissement qui avait soldé la facture → facture rouverte si un reste dû apparaît (sinon soldée), paiement historique jamais rouvert ; facture avec encaissements enregistrés : date « Payée » non saisissable à la main (application et base), posée seulement quand ils couvrent le reste dû ; couverte sans date (écriture en échec) → « Noter payée » la pose sans ressaisie ; remboursements automatiques inactifs sans le réglage `pennylane_remboursements_auto` ; paiement historique inchangé ; synchronisation : saisie manuelle rapprochée sans doublon, ambiguïté → « à vérifier » ; cinq montants distincts au pied des factures. Facture avec encaissements enregistrés : date « Payée » non saisissable à la main (application et base), posée seulement quand ils couvrent le reste dû ; remboursements automatiques inactifs sans le réglage `pennylane_remboursements_auto`. |
| M13 | **Rattachements manuels** (C §6.25, v1.71) : avoir « À rattacher » rattaché (motif facultatif), corrigé et détaché (motif obligatoire), classé « Hors MATRICE » (motif obligatoire, consultable, corrigeable) ; journal (auteur, date, avant / après) ; réémission option B : la ligne suit la nouvelle facture, l'ancienne et ses avoirs visibles, aucun encaissement créé, aucun nouveau reste ; resynchronisation sans effet sur ces choix ; virement groupé : identifiant Pennylane obligatoire, reste non attribué affiché, cumul jamais au-delà du virement et montant jamais sous le total attribué (base) ; réémission : chaque PDF avec sa facture, aucune copie ; rattachement manuel contredit par Pennylane : « À vérifier » persistant, confirmé avec motif ; remboursements automatiques toujours inactifs. |
| M14 | **Annuler une date engagée** (C §6.26, v1.72) : statut « Annulée » / « Sans Suite » d'une date engagée → « Annuler la date » sur tous les chemins (fermer = rien) ; date non engagée inchangée ; montant dû (cession), motif et date obligatoires ; aperçu ; factures émises et paiements intacts ; solde recalculé ou « Ne doit plus être émise » (visible, hors relances, ne s'émet pas) ; commission « À revoir » ; « Annulées à régulariser » hors du compteur des confirmées, chiffres au montant dû ; origine de l'annulation obligatoire, saisie à part des conditions (montant dû, commission « à revoir » / « non due ») ; « Qui doit payer qui » (facture à émettre, paiement attendu, avoir, remboursement TTC et bénéficiaire, commission non due à régulariser) ; ligne recalculée (solde ou non) : « Facture à faire » dès l'annulation puis « Facture à envoyer » (seulement si le facturé ne dépasse pas le montant retenu) ; relance d'impayé seulement si réclamé ≤ encore dû ; aucun ajout d'acompte, de solde ni d'« Autre ligne » (application et base) ; correction motivée (avant / après) ; rétablir refusé après une facture, un avoir, un paiement ou un remboursement ; booking = commission seule ; coproduction / coréalisation sans calcul ; aucun avoir ni remboursement créé. |
| M15 | **Suivi des régularisations** (C §6.27, v1.73) : prévu / fait / reste (facturation, encaissement, avoirs, remboursements) ; avoir rattaché ≠ remboursement ; « à faire » non compté ; partiel visible ; TTC à vérifier si TVA mixte ; « Prêt à clôturer » seulement sans reste, avenant renseigné ou dispensé, commission non bloquante, aucun avoir « à rattacher » ; clôture revérifiée par la base ; réouverture automatique sur un mouvement qui change une condition, pas sur une synchronisation sans effet ; rappels d'avoir et de remboursement (un par dossier, montant restant) ; « Annulées régularisées » ; aucun avoir ni remboursement créé. |
| M16 | **Suite du point 02** (C §6.28 à §6.32, v1.74) : commission à revoir / non due / maintenue (montant convenu, sans proposition ; ligne non figée recalculée, figée gardée, écart bloquant, booking clos sur la commission seule) ; restitution enregistrée à la main (partielle, annulée, versement d'origine gardé) ; indemnité sur sa ligne, comprise dans le total, TVA choisie, retirée et rétablie ; « Reporter la date » (fenêtre et Production, garde de la base, plusieurs jours : durée gardée, historique, avenant joint une fois, acompte inchangé, rappel du solde décalé) ; coréalisation / coproduction : montant dû d'après l'origine, ni solde ni partage ni reversement ; avenant généré gardé sur la fiche, non compté comme signé ; aucun avoir, remboursement ni document Pennylane créé. |

## I. Interactions et actions (C §4)
| ID | Contrôle |
|---|---|
| I1 | Le même champ modifié depuis le tableau, la fenêtre et la page détail produit **le même effet**. |
| I2 | Terminer / clore / annuler : visible 5 s avec **Annuler**, qui rétablit exactement l'état précédent (relances, `done_at`). |
| I3 | **Tâche terminée** (Q17) : depuis la case, la fenêtre et la fermeture automatique d'une relance → `done_at` = date et heure réelles (Paris) ; repasser « À faire » vide `done_at` ; les anciennes tâches sans date restent vides (aucune date inventée). |
| I4 | **Suppression** (Q18, Q19) — tester tâche, suivi, date, artiste, ligne : (1) fenêtre de confirmation qui nomme l'élément **et le nombre de pièces jointes** ; (2) disparition + « Annuler » 5 s ; (3) **Annuler** → ligne **et fichiers** toujours présents (vérifier le stockage `suivi`) ; (4) sans annulation → lignes puis fichiers supprimés après 5 s, aucun fichier orphelin ; (5) **page fermée ou rechargée pendant le délai → suppression quand même effectuée par le serveur** (vérifier en base et dans le stockage 10 s plus tard) ; (6) Annuler après 5 s → refusé avec message ; (7) un autre onglet ouvert voit l'élément disparaître (temps réel) ; (8) aucun fichier Google Drive touché. |
| I5 | **Fenêtres** (Q20) : aucun `alert`/`confirm`/`prompt` (`grep -n "confirm(\|alert(\|prompt(" js`) ; « Annuler », Échap et clic extérieur ne déclenchent jamais l'action ; question à deux issues = deux boutons nommés ; mot de passe masqué. |
| I6 | Nouvelle ligne : visible, rangée à sa place logique, mise en évidence, curseur dans le premier champ utile. |
| I7 | Double clic / double envoi : pas de doublon (bouton désactivé pendant l'action). |
| I8 | Aucun fichier Google Drive supprimé ni écrasé ; remplacement seulement après choix explicite (ancien → corbeille). |

## R. Responsive (DS §11)
| ID | Contrôle |
|---|---|
| R1 | Ordinateur (1440 px) : rien ne déborde, pas de défilement horizontal de la page. |
| R2 | **Tablette paysage 1 024 et 1 100 px** (Q35) : tableaux classiques conservés, aucune information coupée, défilement horizontal dans le cadre du tableau si nécessaire, jamais de la page. |
| R3 | Tablette portrait (≤ 1 023 px) : tableaux en fiches avec libellés corrects (y compris cellules fusionnées et totaux) ; grilles en une colonne à ≤ 1 100 px. |
| R4 | Téléphone (390 px) : menus accessibles (notifications, compte, Réglages), fenêtres plein écran (y compris les nouvelles fenêtres de dialogue), champs à 16 px, pas de zoom automatique. |
| R5 | Écran tactile : pas de clavier qui s'ouvre seul, listes de choix utilisables, calendrier accessible, cibles ≥ 40 px pour les actions principales. |

## E. Erreurs (C §3.6, §7.9)
| ID | Contrôle |
|---|---|
| E1 | Chaque échec d'écriture affiche un message en français (réseau coupé ou refus simulé). |
| E2 | Aucune erreur brute (anglais, code SQL) affichée, en particulier sur les pages publiques. |
| E3 | Console du navigateur : aucune erreur JavaScript sur les écrans touchés (liste `pageerror` vide). |
| E4 | Intégration externe saturée (IA, Brevo, Pennylane) : nouvel essai automatique ou message clair, jamais d'action perdue en silence. |

## N. Navigation, filtres, listes (C §4.8, §5)
| ID | Contrôle |
|---|---|
| N1 | Changement d'écran par `go()` ou une fonction d'ouverture dédiée ; pas de page détail « fantôme » en revenant sur un onglet. |
| N2 | Bouton « ← » et retour du navigateur : même destination, même nettoyage. |
| N3 | **Liens directs** (Q25) : adresse d'une fiche artiste, structure, suivi, date → rechargement = même fiche ; lien copié ouvert dans un autre onglet = même fiche ; sans session → connexion puis fiche ; fiche inexistante ou supprimée → message en français et retour à la liste. |
| N4 | **Filtres** (Q26, Q27) : filtre Artistes identique dans tous les onglets concernés ; tous les filtres de l'onglet conservés après rechargement ; bouton « Réinitialiser les filtres » visible quand un filtre est actif et efficace (onglet + filtre Artistes) ; les recherches tapées ne survivent pas au rechargement. |
| N5 | **Dates d'une fiche artiste / structure** (Q28) : futures d'abord (proche → lointaine), puis « Dates passées » repliées (récente → ancienne) ; une date du jour est rangée avec les futures. |
| N6 | **Recherche de structure** (Q29) : taper le nom d'un contact dans chaque sélecteur de structure (tâche, date, suivi, contact, liste) propose sa structure ; les noms qui commencent par la saisie restent en tête ; nom identique sans article d'abord (« Naute » → « La Naute », point 15) avant les noms trouvés au milieu d'un mot et les autres champs, y compris au-delà de 300 structures. |
| N7 | Liste de plus de 300 lignes : 300 affichées + message. |
| N8 | **Export des suivis** (C §6.33) : filtres actifs et recherche saisie repris ; .xlsx téléchargé sans aperçu ; une ligne par personne destinataire ou en copie (une fois par suivi) ; sinon une ligne de repli : étoilé → programmation → direction (hors technique et assistanat) → première adresse ; aucune adresse → champs vides ; colonnes dans l'ordre. |
| N9 | **Export des dates** (C §6.34) : code postal (texte, zéro initial) et ville du lieu de représentation, jamais de l'organisateur domicilié ailleurs ; « Cachet HT » et « Montant HT après commission » indépendants ; commission 0 → net = cachet ; donnée manquante → vide. |
| N10 | **Lieu du concert d'un suivi** (C §7.2, point 12) : par défaut seulement les salles / festivals de la structure ; « Rechercher un autre lieu ou une ville » (ville seule possible) ; ouvrir ou chercher ne modifie rien ; « Adresse du lieu à préciser » ; « Lieu à confirmer » cliquable (suivi, dates liées) avec ses deux actions ; date posée reprend le lieu ; date avec son lieu inchangée ; saisie sans lieu correspondant → « Rechercher un autre lieu ou une ville » dans la liste ; recherche élargie refermée à la réouverture du suivi et quand on quitte son champ sans choisir (point 15, option A). |
| N11 | **Liens à vérifier** (C §6.35, point 09) : chaque lien d'un aperçu de mail (texte, adresse en clair, bouton, image, mailto:, tel:) et d'un .eml lu s'ouvre (web : nouvel onglet) ; pièces jointes ouvrables ; aucun envoi ; brouillon intact au retour (et après rechargement, pièces jointes comprises). |
| N12 | **Fenêtres de rédaction longues** (C §6.35, v1.78.4) : mail de confirmation long depuis une date, écran bas (ex. 1280×600) puis iPhone clavier ouvert : tout le texte se lit et se modifie, pièces jointes et « Envoyer » atteignables ; idem prospection et messagerie ; brouillon et pièces jointes intacts. |
| N13 | **Import Excel** (C §6.36, v1.81) : modèle à une feuille, une ligne par structure avec blocs Contact N et Salle ou festival N, aucun identifiant (exemples ignorés) ; **transfert** : export d’un espace réimporté tel quel dans un autre (données, rattachements et fonctions identiques, contact sur deux structures, adresse partagée), rejeu sans doublon ; prévisualisation sans écriture ; import mixte avec lieux ; contact sur deux structures (deux fonctions, une fiche) ; réimport = tout « doublon » ; conflit (compléter) puis mise à jour avec avant / après ; cellule vide n'efface rien ; rejets et « À vérifier » motivés et téléchargeables ; type nouveau accepté seulement coché ; bouton absent et lot refusé hors de la liste ; récapitulatif daté (MATRICE / Brevo distincts) ; désabonnement Brevo conservé. |
| N14 | **Export prospection** (C §6.36, v1.81) : sélection ou liste filtrée entière ; postes cochés (un contact une fois par structure) ; replis (1re adresse des contacts, e-mail puis téléphone génériques) ; structure sans e-mail gardée ; adresse partagée entre deux structures ; désabonnés gardés ; colonnes dans l'ordre ; code postal et téléphone en texte (.xlsx) et exacts (CSV) ; lien direct qui ouvre la fiche ; cases de sélection cochables sur téléphone. ; **contact exclu de la prospection** (exclusion manuelle) jamais exporté, ni en repli, ni son adresse ; désabonné Brevo exporté ; CSV : cellule commençant par = + - @ précédée d’une apostrophe, mention « .xlsx recommandé » (01000 et +33 intacts en .xlsx) |
| N15 | **Notifications personnalisables** (C §4.7, v1.82) : avec deux comptes, catégorie coupée sur un seul → notification nouvelle retirée de sa cloche et de son récapitulatif, reçue par l'autre ; anciennes gardées ; les trois catégories de contrat indépendantes ; rappels, tâches, relances, brouillons, étapes en rouge et mails inchangés ; alertes indispensables toujours reçues, sans case ; réglage retrouvé après rechargement, déconnexion et sur un autre appareil ; rien dans le navigateur ; **réactivation** : avant / pendant / après la coupure → seule « pendant » reste masquée, « avant » garde son état lu / non lu ; « Relances à vérifier » coupée par les deux comptes → cloche et mail silencieux, relance toujours rétablissable dans Suivi. |

## G. Règles métier et cohérence des données (C §6)
| ID | Contrôle |
|---|---|
| G1 | **Booking / Production** : une date en booking **et** une en production testées (mails, facturation, budget, rappels, compte dédié). |
| G2 | **Changement de mode d'un artiste** (Q10) : seules ses dates futures sans facture envoyée ni comptabilisée (aucune ligne avec envoi, numéro, Pennylane ou paiement) et non manuelles changent ; dates passées et dates facturées inchangées (requête avant/après). |
| G3 | **Co-Réalisation** (Q11) : budget de tournée (pas de budget de production), reste dans le compte dédié. Production / Co-Production : budget de production, hors compte dédié. |
| G4 | **Rappels** (Q12–Q15) : boucle technique J-4 mois (vendredi si week-end) identique app/serveur ; impayé ancien (> 120 jours) toujours en rouge **et** notifié, **une seule notification par échéance** (relancer `generate_reminders` deux fois : pas de doublon) ; commission à virer dès le premier encaissement partiel, toutes lignes, app et serveur ; délai commercial (prospection + tâches Booking) et délai administratif indépendants (modifier l'un ne change pas les échéances de l'autre) ; rappels administratifs toujours limités comme aujourd'hui. |
| G5 | **Pôles** (Q16) : renommer un pôle (environnement de test) → tâches rattachées, échéance par défaut, relances et rattachement au suivi intacts ; tant que la correction n'est pas faite : É si le développement touche les pôles. |
| G6 | Statuts : codes stockés inchangés, libellés français affichés (écran **et** exports). |
| G7 | Après une action qui déclenche un trigger (confirmation d'une date, changement de mode), l'écran affiche l'état réel de la base (relecture). |
| G8 | **Données historiques** (Q7, Q17) : aucune ligne historique modifiée sans validation (225 encaissements sans compte, 547 tâches sans date, dates passées) — requête de contrôle avant/après. |
| G9 | **Dépenses réelles / COST€** (Q8, Q9) : fonctionnalité de dépenses disponible pour tout artiste en Production ; rien ne supprime, n'arrête ni n'écrase COST€ ; un écart Matrice ↔ COST€ est signalé. |
| G10 | Requête de contrôle : pas de ligne orpheline ni de doublon créé par le développement. |

## S. Sécurité
| ID | Contrôle |
|---|---|
| S1 | Toute valeur affichée dans du HTML passe par `esc` (ou `safeHtml` pour du HTML enrichi). |
| S2 | Nouvelle table : RLS `is_team()` ; nouvelle fonction : `search_path` fixé, droits `anon` retirés sauf page publique. |
| S3 | Aucun secret ajouté dans `settings`, le code, un commentaire ou un message ; secret déplacé : retiré des paramètres lisibles par le navigateur ; si exposition confirmée : rotation faite (Q38). |
| S4 | Pages publiques et liens directs : accès uniquement par jeton ou session ; aucune donnée d'une autre date / d'un autre artiste accessible. |
| S5 | Alertes de sécurité Supabase relancées : aucune nouvelle alerte causée par le développement. |

## B. Supabase (C §7)
| ID | Contrôle |
|---|---|
| B1 | Migration dans `supabase/migrations/AAAA-MM-JJ_vX.Y_sujet.sql`, rejouable, appliquée par le mécanisme de migrations et enregistrée dans l'historique. |
| B2 | Fonction modifiée réécrite entièrement (pas de remplacement de texte) ; définition en base vérifiée après coup. |
| B3 | Nouvelle colonne `*_id` : clé étrangère + index (données existantes contrôlées avant) ; nouvelle table : `TABLES`, temps réel, sauvegarde. |
| B4 | Règle écrite des deux côtés (C §8.4) modifiée des deux côtés dans la même version. |
| B5 | Fonction edge redéployée, contenu en ligne identique au dépôt. |
| B6 | Tâche planifiée `rappels-quotidiens` : `generate_reminders` s'exécute sans erreur. |
| B7 | **Opération sensible** (Q38) : sauvegarde de la nuit vérifiée, lignes concernées exportées avant, requête de contrôle après. |
| B8 | **Aucune suppression** de table, fonction, colonne ou donnée (y compris les 4 tables et 6 fonctions techniques) sans recherche des dépendances **et** validation spécifique d'Anthony (Q38). |

## P. Google Apps Script
| ID | Contrôle |
|---|---|
| P1 | Toute modification de `apps-script/*.gs` signalée à Anthony avec la marche à suivre (Réglages › Google › « Copier le code à jour », coller, nouvelle version). |
| P2 | L'application reste utilisable avec l'ancien script (message « script pas à jour »). |
| P3 | Après redéploiement par Anthony : action testée en réel (sinon NV). |
| P4 | **Indicateur de version** (Q37) : « À jour » seulement si le script déployé renvoie la même version que le dépôt ; script ancien → « Mise à jour nécessaire » ; script injoignable ou sans numéro → « Impossible à vérifier » (tester les trois cas). Le numéro de version du script est mis à jour à chaque modification du `.gs`. |
| P5 | Drive : nomenclature du `README.md` ; aucun fichier existant supprimé ; doublons détectés avant création. |
| P6 | Opération longue (copie de dossier, rangement en lot) : reprise possible si Google coupe à 6 min, rien de copié deux fois. |

## K. Agendas Google des artistes (C §6.21, v1.62)
| ID | Contrôle |
|---|---|
| K1 | **Lecture seule** : manifeste du script `calendar.readonly` seul, aucun appel d'écriture de l'API Agenda (`tests/static/agendas-script.mjs`) ; rien n'est écrit dans un agenda pendant l'essai réel. |
| K2 | Fiche artiste : choix parmi les agendas partagés avec production@ (principal exclu, « disponibilités seulement » signalé, un agenda pour un seul artiste) ; état, dernière synchronisation, erreur ; Actualiser, Suspendre / Reprendre, Changer, Déconnecter (confirmation) ; pays par défaut France visible et modifiable. |
| K3 | Booking : indisponibilités à part (origine Google), jamais comptées ni prises pour des dates ; « Disponible » jamais bloquant ; en-tête de mois « aucune date · N indisponibilités Google ». |
| K4 | Avertissement sur **tous** les chemins (fenêtre de date, statut dans la liste, prospection, restauration d'une date archivée) : une seule fenêtre, raison par événement (« chevauchement horaire » prioritaire, sinon « événement artiste le même jour ») ; Annuler n'enregistre rien. |
| K5 | Fuseaux : jour local de l'événement affiché ; conflits sur les instants réels ; journée entière sans décalage (fin exclue chez Google). |
| K6 | Privé / confidentiel et partage « disponibilités » : ni titre ni lieu en base ; passage au partage « disponibilités » : anciens détails effacés ; limite d'usage (403 rateLimitExceeded…) jamais prise pour ce partage. |
| K7 | Perte d'accès, pause, erreur, synchronisation de plus de 30 min : « disponibilités plus à jour » (fiche, ligne, avis en tête de Booking, avertissement à l'enregistrement) — jamais « libre ». |
| K8 | Synchronisation : une ligne par occurrence (récurrences, exceptions), disparues marquées supprimées (jamais effacées), **deux passages sans changement = aucune écriture** ; agendas lus du plus ancien au plus récent, last_run_at écrit au début, durée bornée à 120 s, localisations bornées (nombre et temps restant). |
| K9 | Carte : « Show » en mot entier (jamais Showroom, Slideshow, Showcase), ville sûre seulement (sinon « localisation à préciser »), repère distinct « Date artiste — calendrier Google ». |
| K10 | Dates artiste existantes jamais modifiées : association explicite seulement ; date archivée jamais proposée, hors conflits, son événement associé redevient visible. |
| K11 | Aucune incidence financière : aucune écriture sur dates, factures, budgets, commissions ; chiffres de Booking identiques avec ou sans agenda. |
| K12 | Sécurité : `cal-sync` refuse (403) un appel sans justificatif, avec un faux secret ou d'un compte hors équipe ; secrets `cal_sync_hook` et `cal_script_secret` distincts, jamais affichés (SECURITE_SYNCHRO.md). Essai réel : ESSAI_REEL_GOOGLE.md (sinon NV). |

## T. Tests (C §9)
| ID | Contrôle |
|---|---|
| T1 | Tests automatiques du dossier `tests/` couvrant les parties modifiées : lancés, conformes, `pageerror` vide. |
| T2 | Tests des parcours critiques voisins (création → confirmation → factures → budget ; prospection → relance ; tâche → terminer ; suppression) : lancés. |
| T3 | Correction : un nouveau test qui aurait détecté le problème est ajouté au dépôt (ou NV justifié). |
| T4 | Vérification réelle en production quand c'est sans risque (lecture, synchronisation) ; sinon NV. |
| T5 | Tant que le dossier `tests/` n'existe pas : tests de session lancés et **NV** noté pour T1–T3 « tests non versionnés ». |

## Z. Régressions transversales
| ID | Contrôle |
|---|---|
| Z1 | Fonctions modifiées : tous leurs appelants listés (recherche dans le code) et vérifiés. |
| Z2 | Composant partagé modifié : vérifié dans l'app **et** les pages publiques qui l'utilisent. |
| Z3 | Au moins un cas booking, un cas production, un artiste inactif et une date passée vérifiés. |
| Z4 | Écrans qui affichent les mêmes données (liste, fiche, fenêtre, export, mail) : résultat identique. |

## V. Versionnage et CHANGELOG
| ID | Contrôle |
|---|---|
| V1 | `python3 tools/bump_version.py patch\|minor "…"` lancé (aucune modification manuelle de la version, du CHANGELOG ou des `?v=`). |
| V2 | Entrée du CHANGELOG en français, compréhensible par Anthony. |
| V3 | Nouveau module JS : présent dans la carte d'import des 4 pages HTML. |
| V4 | Commit `vX.Y.Z : …` sur une **branche dédiée**, jamais de push direct sur `main` ; fusion par demande de fusion (Pull Request) après accord d'Anthony ; après fusion, la nouvelle version s'affiche dans l'app et le contenu de `main` est identique au commit relu (`CLAUDE.md` §5). |

## Q. Relecture indépendante et demande de fusion
Procédure complète : `CLAUDE.md` §6. Greptile n'est plus utilisé (crédits d'essai épuisés le 21/10/2026).

| ID | Contrôle |
|---|---|
| GR1 | Relecture demandée à un agent **distinct**, qui n'a pas participé au développement, sur une **copie propre du commit exact** (identifiant noté dans le compte rendu). |
| GR2 | Le relecteur a exécuté lui-même les tests et ses propres essais (contournements, régressions) ; son rapport donne des preuves (fichier:ligne, commande, résultat). |
| GR3 | Toutes les remarques traitées : corrigées, ou réfutées avec justification écrite dans le compte rendu. |
| GR4 | Après correction : **nouvelle relecture sur le nouveau commit exact**, jusqu'à « bloquants : aucun ». Si la relecture n'a pas pu être faite : **NV** (« relecture non obtenue »), jamais V, et pas de demande de fusion. |
| GR5 | Contrôle GitHub Actions `tests` au vert sur le commit exact ; branche à jour avec `main`. |
| GR6 | Demande de fusion (Pull Request) ouverte après le compte rendu ; fusion seulement après l'accord explicite d'Anthony. |
| GR7 | Analyse CodeQL : aucune alerte nouvelle introduite par le lot ; alertes existantes concernées traitées ou expliquées dans le compte rendu. |
| GR8 | Après fusion : contenu de `main` identique au commit relu (`git rev-parse <commit>^{tree}` = `main^{tree}`), tests sur `main` au vert, GitHub Pages publié sans erreur. |

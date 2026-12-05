# R84–R85 — Google Drive : fonctionnement actuel et proposition de classement (cahier §84–§85)

**Rien n'a été créé, déplacé, renommé ni supprimé dans le Drive.** Cette proposition ne vaut que pour les NOUVEAUX documents et
attend la validation d'Anthony avant toute application (§85). Source : code du script Google (`apps-script/Code.gs`, lecture du
dépôt) ; l'arborescence réelle n'a pas été parcourue (aucun besoin : les emplacements sont ceux que la Matrice crée elle-même).

## 1. Ce que la Matrice utilise aujourd'hui
| Document | Emplacement actuel (créé ou complété par la Matrice) | Identifiant gardé |
|---|---|---|
| Dossier d'un artiste | copie du « Modèle dossier artiste » (LARTBOTRICE › 01_Modèles Drive) | `projects.drive_artist_folder_id` |
| Dossier d'une date | Artiste › `032_Production` › AAAA › « nom de la date » (copie du modèle de date, `TEMPLATE_FOLDER_ID`) | `shows.drive_folder_id` |
| Contrats | dossier de la date › `01_Legal` s'il existe, sinon la date | lien sur la date |
| Factures de vente | Finance › exercice (oct. → sept.) › `D - Factures de ventes` › AAAA-MM **et** dossier de la date › `02_Finance` | `show_payments.drive_file_id` |
| Pièces du budget | dossier de la date › `02_Finance` | `budget_lines.drive_file_id` |
| Bulletins de paie | Finance › exercice › `E - Sociale` › AAAA-MM | pièces du salarié |
| Notes de frais | Finance › exercice › `B - Notes de Frais` › AAAA-MM › NOM Prénom (modèle copié) | pièces du salarié |
| Dossiers salariés (RH) | dossier RH › NOM Prénom | `employees.drive_folder_id` |

## 2. Proposition (nouveaux documents seulement, sous-dossiers créés à la première pièce : jamais de dossier vide)
**Dossier de la date** (existant) : réutiliser `01_Legal` (contrats et avenants) et `02_Finance` (facturation, justificatifs) ;
ajouter seulement au besoin `03_Billetterie` (exports des relevés), `04_Technique` (fiches techniques, plans), `05_Logistique`
(transports, hébergements, feuilles de route de la date).

**Dossier de la tournée** (nouveau, seulement quand le module Tour Management l'utilise) : Artiste › `032_Production` › AAAA ›
« Tournée … » : Feuilles de route, Équipe, Transports, Hébergements, Documents techniques, Matériel, Carnets ATA. Les dates
gardent leur dossier ; la tournée ne déplace rien, elle référence les dossiers de dates.

**Espace administratif restreint** (existant : Finance et RH) : notes de frais **par exercice puis par personne**
(`B - Notes de Frais` › exercice › NOM Prénom › AAAA-MM) — proposition à arbitrer car le classement actuel est par mois puis par
personne ; justificatifs rangés avec leur note ; préparation de la paie : `E - Sociale` › AAAA-MM (inchangé).

**Règles** : un fichier de référence unique (lien depuis chaque fiche concernée, jamais de copie) ; une pièce RH ou de paie ne
va jamais dans un dossier de date ou de tournée partagé ; un ajout ne modifie jamais les partages d'un dossier.

## 3. À arbitrer
- **A10** — Notes de frais : passer de « exercice › mois › personne » à « exercice › personne › mois » pour les nouvelles notes ?
- **A11** — Créer les sous-dossiers `03_Billetterie`, `04_Technique`, `05_Logistique` dans le modèle de dossier de date (modèle à
  modifier par Anthony, l'ancien gardé) ou à la première pièce seulement (proposé) ?

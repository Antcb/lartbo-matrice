# R30 à R39 — Messagerie multicomptes : fournisseurs, connexions, réalisé et limites (03/12/2026)

## Connexions par fournisseur
| Fournisseur | Connexion retenue | État |
|---|---|---|
| Gmail anthony@ | script Google existant (inchangé) : lecture, libellés, brouillons, envoi dans le fil | en service (v1.61–v1.63) |
| Autre boîte Gmail / Google Workspace | même modèle : un script par boîte (aucun secret dans le navigateur) | à installer par boîte |
| **OVH (Pyrprod)** | **IMAP** `ssl0.ovh.net:993` (SSL) et **SMTP** `ssl0.ovh.net:465` (SSL), identifiant = adresse, mot de passe rangé dans le coffre du serveur | fonction `mail-imap` écrite (protocole sans bibliothèque), **non déployée, non essayée avec la vraie boîte** |
| Autres fournisseurs standards | IMAP / SMTP, serveurs saisis | même fonction |
| Microsoft 365 / Outlook | Microsoft a retiré l'authentification par mot de passe (IMAP / SMTP « de base ») : **OAuth obligatoire** (Microsoft Graph ou IMAP OAuth), qui exige d'inscrire une application dans Microsoft Entra | **bloqué** : création de compte / application chez un prestataire = accord d'Anthony (A26) |

Points à vérifier au déploiement : les fonctions Supabase doivent pouvoir ouvrir des connexions sortantes vers les ports 993 et 465
(port 25 et souvent 587 bloqués par l'hébergeur ; 465 en SSL direct est utilisé ici) — **non vérifié**.

## Réalisé (v1.92.0)
- Comptes : personnels ou partagés (titulaire + adresses de l'équipe), identités d'expédition multiples avec signatures ; Réglages › Messagerie.
- Confidentialité : conversation d'un compte personnel non rattachée visible de son seul titulaire ; rattachée : visible selon les droits sur la fiche (profils v2_10). La boîte anthony@ et sa règle de titulaire ne changent pas.
- **Répondre avec une autre adresse (§32)** : sélecteur « De » dans la réponse ; proposée par défaut : l'adresse qui a reçu le message ; envoi par le compte choisi avec `In-Reply-To` / `References` (fil conservé d'un fournisseur à l'autre), copie dans « Envoyés » du compte IMAP (apparition immédiate) ; conversation unifiée par la chaîne des Message-ID.
- Organisation et affichage (§33–§34) : trois colonnes (comptes et filtres, conversations, lecture), colonnes redimensionnables et masquables, une colonne à la fois sur téléphone ; boîte unifiée et consultation par compte ; filtres non lus, étoilés, à rattacher ; libellés Gmail conservés ; rôles des dossiers IMAP (attributs spéciaux RFC 6154).
- Ordre (§35) : plus récents en haut par défaut, inversible, gardé dans les préférences personnelles (user_preferences.messagerie) ; historique cité repliable (règle prête).
- Rédaction (§36) : **non bloquante** pour TOUS les mails de MATRICE (même fenêtre : prospection, relances, confirmations, contrats, factures, boucles) : le reste de l'application reste utilisable, rédaction réductible / agrandissable, enregistrement automatique du brouillon (déjà en place), une autre fenêtre ne remplace jamais une rédaction ouverte.
- Rattachements multiples (§38) : un message / une conversation rattaché(e) à plusieurs suivis, structures, projets, dates ; ajouter, ouvrir, retirer sans supprimer le mail ; règle « jamais par simple correspondance » (v1.86.2) conservée ; reprise des anciens rattachements **préparée, non exécutée** (à présenter).
- Synchronisation IMAP (§39) : nouveaux messages depuis le dernier passage (reprise après interruption par UID / UIDVALIDITY), lu / étoilé, déplacement sans effacement définitif, erreurs affichées sur le compte ; brouillons jamais écrasés par une version plus ancienne (version côté serveur).

## Non réalisé (honnêtement)
- Plusieurs brouillons ouverts **simultanément** (une rédaction à la fois ; les autres brouillons restent enregistrés et se rouvrent).
- Programmation des envois ; brouillons IMAP envoyés au serveur ; lecture du corps des messages IMAP dans MATRICE (en-têtes et fil seulement : la fonction ne télécharge pas encore le contenu) ; synchronisation des dossiers personnalisés IMAP, création / renommage de dossiers ; glisser-déposer vers un dossier ; sélection et actions groupées.
- Recherche dans l'historique complet du fournisseur IMAP (la recherche Gmail existante reste disponible).
- Microsoft 365 / Outlook (A26).

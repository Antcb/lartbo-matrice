# R29 — Plateformes de billetterie : étude (cahier §29), 03/12/2026

Recherches publiques seulement (aucune prise de contact, aucun compte créé, aucun jeton demandé).

| Plateforme | API pour l'organisateur | Accès | Coût | Décision |
|---|---|---|---|---|
| Shotgun | Une « tickets API » est documentée par Shotgun (page Notion publique) ; contenu non lisible depuis l'environnement de travail | Jeton de l'organisateur depuis son espace Shotgun (à confirmer) | Non indiqué publiquement | **À vérifier par Anthony** dans l'espace organisateur ; connexion développable ensuite (fonction serveur, jeton en coffre) |
| Ticketmaster | Partner API réservée aux distributeurs ayant un accord officiel ; aucune restitution des ventes pour un producteur | Sur demande au programme développeurs | Non public | **Non accessible** : import des exports |
| Fnac Spectacles (France Billet) | Aucune API organisateur publique trouvée | — | — | **Import** des relevés envoyés par l'organisateur |
| See Tickets | Aucune API organisateur publique trouvée (distribution par contrat) | — | — | **Import** |

**Réalisé dans tous les cas** (cahier §29) : import CSV / Excel des relevés avec prévisualisation, correspondance des colonnes et
prévention des doublons (un relevé par date et par jour ; un relevé identique n'est pas réimporté, un relevé différent le même jour
le met à jour après confirmation) — `js/ticketing-regles.js` (`planImport`), écran Ticketing.

Message à transmettre (préparé, **non envoyé**) — Shotgun :
> Bonjour, nous produisons des concerts vendus sur Shotgun (organisateur : L'ArtBoristerie Productions). Pouvez-vous nous confirmer
> les conditions d'accès à votre API billets pour un organisateur (jeton, données disponibles par événement et par tarif, limites,
> coût éventuel) ? Nous souhaitons seulement relire nos ventes, sans rien écrire. Merci.

Sources : https://shotguntheapp.notion.site/tickets-API-2a2655f4cc2a80bfa811f3b93a889666 ;
https://developer.ticketmaster.com/products-and-docs/apis/partner/ ; https://www.fnacspectacles.com/help/terms/ ;
https://group.seetickets.com/wp-content/uploads/2025/07/Prez_Distrib_2025.pdf

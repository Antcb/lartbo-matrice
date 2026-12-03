# R07 — Anciennes demandes (cahier §7) : état au 03/12/2026

La liste d'origine des « 23 demandes » n'est ni dans le dépôt, ni dans le Projet claude.ai, ni dans les conversations accessibles (D1).
Elle est reconstituée à partir des sujets cités au §7 et des numéros « point n°… » / « (n°…) » du journal des versions (`CHANGELOG.md`).
« Régression » = la suite complète des essais automatiques (`npm test`) passe sur la branche du chantier, essais d'origine compris.

| Réf. | Sujet (§7) | Réalisé dans | Essais de non-régression | État |
|---|---|---|---|---|
| R07a | Capitalisation des noms et prénoms | v1.66.6 (majuscule à chaque mot), v1.66.8 (lettre corrigée respectée, Safari) — point n°1 | `e2e/majuscules-v1666.spec.js`, suite complète | Réalisé ; Safari / iPhone réels non vérifiés |
| R07b | Affichage sur iPhone | v1.52.1 (mail plein écran), v1.65.1 (lecture plein écran), contrôles « sans débordement » 375–430 px | suite complète (largeurs téléphone) | Partiellement réalisé : iPhone réel jamais vérifié ; la refonte UX (branche `ux/refonte-uxui`) traite le reste |
| R07c | Budgets types | v1.21 (budget type), v1.57 (budget type par spectacle) | `e2e/spectacles-v157.spec.js` | Réalisé |
| R07d | Musiciens / multi-instrumentistes | v1.67.0 (rôles musicien / multi-instrumentiste / technicien, cachet ou facture) | `e2e/budgets-cachet-facture-v167.spec.js` | Réalisé |
| R07e | Frais d'émission des bulletins | v1.57 / v1.67 (voir R80) | idem | Réalisé et vérifié |
| R07f | Import des mails | v1.60.8 (conversation Apple Mail importée), v1.66.4 (pas de doublon), v1.66.5 (n°15, « Retrouver un mail ») | `e2e/apple-mail-*`, `e2e/journal.spec.js` | Réalisé ; Apple Mail réel non vérifié |
| R07g | Caractères mal affichés dans les mails | v1.65.0 (apostrophes des extraits Gmail), v1.68.1 (point n°9 : police de lecture sur Safari) | suite complète | Réalisé ; à reconfirmer sur un cas réel signalé |
| R07h | Textes tronqués | v1.66.0 (texte intégral de chaque mail, sans limite), v1.66.1 | `e2e/journal.spec.js` | Réalisé (journal) ; autres écrans : refonte UX |
| R07i | Ordre chronologique des échanges | v1.65.0 / v1.65.2 (heure réelle, repli, ordre stable) | `e2e/journal.spec.js`, règle §8.4 | Réalisé ; messagerie : avec R35 (lot C) |
| R07j | Rattachements des mails | v1.61 / v1.63 ; v2 : règle §38 corrigée (R38) | `e2e/messagerie-v163.spec.js` | Partiellement réalisé (rattachements multiples : R38, lot C) |
| R07k | Informations présentes sur les factures | v1.21 (format des factures Pennylane : artiste, date • ville • lieu, produits), v1.60.2 (code du lieu) | `static/pennylane-regles.mjs` | Réalisé ; v2 : TVA / autoliquidation (R10) |
| R07l | Correction et déverrouillage des factures | v1.68.0 (point n°23, « Déverrouiller pour corriger »), v2 : régime de TVA (R10) | `e2e/correction-facture-v168.spec.js`, `e2e/tva-autoliquidation-v2.spec.js` | Réalisé |

Point à arbitrer : **A6** — fournir la liste d'origine des 23 demandes si elle existe ailleurs (Notion, ChatGPT), pour un contrôle point par point.

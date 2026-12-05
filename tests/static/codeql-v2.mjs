// Alertes CodeQL de la demande de fusion n° 85 (06/12/2026) : corrections vérifiées dans le code.
//  - adresse d'un lien (éditeur de texte) posée en TEXTE dans la fenêtre du lien, jamais réinterprétée comme du HTML ;
//  - aperçu d'un bloc de lettre : texte brut lu par le navigateur (DOMParser), plus de nettoyage par expression régulière ;
//  - rôle d'un dossier IMAP : toutes les barres obliques inverses retirées (pas seulement la première).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), lire = f => readFileSync(join(ROOT, f), 'utf8');
let ko = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { console.log('  ✘ ' + m); ko++; } };
const rt = lire('js/ui/richtext.js'), camp = lire('js/campagnes.js'), imap = lire('js/messagerie-imap.js');
ok(/<code class="lp-url"><\/code>/.test(rt) && /querySelector\('\.lp-url'\)\.textContent = a\.getAttribute\('href'\)/.test(rt), 'lien : adresse posée en texte (textContent)');
ok(!/el\.innerHTML = popHTML\(a\)/.test(rt.replace(/function remplirPop[^\n]*/, '')), 'lien : aucune insertion directe hors remplirPop');
ok(!/\.replace\(\/<\[\^>\]\+>\/g/.test(camp) && /parseFromString\(String\(html\), 'text\/html'\)\.body\.textContent/.test(camp), 'lettre : texte brut sans expression régulière');
ok(/special\.replace\(\/\\\\\/g, ''\)/.test(imap), 'dossier IMAP : toutes les barres obliques inverses retirées');
console.log(ko ? `${ko} échec(s)` : 'CodeQL (PR 85) : 4/4 corrections vérifiées.'); if (ko) process.exit(1);

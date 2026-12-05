/**
 * 🔗 Vérification des liens avant l'envoi (v1.78, point 09 — demande d'Anthony du 30/11/2026) : chaque lien d'un aperçu de mail ou de
 * document (texte cliquable, adresse écrite en clair, image ou bouton avec un lien, mailto:, tel:) est listé sous l'aperçu et s'ouvre
 * d'un clic — liens web dans un NOUVEL onglet (la fenêtre et sa saisie restent ouvertes dans MATRICE), mailto: / tel: par l'application
 * du système. Aucun envoi, aucun enregistrement, aucun contrôle automatique : la vérification est faite à la main.
 * Dans le texte modifiable, Cmd (Mac) ou Ctrl + clic sur un lien l'ouvre aussi ; un clic simple ouvre la barre du lien (js/ui/richtext.js, chantier v2).
 *   linksPanel(id)         → emplacement de la liste, sous l'aperçu modifiable d'identifiant id (tenu à jour à chaque saisie)
 *   linksListHTML(html)    → liste figée des liens d'un document déjà affiché (lecture d'un mail, d'un .eml…)
 */
import { sb } from '../data.js';
import { esc, toast } from '../utils.js';

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'«»]+/gi;
const trimUrl = u => u.replace(/[.,;:!?)\]}»'"]+$/, '');
/** Protocole ouvrable : web (nouvel onglet), mail, téléphone ; tout le reste (javascript:, data:…) jamais ouvert */
export const linkKind = href => { const h = String(href || '').trim();
  if (/^https?:\/\//i.test(h)) return 'web'; if (/^www\./i.test(h)) return 'web';
  if (/^mailto:/i.test(h)) return 'mail'; if (/^tel:/i.test(h)) return 'tel'; return null; };
const webHref = h => /^www\./i.test(h) ? 'https://' + h : h;

/** Liens d'un HTML : {type: 'texte'|'image'|'bouton'|'url', label, href} — liens en double gardés une fois (même adresse, même type) */
export function linksOf(html){
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
  const out = [], seen = new Set();
  const add = (type, label, href) => { const k = type + '|' + href; if (!href || seen.has(k)) return; seen.add(k); out.push({type, label: String(label || '').replace(/\s+/g, ' ').trim(), href: String(href).trim()}); };
  doc.querySelectorAll('a[href], area[href]').forEach(a => {
    const href = a.getAttribute('href') || '', img = a.querySelector('img');
    const st = (a.getAttribute('style') || '') + ' ' + (a.getAttribute('class') || '') + ' ' + (a.getAttribute('role') || '');
    const bouton = /background|border|padding|\bbtn|button/i.test(st);
    const texte = (a.textContent || '').trim();
    add(img && !texte ? 'image' : bouton ? 'bouton' : 'texte', texte || img?.getAttribute('alt') || img?.getAttribute('src')?.slice(0, 60) || '', href);
  });
  // adresses écrites en clair, hors lien
  const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()){
    if (n.parentElement?.closest('a, script, style')) continue;
    for (const m of n.nodeValue.matchAll(URL_RE)){ const u = trimUrl(m[0]); add('url', u, webHref(u)); }
  }
  return out;
}

const TYPE = {texte: 'texte cliquable', image: 'image avec lien', bouton: 'bouton', url: 'adresse écrite en clair'};
function row(l){
  const k = linkKind(l.href), shown = l.href.length > 140 ? l.href.slice(0, 140) + '…' : l.href;
  const open = k === 'web' ? `<a class="btn sm" href="${esc(webHref(l.href))}" target="_blank" rel="noopener noreferrer" data-link-open="1">Ouvrir ↗</a>`
    : k === 'mail' ? `<a class="btn sm" href="${esc(l.href)}" data-link-open="1">Écrire ✉</a>`
    : k === 'tel' ? `<a class="btn sm" href="${esc(l.href)}" data-link-open="1">Appeler ☎</a>`
    : '<span class="warn-txt">adresse non ouvrable ici</span>';
  return `<li><span class="link-info"><span class="muted">${esc(TYPE[l.type])}${l.label && l.label !== l.href ? ' · ' : ''}</span>${l.label && l.label !== l.href ? esc(l.label) : ''}
    <code class="link-url">${esc(shown)}</code></span>${open}</li>`;
}
export function linksListHTML(html, {title = 'Liens à vérifier'} = {}){
  const ls = linksOf(html);
  if (!ls.length) return `<div class="links-check" data-links-count="0"><p class="help m0">Aucun lien dans ce texte.</p></div>`;
  return `<div class="links-check" data-links-count="${ls.length}"><p class="help m0"><b>${esc(title)}</b> (${ls.length}) : chaque lien s’ouvre dans un nouvel onglet ; cette fenêtre et ta saisie restent ouvertes. Aucun envoi.</p>
    <ul class="links-list">${ls.map(row).join('')}</ul></div>`;
}
/** Emplacement tenu à jour sous un aperçu modifiable */
export const linksPanel = id => `<div class="links-panel" data-links-for="${esc(id)}"></div>`;
export function refreshLinks(root = document){
  root.querySelectorAll('.links-panel[data-links-for]').forEach(p => {
    const ed = document.getElementById(p.dataset.linksFor); if (!ed) return;
    const html = linksListHTML(ed.innerHTML) + '<p class="help m0">Dans le texte : Cmd (Mac) ou Ctrl + clic sur un lien l’ouvre aussi.</p>';
    if (p._last !== ed.innerHTML){ p._last = ed.innerHTML; p.innerHTML = html; }
  });
}
// mise à jour : à chaque changement du texte (saisie, modèle rempli, brouillon restauré, insertion d'un modèle), et à l'ouverture
let T = null;
const later = () => { clearTimeout(T); T = setTimeout(() => refreshLinks(), 200); };
const watched = new WeakSet();
new MutationObserver(() => {
  document.querySelectorAll('.links-panel[data-links-for]').forEach(p => { const ed = document.getElementById(p.dataset.linksFor);
    if (ed && !watched.has(ed)){ watched.add(ed); new MutationObserver(later).observe(ed, {childList: true, subtree: true, characterData: true, attributes: true}); later(); } });
}).observe(document.documentElement, {childList: true, subtree: true});
// Cmd / Ctrl + clic sur un lien du texte modifiable : ouvert dans un nouvel onglet (web) ou par le système (mailto:, tel:) ; jamais d'envoi
document.addEventListener('click', e => {
  const a = e.target.closest?.('.mail-preview[contenteditable] a[href]'); if (!a || !(e.metaKey || e.ctrlKey)) return;
  e.preventDefault(); const h = a.getAttribute('href'), k = linkKind(h);
  if (k === 'web') window.open(webHref(h), '_blank', 'noopener,noreferrer');
  else if (k){ const x = document.createElement('a'); x.href = h; x.click(); }
});

/* ── Pièces jointes d'un mail en préparation (v1.78, point 09) : chacune s'ouvre pour vérification dans un nouvel onglet (aperçu du
 * navigateur : PDF, images, texte ; les autres formats — .docx, .xlsx… — sont signalés « sans aperçu » et téléchargés, sans onglet vide) ; la liste est gardée dans
 * le brouillon de la fenêtre (champ caché .draft-val, js/ui/drafts.js). */
/** Pièce stockée que le navigateur sait afficher (PDF, images, texte) ; les autres formats (.docx, .xlsx…) n'ont pas d'aperçu */
const PREVIEW = /\.(pdf|png|jpe?g|gif|webp|txt)$/i;
export const hasPreview = f => !f?.path || PREVIEW.test(f.name || '') || PREVIEW.test(f.path || '');   // nom affiché sans extension : le chemin compte
export const attOpenBtn = (i, f) => hasPreview(f)
  ? `<button type="button" class="btn sm ghost" data-att-open="${i}" title="Ouvrir la pièce dans un nouvel onglet pour la vérifier (aucun envoi)">Ouvrir ↗</button>`
  : `<span class="muted">sans aperçu</span> <button type="button" class="btn sm ghost" data-att-open="${i}" title="Ce format n’a pas d’aperçu dans le navigateur : le fichier est téléchargé pour être vérifié (aucun envoi)">Télécharger ⬇</button>`;
export async function openAttachment(f){
  if (!f) return;
  const driveId = f.file_id || f.id;
  if (!f.path && driveId) return void window.open(f.url && /^https:\/\//.test(f.url) ? f.url : `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`, '_blank', 'noopener');
  if (!hasPreview(f)){   // sans aperçu : téléchargement direct, sans onglet vide
    const {data, error} = await sb.storage.from(f.bucket || 'suivi').createSignedUrl(f.path, 600, {download: f.name || true});
    if (error || !data?.signedUrl) return toast('Téléchargement impossible : ' + (error?.message || 'lien indisponible'), true);
    const a = document.createElement('a'); a.href = data.signedUrl; // target _blank : une erreur éventuelle du stockage s'affiche dans un autre onglet, jamais à la place de MATRICE
    a.download = f.name || ''; a.rel = 'noopener'; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove();
    return toast(`« ${f.name} » : format sans aperçu dans le navigateur, fichier téléchargé pour vérification`);
  }
  const w = window.open('', '_blank');   // ouvert tout de suite (bloqueur de fenêtres), adresse posée ensuite
  const {data, error} = await sb.storage.from(f.bucket || 'suivi').createSignedUrl(f.path, 600);
  if (error || !data?.signedUrl){ if (w) w.close(); return toast('Ouverture impossible : ' + (error?.message || 'lien indisponible'), true); }
  if (w){ w.opener = null; w.location = data.signedUrl; } else window.open(data.signedUrl, '_blank', 'noopener');
}
/** Liste des pièces jointes gardée dans le brouillon (sans les fichiers eux-mêmes, déjà déposés dans le stockage) */
export function keepFiles(input, files){
  if (!input) return; const v = JSON.stringify((files || []).map(({path, bucket, id, file_id, url, name, size, on, mine}) => ({path, bucket, id, file_id, url, name, size, on, mine})));
  if (input.value !== v){ input.value = v; input.dispatchEvent(new Event('input', {bubbles: true})); }
}
export function restoredFiles(input){ try { const v = JSON.parse(input?.value || 'null'); return Array.isArray(v) ? v : null; } catch { return null; } }

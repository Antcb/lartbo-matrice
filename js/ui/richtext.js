/**
 * ✍️ Éditeur de texte mis en forme des mails (modèles, prospection, relance, confirmation, boucles, signatures) :
 * police, taille, couleur, gras / italique / souligné, liste, lien, effacer la mise en forme.
 * Une seule barre, la même partout : rtToolbar('id-de-la-zone') au-dessus d'un <div contenteditable id="…">.
 * Police par défaut des mails : Réglages › Modèles de mail (Helvetica Neue 14 sans réglage).
 */
import { setting } from '../selectors.js';
import { esc, toast } from '../utils.js';

export const FONTS = [
  ["'Helvetica Neue', Helvetica, Arial, sans-serif", 'Helvetica Neue'],
  ['Arial, Helvetica, sans-serif', 'Arial'],
  ['Verdana, Geneva, sans-serif', 'Verdana'],
  ['Georgia, serif', 'Georgia'],
  ["'Times New Roman', Times, serif", 'Times New Roman'],
  ["'Courier New', Courier, monospace", 'Courier New'],
];
export const SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28];
const COLORS = ['#000000', '#444444', '#888888', '#990000', '#cc0000', '#e69138', '#38761d', '#0b5394', '#004e78', '#283c63', '#674ea7'];

export const mailFont = () => ({
  family: setting('mail_font') || FONTS[0][0],
  size: Number(setting('mail_font_size')) || 14,
});
/** Style à poser sur la zone d'écriture : ce qu'on voit = ce qui part */
export const rtStyle = () => { const f = mailFont(); return `font-family:${f.family.replace(/"/g, "'")};font-size:${f.size}px;color:#000`; };

/** Enveloppe le mail avec la police par défaut (une seule fois) */
export function wrapMail(html){
  const s = String(html || '');
  if (s.includes('data-mail-root')) return s;
  return `<div data-mail-root="1" style="${rtStyle()}">${s}</div>`;
}

export function rtToolbar(target, {extra = ''} = {}){
  const f = mailFont();
  return `<div class="rt-bar" role="toolbar" aria-label="Mise en forme" data-rt-for="${esc(target)}">
    <select class="rt-font" data-rt="fontName" aria-label="Police" title="Police">${FONTS.map(([v, l]) => `<option value="${esc(v)}" ${v === f.family ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <select class="rt-size" data-rt="fontSize" aria-label="Taille" title="Taille">${SIZES.map(n => `<option value="${n}" ${n === f.size ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <span class="rt-sep"></span>
    <button type="button" class="rt-btn" data-rt="bold" title="Gras (⌘B)"><b>G</b></button>
    <button type="button" class="rt-btn" data-rt="italic" title="Italique (⌘I)"><i>I</i></button>
    <button type="button" class="rt-btn" data-rt="underline" title="Souligné (⌘U)"><u>S</u></button>
    <span class="rt-color" title="Couleur du texte"><button type="button" class="rt-btn" data-rt="colorMenu" aria-label="Couleur du texte"><span class="rt-a">A</span><span class="rt-swatch"></span></button>
      <span class="rt-pop" hidden>${COLORS.map(c => `<button type="button" class="rt-dot" data-rt="foreColor" data-v="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}
        <label class="rt-dot rt-more" title="Autre couleur"><input type="color" data-rt="foreColorInput" value="#000000" aria-label="Autre couleur"></label></span></span>
    <button type="button" class="rt-btn" data-rt="insertUnorderedList" title="Liste à puces">• Liste</button>
    <button type="button" class="rt-btn" data-rt="link" title="Lien (⌘K)">Lien</button>
    <button type="button" class="rt-btn" data-rt="removeFormat" title="Effacer la mise en forme">Effacer</button>
    ${extra}
    <span class="rt-link" hidden><input type="text" inputmode="url" placeholder="https://…" aria-label="Adresse du lien"><button type="button" class="btn sm primary" data-rt="linkOk">OK</button><button type="button" class="btn sm ghost" data-rt="linkCancel">Annuler</button></span>
  </div>`;
}

// ─── Sélection : gardée par zone, pour qu'un clic dans la barre (menu, couleur, lien) agisse sur le bon texte ───
const RANGES = new WeakMap();
document.addEventListener('selectionchange', () => {
  const sel = getSelection(); if (!sel.rangeCount) return;
  const node = sel.anchorNode, ed = (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('[contenteditable="true"]');
  if (ed) RANGES.set(ed, sel.getRangeAt(0).cloneRange());
});
const editorOf = bar => document.getElementById(bar.dataset.rtFor);
function restore(ed){
  ed.focus({preventScroll: true});
  const r = RANGES.get(ed); if (!r || !ed.contains(r.startContainer)) return;
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
}
const changed = ed => ed.dispatchEvent(new Event('input', {bubbles: true}));

function exec(ed, cmd, value = null){
  restore(ed);
  document.execCommand('styleWithCSS', false, true);
  if (cmd === 'fontSize'){
    // execCommand ne connaît que 7 tailles : on pose la plus grande puis on la remplace par la taille voulue en pixels
    document.execCommand('fontSize', false, '7');
    ed.querySelectorAll('font[size="7"], span[style*="xxx-large"]').forEach(n => {
      const span = document.createElement('span'); span.style.fontSize = value + 'px';
      if (n.tagName === 'SPAN'){ n.style.fontSize = value + 'px'; return; }
      while (n.firstChild) span.appendChild(n.firstChild); n.replaceWith(span);
    });
  } else document.execCommand(cmd, false, value);
  changed(ed);
}

// les boutons ne prennent pas le focus : la sélection reste dans le texte
document.addEventListener('mousedown', e => { if (e.target.closest('.rt-bar .rt-btn, .rt-bar .rt-dot')) e.preventDefault(); });

document.addEventListener('click', e => {
  const b = e.target.closest('.rt-bar [data-rt]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
  const bar = b.closest('.rt-bar'), ed = editorOf(bar); if (!ed) return;
  const cmd = b.dataset.rt;
  if (cmd === 'colorMenu'){ const pop = bar.querySelector('.rt-pop'); pop.hidden = !pop.hidden; return; }
  if (cmd === 'foreColor'){ bar.querySelector('.rt-pop').hidden = true; bar.querySelector('.rt-swatch').style.background = b.dataset.v; return exec(ed, 'foreColor', b.dataset.v); }
  // curseur ou sélection dans un lien existant (chantier v2, §9) : son adresse est proposée et c'est CE lien qui est modifié
  if (cmd === 'link'){ const box = bar.querySelector('.rt-link'); box.hidden = false; const inp = box.querySelector('input'); const a = linkAt(ed);
    box._a = a; inp.value = a ? a.getAttribute('href') || '' : ''; inp.focus(); inp.select(); return; }
  if (cmd === 'linkCancel'){ bar.querySelector('.rt-link').hidden = true; restore(ed); return; }
  if (cmd === 'linkOk') return applyLink(bar, ed);
  exec(ed, cmd);
});
/** Adresse saisie → adresse du lien : protocole ajouté si absent ; variable de modèle ({{…}}) gardée telle quelle */
export const normUrl = u => /^(https?:|mailto:|tel:)/i.test(u) || /^\{\{[^}]+\}\}/.test(u) ? u : 'https://' + u;
function applyLink(bar, ed){
  const box = bar.querySelector('.rt-link'), u = box.querySelector('input').value.trim(), a = box._a; box._a = null;
  box.hidden = true;
  if (!u) return restore(ed);
  const url = normUrl(u);
  if (a && ed.contains(a)){ a.setAttribute('href', url); changed(ed); restore(ed); return; }   // lien existant : texte, image et mise en forme intacts
  restore(ed);
  const sel = getSelection();
  if (sel.isCollapsed){ document.execCommand('insertHTML', false, `<a href="${esc(url)}">${esc(u)}</a>`); changed(ed); }
  else exec(ed, 'createLink', url);
}
document.addEventListener('keydown', e => {
  const inp = e.target.closest?.('.rt-link input'); if (!inp) return;
  if (e.key === 'Enter'){ e.preventDefault(); const bar = inp.closest('.rt-bar'); applyLink(bar, editorOf(bar)); }
  if (e.key === 'Escape'){ e.preventDefault(); const bar = inp.closest('.rt-bar'); bar.querySelector('.rt-link').hidden = true; restore(editorOf(bar)); }
});
document.addEventListener('change', e => {
  const s = e.target.closest?.('.rt-bar [data-rt]'); if (!s) return;
  e.stopPropagation();
  const bar = s.closest('.rt-bar'), ed = editorOf(bar); if (!ed) return;
  if (s.dataset.rt === 'fontName') exec(ed, 'fontName', s.value);
  if (s.dataset.rt === 'fontSize') exec(ed, 'fontSize', Number(s.value));
  if (s.dataset.rt === 'foreColorInput'){ bar.querySelector('.rt-pop').hidden = true; bar.querySelector('.rt-swatch').style.background = s.value; exec(ed, 'foreColor', s.value); }
}, true);
// la barre indique la police et la taille du texte sous le curseur
document.addEventListener('selectionchange', () => {
  const sel = getSelection(); if (!sel.rangeCount) return;
  const node = sel.anchorNode, el = node?.nodeType === 1 ? node : node?.parentElement;
  const ed = el?.closest?.('[contenteditable="true"]'); if (!ed?.id) return;
  const bar = document.querySelector(`.rt-bar[data-rt-for="${CSS.escape(ed.id)}"]`); if (!bar) return;
  const cs = getComputedStyle(el), size = Math.round(parseFloat(cs.fontSize));
  const sizeSel = bar.querySelector('.rt-size'); if (SIZES.includes(size)) sizeSel.value = String(size);
  const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
  const f = FONTS.find(([v]) => v.split(',')[0].replace(/["']/g, '').trim().toLowerCase() === fam); if (f) bar.querySelector('.rt-font').value = f[0];
});

// ─── Liens dans le texte (chantier v2, §9 du cahier du 03/12/2026) ───
// Un lien (mot, phrase, image ou bouton) se repère dans le texte (souligné, image encadrée) ; un clic dessus (ou le curseur posé dedans)
// ouvre une petite barre : adresse complète, Ouvrir (nouvel onglet : la fenêtre et la saisie restent), Modifier (même lien : texte, image,
// mise en forme et variables du modèle gardés), Copier l'adresse, Retirer le lien (texte ou image gardés). Rien n'est envoyé.
const EDITABLE_A = '.mail-preview[contenteditable="true"] a[href], [contenteditable="true"].mail-preview a';
/** Lien qui contient le curseur ou la sélection de la zone ed */
function linkAt(ed){
  const r = RANGES.get(ed); if (!r || !ed.contains(r.startContainer)) return null;
  const n = r.startContainer, el = n.nodeType === 1 ? (n.childNodes[r.startOffset] || n) : n.parentElement;
  const a = el?.closest?.('a[href]') || (n.nodeType === 1 ? n.closest?.('a[href]') : null);
  return a && ed.contains(a) ? a : null;
}
const kindOf = h => /^https?:\/\//i.test(h) || /^www\./i.test(h) ? 'web' : /^mailto:/i.test(h) ? 'mail' : /^tel:/i.test(h) ? 'tel' : /^\{\{[^}]+\}\}/.test(h) ? 'variable' : null;
let POP = null;   // {el, a, ed}
function closePop(){ if (POP){ POP.el.remove(); POP = null; } }
/** Fenêtre d'un lien : adresse posée en TEXTE (textContent), jamais interprétée comme du HTML (CodeQL, 06/12/2026) */
function remplirPop(el, a){ el.innerHTML = popHTML(a); el.querySelector('.lp-url').textContent = a.getAttribute('href') || ''; }
function popHTML(a){
  const h = a.getAttribute('href') || '', k = kindOf(h), what = a.querySelector('img') && !a.textContent.trim() ? 'Image avec lien' : 'Lien';
  const open = k === 'web' || k === 'mail' || k === 'tel' ? `<button type="button" class="btn sm" data-lp="open">${k === 'mail' ? 'Écrire ✉' : k === 'tel' ? 'Appeler ☎' : 'Ouvrir ↗'}</button>`
    : k === 'variable' ? '<span class="muted small">adresse remplie à l’envoi</span>' : '<span class="warn-txt small">adresse non ouvrable</span>';
  return `<div class="lp-head"><span class="muted small">${what}</span><code class="lp-url"></code></div>
    <div class="lp-actions">${open}<button type="button" class="btn sm" data-lp="edit">Modifier</button><button type="button" class="btn sm" data-lp="copy">Copier l’adresse</button><button type="button" class="btn sm ghost danger" data-lp="unlink">Retirer le lien</button></div>
    <div class="lp-edit" hidden><input type="text" inputmode="url" aria-label="Nouvelle adresse du lien"><button type="button" class="btn sm primary" data-lp="ok">OK</button><button type="button" class="btn sm ghost" data-lp="cancel">Annuler</button></div>`;
}
function placePop(){
  if (!POP) return;
  if (!document.contains(POP.a)) return closePop();
  const r = POP.a.getBoundingClientRect(), w = Math.min(420, window.innerWidth - 16);
  POP.el.style.width = w + 'px'; POP.el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
  const below = window.innerHeight - r.bottom;
  if (below < 130 && r.top > below){ POP.el.style.top = 'auto'; POP.el.style.bottom = (window.innerHeight - r.top + 6) + 'px'; }
  else { POP.el.style.bottom = 'auto'; POP.el.style.top = (r.bottom + 6) + 'px'; }
}
function openPop(a){
  const ed = a.closest('[contenteditable="true"]'); if (!ed) return;
  if (POP?.a === a) return placePop();
  closePop();
  const el = document.createElement('div'); el.className = 'rt-linkpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Lien');
  remplirPop(el, a); (a.closest('dialog') || document.body).appendChild(el);
  POP = {el, a, ed}; placePop();
}
// clic simple sur un lien du texte : la barre s'ouvre (Cmd / Ctrl + clic l'ouvre directement : js/ui/links.js)
document.addEventListener('click', e => {
  if (e.target.closest?.('.rt-linkpop')) return;
  const a = e.target.closest?.(EDITABLE_A);
  if (a && !(e.metaKey || e.ctrlKey)){ e.preventDefault();
    // image avec lien : l'image est sélectionnée (le clic n'y pose pas de curseur), la barre d'outils agit alors sur son lien
    if (e.target.tagName === 'IMG'){ const r = document.createRange(); r.selectNode(e.target); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    openPop(a); return; }
  closePop();
});
// clavier : curseur posé dans un lien → barre ouverte ; sorti du lien → barre fermée (sauf modification en cours)
document.addEventListener('selectionchange', () => {
  if (POP?.el.querySelector('.lp-edit:not([hidden])')) return;
  const sel = getSelection(); if (!sel.rangeCount) return;
  const n = sel.anchorNode, el = n?.nodeType === 1 ? n : n?.parentElement;
  if (el?.closest?.('.rt-linkpop')) return;
  const a = el?.closest?.(EDITABLE_A);
  if (a) openPop(a); else if (POP && !POP.el.contains(document.activeElement)) closePop();
});
document.addEventListener('mousedown', e => { if (e.target.closest?.('.rt-linkpop .btn')) e.preventDefault(); });   // le texte garde son curseur
document.addEventListener('click', async e => {
  const b = e.target.closest?.('.rt-linkpop [data-lp]'); if (!b || !POP) return;
  const {a, ed, el} = POP, h = a.getAttribute('href') || '', act = b.dataset.lp;
  if (act === 'open'){ const k = kindOf(h);
    if (k === 'web') window.open(/^www\./i.test(h) ? 'https://' + h : h, '_blank', 'noopener,noreferrer');
    else if (k === 'mail' || k === 'tel'){ const x = document.createElement('a'); x.href = h; x.click(); }
    return; }
  if (act === 'copy'){ try { await navigator.clipboard.writeText(h); toast('Adresse du lien copiée'); }
    catch { toast('Copie impossible : sélectionne l’adresse affichée', true); } return; }
  if (act === 'edit'){ const box = el.querySelector('.lp-edit'), inp = box.querySelector('input'); box.hidden = false; inp.value = h; inp.focus(); inp.select(); return; }
  if (act === 'cancel'){ el.querySelector('.lp-edit').hidden = true; caretIn(a, ed); return; }
  if (act === 'ok') return applyPopEdit();
  if (act === 'unlink'){ const p = a.parentNode; while (a.firstChild) p.insertBefore(a.firstChild, a); a.remove(); p.normalize?.(); closePop(); changed(ed); ed.focus({preventScroll: true}); }
});
function applyPopEdit(){
  if (!POP) return; const {a, ed, el} = POP, u = el.querySelector('.lp-edit input').value.trim();
  if (!u) return;
  a.setAttribute('href', normUrl(u)); changed(ed);
  remplirPop(el, a); placePop(); caretIn(a, ed);
}
/** Curseur remis DANS le lien (fin du lien) : la barre reste ouverte sur lui après une modification */
function caretIn(a, ed){
  ed.focus({preventScroll: true});
  const r = document.createRange(); r.selectNodeContents(a); r.collapse(false);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
}
document.addEventListener('keydown', e => {
  if (!POP) return;
  if (e.target.closest?.('.rt-linkpop .lp-edit input')){
    if (e.key === 'Enter'){ e.preventDefault(); applyPopEdit(); }
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); POP.el.querySelector('.lp-edit').hidden = true; caretIn(POP.a, POP.ed); }
    return;
  }
  if (e.key === 'Escape' && POP){ e.preventDefault(); e.stopPropagation(); closePop(); }   // Échap ferme la barre du lien, pas la fenêtre
}, true);
window.addEventListener('scroll', placePop, true);
window.addEventListener('resize', placePop);

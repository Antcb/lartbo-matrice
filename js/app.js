/**
 * Point d'entrée : en-tête (logo, onglets, notifications, compte), affichage de la vue, démarrage.
 */
import './events.js';
import './views/auth.js';
import './ui/datefield.js';
import './ui/numfield.js';
import './ui/autocomplete.js';
import './ui/capwords.js';   // (v1.66.6) majuscule à chaque mot : Prénom, Nom, nom de structure
import { ACTIONS, cleanupDraft } from './actions.js';
import { byId, teamName, unreadNotifs, visibleNotifs } from './selectors.js';
import { netArtbo, payAmount, paymentsOf } from './calc.js';
import { APP_VERSION, ENV } from './config.js';
import { VIEWS } from './constants.js';
import { loadAll, save, sb } from './data.js';
import { S, localSet, setProjects } from './state.js';
import { $, esc, fmtDate, MAIL_MSG, fieldError, mailOk, toast } from './utils.js';
import { autosizeAll } from './ui/modal.js';
import { afficherCode, loginHTML } from './views/auth.js';
import { attachMap, viewBooking } from './views/booking.js';
import { viewCommunication } from './views/communication.js';
import { viewContacts } from './views/contacts.js';
import { viewProduction } from './views/production.js';
import { hydratePhotos, viewProjects } from './views/projects.js';
import { refreshAiState, viewSettings } from './views/settings.js';
import { trackPage } from './ui/history.js';
import { checkVisibleProspects } from './prospection.js';
import { viewEmployees } from './views/employees.js';
import './ui/shortcuts.js';
import { restorePageDrafts } from './ui/drafts.js';
import { TEST_APP_NOTICE } from './ui/testbanner.js';
import './ui/dropfiles.js';
import { viewStructures } from './views/structures.js';
import { viewProspects } from './views/suivi.js';
import { viewTicketing } from './views/ticketing.js';
import { viewTodo } from './views/todo.js';
import { viewMails } from './views/mails.js';
import { viewFrais } from './ndf.js';
import { attachTourMap, viewTournees } from './tournees.js';
import { viewEspaces } from './espaces.js';
import { attachApercus } from './campagnes.js';
import { codeNecessaire, vueAutorisee } from './securite.js';
import { startRealtime } from './realtime.js';
import { bootTrace, startDiag } from './diag.js';

const VIEW_FN = {booking:viewBooking, production:viewProduction, ticketing:viewTicketing, communication:viewCommunication,
  projects:viewProjects, todo:viewTodo, prospects:viewProspects, mails:viewMails, contacts:viewContacts, structures:viewStructures, settings:viewSettings, employees:viewEmployees, frais:viewFrais, tournees:viewTournees, espaces:viewEspaces};

function header(){
  const unread = unreadNotifs();
  return `${ENV === 'test' ? `<div class="test-banner">${TEST_APP_NOTICE} <a href="?prod">Revenir à la vraie Matrice</a></div>` : ''}<header class="top"><div class="top-row">
    <a class="brand" href="#" data-view="todo" aria-label="L'ArtBoristerie Productions — accueil">
      <img class="brand-logo" src="assets/logo.png" alt="L'ArtBoristerie Productions" width="104" height="39"><img class="brand-picto" src="assets/picto.png" alt="L'ArtBoristerie Productions" width="27" height="32"></a>
    <div class="tabs-wrap"><button type="button" class="btn icon ghost tabs-pas" data-act="ongletsDefiler" data-sens="-1" aria-label="Onglets précédents" hidden>‹</button><nav class="tabs" role="tablist">${VIEWS.filter(([k]) => vueAutorisee(k)).map(([k,l])=>`<button class="tab" role="tab" data-view="${k}" aria-selected="${S.view===k}">${l}</button>`).join('')}</nav><button type="button" class="btn icon ghost tabs-pas" data-act="ongletsDefiler" data-sens="1" aria-label="Onglets suivants" hidden>›</button></div>
    <div class="top-right">
      <button class="btn icon ghost bell ${unread.length?'has':''}" data-act="toggleNotifs" aria-label="Notifications${unread.length?` (${unread.length} non lues)`:''}" aria-expanded="${!!S.notifOpen}">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3a1.5 1.5 0 0 0-3 0v1.16A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>
        ${unread.length?`<span class="bell-n">${unread.length}</span>`:''}</button>
      <button class="btn ghost user" data-act="toggleUser" aria-expanded="${!!S.userOpen}">${esc(teamName(S.user.email))} <span aria-hidden="true">▾</span></button>
    </div>
  </div>
  ${S.notifOpen ? notifPanel() : ''}
  ${S.userOpen ? `<div class="menu user-menu" role="menu">
      <button class="menu-item" data-act="openMyPrefs">Mes préférences</button>
      <button class="menu-item" data-view="settings">Réglages</button>
      <button class="menu-item" data-act="changePw">Changer le mot de passe</button>
      <button class="menu-item" id="logout">Déconnexion</button>
      <div class="menu-foot">L'ArtBoristerie Productions · v${APP_VERSION}</div></div>` : ''}
  </header>`;
}

const NOTIF_MAIL = {boucle_accueil:'boucle_tech', boucle_com:'boucle_com'};

function notifPanel(){
  const list = visibleNotifs().sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||'')).slice(0,60);
  const me = S.user.email;
  return `<div class="menu notif-menu" role="dialog" aria-label="Notifications">
    <div class="menu-head"><b>Notifications</b><span class="spacer"></span>${list.some(n=>!(n.read_by||[]).includes(me))?'<button class="btn sm ghost" data-act="readAllNotifs">Tout marquer comme lu</button>':''}</div>
    ${list.map(n=>`<div class="notif ${(n.read_by||[]).includes(me)?'':'unread'}" data-act="openNotif" data-id="${n.id}">
      <div class="notif-title">${esc(n.title)}</div>${n.body?`<div class="notif-body">${esc(n.body)}</div>`:''}<div class="notif-date">${fmtDate(n.created_at)}${NOTIF_MAIL[n.kind] && n.show_id ? ` <button class="btn sm" data-act="prepareMail" data-kind="${NOTIF_MAIL[n.kind]}" data-id="${n.show_id}">Préparer le mail</button>` : ''}</div></div>`).join('')
      || '<div class="empty">Aucune notification.</div>'}</div>`;
}

/** Repère du champ actif pour lui rendre le focus après un nouvel affichage */
function focusKey(a){
  if (!a || a===document.body) return null;
  const host = a.classList.contains('dt-txt') ? a.parentElement.querySelector('.dt-val') : a;
  // champ numérique : curseur / sélection gardés (sinon la sélection du premier focus, numfield.js, reviendrait en pleine saisie)
  const caret = a.dataset?.num ? {pos: a.selectionStart, end: a.selectionEnd} : {};
  if (host.dataset?.t) return {sel:`[data-t="${host.dataset.t}"][data-id="${host.dataset.id}"][data-f="${host.dataset.f}"]`, dt: a.classList.contains('dt-txt'), ...caret};
  if (a.dataset?.search) return {sel:`[data-search="${a.dataset.search}"]`, pos:a.selectionStart};
  if (a.id) return {sel:'#'+CSS.escape(a.id), ...caret};
  return null;
}

/** Zones qui défilent (tableaux larges, listes) : position gardée d'un affichage à l'autre */
const SCROLLERS = '.tbl-wrap,.subtabs,.planning,.side,.route-box,.checks';
const scrollKey = (el, all) => { const host = el.parentElement?.closest('[id]'); return (host?.id || '') + ':' + all.filter(x => (x.parentElement?.closest('[id]')?.id || '') === (host?.id || '')).indexOf(el); };
function saveScroll(root){
  const all = root ? [...root.querySelectorAll(SCROLLERS)] : [];
  const pos = new Map(all.filter(el => el.scrollLeft || el.scrollTop).map(el => [scrollKey(el, all), [el.scrollLeft, el.scrollTop]]));
  return {pos, x: window.scrollX, y: window.scrollY, page: LAST_PAGE};   // la page réellement affichée, pas l'état déjà changé
}
let LAST_PAGE = null;
const pageSig = () => [S.view, S.projectPage, S.structurePage, S.suiviPage, JSON.stringify(Object.entries(S.tab || {}).filter(([k]) => !/^(fold|prod):/.test(k)))].join('|');   // déplier une section, changer d'onglet dans une date : même page
function restoreScroll(root, saved){
  const now = pageSig(), same = saved.page === now; LAST_PAGE = now;
  if (!same) return;   // autre page : on repart du haut
  if (saved.pos.size){ const all = [...root.querySelectorAll(SCROLLERS)];
    all.forEach(el => { const p = saved.pos.get(scrollKey(el, all)); if (p){ el.scrollLeft = p[0]; el.scrollTop = p[1]; } }); }
  if (window.scrollX !== saved.x || window.scrollY !== saved.y) window.scrollTo(saved.x, saved.y);
}

/** (05/12/2026, §12) barre des onglets plus large que l'écran (1 440 px avec Tournées, Espaces, Frais) : l'onglet actif est amené en vue,
 *  et des flèches « ‹ › » apparaissent quand des onglets sont cachés (avant : dernier onglet coupé, sans indication) */
export function ongletsVisibles(){
  const nav = document.querySelector('header .tabs'); if (!nav) return;
  const act = nav.querySelector('[aria-selected="true"]'); if (act && (act.offsetLeft < nav.scrollLeft || act.offsetLeft + act.offsetWidth > nav.scrollLeft + nav.clientWidth)) nav.scrollLeft = act.offsetLeft - 8;
  const maj = () => { const [g, d] = document.querySelectorAll('header .tabs-pas'); if (!g) return;
    g.hidden = nav.scrollLeft <= 2; d.hidden = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 2; };
  maj(); nav.onscroll = maj;
}
export function render(){
  const app = $('#app');
  if (!S.user){ app.innerHTML = loginHTML(); return; }
  const fk = focusKey(document.activeElement);
  const scroll = saveScroll($('#main'));
  if (!(S.view in VIEW_FN)) S.view = 'booking';
  if (!vueAutorisee(S.view)) S.view = VIEWS.map(v => v[0]).find(vueAutorisee) || 'settings';   // onglet non autorisé (profil, §16)
  app.innerHTML = header() + `<main id="main" class="view-${S.view}"></main>`;
  const main = $('#main');
  main.innerHTML = VIEW_FN[S.view]();
  // Sur téléphone, les tableaux deviennent des fiches : chaque cellule reçoit le nom de sa colonne
  main.querySelectorAll('.tbl-wrap table').forEach(tb => {
    const heads = [...tb.querySelectorAll('thead th')].map(th => th.textContent.trim());
    if (!heads.length) return;
    tb.classList.add('cards');
    tb.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => {
      td.setAttribute('data-label', heads[i] || '');
      if (!td.textContent.trim() && !td.querySelector('input,select,textarea,button,a,img')) td.classList.add('is-empty');
    }));
  });
  ongletsVisibles();
  autosizeAll(main);
  attachMap();
  attachTourMap();
  attachApercus();
  hydratePhotos(main);
  if (S.view === 'settings') refreshAiState();
  trackPage(render);
  checkVisibleProspects();
  restorePageDrafts(main);
  restoreScroll(main, scroll);
  if (fk){ let el = main.querySelector(fk.sel); if (el){ if (fk.dt) el = el.parentElement.querySelector('.dt-txt'); el.focus({preventScroll:true}); if (fk.pos!=null) try{ el.setSelectionRange(fk.pos, fk.end ?? fk.pos); }catch(e){} } }
  if (S.focusProspect){ const el=document.getElementById('pr-'+S.focusProspect); if (el) el.scrollIntoView({block:'start'}); S.focusProspect=null; }
}

export function go(view){ cleanupDraft(); S.view=view; S.projectPage=null; S.structurePage=null; S.suiviPage=null; S.userOpen=false; S.notifOpen=false; localSet('view',S.view); render(); window.scrollTo(0,0); }

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-view],[data-act],#logout');
  if (!t){ if ((S.userOpen || S.notifOpen) && !e.target.closest('.menu')){ S.userOpen=false; S.notifOpen=false; render(); } return; }
  // un clic dans un champ d'une ligne cliquable ne doit pas ouvrir la ligne
  const ctrl = e.target.closest('input,select,textarea,.ac,.dt,label,a[href]:not([href="#"])');
  if (ctrl && ctrl !== t && t.contains(ctrl) && !ctrl.matches('[data-act]')) return;
  // (v1.66, relecture B5) déconnexion : page rechargée — rien de la session précédente ne reste en mémoire (textes des mails privés,
  // titulaire de la boîte, données chargées) pour le compte suivant
  if (t.id==='logout'){ e.preventDefault(); await sb.auth.signOut(); S.user=null; location.reload(); return; }
  if (t.dataset.view){ e.preventDefault(); go(t.dataset.view); return; }
  const act = ACTIONS[t.dataset.act]; if (act){ if (t.tagName!=='INPUT') e.preventDefault(); await act(t, e); }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id==='f-year'){ S.year=Number(t.value); localSet('year',S.year); render(); return; }
  if (t.id==='f-project'){ setProjects(t.value.split(',')); render(); return; }
  if (t.dataset.change && ACTIONS[t.dataset.change]){ await ACTIONS[t.dataset.change](t); return; }   // listes déroulantes à action (v1.61)
  // Enregistrement direct : data-t (table) data-id data-f (champ)
  if (t.dataset.t && t.dataset.id && t.dataset.f && !t.dataset.custom){
    let v = t.type==='checkbox' ? t.checked : t.value;
    if (t.type==='number' || t.dataset.num){
      v = v==='' ? null : Number(String(v).replace(',','.'));
      // nombre illisible (« 12x ») : rien n'est enregistré, l'ancienne valeur revient
      if (v != null && !Number.isFinite(v)){ toast('Nombre illisible : rien n’a été enregistré', true); const row = byId(t.dataset.t, t.dataset.id); t.value = row?.[t.dataset.f] ?? ''; t.focus(); return; }
    }
    if (typeof v === 'string'){ v = v.trim(); if (v==='') v = null; }
    // mail saisi dans un tableau : refusé s'il est au mauvais format, message sous la case (Q23)
    if (/(^|_)email(_\d)?$/.test(t.dataset.f)){ if (!mailOk(v)){ fieldError(t, MAIL_MSG); t.focus(); return; } fieldError(t, ''); }
    const hook = ACTIONS['change:'+t.dataset.t+'.'+t.dataset.f];
    if (hook) return hook(t, v);
    await save(t.dataset.t, t.dataset.id, {[t.dataset.f]: v}, {rerender: t.dataset.rr!=='0'});
  }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.search){ S.search[t.dataset.search] = t.value; clearTimeout(t._d); t._d = setTimeout(render, 220); }
});

// Accès de dépannage depuis la console du navigateur : window.matrice.S, window.matrice.render()…
window.matrice = { S, render, loadAll, byId, paymentsOf, payAmount, netArtbo };

/** Lien direct vers une fiche structure (v1.81, export prospection) : index.html#structure=<identifiant> ; ouvert après le chargement */
export function openDeepLink(){
  const m = /^#structure=([\w-]{1,64})$/.exec(location.hash || '');   // identifiant vérifié ensuite (fiche existante)
  if (!m || !S.user) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (!byId('structures', m[1])) return toast('Structure introuvable (supprimée, ou lien incomplet)', true);
  S.view = 'structures'; S.structurePage = m[1]; S.tab.structure = 'home'; render(); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', openDeepLink);

export async function boot(){
  startDiag(sb);
  const {data:{session}} = await sb.auth.getSession();
  S.user = session?.user || null;
  // session ouverte mais pas encore vérifiée par code (double authentification, chantier v2 §16) : code demandé avant toute donnée
  if (S.user && await codeNecessaire()){ const u = S.user; S.user = null; render(); afficherCode(u); }
  if (S.user){ $('#app').innerHTML = '<div class="loading"><img src="assets/picto.png" alt="" width="54" height="64"><span>Chargement…</span></div>'; await loadAll(); }
  render();
  if (S.user){ startRealtime(render); bootTrace(); openDeepLink(); }
  sb.auth.onAuthStateChange(async (ev, session) => {
    // (v1.66, relecture B5) autre compte connecté dans un autre onglet : page rechargée (aucune donnée du compte précédent gardée)
    if (ev==='SIGNED_IN' && S.user && session?.user?.id && session.user.id !== S.user.id){ location.reload(); return; }
    if (ev==='SIGNED_IN' && !S.user && !(await codeNecessaire())){ S.user=session.user; await loadAll(); render(); startRealtime(render); openDeepLink(); }
    if (ev==='SIGNED_OUT' && S.user){ S.user=null; location.reload(); }
  });
}

boot();
window.addEventListener('resize', () => ongletsVisibles());   // §12 : flèches des onglets recalculées

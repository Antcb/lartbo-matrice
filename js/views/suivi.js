/**
 * Onglet Suivi : liste des suivis (filtres artiste + statut, export CSV) et espace de prospection.
 * Espace de prospection = la fiche du suivi à gauche (résumé IA, journal, pièces jointes) et, à droite,
 * sans quitter la fiche : les dates de ce suivi (modifiables), la date en négociation, la carte avec
 *  - les dates de l'artiste dans un rayon réglable (0–300 km) autour de la structure, d'aujourd'hui à un an après la date,
 *  - toutes ses dates dans le monde 5 jours avant / après,
 * avec distance et temps de route depuis la structure, et le planning de l'artiste.
 */
import { LOG_ICON, LOG_KINDS, PROSPECT, PROSPECT_LABEL, PROSPECT_OPTS, isOff, stColor } from '../constants.js';
import { lingering, summaryRetryAt } from '../data.js';
import { distKm, routeCached, route } from '../geo.js';
import { relancesAVerifier, suiviClosed, projFilterOk, byId, isDone, tasksOfStructure, urgency, filesOf, lastExchange, linksOfStructure, logsOf, logRealAt, logWhen, eventsOfStructure, placeOfStructure, placeOfSuivi, placeText, projIds, projName, projNames, projectOptions, showCoords, suiviCherche, showPlace, showPlaceNote, showsOfProject, structName, suiviCoords } from '../selectors.js';
import { ENV } from '../config.js';
import { S, localDel, localGet, localSet } from '../state.js';
import { inactiveToggle, dropZone, fileRow, fold, projPicker, stSelect, pstBadge, stBadge, tabsBar, curTab, viewHead } from '../ui/bits.js';
import { cAc, cIn, cSel, projChips } from '../ui/cells.js';
import { acInput } from '../ui/autocomplete.js';
import { dateInput } from '../ui/datefield.js';
import { $, addDays, addMonths, daysBetween, esc, eur, fmtDate, fmtShort, md, period, safeHtml, today, dayOf, fmtTime } from '../utils.js';
import { setMapData } from './booking.js';
import { isDraftLog, relanceHistory } from '../prospection.js';
import { logSource } from '../mailbox.js';
import { ensureTexts, fullTextOf, isMailCopy, mailTextHtml, manualNote, textState } from '../textes-journal.js';

export function viewProspects(){
  if (S.suiviPage){ const p = byId('prospects', S.suiviPage); if (p) return suiviPage(p); S.suiviPage = null; }
  const q = S.search.prospects || '';
  const st = S.suiviStatus || '';
  let rows = S.db.prospects.filter(p => projFilterOk(projIds(p)) && (!st || p.status===st));
  const nClosed = st ? 0 : rows.filter(p=>suiviClosed(p) && !lingering(p.id)).length;
  if (!st && !S.showClosed) rows = rows.filter(p=>!suiviClosed(p) || lingering(p.id));
  if (q) rows = rows.filter(p => suiviCherche(p, q));
  rows = rows.map(p=>({p, last:lastExchange(p)})).sort((a,b)=>(b.last||'').localeCompare(a.last||'') || (b.p.updated_at||'').localeCompare(a.p.updated_at||''));
  return viewHead('Suivi', {
    sub: `${rows.length} suivi${rows.length>1?'s':''}`,
    filters: `<div class="filters">
      ${projPicker(S.projects, {attrs:'data-suivi-filter="project" aria-label="Artiste"', multi:true}) + inactiveToggle()}
      <select class="sel" data-suivi-filter="status" aria-label="Statut"><option value="">Tous les statuts</option>${PROSPECT.map(x=>`<option value="${x}" ${x===st?'selected':''}>${PROSPECT_LABEL[x]}</option>`).join('')}</select>
      <input class="search" type="search" autocomplete="off" spellcheck="false" data-1p-ignore data-lpignore="true" name="recherche-suivi" placeholder="Structure, ville, mot du résumé…" data-search="prospects" value="${esc(q)}"></div>`,
    actions: `${nClosed ? `<button class="btn" data-act="toggleClosed" aria-pressed="${!!S.showClosed}">${S.showClosed?'Masquer':'Afficher'} les suivis clos (${nClosed})</button>` : ''}
      <button class="btn" data-act="exportSuivis">Exporter</button>
      <button class="btn primary" data-act="newProspect">Nouveau suivi</button>`})
  + relancesPanel()
  + `<div class="tbl-wrap"><table><thead><tr><th>Structure</th><th>Artiste(s)</th><th>Statut</th><th>Dernier échange</th><th class="num">Journal</th><th class="num">Fichiers</th><th>Résumé</th></tr></thead><tbody>
    ${rows.slice(0,500).map(({p,last})=>{ const s=byId('structures',p.structure_id);
      return `<tr class="click ${lingering(p.id)?'leaving':''}" data-act="openSuivi" data-id="${p.id}"><td><b>${esc(s?.name||p.name)}</b><span class="sub">${esc([s?.city, s?.department_code && '('+s.department_code+')'].filter(Boolean).join(' '))}</span></td>
      <td>${esc(projNames(p))}</td><td>${pstBadge(p.status)}</td>
      <td class="nowrap">${last?fmtDate(last):'<span class="muted">—</span>'}</td><td class="num">${logsOf(p.id).length||''}</td><td class="num">${filesOf(p.id).length||''}</td>
      <td class="muted" style="min-width:280px">${esc((p.summary||p.content_md||'').replace(/\*\*/g,'').replace(/\n/g,' ').slice(0,200))}</td></tr>`;}).join('') || '<tr><td colspan="7" class="empty">Aucun suivi.</td></tr>'}
    </tbody></table></div>`;
}

/** (v1.82, Priorité 15) Relances à vérifier : accès permanent de l'équipe, même si la notification est coupée dans les préférences
 *  (décision d'Anthony du 02/12/2026, 17 h 48) ; « Rétablir… » = même fenêtre que depuis la cloche (mailbox.js restoreRelancesAsk) */
function relancesPanel(){
  const rv = relancesAVerifier(); if (!rv.length) return '';
  return `<div class="panel pad mb" id="relances-a-verifier"><h3 class="panel-title">Relances à vérifier (${rv.length})</h3>
    <p class="help mb">Relances annulées par un mail rattaché depuis à un autre suivi. Visibles par toute l’équipe, même si la notification est coupée dans les préférences.</p>
    <div class="tbl-wrap"><table><thead><tr><th>Suivi</th><th>Message</th><th>Signalé le</th><th class="num">Relances annulées</th><th></th></tr></thead><tbody>
    ${rv.map(({n, pid, p, nb}) => `<tr data-relance="${esc(n.id)}"><td><b>${esc(p ? (byId('structures', p.structure_id)?.name || p.name || 'Suivi') : 'Suivi introuvable')}</b></td>
      <td>${esc(n.body || n.title || '')}</td><td class="nowrap">${n.created_at ? fmtDate(dayOf(n.created_at)) : ''}</td><td class="num">${nb}</td>
      <td class="nowrap">${p ? `<button class="btn sm" data-act="openSuivi" data-id="${esc(pid)}">Ouvrir le suivi</button> ` : ''}<button class="btn sm primary" data-act="restoreRelances" data-id="${esc(n.id)}">Rétablir…</button></td></tr>`).join('')}
    </tbody></table></div></div>`;
}

/** Fiche de suivi : résumé (IA) en haut, puis journal des échanges, pièces jointes et notes.
 *  Utilisée dans l'espace de prospection (page) et dans l'onglet Suivi d'une structure. */
export function suiviCard(p, {page=false}={}){
  const logs = logsOf(p.id), files = filesOf(p.id);
  ensureTexts(p.id);   // (v1.66) textes complets manquants : lus en arrière-plan, puis affichés
  const contacts = linksOfStructure(p.structure_id);
  const summary = `
      <div class="suivi-block summary-block"><h3 class="block-title">Résumé des échanges
        <span class="spacer"></span>
        <button class="btn sm" data-act="aiSummary" data-id="${p.id}" title="Résumé automatique à partir du journal, des notes et des PDF">Mettre à jour avec l'IA</button>
        <button class="btn sm ghost" data-act="editText" data-id="${p.id}" data-f="summary">Modifier</button>
        <button class="btn sm ghost" data-act="copyForAi" data-id="${p.id}" title="Copie le suivi pour le coller dans ChatGPT">Copier pour ChatGPT</button></h3>
        ${(at => at ? `<p class="help m0 mb-sm">⏳ L’IA était saturée : nouvel essai automatique vers ${new Date(at).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}.</p>` : '')(summaryRetryAt(p.id))}
        <div class="md">${md(p.summary) || '<span class="muted">Pas encore de résumé.</span>'}</div></div>`;
  const d = logDraft(p.id);
  // Fil du suivi : échanges et pièces jointes mêlés, du plus récent au plus ancien (v1.65 : heure réelle, ordre stable — selectors.js logOrder).
  // Un .eml et ses pièces (clé « msgid:<Message-ID> » et « …:pj:<n> » de l'entrée) s'affichent AVEC leur mail, à sa date ; les autres
  // fichiers gardent leur jour d'enregistrement.
  const keyOf = f => String(f.import_key || '').replace(/:pj:\d+$/, '');
  const byKey = new Map(logs.filter(l => /^msgid:</.test(l.import_key || '')).map(l => [l.import_key, l]));
  const withLog = new Map();
  for (const f of files){ const l = byKey.get(keyOf(f)); if (l) withLog.set(l.id, [...(withLog.get(l.id) || []), f]); }
  const loose = files.filter(f => !byKey.has(keyOf(f)));
  const thread = [...logs.map((l, i) => ({log:l, at:l.date || '0000', t:logWhen(l), i})),
                  ...loose.map(f => ({file:f, at:dayOf(f.created_at) || '0000', t:Date.parse(f.created_at || '') || null, i:-1}))]
    .sort((a, b) => b.at.localeCompare(a.at) || (a.t === b.t ? 0 : a.t == null ? -1 : b.t == null ? 1 : b.t - a.t)
      || (a.i >= 0 && b.i >= 0 ? a.i - b.i : a.i >= 0 ? -1 : b.i >= 0 ? 1 : String(b.file.id).localeCompare(String(a.file.id))));
  const tasks = suiviTasks(p);
  const tasksHTML = `<div class="suivi-block"><h3 class="block-title">Tâches <span class="count">${tasks.filter(t=>!isDone(t)).length}</span><span class="spacer"></span>
      <button type="button" class="btn sm" data-act="wsTask" data-id="${p.id}">Nouvelle tâche</button></h3>
      ${tasks.length ? `<div class="mini-tasks">${tasks.map(t => { const u = urgency(t); return `<div class="mini-task ${isDone(t)?'done':''} ${lingering(t.id)?'leaving':''}">
        <input type="checkbox" data-act="toggleTask" data-id="${t.id}" ${t.status==='Done'?'checked':''} aria-label="Marquer comme faite">
        ${cIn('tasks',t.id,'title',t.title,'text','aria-label="Nom de la tâche"')}
        ${cIn('tasks',t.id,'deadline',t.deadline,'date')}
        ${u?`<span class="urg ${u.cls}">${esc(u.label)}</span>`:'<span></span>'}
        <button type="button" class="btn sm ghost" data-act="editTask" data-id="${t.id}">Détails</button>${t.auto_kind==='relance_tel' && !isDone(t) && !suiviClosed(p) ? `<button type="button" class="btn sm ghost danger" data-act="noAnswerClose" data-id="${t.id}">Pas de réponse : clore</button>` : ''}</div>`; }).join('')}</div>` : '<p class="muted m0">Aucune tâche liée à ce suivi.</p>'}</div>`;
  const journal = `
      <div class="suivi-block"><h3 class="block-title">Journal des échanges <span class="count">${logs.length}</span>${files.length?` <span class="muted" style="font-weight:500;font-size:13px">· ${files.length} pièce${files.length>1?'s':''} jointe${files.length>1?'s':''}</span>`:''}</h3>
        <form class="log-form" data-logform="${p.id}">
          ${dateInput(d.date || today(), 'name="date"')}
          <select name="kind" class="sel" aria-label="Type d'échange">${LOG_KINDS.map(k=>`<option ${k===d.kind?'selected':''}>${k}</option>`).join('')}</select>
          <input name="who" class="inp" placeholder="Interlocuteur" list="dl-who-${p.id}" aria-label="Interlocuteur" autocomplete="off" value="${esc(d.who||'')}">
          <datalist id="dl-who-${p.id}">${contacts.map(c=>`<option value="${esc(c.display_name)}">`).join('')}</datalist>
          <textarea name="body" placeholder="Notes de l'échange… (gardées en brouillon tant que tu ne les ajoutes pas)" aria-label="Notes">${esc(d.body||'')}</textarea>
          <div class="log-actions"><button class="btn primary sm">Ajouter au journal</button>${d.body||d.who?'<span class="draft-note">Brouillon enregistré</span><button type="button" class="btn sm ghost" data-act="clearLogDraft" data-id="'+p.id+'">Effacer le brouillon</button>':''}</div>
        </form>
        <div class="log-attach">${dropZone({prospect_id:p.id})}<button type="button" class="btn sm ghost" data-act="findMail" data-id="${p.id}" title="Si le glisser depuis Apple Mail ne transmet pas le mail : le retrouver par son objet et le choisir">Retrouver un mail dans la messagerie</button></div>
        ${thread.map(x => x.file ? `<div class="log log-file">
          <div class="log-head">📎 ${x.at !== '0000' ? `<b>${fmtDate(x.at)}</b> · ` : ''}Pièce jointe<span class="spacer"></span></div>${fileRow(x.file)}</div>`
          : `<div class="log">
          <div class="log-head">${LOG_ICON[x.log.kind]||'📝'} <b>${x.log.date?fmtDate(x.log.date):'Sans date'}</b>${logRealAt(x.log) ? ` <span class="muted">${fmtTime(logRealAt(x.log))}</span>` : ''}${x.log.contact_name?' · '+esc(x.log.contact_name):''}
            <span class="spacer"></span>${readBtn(x.log)}${isDraftLog(x.log) ? `<button type="button" class="btn sm" data-act="markLogSent" data-id="${x.log.id}" title="Le mail est parti depuis Gmail : le noter envoyé aujourd’hui">Marquer envoyé</button>` : ''}<button type="button" class="btn sm ghost" data-act="editLog" data-id="${x.log.id}">Modifier</button>
            <button type="button" class="btn icon sm ghost danger" data-act="delLog" data-id="${x.log.id}" aria-label="Supprimer l'entrée">✕</button></div>
          ${logBody(x.log)}${(withLog.get(x.log.id) || []).map(f => fileRow(f)).join('')}</div>`).join('') || '<div class="muted">Aucun échange enregistré.</div>'}
      </div>`;
  const side = `
      <div class="suivi-block"><h3 class="block-title">Autres notes <button class="btn sm ghost" data-act="editText" data-id="${p.id}" data-f="content_md">Modifier</button></h3>
        <div class="md">${md(p.content_md) || '<span class="muted">—</span>'}</div></div>`;
  const head = `<div class="suivi-head">
      ${projChips('prospects', p)}
      <span class="sel-wrap">${cSel('prospects',p.id,'status',p.status,PROSPECT_OPTS,false)}</span>
      <span class="muted">Dernier échange : ${lastExchange(p)?fmtDate(lastExchange(p)):'—'}</span>
      <span class="spacer"></span>
      ${p.mail_thread_id ? `<span class="muted mail-state">✉️ ${p.mail_sent_at ? `Prospection envoyée le ${fmtDate(p.mail_sent_at)}` : `Prospection en brouillon${p.mail_log_id && byId('prospect_logs', p.mail_log_id) ? ` <button class="btn sm" data-act="markLogSent" data-id="${p.mail_log_id}">Marquer envoyé</button>` : ''}`}${p.relances ? ` · ${p.relances} relance${p.relances>1?'s':''}${(h => h.length ? ' (' + h.map(fmtDate).join(', ') + ')' : '')(relanceHistory(p).relances)}` : ''}</span>
        ${suiviClosed(p) ? '' : `<button class="btn sm" data-act="relance" data-id="${p.id}">Relance</button>`}` : ''}
      ${page ? '' : `<button class="btn sm" data-act="openSuivi" data-id="${p.id}">Ouvrir avec planning et carte</button>`}
      <button class="btn sm ghost danger" data-act="delProspect" data-id="${p.id}">Supprimer</button>
    </div>`;
  if (page) return `<div class="panel suivi ${lingering(p.id)?'leaving':''}" id="pr-${p.id}">${head}${summary}${tasksHTML}${journal}${side}</div>`;
  return `<div class="panel suivi ${lingering(p.id)?'leaving':''}" id="pr-${p.id}">${head}${summary}${tasksHTML}<div class="suivi-grid"><div>${journal}</div><div>${side}</div></div></div>`;
}

/** Brouillon des notes d'échange d'un suivi (gardé dans le navigateur jusqu'à l'ajout au journal) */
/** Texte d'une entrée du journal ; un mail envoyé depuis la Matrice garde sa mise en forme */
const EXTRAIT = {lecture: 'lecture du texte complet…', reserve: 'texte complet réservé au compte d’Anthony (boîte anthony@)',
  inaccessible: 'texte complet inaccessible depuis ce compte', introuvable: 'texte complet introuvable'};
/**
 * Accès à la source d'une entrée mail (v1.66.1, décision d'Anthony du 21/11/2026) :
 *  - texte intégral affiché + mail synchronisé : lien discret « Ouvrir le mail d'origine » (message exact dans la messagerie : pièces
 *    jointes, images, adresses des liens) ;
 *  - texte intégral affiché + mail importé seul : rien (le .eml et ses pièces jointes restent affichés dans l'entrée) ;
 *  - entrée marquée « Extrait » : « Lire en entier » (v1.65).
 */
function readBtn(l){
  const src = logSource(l);
  if (!src.any) return '';
  if (isMailCopy(l) && fullTextOf(l)) return src.synced
    ? `<button type="button" class="btn sm ghost" data-act="readLog" data-id="${l.id}" title="Ouvre ce message dans la messagerie : pièces jointes, images et liens">Ouvrir le mail d’origine</button>` : '';
  return `<button type="button" class="btn sm" data-act="readLog" data-id="${l.id}" title="Ouvre le message complet (conversation de la messagerie, ou .eml joint au suivi)">Lire en entier</button>`;
}

function logBody(l){
  // (v1.66) copie d'un mail (synchronisé ou importé) : en-tête puis texte INTÉGRAL du message, sans l'historique cité, sans limite ;
  // source introuvable ou réservée : texte actuel, signalé « Extrait » avec la raison
  if (isMailCopy(l)){
    const full = fullTextOf(l), body = String(l.body || '');
    // note manuelle (texte ajouté ou modifié à la main) : affichée à part, au-dessus du mail (décision d'Anthony du 20/11/2026)
    const note = full ? manualNote(l, full) : '';
    if (full) return `<div class="md">${md(l.author === 'Messagerie' ? body.split('\n')[0] : body.split('\n\n')[0])}</div>`
      + (note ? `<div class="log-note"><p class="muted small log-note-titre">Note</p><div class="md">${md(note)}</div></div>` : '')
      + `<div class="mail-text">${mailTextHtml(full)}</div>`;
    const why = EXTRAIT[textState(l.id)];
    return `<div class="md">${md(body)}</div>${why ? `<p class="muted small log-extrait">Extrait — ${esc(why)}</p>` : ''}`;
  }
  if (!l.body_html) return `<div class="md">${md(l.body)}</div>`;
  const head = String(l.body || '').split('\n\n')[0];
  return `<div class="md">${md(head)}</div><div class="log-mail">${safeHtml(l.body_html)}</div>`;
}

// Brouillon du journal : clés séparées par environnement (js/storage.js) ; en plus, un brouillon marqué d'un autre environnement
// est effacé, jamais repris (un ancien brouillon sans marque est celui de la production), comme ui/drafts.js.
export function logDraft(pid){
  S.logDrafts ||= {};
  if (!S.logDrafts[pid]){
    let d = {}; try { d = JSON.parse(localGet('logdraft.'+pid) || '{}') || {}; } catch(e){ d = {}; }
    const {env, ...rest} = d;
    if ((env || 'prod') !== ENV){ localDel('logdraft.'+pid); S.logDrafts[pid] = {}; } else S.logDrafts[pid] = rest;
  }
  return S.logDrafts[pid];
}
export function setLogDraft(pid, d){ S.logDrafts ||= {}; S.logDrafts[pid] = d; localSet('logdraft.'+pid, JSON.stringify({...d, env: ENV})); }
export const hasLogDraft = pid => { const d = logDraft(pid); return !!((d.body||'').trim() || (d.who||'').trim()); };

/** Tâches d'un suivi : même structure (et même artiste si la tâche en a un) ; terminées masquées sauf pendant 5 s */
export function suiviTasks(p){
  const ids = projIds(p);
  const linked = S.db.tasks.filter(t => t.prospect_id === p.id);
  const byStruct = p.structure_id ? tasksOfStructure(p.structure_id).filter(t => !t.prospect_id && /^booking$/i.test(t.department || '') && (!projIds(t).length || projIds(t).some(x => ids.includes(x)))) : [];
  return [...linked, ...byStruct].filter(t => !isDone(t) || lingering(t.id))
    .slice().sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999'));
}

/** Dates rattachées à un suivi : liées explicitement, ou même structure et même artiste */
export function showsOfSuivi(p){
  const ids = projIds(p);
  return S.db.shows.filter(s => !s.archived_at && (s.prospect_id === p.id || (p.structure_id && s.structure_id === p.structure_id && ids.includes(s.project_id))))   // liste de travail : sans les dates archivées (v1.60.3)
    .sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
}

/* ------------------------------------------------------------------ Espace de prospection */
function suiviPage(p){
  const st = byId('structures', p.structure_id);
  const ids = projIds(p);
  const proj = ids.includes(S.wsProject) ? S.wsProject : ids[0] || null;
  const linked = showsOfSuivi(p);
  // date en négociation : celle tapée, sinon la prochaine date déjà posée pour ce suivi
  if (S.wsTarget === undefined || S.wsFor !== p.id){
    S.wsFor = p.id;
    S.wsTarget = (linked.find(s => s.date >= today() && !isOff(s.status) && (!proj || s.project_id===proj)) || linked.find(s => !isOff(s.status)))?.date || null;
  }
  const contacts = linksOfStructure(p.structure_id);
  return `<button class="btn ghost back" data-act="closeSuivi">← Suivi</button>
  ${viewHead(esc(st?.name || 'Nouveau suivi'), {sub: esc([st?.city, st?.department_code && '('+st.department_code+')', st?.country && st.country!=='France' ? st.country : ''].filter(Boolean).join(' ')),
    actions: `${st?`<button class="btn" data-act="openStructure" data-id="${st.id}">Fiche structure</button>`:''}
      <button class="btn" data-act="wsTask" data-id="${p.id}">Nouvelle tâche</button>
      <button class="btn primary" data-act="wsShow" data-id="${p.id}" ${st?'':'disabled title="Choisis d’abord la structure"'}>Poser une date</button>`})}
  <div class="panel pad ws-who">
    <div class="field"><label>Structure</label>${cAc('structures','prospects',p.id,'structure_id',p.structure_id,{create:true, activeOnly:true, placeholder:'Chercher ou créer la structure (salle, festival…)'})}</div>
    <div class="field"><label>Contacts de la structure</label><div class="proj-chips">${contacts.map(c=>`<a href="#" class="chip" data-act="editContact" data-id="${c.id}" style="padding-right:10px">${esc(c.display_name)}</a>`).join('')}
      ${st?`<button type="button" class="btn sm" data-act="newContactFor" data-id="${st.id}">+ Contact</button>`:'<span class="muted">Choisis la structure</span>'}</div></div>
    ${lieuField(p)}
  </div>
  <div class="workspace">
    <div>${suiviCard(p, {page:true})}</div>
    <aside class="side">${sidePanel(p, st, proj, linked)}</aside>
  </div>`;
}

/**
 * Lieu du suivi (v1.60.2 ; v1.77, point 12 — demande d'Anthony du 30/11/2026) : par défaut, seulement les salles et festivals de la
 * fiche de la structure suivie (leurs propres adresse et ville) ; « Rechercher un autre lieu ou une ville » ouvre la recherche élargie
 * (salle, festival, adresse, ville seule). Sans lieu : « Lieu à confirmer » — la carte part provisoirement de la structure — avec
 * « Le concert a lieu à cette adresse » et « Choisir le lieu du concert ». Seul un choix modifie le lieu (events.js).
 */
function lieuField(p){
  const pl = placeOfSuivi(p), lieuTxt = pl ? (pl.venue || pl.address || pl.city) : '', st = byId('structures', p.structure_id);
  const evs = st ? eventsOfStructure(st.id) : [], large = S.lieuLarge === p.id;
  const chercher = `<button type="button" class="btn sm" data-act="suiviLieuLarge" data-id="${p.id}">Rechercher un autre lieu ou une ville</button>`;
  const champ = large
    ? `${acInput('lieuxLarge', {value: lieuTxt, text: lieuTxt, attrs: `data-suivi-lieu="${p.id}" aria-label="Rechercher un autre lieu ou une ville"`, inputAttrs: 'data-lieu-large="1"',
        placeholder: 'Chercher une salle, un festival, une adresse ou une ville…'})}
      <p class="help mb-sm">Recherche élargie : rien n’est modifié tant que tu ne choisis pas une ligne.
        <button type="button" class="btn sm ghost" data-act="suiviLieuLocal" data-id="${p.id}">Revenir aux lieux de la structure</button></p>`
    : !st ? '<p class="help mb-sm">Choisis d’abord la structure suivie.</p>'
    : evs.length
      ? `${acInput('lieuxStructure', {value: lieuTxt, text: lieuTxt, attrs: `data-suivi-lieu="${p.id}" aria-label="Lieu du concert"`, boxAttrs: `data-structure="${st.id}"`,
          placeholder: `Salles et festivals de ${st.name}…`})}
        <p class="help mb-sm">${evs.length} salle${evs.length > 1 ? 's' : ''} ou festival${evs.length > 1 ? 's' : ''} enregistré${evs.length > 1 ? 's' : ''} sur la fiche de ${esc(st.name)}. ${chercher}</p>`
      : `<p class="help mb-sm">Aucune salle ni aucun festival n’est enregistré sur la fiche de ${esc(st.name)}. ${chercher}</p>`;
  let etat = '';
  if (pl){
    const aPreciser = !!pl.venue && !pl.address;
    etat = `<p class="help mb-sm">${esc(placeText(pl))}${aPreciser ? ' · <span class="warn-txt">Adresse du lieu à préciser</span>' : ''}${pl.lat == null ? ' · <span class="warn-txt">non localisé : choisis le lieu, sa ville ou son adresse dans la liste</span>' : ''}
      <button type="button" class="btn sm ghost" data-act="suiviLieuClear" data-id="${p.id}">Retirer le lieu</button></p>`;
  } else if (st && st.lat != null && st.lng != null){
    etat = `<div class="help mb-sm" data-lieu-a-confirmer><b class="warn-txt">Lieu à confirmer</b> : la carte utilise provisoirement la localisation de la structure
      (${esc(placeText(placeOfStructure(st)) || st.name)}). Le concert y a-t-il lieu ?
      <div class="proj-chips mt-sm"><button type="button" class="btn sm primary" data-act="suiviLieuStructure" data-id="${p.id}">Le concert a lieu à cette adresse</button>
        <button type="button" class="btn sm" data-act="suiviLieuChoisir" data-id="${p.id}">Choisir le lieu du concert</button></div></div>`;
  } else etat = '<p class="help mb-sm">Sans lieu choisi, la carte part de la structure (non localisée : ajoute son adresse dans la fiche structure).</p>';
  return `<div class="field"><label>Lieu du concert (si différent de la structure)</label>${champ}${etat}</div>`;
}

const addD = addDays, addY = (d, n) => addMonths(d, 12 * n);   // fonctions officielles (§1.6) : 29/02 + 1 an → 28/02

function sidePanel(p, st, proj, linked){
  const ids = projIds(p);
  // Dates sans suite, annulées ou d'un artiste qui n'est pas dans ce suivi : repliées
  const active = linked.filter(s => !isOff(s.status) && ids.includes(s.project_id)), others = linked.filter(s => !active.includes(s));
  const linkedRow = s=>`<div class="plan-row ${s.date===S.wsTarget?'target':''}" data-id="${s.id}"><span class="d">${period(s)}<br><span class="muted" style="font-weight:400">${s.date?s.date.slice(0,4):''}</span></span>
      <span><b>${esc(projName(s.project_id))}</b> <span class="muted">${esc(s.venue)}</span><br>${stSelect(s)} ${s.fee_ht?`<b class="fee-tag">${eur(s.fee_ht)} HT</b>`:''}${lieuAConfirmerBtn(s)}</span>
      <span style="display:flex;gap:4px;flex-direction:column;align-items:flex-end"><button type="button" class="btn sm" data-act="editShow" data-id="${s.id}">Modifier</button>
        ${s.date && s.date!==S.wsTarget?`<button type="button" class="btn sm ghost" data-act="wsSetTarget" data-d="${s.date}">Centrer</button>`:''}
        ${s.prospect_id===p.id?`<button type="button" class="btn sm ghost" data-act="detachShow" data-id="${s.id}" data-p="${p.id}" title="Retire seulement le lien avec ce suivi : rien n’est supprimé">Détacher du suivi</button>`:''}</span></div>`;
  const linkedHTML = `<div class="panel pad"><h3 class="block-title">Dates de ce suivi <span class="count">${active.length}</span></h3>
    ${active.map(linkedRow).join('') || '<p class="muted mb-sm">Aucune date en cours pour ce suivi.</p>'}
    ${others.length ? fold('suivi-others', 'Sans suite, annulées ou autres artistes', others.map(linkedRow).join(''), {count: others.length}) : ''}
    <div class="field mt-sm"><label>Rattacher une date existante</label>${acInput('shows', {attrs:`data-link-show="${p.id}"`, placeholder:'Chercher une date (artiste, lieu, date)…'})}</div></div>`;
  if (!ids.length) return linkedHTML + `<div class="panel pad"><p class="muted m0">Ajoute l'artiste concerné (+ Projet) pour voir son planning et ses dates autour.</p></div>`;
  const target = S.wsTarget;
  const R = S.wsRadius ?? 200;
  // repère de la carte (v1.60.2) : le lieu choisi pour ce suivi, sinon la structure
  const here = suiviCoords(p), pl = placeOfSuivi(p);
  const shows = showsOfProject(proj).filter(s => s.date && !isOff(s.status) && !s.archived_at).sort((a,b)=>a.date.localeCompare(b.date));
  const now = today();
  // ±5 jours autour de la date, partout dans le monde
  const around = target ? shows.filter(s => Math.abs(daysBetween(target, s.date)) <= 5) : [];
  // rayon autour de la structure, d'aujourd'hui à un an après la date
  const until = target ? addY(target, 1) : addY(now, 1);
  const inRadius = here ? shows.filter(s => s.date >= now && s.date <= until && !around.includes(s) && showCoords(s) && distKm(here, showCoords(s)) <= R) : [];
  const shown = target ? [...around, ...inRadius] : shows.filter(s => s.date >= now && s.date <= until);
  const pts = shown.map(s => { const c = showCoords(s); return c && {lat:c[0], lng:c[1], color:stColor(s.status), big:(s.status||'').startsWith('Confirmée'), showId:s.id, from: here,
    // v1.77 (point 12) : « Lieu à confirmer » cliquable aussi dans la bulle de la carte du suivi
    label:`<b>${esc(s.venue)}</b><br>${fmtDate(s.date)} — ${esc(s.city||'')}<br>${esc(s.status)}${showPlace(s).state === 'inherited' ? '<br>' + lieuAConfirmerBtn(s)
      : showPlaceNote(s) ? `<br><span class="warn-txt">${esc(showPlaceNote(s))}</span>` : ''}`}; }).filter(Boolean);
  if (here) pts.push({lat:here[0], lng:here[1], color:'#FFFFFF', ring:true, big:true, label:`<b>${esc(pl?.venue || pl?.address || st?.name || '')}</b>${pl && st ? `<br>${esc(st.name)}` : ''}<br>Date en négociation${target?' : '+fmtDate(target):''}`});
  setMapData({points: pts, key:`ws|${p.id}|${proj}|${target}|${R}`, circle: here && target ? {center: here, km: R} : null,
    fitTo: here ? [here, ...pts.map(x=>[x.lat,x.lng])] : null, zoom:7});
  // distances routières en arrière-plan pour les listes
  if (here){ const todo = shown.filter(s => showCoords(s) && !routeCached(here, s)).slice(0, 25);
    if (todo.length) Promise.all(todo.map(s=>route(here, s))).then(()=>{ if (S.suiviPage===p.id){ const el = $('#ws-lists'); if (el) el.innerHTML = lists(around, inRadius, here, target, R, until, !!pl); } }); }
  const busy = target ? shows.filter(s => s.date <= target && (s.date_end||s.date) >= target && !(s.structure_id===p.structure_id)) : [];
  return linkedHTML + `
    ${ids.length>1 ? `<div class="seg" role="tablist">${ids.map(id=>`<button class="btn ${id===proj?'on':''}" data-act="wsProject" data-id="${id}" aria-pressed="${id===proj}">${esc(projName(id))}</button>`).join('')}</div>` : ''}
    <div class="panel pad">
      <div class="target-row"><label class="block-title m0">Date en négociation</label>
        ${dateInput(target, 'data-ws-target="1"')}
        ${target?`<button class="btn sm ghost" data-act="wsClear">Effacer</button>`:''}</div>
      <div class="target-row mt-sm"><label class="block-title m0" for="ws-radius">Rayon</label>
        <input id="ws-radius" type="range" min="0" max="300" step="10" value="${R}" data-ws-radius="1" aria-label="Rayon en kilomètres"><b class="num" id="ws-radius-v">${R} km</b></div>
      ${target ? (busy.length ? `<p class="target-msg busy">${esc(projName(proj))} n'est pas libre le ${fmtDate(target)} : ${busy.map(s=>`${esc(s.venue)} (${esc(s.status)})`).join(', ')}</p>`
                                : `<p class="target-msg free">${esc(projName(proj))} est libre le ${fmtDate(target)}.</p>`)
               : '<p class="help mt-sm">Indique la date demandée : la carte montre ses dates 5 jours avant / après, et celles dans le rayon jusqu’à un an après.</p>'}
    </div>
    <div class="map-box"><div id="map-slot" role="region" aria-label="Carte des dates de l'artiste"></div></div>
    ${target ? `<div id="ws-lists">${lists(around, inRadius, here, target, R, until, !!pl)}</div>` : ''}
    <div class="panel pad"><h3 class="block-title">Planning de ${esc(projName(proj))} <span class="muted" style="font-weight:500">${target?'45 jours autour de la date':'12 prochains mois'}</span></h3>
      <div class="planning">${(target ? shows.filter(s => Math.abs(daysBetween(target, s.date)) <= 45) : shows.filter(s => s.date >= now && s.date <= until)).map(s => `<div class="plan-row ${target && Math.abs(daysBetween(target, s.date))<=2 ? 'target':''}" data-act="editShow" data-id="${s.id}" style="cursor:pointer">
          <span class="d">${period(s)}</span><span><b>${esc(s.venue)}</b> <span class="muted">${esc(s.city||'')}</span>${s.fee_ht?` <span class="fee-tag">${eur(s.fee_ht)} HT</span>`:''}</span>${stSelect(s)}</div>`).join('') || '<p class="muted">Aucune date sur cette période.</p>'}</div>
    </div>`;
}

/** « Lieu à confirmer » d'une date (v1.77, point 12) : cliquable — explication et deux actions (actions.js lieuAConfirmer) */
const lieuAConfirmerBtn = s => showPlace(s).state === 'inherited'
  ? ` <button type="button" class="btn sm ghost warn-txt" data-act="lieuAConfirmer" data-id="${s.id}" title="La carte utilise provisoirement la localisation de la structure : confirmer ou choisir le lieu du concert">Lieu à confirmer</button>` : '';

function distCell(s, here){
  // localisation de la date (07/11/2026) : manquante signalée ; héritée de la structure : distance donnée, « lieu à confirmer »
  const {coords: c, state} = showPlace(s); if (!c) return '<span class="warn-txt">localisation manquante</span>';
  if (!here) return '';
  const r = routeCached(here, s), tbc = state === 'inherited' ? '<br>' + lieuAConfirmerBtn(s) : '';
  return (r && !r.error ? `<b>${r.km} km</b><br><span class="muted">${r.time}</span>` : `${Math.round(distKm(here, c))} km<br><span class="muted">à vol d'oiseau</span>`) + tbc;
}

function lists(around, inRadius, here, target, R, until, ownPlace=false){
  const row = s => { const d = daysBetween(target, s.date);
    return `<li><span>${stBadge(s.status)} <b>${esc(s.venue)}</b> · ${esc(s.city||'')}<br><span class="muted">${period(s)} ${s.date.slice(0,4)} (${d===0?'même jour':d>0?'J+'+d:'J'+d})${s.fee_ht?' · '+eur(s.fee_ht)+' HT':''}</span></span>
      <span class="num" style="text-align:right">${distCell(s, here)}</span></li>`; };
  return `<div class="panel pad near-list"><h3 class="block-title">5 jours avant / après <span class="count">${around.length}</span></h3>
      ${around.length ? `<ul>${around.map(row).join('')}</ul>` : '<p class="muted m0">Aucune date entre le '+fmtDate(addD(target,-5))+' et le '+fmtDate(addD(target,5))+'.</p>'}
    </div>
    <div class="panel pad near-list"><h3 class="block-title">Dans un rayon de ${R} km jusqu’au ${fmtDate(until)} <span class="count">${inRadius.length}</span></h3>
      ${!here ? (ownPlace ? '<p class="muted m0">Le lieu de ce suivi n’est pas localisé : choisis-le ou choisis son adresse dans la liste « Lieu du concert ».</p>'
          : '<p class="muted m0">Cette structure n’a pas de ville localisée : ajoute son adresse dans la fiche structure.</p>')
        : inRadius.length ? `<ul>${inRadius.map(row).join('')}</ul>` : '<p class="muted m0">Aucune date dans ce rayon sur la période.</p>'}
    </div>`;
}

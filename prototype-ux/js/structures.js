// MATRICE — prototype V9 : Répertoire › Structures (données fictives, aucune connexion).
// Référence fonctionnelle lue en lecture seule sur main : js/views/structures.js (liste, recherche, « Autour de », types, inactives,
// fiche et ses onglets Accueil, Suivi, Dates, Tâches, Festivals / salles, Coordonnées administratives ; fonction d'un contact dans une structure),
// js/forms.js (editStructure, structFormFields, saveStructure, eventFields), js/actions.js (setStructureInactive, toggleInactiveStructs),
// js/constants.js (STRUCT_TAGS, EVENT_KINDS, PRICING). Données : js/repertoire.js (commun à Booking et Suivi).
(() => {
  'use strict';
  const X = () => window.MX, R = () => window.MATRICE_REPERTOIRE, BK = () => window.MATRICE_BOOKING, SVM = () => window.MATRICE_SUIVI;
  const TODAY = '2026-11-27';
  const ADMIN_FIELDS = [   // structures.js de main
    ['legal_name', 'Raison sociale'], ['legal_form', 'Forme juridique'], ['siret', 'SIRET'], ['ape', 'Code APE / NAF'], ['rna', 'N° RNA (association)'],
    ['vat', 'N° TVA intracommunautaire'], ['licence', 'Licence(s) d’entrepreneur de spectacles'],
    ['address', 'Adresse du siège', true], ['postal_code', 'Code postal'], ['city', 'Ville'], ['country', 'Pays'],
    ['vat_subject', 'Soumise à la TVA (Oui / Non)'],
    ['signatory', 'Représenté·e par (nom)'], ['signatory_role', 'Qualité (président·e, directeur·rice…)'],
    ['signatory_phone', 'Téléphone du signataire'], ['signatory_email', 'Mail du signataire'],
    ['email', 'Mail administratif'], ['phone', 'Téléphone administratif'], ['billing_email', 'Mail de facturation'],
    ['notes', 'Remarques pour les contrats', true],
  ];
  const TABS = [['home', 'Accueil'], ['suivi', 'Suivi'], ['dates', 'Dates'], ['tasks', 'Tâches'], ['events', 'Festivals / salles'], ['admin', 'Coordonnées administratives']];
  const ST = { view: null, q: '', tags: [], near: null, nearCity: '', nearKm: 50, showInactive: false, open: null, tab: 'home', closedOpen: false, offOpen: false, editRole: null, edit: null, dirty: false, linger: {} };

  // ───────────────────────── Sélecteurs (selectors.js de main)
  const byId = id => R().STRUCTURES.find(s => s.id === id);
  const isInactive = s => !!s?.inactive_at;
  const contactById = id => R().CONTACTS.find(c => c.id === id);
  const linksOfStructure = sid => R().LINKS.filter(l => l.structure_id === sid).map(l => contactById(l.contact_id)).filter(Boolean);
  const linkRole = (cid, sid) => R().LINKS.find(l => l.contact_id === cid && l.structure_id === sid)?.role || null;
  const linksOfContact = cid => R().LINKS.filter(l => l.contact_id === cid).map(l => byId(l.structure_id)).filter(Boolean);
  const eventsOfStructure = sid => R().EVENTS.filter(e => e.structure_id === sid);
  const prospectsOf = sid => SVM().DB.prospects.filter(p => p.structure_id === sid);
  const showsOf = sid => BK().DB.shows.filter(s => s.structure_id === sid);
  const tasksOf = sid => { const ps = prospectsOf(sid).map(p => p.id); return SVM().DB.tasks.filter(t => ps.includes(t.prospect_id) || t.structure_id === sid); };
  const refRoles = c => (c.roles || []).filter(r => r !== '★').join(', ');
  const norm = t => X().norm(String(t || ''));
  const isDone = t => t.status === 'Done' || t.status === 'Cancelled';
  const lingering = id => (ST.linger[id] || 0) > Date.now();
  const touchLinger = id => { ST.linger[id] = Date.now() + 5000; setTimeout(() => { if (X().S.tab === 'structures') X().renderMain(); }, 5050); };
  const sim = m => X().toast(m, 'info');
  // V9.1 : identité (monogramme), localisation (carte de repère), relation (dates, échanges)
  const initials = n => (String(n).replace(/[’']/g, ' ').split(/[\s-]+/).filter(w => w && !/^(le|la|les|l|de|des|du|d|et|à|au|aux)$/i.test(w)).slice(0, 2).map(w => w[0]).join('') || String(n)[0] || '?').toUpperCase();
  const mono = (s, big = false) => `<span class="stc-mono ${big ? 'big' : ''} ${isInactive(s) ? 'off' : ''}" aria-hidden="true">${X().esc(initials(s.name))}</span>`;
  const principal = s => { const cs = linksOfStructure(s.id); return cs.find(c => (c.roles || []).includes('★')) || cs[0] || null; };
  const fmtD = iso => iso ? BK().fmtD(iso) : '';
  // V9.2 : relation avec le lieu (données existantes)
  const ageTxt = iso => { if (!iso) return ''; const d = Math.round((X().day(TODAY) - X().day(iso)) / 864e5); return d <= 0 ? 'aujourd’hui' : d === 1 ? 'hier' : `il y a ${d} j`; };
  const relation = s => { const shows = showsOf(s.id), live = shows.filter(x => !BK().isOff(x.status) && !x.archived_at);
    return { shows, conf: shows.filter(x => BK().stage(x.status) === 'conf'), next: live.filter(x => x.date >= TODAY).sort((a, b) => a.date.localeCompare(b.date))[0] || null,
      past: shows.filter(x => x.date < TODAY && BK().stage(x.status) === 'conf').sort((a, b) => b.date.localeCompare(a.date))[0] || null,
      lastEx: prospectsOf(s.id).map(p => SVM().lastExchange(p)).filter(Boolean).sort().pop() || null, open: prospectsOf(s.id).filter(p => !SVM().suiviClosed(p)) }; };
  const placeLine = s => [s.department_code ? `${s.department_name} (${s.department_code})` : '', s.region, s.country !== 'France' ? s.country : ''].filter(Boolean).join(' · ');
  const contactLinks = (c, compact = false) => { const { esc, icon } = X();
    return [c.email && `<a href="mailto:${esc(c.email)}" ${compact ? `aria-label="Écrire à ${esc(c.display_name)}" title="${esc(c.email)}"` : ''}>${icon('mail', 'sm')}${compact ? '' : esc(c.email)}</a>`,
      c.phone && `<a href="tel:${esc(c.phone.replace(/\s/g, ''))}" ${compact ? `aria-label="Appeler ${esc(c.display_name)}" title="${esc(c.phone)}"` : ''}>${icon('phone', 'sm')}${compact ? '' : esc(c.phone)}</a>`].filter(Boolean).join(''); };

  // ───────────────────────── Liste : recherche (nom, événements, adresse, ville, département, région, pays, types, CONTACTS : nom, mails, téléphones)
  function rows(){
    const words = norm(ST.q).split(/\s+/).filter(Boolean), sel = ST.tags;
    let l = ST.showInactive ? R().STRUCTURES : R().STRUCTURES.filter(s => !isInactive(s));
    if (sel.length) l = l.filter(s => sel.some(t => s.tags.includes(t)));        // au moins un des types choisis (OU, décision du 01/11/2026 sur main)
    const via = new Map();
    if (words.length) l = l.filter(s => {
      const own = norm([s.name, ...eventsOfStructure(s.id).map(e => e.name), s.address, s.city, s.postal_code, s.department_code, s.department_name, s.region, s.country, ...s.tags].join(' '));
      const cs = linksOfStructure(s.id), hay = own + ' ' + norm(cs.flatMap(c => [c.display_name, c.email, c.email_2, c.phone, c.phone_2, String(c.phone || '').replace(/\s/g, '')]).join(' '));
      if (!words.every(w => hay.includes(w))) return false;
      if (!words.every(w => own.includes(w))){ const c = cs.find(c => words.some(w => norm([c.display_name, c.email, c.email_2, c.phone, String(c.phone || '').replace(/\s/g, '')].join(' ')).includes(w))); if (c) via.set(s.id, c); }
      return true; });
    const dist = new Map();
    if (ST.near){
      l = l.filter(s => s.lat != null).map(s => { dist.set(s.id, BK().hav({ lat: ST.near.lat, lng: ST.near.lng }, s)); return s; })
        .filter(s => dist.get(s.id) <= ST.near.km).sort((a, b) => dist.get(a.id) - dist.get(b.id));
    } else {
      // d'abord les structures dont le nom commence par la recherche, puis le contient, puis trouvées ailleurs (ville, contacts, mails…)
      const rank = s => { if (!words.length) return 0; const n = norm(s.name); return words.every(w => n.includes(w)) ? (n.startsWith(words[0]) ? 0 : 1) : words.some(w => n.includes(w)) ? 2 : 3; };
      l = l.slice().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'fr'));
    }
    return { l, via, dist, nInactive: R().STRUCTURES.filter(isInactive).length };
  }
  const COLS = [{ k: 'name', l: 'Structure', w: 300 }, { k: 'city', l: 'Ville', w: 170 }, { k: 'dep', l: 'Département · région', w: 230 }, { k: 'capacity', l: 'Jauge', w: 96, num: true },
    { k: 'contacts', l: 'Contacts', w: 170 }, { k: 'suivi', l: 'Suivi', w: 200 }];
  const GR = window.MX_GRID.make({ p: 'stc', cols: COLS, pref: 'stCols', locked: ['name'], defPin: ['name'] });
  const tagChips = (s, act = true) => s.tags.length ? `<span class="stc-tags">${s.tags.map(t => act ? `<button class="tag stc-tag" type="button" data-act="stcTagOnly" data-tag="${X().esc(t)}" title="Toutes les structures « ${X().esc(t)} »">${X().esc(t)}</button>` : `<span class="tag">${X().esc(t)}</span>`).join('')}</span>` : '';
  const suiviPills = s => prospectsOf(s.id).map(p => SVM().stPill(p.status)).join('');
  function cell(k, s, r){
    const { esc } = X();
    switch (k){
      case 'name': return `<span class="stc-id">${mono(s)}<span class="stc-idt"><b class="stc-name">${esc(s.name)}</b>${isInactive(s) ? ' <span class="tag stc-off">Inactive</span>' : ''}${r.via.get(s.id) ? `<span class="stc-via">${X().icon('contact', 'sm')}Contact : ${esc(r.via.get(s.id).display_name)}</span>` : ''}${tagChips(s)}</span></span>`;
      case 'city': return `<span class="stc-city">${X().icon('map-pin', 'sm')}${esc(s.city)}</span>${ST.near ? ` <span class="muted">· ${Math.round(r.dist.get(s.id))} km</span>` : ''}${s.country !== 'France' ? `<span class="sv-sub">${esc(s.country)}</span>` : ''}`;
      case 'dep': return `${esc(s.department_code ? `${s.department_code} ${s.department_name}` : '')}<span class="sv-sub">${esc(s.region)}</span>`;
      case 'capacity': return esc([...new Set(eventsOfStructure(s.id).map(e => e.capacity).filter(Boolean))].map(n => X().NUM.format(n)).join(' / '));
      case 'contacts': { const n = linksOfStructure(s.id).length, c = principal(s); return n ? `<span class="stc-cc"><span class="stc-cn">${esc(c.display_name)}</span>${n > 1 ? `<span class="hint">+ ${n - 1}</span>` : ''}</span>` : '<span class="muted">—</span>'; }
      case 'suivi': return `<span class="stc-pills">${suiviPills(s)}</span>`;
    }
    return '';
  }
  function toolbar(r){
    const { esc, icon, device } = X(), phone = device() === 'phone', nt = ST.tags.length;
    const search = `<label class="bk-search">${icon('search', 'sm')}<input type="search" id="stc-q" value="${esc(ST.q)}" placeholder="Nom, ville, département, type, contact ou mail…" aria-label="Rechercher une structure (aussi par contact, mail ou téléphone)" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`;
    const near = `<form class="stc-near" id="stc-near" autocomplete="off"><label class="stc-nearl"><span class="sr">Autour de quelle ville</span>${icon('map-pin', 'sm')}<input class="input" name="autour" list="stc-cities" placeholder="Autour de… (ville)" value="${esc(ST.near?.label || ST.nearCity)}" autocomplete="off"></label>
      <datalist id="stc-cities">${Object.keys(R().LL).sort((a, b) => a.localeCompare(b, 'fr')).map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <select class="input bk-sel" name="km" aria-label="Rayon">${[20, 50, 100, 150, 200, 300].map(k => `<option value="${k}" ${(ST.near?.km || ST.nearKm) === k ? 'selected' : ''}>${k} km</option>`).join('')}</select>
      <button class="btn sm" type="submit">Chercher autour</button>${ST.near ? '<button class="btn ghost sm" type="button" data-act="stcNearClear">Effacer</button>' : ''}</form>`;
    if (phone) return `<div class="bk-bar"><div class="bk-bar1">${search}<button class="btn sm primary icon" type="button" data-act="stcNew" aria-label="Nouvelle structure">${icon('plus', 'sm')}</button></div>
      <div class="bk-bar2"><button class="btn sm icon bk-fbtn" type="button" data-act="stcFilters" aria-label="Filtres${nt + (ST.showInactive ? 1 : 0) + (ST.near ? 1 : 0) ? ' (actifs)' : ''}">${icon('sliders-horizontal', 'sm')}${nt + (ST.showInactive ? 1 : 0) + (ST.near ? 1 : 0) ? `<span class="count">${nt + (ST.showInactive ? 1 : 0) + (ST.near ? 1 : 0)}</span>` : ''}</button>
      <span class="stc-count">${r.l.length} structure${r.l.length > 1 ? 's' : ''}${ST.near ? ` à moins de ${ST.near.km} km de ${esc(ST.near.label)}` : ''}</span></div></div>`;
    return `<div class="bk-bar"><div class="bk-f">${search}
      <button class="chipbtn ${nt ? 'on' : ''}" type="button" data-act="stcTypes" aria-haspopup="dialog">${nt ? 'Types' : 'Tous les types'}${nt ? `<span class="n">${nt}</span>` : ''}${icon('chevron-down', 'sm')}</button>
      ${r.nInactive ? `<button class="chipbtn ${ST.showInactive ? 'on' : ''}" type="button" data-act="stcDisplay" aria-haspopup="dialog">${icon('sliders-horizontal', 'sm')}Affichage${ST.showInactive ? '<span class="n">1</span>' : ''}${icon('chevron-down', 'sm')}</button>` : ''}</div>
      <div class="bk-v"><div class="seg" role="radiogroup" aria-label="Présentation">${[['cards', 'Fiches'], ['table', 'Tableau']].map(([v, l]) => `<label><input type="radio" name="stcview" value="${v}" data-stcview ${(ST.view || 'cards') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>${ST.view === 'table' ? GR.colsBtn() : ''}</div></div><div class="stc-bar2">${near}<span class="stc-count">${r.l.length} structure${r.l.length > 1 ? 's' : ''}${ST.near ? ` à moins de ${ST.near.km} km de ${esc(ST.near.label)}` : ''}</span></div>`;
  }
  const activeRow = () => { const { esc, icon } = X(), a = [];
    if (ST.q) a.push(['q', `Recherche : « ${ST.q} »`]); ST.tags.forEach(t => a.push(['tag:' + t, t])); if (ST.near) a.push(['near', `Autour de ${ST.near.label} (${ST.near.km} km)`]);
    if (ST.showInactive) a.push(['inactive', 'Structures inactives affichées']);
    return a.length ? `<div class="bk-active" aria-label="Filtres actifs">${a.map(([k, l]) => `<button class="fchip" type="button" data-act="stcUnset" data-k="${esc(k)}" aria-label="Retirer le filtre ${esc(l)}">${esc(l)}${icon('x', 'sm')}</button>`).join('')}
      <button class="btn ghost sm" type="button" data-act="stcReset">Réinitialiser les filtres</button></div>` : ''; };
  // V9.2 : fiche de lieu dans la liste — identité, localisation, contact principal, relation (dates, échanges, suivis)
  // V9.3.1 : carte sobre — 1) type, 2) nom et ville, 3) contact (règle inchangée, voir principal()) avec mail et téléphone,
  // 4) une ligne discrète : prochaine date à venir, sinon dernière date passée, sinon « Aucune date ». Aucun statut coloré.
  function sCard(s, r){
    const { esc, icon } = X(), pc = principal(s), n = linksOfStructure(s.id).length, v = r.via.get(s.id), rel = relation(s);
    const role = pc ? (linkRole(pc.id, s.id) || refRoles(pc)) : '', star = pc && (pc.roles || []).includes('★');
    const last = rel.shows.filter(x => x.date < TODAY && !BK().isOff(x.status)).sort((a, b) => b.date.localeCompare(a.date))[0];
    // V9.3.1 : une seule ligne discrète, sans statut, artiste ni ancienneté
    const d = rel.next ? `Prochaine date ${esc(BK().fmtMed(rel.next.date))} ${rel.next.date.slice(0, 4)}` : last ? `Dernière date ${esc(fmtD(last.date))}` : 'Aucune date';
    const date = `<span class="stc-cf-d">${icon('calendar-days', 'sm')}<span>${d}</span></span>`;
    return `<article class="stc-card ${isInactive(s) ? 'is-off' : ''}" data-stid="${s.id}">
      <header class="stc-card-h">${mono(s)}<div class="stc-card-t"><p class="stc-kind">${esc(s.tags.join(' · ') || 'Type non renseigné')}</p>
        <h3><button class="stc-card-a" type="button" data-act="stcOpen" data-id="${s.id}" aria-label="${esc(`${s.name}, ${s.city || 'ville non renseignée'}${isInactive(s) ? ', inactive' : ''}. Ouvrir la fiche`)}">${esc(s.name)}</button></h3>
        <p class="stc-card-loc">${icon('map-pin', 'sm')}<span><b>${esc(s.city || 'Ville non renseignée')}</b>${placeLine(s) ? `<span class="muted"> · ${esc(placeLine(s))}</span>` : ''}</span></p></div>
        ${isInactive(s) ? '<span class="tag stc-off">Inactive</span>' : ST.near ? `<span class="stc-km">${Math.round(r.dist.get(s.id))} km</span>` : ''}</header>
      ${v ? `<p class="stc-via">${icon('contact', 'sm')}Trouvée par le contact ${esc(v.display_name)}</p>` : ''}
      <div class="stc-card-c">${pc ? `<span class="stc-pc"><span class="stc-pcn"><b>${esc(pc.display_name)}</b>${star ? '<span class="star" title="Contact principal" aria-label="contact principal">★</span>' : ''}</span><span class="muted">${esc(role || 'Fonction non renseignée')}${n > 1 ? ` · + ${n - 1}` : ''}</span></span><span class="stc-cl">${contactLinks(pc, true)}</span>` : '<span class="muted">Aucun contact</span>'}</div>
      <footer class="stc-card-f">${date}</footer></article>`;
  }
  function listPage(){
    if (ST.view == null) ST.view = X().P.stView === 'table' ? 'table' : 'cards';   // préférence enregistrée (Fiches par défaut)
    const { pageHead, D, esc, icon, device } = X(), t = { ...D.MODULES.flatMap(m => m.tabs.map(x => ({ ...x, module: m }))).find(x => x.id === 'structures') };
    const r = rows(), phone = device() === 'phone', list = r.l.slice(0, 300), cols = GR.shown();
    const acts = phone ? '' : `<button class="btn sm primary" type="button" data-act="stcNew">${icon('plus', 'sm')}Nouvelle structure</button>`;
    const note = ST.near ? '<p class="hint stc-note">Seules les structures dont la ville est connue apparaissent dans la recherche par distance.</p>' : '';
    const empty = '<div class="bk-empty"><p>Aucune structure ne correspond. Crée-la avec « Nouvelle structure ».</p></div>';
    const table = list.length ? `<div class="bk-tw"><table class="bkt stct" data-grid="stc" aria-label="Structures">${GR.head()}<tbody>${list.map((s, i) => `<tr class="bk-row stc-row ${i % 2 ? 'alt' : ''} ${isInactive(s) ? 'is-off' : ''}" data-stid="${s.id}" tabindex="0" aria-label="${esc(`${s.name}, ${s.city}${isInactive(s) ? ', inactive' : ''}. Ouvrir la fiche`)}">${cols.map(k => `<td class="${GR.cls(k)}">${cell(k, s, r)}</td>`).join('')}</tr>`).join('')}</tbody></table>
      ${r.l.length > 300 ? '<p class="hint">300 premiers résultats affichés — affine la recherche.</p>' : ''}</div>` : empty;
    const cards = list.length ? `<ul class="stc-cards" aria-label="Structures">${list.map(s => `<li>${sCard(s, r)}</li>`).join('')}</ul>${r.l.length > 300 ? '<p class="hint">300 premiers résultats affichés — affine la recherche.</p>' : ''}` : empty;
    return pageHead(t, { acts }) + toolbar(r) + activeRow() + note + (phone || ST.view !== 'table' ? cards : table);
  }
  function typesPop(btn){
    const { esc } = X(), counts = new Map(); R().STRUCTURES.forEach(s => s.tags.forEach(t => counts.set(t, (counts.get(t) || 0) + 1)));
    const tags = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'fr'));
    X().openPop(btn, `<p class="eyebrow">Types</p><div class="pop-sw stc-types">${tags.map(t => `<label class="chk"><input type="checkbox" data-stctag="${esc(t)}" ${ST.tags.includes(t) ? 'checked' : ''}><span>${esc(t)} <span class="hint">${counts.get(t)}</span></span></label>`).join('')}</div>
      <p class="hint">Au moins un des types cochés.</p>${ST.tags.length ? '<button class="btn ghost sm" type="button" data-act="stcTagsClear">Tous les types</button>' : ''}`, { label: 'Types', cls: 'bk-pop stc-typespop' });
  }
  function displayPop(btn){
    const n = R().STRUCTURES.filter(isInactive).length;
    X().openPop(btn, `<p class="eyebrow">Affichage</p><div class="pop-sw"><label class="switch" for="stp-inactive"><span class="txt">Structures inactives <span class="hint">${n}</span></span><input type="checkbox" role="switch" id="stp-inactive" data-stcx="showInactive" ${ST.showInactive ? 'checked' : ''}></label></div>`, { label: 'Affichage', cls: 'bk-pop stc-dispop' });
  }
  function filtersSheet(){
    const { panelShell, openPanel, esc } = X(), counts = new Map(); R().STRUCTURES.forEach(s => s.tags.forEach(t => counts.set(t, (counts.get(t) || 0) + 1)));
    const n = R().STRUCTURES.filter(isInactive).length;
    openPanel('stcfilters', panelShell('Filtres', 'Structures', `<div class="pnl-sec"><h3>Autour d’une ville</h3>${toolbarNear()}</div>
      <div class="pnl-sec"><h3>Types</h3>${[...counts.keys()].sort((a, b) => a.localeCompare(b, 'fr')).map(t => `<label class="chk"><input type="checkbox" data-stctag="${esc(t)}" ${ST.tags.includes(t) ? 'checked' : ''}><span>${esc(t)} <span class="hint">${counts.get(t)}</span></span></label>`).join('')}</div>
      ${n ? `<div class="pnl-sec"><h3>Affichage</h3><label class="switch" for="stf-inactive"><span class="txt">Structures inactives <span class="hint">${n}</span></span><input type="checkbox" role="switch" id="stf-inactive" data-stcx="showInactive" ${ST.showInactive ? 'checked' : ''}></label></div>` : ''}`,
      '<button class="btn ghost" type="button" data-act="stcReset">Réinitialiser</button><span class="grow"></span><button class="btn primary" type="button" data-act="closePanel">Voir les structures</button>'), { full: true });
  }
  const toolbarNear = () => { const { esc } = X();
    return `<form class="stc-near is-col" id="stc-near" autocomplete="off"><input class="input" name="autour" list="stc-cities2" placeholder="Autour de… (ville)" aria-label="Autour de quelle ville" value="${esc(ST.near?.label || ST.nearCity)}" autocomplete="off">
      <datalist id="stc-cities2">${Object.keys(R().LL).sort((a, b) => a.localeCompare(b, 'fr')).map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="stc-near-r"><select class="input" name="km" aria-label="Rayon">${[20, 50, 100, 150, 200, 300].map(k => `<option value="${k}" ${(ST.near?.km || ST.nearKm) === k ? 'selected' : ''}>${k} km</option>`).join('')}</select>
      <button class="btn sm" type="submit">Chercher autour</button>${ST.near ? '<button class="btn ghost sm" type="button" data-act="stcNearClear">Effacer</button>' : ''}</div>
      <p class="hint">Seules les structures dont la ville est connue apparaissent.</p></form>`; };
  const refreshFilters = () => { if (X().S.panel === 'stcfilters') filtersSheet(); };

  // ───────────────────────── Fiche structure
  const counts = s => ({ suivi: prospectsOf(s.id).filter(p => !SVM().suiviClosed(p)).length, dates: showsOf(s.id).filter(x => !BK().isOff(x.status) && !x.archived_at).length,
    tasks: tasksOf(s.id).filter(t => !isDone(t)).length, events: eventsOfStructure(s.id).length });
  function page(){
    if (ST.open){ const s = byId(ST.open); if (s) return fiche(s); ST.open = null; }
    return listPage();
  }
  function fiche(s){
    const { esc, icon, device } = X(), phone = device() === 'phone', c = counts(s), tab = ST.tab;
    const sub = [s.city, s.department_code && `(${s.department_code})`, s.region, s.country !== 'France' ? s.country : ''].filter(Boolean).join(' · ');
    const lastMail = prospectsOf(s.id).filter(p => p.mail_sent_at).sort((a, b) => b.mail_sent_at.localeCompare(a.mail_sent_at))[0];
    const ab = (act, ic, l, cls = '', x = '') => `<button class="btn sm ${cls} ${phone ? 'icon' : ''}" type="button" data-act="${act}" ${x} ${phone ? `aria-label="${l}" title="${l}"` : ''}>${icon(ic, 'sm')}${phone ? '' : l}</button>`;
    const acts = `${ab('stcSim', 'mail', 'Prospection', isInactive(s) ? '' : 'primary', `data-m="Prospection : mail depuis un modèle (brouillon ou envoi), suivi et relance créés automatiquement — non simulée ici"`)}
      ${lastMail ? ab('stcSim', 'mail-plus', `Relance${lastMail.relances ? ` (${lastMail.relances + 1}e)` : ''}`, '', `data-m="Relance en réponse au dernier mail de prospection — non simulée ici"`) : ''}
      ${ab('stcEdit', 'pencil', 'Modifier la fiche')}
      <button class="btn sm ${phone ? 'icon' : ''}" type="button" data-act="stcCreate" aria-haspopup="menu" ${phone ? 'aria-label="Créer…" title="Créer…"' : ''}>${icon('plus', 'sm')}${phone ? '' : 'Créer'}${phone ? '' : icon('chevron-down', 'sm')}</button>
      <button class="btn sm ghost icon" type="button" data-act="stcMore" aria-haspopup="menu" aria-label="Plus d’actions">${icon('ellipsis', 'sm')}</button>`;
    const inactiveNote = isInactive(s) ? `<p class="stc-inactive" role="status">${icon('archive', 'sm')}<span>Structure <b>inactive</b> depuis le ${esc(fmtD(s.inactive_at))} : gardée avec ses contacts, suivis, dates et documents ; plus proposée par défaut. Ses contacts qui ne sont liés qu’à des structures inactives ne sont plus relancés ni proposés en prospection (désabonnements inchangés) ; la réactiver rétablit tout.</span>
      <button class="btn sm" type="button" data-act="stcActive" data-on="0">Réactiver</button></p>` : '';
    const tabs = `<nav class="stc-tabs" aria-label="Fiche ${esc(s.name)}">${TABS.map(([k, l]) => `<button type="button" class="${k === tab ? 'on' : ''}" data-act="stcTab" data-tab="${k}" aria-current="${k === tab ? 'page' : 'false'}">${esc(l)}${c[k] ? ` <span class="count">${c[k]}</span>` : ''}</button>`).join('')}</nav>`;
    const body = tab === 'suivi' ? suiviTab(s) : tab === 'dates' ? datesTab(s) : tab === 'tasks' ? tasksTab(s) : tab === 'events' ? eventsTab(s) : tab === 'admin' ? adminTab(s) : homeTab(s);
    // V9.2 : en-tête du lieu — identité, localisation, contact principal, relation ; pas de carte (la localisation est donnée en clair)
    const rel = relation(s), pc = principal(s), cs = linksOfStructure(s.id), role = pc ? (linkRole(pc.id, s.id) || refRoles(pc)) : '';
    const site = s.website ? `<a href="${esc(s.website)}" target="_blank" rel="noopener">${icon('link', 'sm')}${esc(s.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : '';
    // V13 : la relation se lit en une phrase (au lieu d'un bandeau de quatre chiffres) — mêmes informations
    const relItems = [rel.next ? `Prochaine date <b>${esc(BK().fmtMed(rel.next.date) + ' ' + rel.next.date.slice(0, 4))}</b> — ${esc(BK().projName(rel.next.project_id))}, ${esc(rel.next.status)}` : 'Aucune date à venir',
      `<b>${rel.conf.length}</b> date${rel.conf.length > 1 ? 's' : ''} confirmée${rel.conf.length > 1 ? 's' : ''}${rel.shows.length ? ` sur ${rel.shows.length} posée${rel.shows.length > 1 ? 's' : ''}` : ''}`,
      rel.lastEx ? `Dernier échange <b>${esc(ageTxt(rel.lastEx))}</b> (${esc(fmtD(rel.lastEx))})` : 'Aucun échange',
      `<b>${rel.open.length}</b> suivi${rel.open.length > 1 ? 's' : ''} en cours${rel.open.length ? ` (${esc(rel.open.map(p => SVM().LABEL[p.status]).join(', '))})` : ''}`];
    const ident = `<header class="stc-hero rep-folio ${isInactive(s) ? 'is-off' : ''}">
      <div class="stc-hero-id">${mono(s, true)}<div class="stc-hero-t"><p class="stc-kind">${esc(s.tags.join(' · ') || 'Type non renseigné')}${isInactive(s) ? ' · <span class="stc-offt">inactive</span>' : ''}</p>
        <h1>${esc(s.name)}</h1>
        <p class="stc-loc">${icon('map-pin', 'sm')}<span><b>${esc(s.city || 'Ville non renseignée')}</b>${placeLine(s) ? ` · ${esc(placeLine(s))}` : ''}</span></p>
        <p class="stc-addr">${site}<span class="chip">Données fictives</span></p>
        <div class="stc-hero-a">${acts}</div></div></div>
      <div class="stc-relz"><ul class="stc-rel" aria-label="Relation avec ${esc(s.name)}">${relItems.map(x => `<li>${x}</li>`).join('')}</ul>${relLine(s)}</div>
      <aside class="stc-pcard" aria-labelledby="stc-pc-h"><p class="stc-pc-l" id="stc-pc-h">${pc && (pc.roles || []).includes('★') ? 'Contact principal' : 'Contact'}</p>${pc ? `<p class="stc-pc-n"><b>${esc(pc.display_name)}</b>${(pc.roles || []).includes('★') ? ' <span class="star" aria-label="contact principal">★</span>' : ''}</p>
        <p class="stc-pc-r">${esc(role || 'Fonction non renseignée')}</p><p class="stc-pc-x">${contactLinks(pc)}</p>${(pc.roles || []).includes('★') ? '' : '<p class="hint">Aucun contact marqué ★ (principal) : premier contact rattaché.</p>'}${cs.length > 1 ? `<p class="hint">+ ${cs.length - 1} autre${cs.length > 2 ? 's' : ''} contact${cs.length > 2 ? 's' : ''} : ${esc(cs.filter(c => c !== pc).map(c => c.display_name).join(', '))}</p>` : ''}`
        : '<p class="muted">Aucun contact lié. Rattache-le dans l’accueil de la fiche.</p>'}</aside>
</header>`;
    return `<div class="sv-top"><button class="btn ghost sm" type="button" data-act="stcBack">${icon('arrow-left', 'sm')}Structures</button></div>
      ${ident}${inactiveNote}${tabs}<div class="stc-body">${body}</div>`;
  }
  const evDates = e => e.date_start ? `${BK().fmtMed(e.date_start)}${e.date_end && e.date_end !== e.date_start ? ` → ${BK().fmtMed(e.date_end)}` : ''} ${e.date_start.slice(0, 4)}` : (e.period || '');
  // V9.2 : accueil — l'historique au centre ; à côté, un seul panneau (contacts, lieu et festivals, notes, tâches)
  function homeTab(s){
    const { esc, icon, eur } = X(), cs = linksOfStructure(s.id), evs = eventsOfStructure(s.id), others = R().CONTACTS.filter(c => !cs.includes(c));
    const facts = [['Adresse', [s.address, [s.postal_code, s.city].filter(Boolean).join(' '), s.country !== 'France' ? s.country : ''].filter(Boolean).join(', ')],
].filter(([, v]) => v);   // V9.3 : adresse complète ici seulement ; ville, département et région restent dans l'en-tête
    const t = tasksOf(s.id).filter(x => !isDone(x) || lingering(x.id));
    const contacts = `<section class="stc-ps" aria-labelledby="stc-c-h"><div class="stc-ps-h"><h2 id="stc-c-h">Contacts <span class="count">${cs.length}</span></h2>
        <button class="btn ghost sm" type="button" data-act="stcNewContact">${icon('plus', 'sm')}Nouveau</button></div>
      ${cs.length ? `<ul class="stc-contacts">${cs.map(c => contactRow(c, s)).join('')}</ul>` : '<p class="muted">Aucun contact lié.</p>'}
      <label class="stc-attach"><span class="sr">Rattacher un contact existant</span>${icon('link', 'sm')}<input class="input" id="stc-attach" list="stc-allc" placeholder="Rattacher un contact existant (nom ou mail)…" autocomplete="off">
        <datalist id="stc-allc">${others.map(c => `<option value="${esc(c.display_name)} — ${esc(c.email)}">`).join('')}</datalist></label></section>`;
    const place = `<section class="stc-ps" aria-labelledby="stc-f-h"><div class="stc-ps-h"><h2 id="stc-f-h">Lieu</h2><button class="btn ghost sm" type="button" data-act="stcEdit">Modifier</button></div>
      ${facts.length ? `<dl class="stc-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '<p class="muted">« Modifier » pour ajouter l’adresse, le site…</p>'}
      <p class="stc-ps-sub">Festivals / salles / événements</p>${evs.length ? evs.map(e => `<p class="stc-evl"><b>${esc(e.name || s.name)}</b> <span class="tag">${esc(e.kind)}</span>
        <span class="muted">${esc([evDates(e), e.city, e.capacity && `${X().NUM.format(e.capacity)} pers.`, e.pricing && (e.pricing + (e.price_avg ? ` · ${eur(e.price_avg)} en moyenne` : ''))].filter(Boolean).join(' · '))}</span></p>`).join('')
        : `<p class="muted">Aucun renseigné. <button class="btn ghost sm" type="button" data-act="stcEvNew">${icon('plus', 'sm')}Ajouter</button></p>`}
      ${s.notes ? `<p class="stc-ps-sub">Notes</p><div class="sv-md">${esc(s.notes)}</div>` : ''}</section>`;
    const tasks = `<section class="stc-ps" aria-labelledby="stc-t-h"><div class="stc-ps-h"><h2 id="stc-t-h">Tâches <span class="count">${t.filter(x => !isDone(x)).length}</span></h2>
      <button class="btn ghost sm" type="button" data-act="stcTaskNew">${icon('plus', 'sm')}Nouvelle tâche</button></div>${taskList(t)}</section>`;
    return `<div class="stc-home"><div class="stc-main">${history(s)}<div class="stc-side">${tasks}</div></div><div class="stc-side">${contacts}${place}</div></div>`;
  }
  // V9.1 : historique de la relation — dates (Booking) et échanges (journal des suivis), du plus récent au plus ancien
  // V15 : événements de la relation (dates Booking + échanges des suivis), partagés par l'historique et la ligne de relation
  function relEvents(s){
    return [...showsOf(s.id).map(x => ({ d: x.date, k: 'date', sg: BK().stage(x.status), t: `${BK().projName(x.project_id)} — ${x.status}`, h: [x.venue !== s.name ? x.venue : '', x.fee_ht ? X().eur(x.fee_ht) : '', x.archived_at ? 'date archivée' : ''].filter(Boolean).join(' · '), act: `data-act="stcShow" data-id="${x.id}"` })),
      ...prospectsOf(s.id).flatMap(p => SVM().logsOf(p.id).filter(l => l.date).map(l => ({ d: l.date, k: 'log', t: `${l.kind}${l.contact_name ? ` · ${l.contact_name}` : ''}`, h: String(l.body || '').replace(/\*\*/g, '').split('\n')[0].slice(0, 110), act: `data-act="stcSuiviOpen" data-id="${p.id}"` })))]
      .sort((a, b) => b.d.localeCompare(a.d));
  }
  // V15 : ligne de relation — six mois avant / six mois après aujourd'hui ; échanges sous la ligne, dates au-dessus (forme = statut)
  // V15.1 : ligne de relation en deux pistes nommées — « Dates » (Booking) au-dessus, « Échanges » (suivis) en dessous ;
  // six mois avant / six mois après aujourd'hui ; le passé est hachuré, comme dans la frise des Projets
  function relLine(s){
    const { esc } = X(), ev = relEvents(s), t0 = new Date(TODAY), DAY = 864e5, span = 183;
    const pos = d => Math.round(((new Date(d) - t0) / DAY + span) / (2 * span) * 1000) / 10, inR = e => { const x = pos(e.d); return x >= 0 && x <= 100; };
    const M = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    const ticks = []; for (let k = -6; k <= 6; k++){ const d = new Date(t0.getFullYear(), t0.getMonth() + k, 1); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; const x = pos(iso); if (x >= 0 && x <= 100) ticks.push([x, M[d.getMonth()], k]); }
    const tk = ticks.map(([x]) => `<span class="rln-t" style="left:${x}%"></span>`).join('');
    const mk = k => ev.filter(e => inR(e) && (k === 'date' ? e.k === 'date' : e.k !== 'date')).map(e => `<span class="rln-m ${e.k === 'date' ? 'is-date sg-' + (e.sg || 'int') : 'is-log'}" style="left:${pos(e.d)}%" title="${esc(BK().fmtMed(e.d) + ' ' + e.d.slice(0, 4) + ' — ' + e.t)}"></span>`).join('');
    const nD = ev.filter(e => inR(e) && e.k === 'date').length, nL = ev.filter(e => inR(e) && e.k !== 'date').length;
    return `<figure class="rln" aria-label="Relation dans le temps, six mois avant et après aujourd’hui : ${nD} date${nD > 1 ? 's' : ''}, ${nL} échange${nL > 1 ? 's' : ''}">
      <div class="rln-g" aria-hidden="true">
        <span class="rln-lab">Dates <b>${nD}</b></span><div class="rln-lane is-dates"><span class="rln-past"></span>${tk}<span class="rln-now"></span>${mk('date')}</div>
        <span class="rln-lab">Échanges <b>${nL}</b></span><div class="rln-lane is-logs"><span class="rln-past"></span>${tk}<span class="rln-now"></span>${mk('log')}</div>
        <span class="rln-lab rln-lab-ax"></span><div class="rln-axis">${ticks.filter(([, , k]) => k % 2 === 0 && k !== 0).map(([x, l]) => `<span style="left:${x}%">${esc(l)}</span>`).join('')}<span class="rln-axnow" style="left:50%">aujourd’hui</span><span class="rln-axend is-l" style="left:0">−6 mois</span><span class="rln-axend is-r" style="left:100%">+6 mois</span></div>
      </div><figcaption class="rln-leg" aria-hidden="true"><span><i class="rln-k sg-conf"></i>date confirmée</span><span><i class="rln-k sg-opt"></i>option</span><span><i class="rln-k sg-int"></i>intérêt</span><span><i class="rln-k is-log"></i>échange</span></figcaption></figure>`;
  }
  function history(s){
    const { esc, icon } = X();
    const ev = relEvents(s);
    const shown = ST.histAll ? ev : ev.slice(0, 8);
    return `<section class="stc-hist" aria-labelledby="stc-h-h"><div class="stc-ps-h"><h2 id="stc-h-h">Historique de la relation <span class="count">${ev.length}</span></h2><span class="hint">Dates et échanges, du plus récent au plus ancien</span></div>
      ${ev.length ? '' : '<p class="muted">Aucune date ni aucun échange avec cette structure pour l’instant.</p>'}
      <ol class="stc-tl">${shown.map(e => `<li class="${e.k} ${e.d > TODAY ? 'is-future' : ''}" ${e.sg ? `data-sg="${e.sg}"` : ''}><button type="button" ${e.act}><span class="stc-tl-d">${esc(BK().fmtMed(e.d))} ${esc(e.d.slice(0, 4))}</span>
        <span class="stc-tl-b">${icon(e.k === 'date' ? 'calendar-days' : /appel|téléphone/i.test(e.t) ? 'phone' : 'mail', 'sm')}<b>${esc(e.t)}</b>${e.h ? `<span class="hint">${esc(e.h)}</span>` : ''}</span></button></li>`).join('')}</ol>
      ${ev.length > 8 ? `<button class="btn ghost sm" type="button" data-act="stcHist">${ST.histAll ? 'Réduire' : `Tout l’historique (${ev.length})`}</button>` : ''}</section>`;
  }
  function contactRow(c, s){
    const { esc, icon } = X(), own = linkRole(c.id, s.id), ref = refRoles(c), key = `${c.id}|${s.id}`, also = linksOfContact(c.id).filter(o => o.id !== s.id);
    const role = ST.editRole === key
      ? `<span class="stc-roleedit"><input class="input" id="stc-role" value="${esc(own || ref)}" placeholder="Fonction dans cette structure" aria-label="Fonction de ${esc(c.display_name)} dans cette structure">
          <button class="btn sm primary" type="button" data-act="stcRoleSave" data-c="${c.id}">Enregistrer</button><button class="btn sm ghost" type="button" data-act="stcRoleCancel">Annuler</button></span>`
      : own ? `<span class="stc-role"><span title="Fonction propre à cette structure${ref ? ` (fonctions du contact : ${esc(ref)})` : ''}">${esc(own)} <span class="hint">· ici</span></span>
          <button class="btn ghost sm" type="button" data-act="stcRoleEdit" data-c="${c.id}">Modifier</button><button class="btn ghost sm" type="button" data-act="stcRoleReset" data-c="${c.id}" title="Revenir aux fonctions du contact${ref ? ` : ${esc(ref)}` : ''}">Fonctions du contact</button></span>`
      : `<span class="stc-role"><span class="muted">${ref ? esc(ref) : 'Fonction non renseignée'}</span><button class="btn ghost sm" type="button" data-act="stcRoleEdit" data-c="${c.id}">Modifier la fonction ici</button></span>`;
    return `<li class="stc-c"><div class="stc-c1"><button class="linkbtn" type="button" data-act="stcContact" data-id="${c.id}"><b>${esc(c.display_name)}</b></button>${(c.roles || []).includes('★') ? ' <span title="Contact principal" aria-label="Contact principal">★</span>' : ''}
      ${also.length ? `<span class="hint">aussi : ${also.map(o => esc(o.name)).join(', ')}</span>` : ''}</div>${role}
      <span class="stc-links">${[c.email, c.email_2].filter(Boolean).map(m => `<a href="mailto:${esc(m)}">${icon('mail', 'sm')}${esc(m)}</a>`).join('')}${[c.phone, c.phone_2].filter(Boolean).map(t => `<a href="tel:${esc(t.replace(/\s/g, ''))}">${icon('phone', 'sm')}${esc(t)}</a>`).join('')}</span></li>`;
  }
  function taskList(t){
    const { esc } = X();
    if (!t.length) return '<p class="muted">Aucune tâche liée à cette structure.</p>';
    return `<ul class="sv-tasks">${t.sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999')).map(x => { const u = SVM().urgency(x);
      return `<li class="${isDone(x) ? 'done' : ''} ${lingering(x.id) ? 'leaving' : ''}"><label class="sv-tchk"><input type="checkbox" data-stctask="${x.id}" ${isDone(x) ? 'checked' : ''}><span class="sr">Marquer « ${esc(x.title)} » comme faite</span></label>
        <span class="sv-tt"><b>${esc(x.title)}</b>${x.auto_kind ? '<span class="hint">Relance automatique</span>' : ''}</span>${u ? `<span class="sv-urg ${u.cls}">${esc(u.l)}</span>` : '<span></span>'}<span></span></li>`; }).join('')}</ul>`;
  }
  function suiviTab(s){
    const { esc, icon } = X(), all = prospectsOf(s.id).slice().sort((a, b) => (SVM().lastExchange(b) || '').localeCompare(SVM().lastExchange(a) || ''));
    const open = all.filter(p => !SVM().suiviClosed(p)), closed = all.filter(p => SVM().suiviClosed(p));
    const card = p => `<li><button class="stc-sv" type="button" data-act="stcSuiviOpen" data-id="${p.id}"><span class="stc-sv1"><b>${esc(p.project_ids.map(BK().projName).join(', ') || 'Artiste à choisir')}</b>${SVM().stPill(p.status)}</span>
      <span class="hint">Dernier échange : ${SVM().lastExchange(p) ? esc(fmtD(SVM().lastExchange(p))) : '—'}</span>${p.summary ? `<span class="stc-svs">${esc(p.summary.replace(/\*\*/g, '').replace(/^- /gm, '').replace(/\n/g, ' · '))}</span>` : ''}</button></li>`;
    return `<div class="stc-tabacts"><button class="btn sm primary" type="button" data-act="stcSuiviNew">${icon('plus', 'sm')}Nouveau suivi</button></div>
      ${open.length ? `<ul class="stc-svlist">${open.map(card).join('')}</ul>` : `<p class="bk-empty">${closed.length ? 'Aucun suivi en cours avec cette structure.' : 'Aucun suivi avec cette structure.'}</p>`}
      ${closed.length ? `<details class="sv-fold" ${ST.closedOpen ? 'open' : ''} data-stcfold="closedOpen"><summary>Suivis clos <span class="count">${closed.length}</span></summary><ul class="stc-svlist">${closed.map(card).join('')}</ul></details>` : ''}`;
  }
  function datesTab(s){
    const { esc, icon, eur, device } = X(), shows = showsOf(s.id).slice().sort((a, b) => b.date.localeCompare(a.date));
    const live = shows.filter(x => !BK().isOff(x.status) && !x.archived_at), off = shows.filter(x => BK().isOff(x.status) || x.archived_at);
    const tbl = l => device() === 'phone' ? `<ul class="stc-dates">${l.map(x => `<li><button class="stc-dt" type="button" data-act="stcShow" data-id="${x.id}"><span class="mono">${esc(BK().fmtMed(x.date))} ${x.date.slice(0, 4)}</span><b>${esc(BK().projName(x.project_id))}</b><span class="hint">${esc([x.venue, x.city].join(' · '))}${x.archived_at ? ' · date archivée' : ''}</span></button>${BK().statusSel(x)}</li>`).join('')}</ul>`
      : `<div class="bk-tw"><table class="bkt stc-dtbl"><thead><tr><th>Date</th><th>Artiste</th><th>Lieu</th><th>Statut</th><th class="num">Cachet</th><th>Contrat</th><th><span class="sr">Actions</span></th></tr></thead><tbody>
        ${l.map((x, i) => `<tr class="${i % 2 ? 'alt' : ''}"><td class="mono">${esc(BK().fmtD(x.date))}</td><td>${esc(BK().projName(x.project_id))}</td><td>${esc(x.venue)}${x.archived_at ? ' <span class="tag">date archivée</span>' : ''}<span class="sv-sub">${esc(x.city || '')}</span></td>
          <td>${BK().statusSel(x)}</td><td class="num">${x.fee_ht ? esc(eur(x.fee_ht)) : '<span class="muted">—</span>'}</td><td>${esc(x.contract_type || '')}</td><td><button class="btn ghost sm" type="button" data-act="stcShow" data-id="${x.id}">Modifier</button></td></tr>`).join('')}</tbody></table></div>`;
    return `<div class="stc-tabacts"><button class="btn sm primary" type="button" data-act="stcShowNew">${icon('plus', 'sm')}Nouvelle date</button></div>
      ${live.length ? tbl(live) : '<p class="bk-empty">Aucune date en cours avec cette structure.</p>'}
      ${off.length ? `<details class="sv-fold" ${ST.offOpen ? 'open' : ''} data-stcfold="offOpen"><summary>Sans suite, annulées et archivées <span class="count">${off.length}</span></summary>${tbl(off)}</details>` : ''}`;
  }
  const tasksTab = s => `<div class="stc-tabacts"><button class="btn sm primary" type="button" data-act="stcTaskNew">${X().icon('plus', 'sm')}Nouvelle tâche</button></div>
    <section class="sv-card">${taskList(tasksOf(s.id).filter(x => !isDone(x) || lingering(x.id)))}</section>`;
  function eventsTab(s){
    const { esc, icon, eur, device } = X(), evs = eventsOfStructure(s.id);
    const line = e => [evDates(e), e.place, e.city, e.capacity && `${X().NUM.format(e.capacity)} pers.`, e.pricing, e.price_avg && `${eur(e.price_avg)} en moyenne`].filter(Boolean).join(' · ');
    const body = !evs.length ? '<p class="bk-empty">Aucun festival, salle ou événement renseigné pour cette structure.</p>' : device() === 'phone'
      ? `<ul class="stc-evlist">${evs.map(e => `<li><span><b>${esc(e.name || s.name)}</b> <span class="tag">${esc(e.kind)}</span><span class="hint">${esc(line(e))}</span>${e.notes ? `<span class="hint">${esc(e.notes)}</span>` : ''}</span>
          <span class="stc-eva"><button class="btn sm icon" type="button" data-act="stcEvEdit" data-id="${e.id}" aria-label="Modifier ${esc(e.name)}">${icon('pencil', 'sm')}</button><button class="btn sm icon ghost danger" type="button" data-act="stcEvDel" data-id="${e.id}" aria-label="Supprimer ${esc(e.name)}">${icon('trash-2', 'sm')}</button></span></li>`).join('')}</ul>`
      : `<div class="bk-tw"><table class="bkt stc-etbl"><thead><tr><th>Type</th><th>Nom</th><th>Début</th><th>Fin</th><th>Période habituelle</th><th>Lieu</th><th>Ville</th><th class="num">Jauge</th><th>Payant / gratuit</th><th class="num">Prix moyen</th><th>Notes</th><th><span class="sr">Actions</span></th></tr></thead><tbody>
        ${evs.map((e, i) => `<tr class="${i % 2 ? 'alt' : ''}"><td>${esc(e.kind)}</td><td><b>${esc(e.name)}</b></td><td class="mono">${e.date_start ? esc(fmtD(e.date_start)) : ''}</td><td class="mono">${e.date_end ? esc(fmtD(e.date_end)) : ''}</td><td>${esc(e.period)}</td><td>${esc(e.place)}</td><td>${esc(e.city)}</td>
          <td class="num">${e.capacity ? esc(X().NUM.format(e.capacity)) : ''}</td><td>${esc(e.pricing)}</td><td class="num">${e.price_avg ? esc(eur(e.price_avg)) : ''}</td><td>${esc(e.notes)}</td>
          <td class="stc-eva"><button class="btn ghost sm" type="button" data-act="stcEvEdit" data-id="${e.id}">Modifier</button><button class="btn ghost sm icon danger" type="button" data-act="stcEvDel" data-id="${e.id}" aria-label="Supprimer ${esc(e.name)}">${icon('trash-2', 'sm')}</button></td></tr>`).join('')}</tbody></table></div>`;
    return `<div class="stc-tabacts"><button class="btn sm primary" type="button" data-act="stcEvNew">${icon('plus', 'sm')}Ajouter un festival, une salle ou un événement</button></div>${body}`;
  }
  function adminTab(s){
    const { esc } = X(), a = s.admin || {};
    return `<section class="sv-card"><p class="hint">Informations utilisées pour les contrats. Enregistrées dès que tu quittes le champ.</p>
      <div class="stc-admin">${ADMIN_FIELDS.map(([k, l, full]) => `<label class="field ${full ? 'full' : ''}" for="adm-${k}"><span>${esc(l)}</span>${k === 'notes'
        ? `<textarea class="input" id="adm-${k}" data-admin="${k}" rows="3">${esc(a[k] || '')}</textarea>` : `<input class="input" id="adm-${k}" data-admin="${k}" value="${esc(a[k] || '')}" ${['email', 'signatory_email', 'billing_email'].includes(k) ? 'type="email"' : ['phone', 'signatory_phone'].includes(k) ? 'type="tel"' : ''} autocomplete="off">`}</label>`).join('')}</div>
      <div class="stc-tabacts"><button class="btn sm" type="button" data-act="stcAdminFrom">Reprendre l’adresse de la fiche</button></div></section>`;
  }

  // ───────────────────────── Fenêtres (panneau latéral sur Mac, plein écran sur iPhone)
  function structForm(s){
    const { panelShell, openPanel, esc, device } = X(), isNew = !s, v = s || { country: 'France', tags: [] };
    const linked = s ? linksOfStructure(s.id).map(c => c.id) : [];
    const allTags = [...new Set([...R().STRUCT_TAGS, ...R().STRUCTURES.flatMap(x => x.tags)])].sort((a, b) => a.localeCompare(b, 'fr'));
    ST.edit = { kind: 'struct', id: s?.id || null }; ST.dirty = false; X().EXT.guard = () => ST.dirty;
    const f = (k, l, o = {}) => `<label class="field ${o.full ? 'full' : ''}" for="stf-${k}"><span>${l}${o.req ? ' <span class="req" aria-hidden="true">*</span>' : ''}</span><input class="input" id="stf-${k}" name="${k}" value="${esc(v[k] || '')}" ${o.req ? 'required' : ''} ${o.list ? `list="${o.list}"` : ''} ${o.type ? `type="${o.type}"` : ''} autocomplete="off"></label>`;
    const evf = isNew ? `<fieldset><legend>Festival, salle ou événement</legend><p class="hint full">Facultatif. D’autres pourront être ajoutés dans l’onglet « Festivals / salles » de la fiche.</p>${eventFields('ev_')}</fieldset>` : '';
    openPanel('stcform', panelShell(isNew ? 'Nouvelle structure' : v.name, 'Structure', `<form id="stc-form" class="bk-form stc-form" novalidate>
      <fieldset><legend>Structure</legend>${f('name', 'Nom', { full: true, req: true })}
        <div class="field full"><span id="stf-tags-l">Types (tags)</span><div class="stc-tagpick" role="group" aria-labelledby="stf-tags-l">${allTags.map(t => `<label class="chipchk"><input type="checkbox" name="tags" value="${esc(t)}" ${v.tags.includes(t) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>
          <input class="input stc-newtag" name="newtag" placeholder="Autre type (le créer)…" aria-label="Créer un autre type" autocomplete="off"></div></fieldset>
      <fieldset><legend>Adresse</legend>${f('address', 'Adresse', { full: true })}${f('postal_code', 'Code postal')}${f('city', 'Ville', { list: 'stc-cities3' })}${f('region', 'Région')}${f('country', 'Pays')}
        <datalist id="stc-cities3">${Object.keys(R().LL).map(c => `<option value="${esc(c)}">`).join('')}</datalist>
        <p class="hint full">Dans MATRICE, l’adresse se complète depuis une recherche d’adresse et la structure est localisée (département, coordonnées). Ici : villes de la liste uniquement.</p></fieldset>
      <fieldset><legend>Web, contacts et notes</legend>${f('website', 'Site web', { full: true, type: 'url' })}
        <div class="field full"><span id="stf-c-l">Contacts</span><div class="stc-cpick" role="group" aria-labelledby="stf-c-l">${R().CONTACTS.map(c => `<label class="chk"><input type="checkbox" name="contacts" value="${c.id}" ${linked.includes(c.id) ? 'checked' : ''}><span>${esc(c.display_name)} <span class="hint">${esc(c.email)}</span></span></label>`).join('')}</div></div>
        <label class="field full" for="stf-notes"><span>Notes</span><textarea class="input" id="stf-notes" name="notes" rows="4">${esc(v.notes || '')}</textarea></label></fieldset>${evf}</form>`,
      `${isNew ? '' : '<button class="btn ghost danger" type="button" data-act="stcDelete">Supprimer…</button>'}<span class="grow"></span><button class="btn" type="button" data-act="closePanel">Annuler</button><button class="btn primary" type="submit" form="stc-form">${isNew ? 'Créer la structure' : 'Enregistrer'}</button>`), { full: device() === 'phone' });
  }
  const eventFields = (pre, e = {}) => { const { esc } = X(), R2 = R();
    const sel = (k, l, opts) => `<label class="field" for="${pre}${k}"><span>${l}</span><select class="input" id="${pre}${k}" name="${pre}${k}"><option value=""></option>${opts.map(o => `<option ${e[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    const inp = (k, l, t = 'text', o = '') => `<label class="field ${o}" for="${pre}${k}"><span>${l}</span><input class="input" id="${pre}${k}" name="${pre}${k}" type="${t}" value="${esc(e[k] ?? '')}" autocomplete="off"></label>`;
    return sel('kind', 'Type', R2.EVENT_KINDS) + inp('name', 'Nom du festival, de la salle ou de l’événement', 'text', 'full') + inp('date_start', 'Début', 'date') + inp('date_end', 'Fin', 'date')
      + inp('period', 'Période habituelle', 'text', 'full') + inp('city', 'Ville') + inp('capacity', 'Jauge', 'number') + sel('pricing', 'Payant ou gratuit', R2.PRICING) + inp('price_avg', 'Prix moyen du billet (€)', 'number') + inp('place', 'Lieu (si différent)', 'text', 'full'); };
  function eventForm(s, e){
    const { panelShell, openPanel, device } = X();
    ST.edit = { kind: 'event', sid: s.id, id: e?.id || null }; ST.dirty = false; X().EXT.guard = () => ST.dirty;
    openPanel('stcev', panelShell(e ? (e.name || 'Événement') : 'Festival, salle ou événement', s.name, `<form id="stc-form" class="bk-form stc-form" novalidate><fieldset><legend>Festival, salle ou événement</legend>${eventFields('', e || {})}
      <label class="field full" for="ev-notes"><span>Notes</span><textarea class="input" id="ev-notes" name="notes" rows="3">${X().esc(e?.notes || '')}</textarea></label>
      <p class="hint full">Nom vide = nom de la structure.</p></fieldset></form>`,
      '<span class="grow"></span><button class="btn" type="button" data-act="closePanel">Annuler</button><button class="btn primary" type="submit" form="stc-form">Enregistrer</button>'), { full: device() === 'phone' });
  }
  function popMenu(btn, items, label){
    X().openPop(btn, `<div class="menu" role="menu">${items.map(([act, ic, l, x = '']) => `<button type="button" role="menuitem" data-act="${act}" ${x}>${X().icon(ic, 'sm')}${X().esc(l)}</button>`).join('')}</div>`, { label, cls: 'bk-pop' });
  }

  // ───────────────────────── Actions
  const rr = sel => { X().renderMain(); if (sel) X().$(sel)?.focus(); };
  const cur = () => byId(ST.open);
  function open(id, tab = 'home'){ ST.open = id; ST.tab = tab; ST.editRole = null; X().renderMain(); X().$('#main').scrollTop = 0; X().$('#main h1')?.focus?.(); }
  const ACTS = {
    stcOpen: b => open(b.dataset.id),
    stcBack: () => { ST.open = null; rr('#stc-q'); },
    stcNewContact: () => window.MATRICE_CONTACTS.newFor(ST.open),   // V10 : formulaire Contacts prérempli avec la structure
    stcContact: b => { X().go('contacts'); window.MATRICE_CONTACTS.open(b.dataset.id); },
    stcHist: () => { ST.histAll = !ST.histAll; rr('[data-act="stcHist"]'); },
    stcTab: b => { ST.tab = b.dataset.tab; ST.editRole = null; rr(`[data-act="stcTab"][data-tab="${b.dataset.tab}"]`); },
    stcNew: () => structForm(null),
    stcEdit: () => structForm(cur()),
    stcSim: b => sim(b.dataset.m),
    stcCreate: b => { if (X().$('.pop')?._from === b){ X().closePop(); return; } popMenu(b, [['stcShowNew', 'calendar-days', 'Nouvelle date'], ['stcTaskNew', 'list-checks', 'Nouvelle tâche'], ['stcSuiviNew', 'target', 'Nouveau suivi']], 'Créer'); },
    stcMore: b => { if (X().$('.pop')?._from === b){ X().closePop(); return; } const s = cur();
      popMenu(b, isInactive(s) ? [['stcActive', 'rotate-ccw', 'Réactiver la structure', 'data-on="0"']] : [['stcActive', 'archive', 'Marquer inactive…', 'data-on="1"']], 'Plus d’actions'); },
    stcActive: async b => { const s = cur(), on = b.dataset.on === '1'; X().closePop();
      if (on && !(await X().askConfirm('Marquer la structure inactive ?', `« ${s.name} » reste enregistrée avec ses contacts, suivis, dates et documents. Elle n’est plus proposée par défaut (liste des structures, prospection) ; tu la retrouves avec « Afficher les structures inactives » et tu peux la réactiver à tout moment.`, 'Marquer inactive'))) return;
      s.inactive_at = on ? TODAY : null; rr(); X().toast(on ? 'Structure marquée inactive' : 'Structure réactivée'); },
    stcTypes: b => { if (X().$('.pop')?._from === b){ X().closePop(); return; } typesPop(b); },
    stcDisplay: b => { if (X().$('.pop')?._from === b){ X().closePop(); return; } displayPop(b); },
    stcFilters: () => filtersSheet(),
    stcTagsClear: () => { ST.tags = []; X().closePop(); rr('[data-act="stcTypes"]'); refreshFilters(); },
    stcTagOnly: b => { ST.tags = [b.dataset.tag]; ST.open = null; X().closePanel({ force: true }); rr('[data-act="stcTypes"]'); },
    stcUnset: b => { const k = b.dataset.k; if (k === 'q') ST.q = ''; else if (k === 'near') ST.near = null; else if (k === 'inactive') ST.showInactive = false; else ST.tags = ST.tags.filter(t => t !== k.slice(4)); rr('.bk-active .fchip, #stc-q'); refreshFilters(); },
    stcReset: () => { Object.assign(ST, { q: '', tags: [], near: null, nearCity: '', showInactive: false }); rr('#stc-q'); refreshFilters(); },
    stcNearClear: () => { ST.near = null; ST.nearCity = ''; rr('#stc-near input'); refreshFilters(); },
    stcRoleEdit: b => { ST.editRole = `${b.dataset.c}|${ST.open}`; rr('#stc-role'); },
    stcRoleCancel: () => { ST.editRole = null; rr(); },
    stcRoleSave: b => { const l = R().LINKS.find(x => x.contact_id === b.dataset.c && x.structure_id === ST.open), v = X().$('#stc-role').value.trim(), c = contactById(b.dataset.c);
      l.role = v && v !== refRoles(c) ? v : null; ST.editRole = null; rr(); X().toast(l.role ? 'Fonction dans cette structure enregistrée (fiche du contact inchangée)' : 'Fonctions du contact reprises'); },
    stcRoleReset: b => { const l = R().LINKS.find(x => x.contact_id === b.dataset.c && x.structure_id === ST.open); l.role = null; rr(); X().toast('Fonctions du contact reprises'); },
    stcSuiviOpen: b => { X().go('suivi'); SVM().open(b.dataset.id); },
    stcSuiviNew: () => { X().closePop(); const id = SVM().newFor(ST.open); X().go('suivi'); SVM().open(id); X().toast('Suivi créé pour cette structure'); },
    stcShowNew: () => { X().closePop(); const s = cur(); BK().openShow(null, { isNew: true, prefill: { structure_id: s.id, venue: s.name, city: s.city, department: s.department_code, status: s.tags.includes('Festival') ? 'Option Festival' : 'Option Salle' } }); },
    stcShow: b => BK().openShow(b.dataset.id),
    stcTaskNew: () => { X().closePop(); sim('Nouvelle tâche liée à la structure : fenêtre de tâche de To Do (écran non prototypé)'); },
    stcEvNew: () => eventForm(cur(), null),
    stcEvEdit: b => eventForm(cur(), R().EVENTS.find(e => e.id === b.dataset.id)),
    stcEvDel: async b => { const e = R().EVENTS.find(x => x.id === b.dataset.id);
      if (!(await X().askConfirm('Supprimer l’événement ?', `Supprimer « ${e.name || cur().name} » des festivals / salles de cette structure ?`, 'Supprimer'))) return;
      R().EVENTS.splice(R().EVENTS.indexOf(e), 1); rr(); X().toast('Supprimé'); },
    stcAdminFrom: () => { const s = cur(); s.admin = { ...s.admin, address: s.address, postal_code: s.postal_code, city: s.city, country: s.country }; rr(); X().toast('Adresse de la fiche reprise'); },
    stcDelete: async () => { const s = byId(ST.edit.id);
      if (!(await X().askConfirm('Supprimer la structure ?', `Supprimer la structure « ${s.name} » ? Ses liens avec les contacts sont retirés ; les dates, suivis et tâches liés restent, sans structure. Ses événements (festivals, saisons) restent en base mais ne sont plus visibles.`, 'Supprimer la structure'))) return;
      const L = R().LINKS; for (let i = L.length - 1; i >= 0; i--) if (L[i].structure_id === s.id) L.splice(i, 1);
      BK().DB.shows.forEach(x => { if (x.structure_id === s.id) x.structure_id = null; }); SVM().DB.prospects.forEach(p => { if (p.structure_id === s.id) p.structure_id = null; });
      R().STRUCTURES.splice(R().STRUCTURES.indexOf(s), 1); ST.dirty = false; X().closePanel({ force: true }); ST.open = null; rr('#stc-q'); X().toast('Structure supprimée'); },
  };
  function submit(e){
    const f = e.target;
    if (f.id === 'stc-near'){ e.preventDefault(); const city = String(new FormData(f).get('autour') || '').trim(), km = Number(new FormData(f).get('km')) || 50;
      const k = Object.keys(R().LL).find(c => norm(c) === norm(city)); ST.nearCity = city; ST.nearKm = km;
      if (!city){ ST.near = null; rr(); return; }
      if (!k){ X().toast(`Ville « ${city} » introuvable dans les villes du prototype`, 'triangle-alert'); return; }
      ST.near = { label: k, lat: R().LL[k][0], lng: R().LL[k][1], km }; X().closePanel({ force: true }); rr('#stc-q'); return; }
    if (f.id !== 'stc-form' || !ST.edit) return; e.preventDefault();
    const fd = new FormData(f), v = Object.fromEntries(fd), E = ST.edit;
    if (E.kind === 'event'){ const s = byId(E.sid), o = { kind: v.kind, name: v.name.trim() || s.name, date_start: v.date_start || null, date_end: v.date_end || null, period: v.period, place: v.place, city: v.city,
        capacity: Number(v.capacity) || null, pricing: v.pricing, price_avg: Number(v.price_avg) || null, notes: v.notes };
      if (E.id) Object.assign(R().EVENTS.find(x => x.id === E.id), o); else R().EVENTS.push({ id: 'e' + Date.now(), structure_id: s.id, ...o });
      X().toast('Enregistré'); }
    if (E.kind === 'struct'){
      if (!v.name.trim()){ X().toast('Indique le nom de la structure', 'triangle-alert'); f.elements.name.focus(); return; }
      const tags = [...fd.getAll('tags'), ...(v.newtag.trim() ? [v.newtag.trim()] : [])], k = Object.keys(R().LL).find(c => norm(c) === norm(v.city)), g = k ? R().GEO[k] : null;
      const before = E.id ? byId(E.id) : null, moved = !before || before.city !== v.city || before.address !== v.address;
      const row = { name: v.name.trim(), tags: [...new Set(tags)], address: v.address, postal_code: v.postal_code || (k ? R().LL[k][2] : ''), city: v.city, region: v.region || (g ? g[2] : ''), country: v.country || 'France', website: v.website, notes: v.notes,
        ...(moved ? { lat: k ? R().LL[k][0] : null, lng: k ? R().LL[k][1] : null, department_code: g ? g[0] : '', department_name: g ? g[1] : '' } : {}) };
      let id = E.id;
      if (id) Object.assign(before, row); else { id = 'sn' + Date.now(); R().STRUCTURES.push({ id, inactive_at: null, admin: {}, created_at: TODAY, lat: null, lng: null, department_code: '', department_name: '', ...row }); }
      const want = fd.getAll('contacts'), L = R().LINKS;
      for (let i = L.length - 1; i >= 0; i--) if (L[i].structure_id === id && !want.includes(L[i].contact_id)) L.splice(i, 1);
      want.filter(c => !L.some(l => l.structure_id === id && l.contact_id === c)).forEach(c => L.push({ contact_id: c, structure_id: id, role: null }));
      if (!E.id){ const ev = ['kind', 'name', 'date_start', 'date_end', 'period', 'city', 'capacity', 'pricing', 'price_avg', 'place'].some(x => (v['ev_' + x] || '') !== '');
        if (ev) R().EVENTS.push({ id: 'e' + Date.now(), structure_id: id, kind: v.ev_kind, name: v.ev_name || row.name, date_start: v.ev_date_start || null, date_end: v.ev_date_end || null, period: v.ev_period,
          place: v.ev_place, city: v.ev_city || row.city, capacity: Number(v.ev_capacity) || null, pricing: v.ev_pricing, price_avg: Number(v.ev_price_avg) || null, notes: '' }); }
      if (v.city && !k) X().toast('Structure enregistrée — ville hors des villes du prototype : non localisée (pas de distance)', 'info'); else X().toast(E.id ? 'Fiche enregistrée' : 'Structure créée');
      if (!E.id){ ST.open = id; ST.tab = 'home'; } }
    ST.dirty = false; ST.edit = null; X().EXT.guard = null; X().closePanel({ force: true }); X().renderMain();
  }
  function change(t){
    if (t.dataset.stcview !== undefined){ ST.view = t.value; X().P.stView = t.value; X().save(); X().renderMain(); X().$(`[data-stcview][value="${t.value}"]`)?.focus(); return true; }
    if (t.id === 'stc-q' || t.closest?.('#stc-near')) return true;   // déjà traité à la saisie / à l’envoi (évite un rendu pendant la perte de focus)
    if (t.dataset.stctag !== undefined){ const k = t.dataset.stctag; ST.tags = t.checked ? [...ST.tags, k] : ST.tags.filter(x => x !== k); const inPop = !!t.closest('.pop');
      X().renderMain(); refreshFilters(); if (inPop){ typesPop(X().$('[data-act="stcTypes"]')); X().$(`.stc-typespop [data-stctag="${CSS.escape(k)}"]`)?.focus(); } return true; }
    if (t.dataset.stcx){ ST[t.dataset.stcx] = t.checked; const inPop = !!t.closest('.pop'); X().renderMain(); refreshFilters(); if (inPop){ displayPop(X().$('[data-act="stcDisplay"]')); X().$('#stp-inactive')?.focus(); } return true; }
    if (t.dataset.stctask){ const k = SVM().DB.tasks.find(x => x.id === t.dataset.stctask); k.status = t.checked ? 'Done' : 'To Do'; if (t.checked){ touchLinger(k.id); X().toast('Tâche faite'); } rr(`[data-stctask="${k.id}"]`); return true; }
    if (t.dataset.admin){ const s = cur(); s.admin = { ...s.admin, [t.dataset.admin]: t.value.trim() }; X().toast('Enregistré'); return true; }
    if (t.id === 'stc-attach'){ const v = t.value, c = R().CONTACTS.find(x => v.startsWith(x.display_name + ' — ') || norm(x.email) === norm(v) || norm(x.display_name) === norm(v));
      if (!c){ X().toast('Choisis un contact dans la liste', 'triangle-alert'); return true; }
      if (!R().LINKS.some(l => l.contact_id === c.id && l.structure_id === ST.open)) R().LINKS.push({ contact_id: c.id, structure_id: ST.open, role: null });
      t.value = ''; setTimeout(() => rr('#stc-attach')); X().toast(`${c.display_name} rattaché·e à la structure`); return true; }   // rendu différé : le champ a encore le focus
    if (GR.change(t)) return true;
    if (t.closest?.('#stc-form')){ ST.dirty = true; return true; }
    return false;
  }
  function input(t){
    if (t.id === 'stc-q'){ ST.q = t.value; const pos = t.selectionStart; X().renderMain(); const q = X().$('#stc-q'); if (q){ q.focus(); q.setSelectionRange(pos, pos); } return true; }
    if (t.closest?.('#stc-form')){ ST.dirty = true; return true; }
    return false;
  }
  function keydown(e){
    if (GR.keydown(e)) return true;
    const r = e.target.closest?.('.stc-row'); if (r && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); open(r.dataset.stid); return true; }
    return false;
  }
  document.addEventListener('submit', submit);
  document.addEventListener('click', e => { const r = e.target.closest?.('.stc-row'); if (r && !e.target.closest('button,a,input,select')) open(r.dataset.stid); });
  document.addEventListener('toggle', e => { const d = e.target; if (d.dataset?.stcfold) ST[d.dataset.stcfold] = d.open; }, true);

  const prev = window.MX_EXT || {}, pc = prev.change, pi = prev.input, pk = prev.keydown, pd = prev.discard;
  window.MX_EXT = Object.assign(prev, {
    pages: { ...(prev.pages || {}), structures: page }, after: { ...(prev.after || {}), structures: main => GR.after(main) },
    acts: { ...(prev.acts || {}), ...ACTS, ...GR.acts },
    change: (t, e) => change(t) || (pc ? pc(t, e) : false),
    input: (t, e) => input(t) || (pi ? pi(t, e) : false),
    keydown: e => keydown(e) || (pk ? pk(e) : false),
    discard: () => { ST.dirty = false; ST.edit = null; pd?.(); },
  });
  window.MATRICE_STRUCTURES = { ST, open, rows };   // recherche globale et tests automatisés
})();

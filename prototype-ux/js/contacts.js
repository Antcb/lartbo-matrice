// MATRICE — prototype V10 : Répertoire › Contacts (données fictives, aucune connexion).
// Référence fonctionnelle lue en lecture seule sur main : js/views/contacts.js (liste, recherche, colonnes Nom / Structure(s) / Mail / Téléphone,
// 300 premiers, « Aucun contact ne correspond. »), js/forms.js (editContact : Prénom, Nom, Structures, Poste(s), Mail, Mail 2, Téléphone,
// Téléphone 2, Notes ; nom affiché ; doublon par mail sans fusion ; suppression ; bloc Prospection), js/selectors.js (linksOfContact,
// contactsWithMail, prospectionState), js/constants.js (CONTACT_ROLES). Contact principal : valeur « ★ » dans les postes du contact (règle actuelle).
// Données : js/repertoire.js, partagées avec Structures, Booking et Suivi — une modification ici se voit aussitôt dans les fiches Structures.
(() => {
  'use strict';
  const X = () => window.MX, R = () => window.MATRICE_REPERTOIRE, ST = () => window.MATRICE_STRUCTURES;
  const CT = { q: '', open: null, edit: null, dirty: false, linkOpen: false };
  const norm = t => X().norm(String(t || ''));
  const byId = id => R().CONTACTS.find(c => c.id === id);
  const structById = id => R().STRUCTURES.find(s => s.id === id);
  const linksOf = cid => R().LINKS.filter(l => l.contact_id === cid);
  const structsOf = cid => linksOf(cid).map(l => structById(l.structure_id)).filter(Boolean);
  const isStar = c => (c.roles || []).includes('★');
  const posts = c => (c.roles || []).filter(r => r !== '★');
  const nameOf = c => c.display_name || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.email || c.email_2 || 'Contact sans nom';
  const initials = c => (nameOf(c).split(/[\s-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('') || '?').toUpperCase();
  const tel = t => String(t || '').replace(/\s/g, '');
  const sim = m => X().toast(m, 'info');
  const avatar = (c, big = false) => `<span class="ct-av ${big ? 'big' : ''}" aria-hidden="true">${X().esc(initials(c))}</span>`;
  const linkMail = (m, label) => `<a href="mailto:${X().esc(m)}">${X().icon('mail', 'sm')}${X().esc(label || m)}</a>`;
  const linkTel = (t, label) => `<a href="tel:${X().esc(tel(t))}">${X().icon('phone', 'sm')}${X().esc(label || t)}</a>`;

  // ───────────────────────── Liste : recherche de main (nom, mails, téléphones, postes, structures) + téléphone sans espaces
  function rows(){
    const words = norm(CT.q).split(/\s+/).filter(Boolean);
    let l = R().CONTACTS;
    if (words.length) l = l.filter(c => { const hay = norm([nameOf(c), c.email, c.email_2, c.phone, c.phone_2, tel(c.phone), tel(c.phone_2), posts(c).join(' '),
      ...linksOf(c.id).map(k => k.role || ''), ...structsOf(c.id).map(s => s.name)].join(' ')); return words.every(w => hay.includes(w)); });
    return l.slice().sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr'));
  }
  const structChips = c => { const ss = structsOf(c.id);
    return ss.length ? ss.map(s => `<button class="ct-st ${s.inactive_at ? 'is-off' : ''}" type="button" data-act="ctStruct" data-id="${s.id}" title="Ouvrir la fiche ${X().esc(s.name)}">${X().esc(s.name)}${s.inactive_at ? '<span class="sr"> (inactive)</span>' : ''}</button>`).join('')
      : '<span class="muted">Aucune structure</span>'; };
  // V10.1 : ligne de carnet — 1) nom et postes, 2) structures, 3) coordonnées regroupées et discrètes ; raccourcis conservés
  function row(c){
    const { esc, icon } = X(), p = posts(c), more = [c.email_2, c.phone_2].filter(Boolean).length;
    return `<li class="ct-row"><div class="ct-who">${avatar(c)}<div class="ct-whot"><span class="ct-nl"><button class="ct-name" type="button" data-act="ctOpen" data-id="${c.id}" aria-label="${esc(`${nameOf(c)}. Ouvrir la fiche`)}">${esc(nameOf(c))}</button>${isStar(c) ? '<span class="star" title="Contact principal (★)" aria-label="contact principal">★</span>' : ''}</span>
        <span class="ct-posts">${esc(p.join(', ') || 'Poste non renseigné')}</span></div></div>
      <div class="ct-sts">${structChips(c)}</div>
      <div class="ct-coord">${c.email ? `<a href="mailto:${esc(c.email)}">${icon('mail', 'sm')}<span>${esc(c.email)}</span></a>` : ''}${c.phone ? `<a class="ct-tel" href="tel:${esc(tel(c.phone))}">${icon('phone', 'sm')}<span>${esc(c.phone)}</span></a>` : ''}${!c.email && !c.phone ? '<span class="muted">Aucune coordonnée</span>' : ''}${more ? `<span class="ct-sub">+ ${more} autre${more > 1 ? 's' : ''}</span>` : ''}</div>
      <div class="ct-quick">${c.email ? `<a href="mailto:${esc(c.email)}" aria-label="Écrire à ${esc(nameOf(c))}" title="${esc(c.email)}">${icon('mail', 'sm')}</a>` : ''}${c.phone ? `<a href="tel:${esc(tel(c.phone))}" aria-label="Appeler ${esc(nameOf(c))}" title="${esc(c.phone)}">${icon('phone', 'sm')}</a>` : ''}</div></li>`;
  }
  function listPage(){
    const { pageHead, D, esc, icon, device } = X(), t = { ...D.MODULES.flatMap(m => m.tabs.map(x => ({ ...x, module: m }))).find(x => x.id === 'contacts') };
    const l = rows(), phone = device() === 'phone', shown = l.slice(0, 300);
    const acts = phone ? '' : `<button class="btn sm primary" type="button" data-act="ctNew">${icon('plus', 'sm')}Nouveau contact</button>`;
    const bar = `<div class="bk-bar"><div class="bk-bar1 ct-bar"><label class="bk-search">${icon('search', 'sm')}<input type="search" id="ct-q" value="${esc(CT.q)}" placeholder="Nom, mail, téléphone, poste, structure…" aria-label="Rechercher un contact (nom, mail, téléphone, poste ou structure)" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      ${phone ? `<button class="btn sm primary icon" type="button" data-act="ctNew" aria-label="Nouveau contact">${icon('plus', 'sm')}</button>` : ''}</div>
      <p class="stc-count ct-count">${l.length} personne${l.length > 1 ? 's' : ''}${CT.q ? ` pour « ${esc(CT.q)} »` : ''}</p></div>`;
    // regroupement alphabétique (repère de lecture, sans couleur)
    let cur = '', body = '';
    shown.forEach(c => { const k = norm(nameOf(c))[0]?.toUpperCase() || '#'; if (k !== cur){ if (cur) body += '</ul></section>'; cur = k; body += `<section class="ct-grp" aria-labelledby="ct-l-${esc(k)}"><h2 class="ct-letter" id="ct-l-${esc(k)}">${esc(k)}</h2><ul class="ct-list">`; } body += row(c); });
    if (cur) body += '</ul></section>';
    const empty = !R().CONTACTS.length ? `<div class="bk-empty ct-empty"><p>Aucun contact pour l’instant.</p><button class="btn primary sm" type="button" data-act="ctNew">${icon('plus', 'sm')}Nouveau contact</button></div>`
      : `<div class="bk-empty ct-empty"><p>Aucun contact ne correspond.</p><p class="hint">La recherche porte sur le nom, les mails, les téléphones, les postes et les structures.</p>
        <div class="stc-tabacts"><button class="btn sm" type="button" data-act="ctClear">Effacer la recherche</button><button class="btn sm primary" type="button" data-act="ctNew">${icon('plus', 'sm')}Nouveau contact</button></div></div>`;
    return pageHead(t, { acts }) + bar + (shown.length ? `<div class="ct-book">${body}</div>${l.length > 300 ? '<p class="hint">300 premiers résultats affichés — affine la recherche.</p>' : ''}` : empty);
  }

  // ───────────────────────── Fiche contact
  // Prospection : état lu comme prospectionState de main, à partir des structures rattachées (les exclusions manuelles et l'historique ne sont pas simulés)
  function prospection(c){
    const ss = structsOf(c.id), onlyOff = ss.length && ss.every(s => s.inactive_at);
    return onlyOff ? 'Hors prospection : lié uniquement à des structures inactives (il y revient si l’une est réactivée ou s’il est rattaché à une structure active).'
      : c.prospection_exclue_at ? `Exclu de la prospection par l’équipe depuis le ${X().dShort?.(c.prospection_exclue_at) || c.prospection_exclue_at}. Un rattachement à une structure ne le remet pas en prospection.` : 'En prospection.';
  }
  // V10.2 : fiche « carte de visite » — identité compacte avec ses coordonnées, actions à côté ; un seul bloc de largeur contenue
  // (structures, puis prospection et notes côte à côte). Aucune information retirée par rapport à la V10.1.
  // V12 : fiche « personne » — identité sur la page (sans grand panneau), coordonnées en premier plan sous forme de lignes d'action
  // (Écrire / Appeler + valeur), puis structures, prospection et notes. Données, textes et actions inchangés.
  function fiche(c){
    const { esc, icon } = X(), p = posts(c);
    const acts = `<button class="btn sm ct-act ct-act-edit" type="button" data-act="ctEdit" aria-label="Modifier" title="Modifier">${icon('pencil', 'sm')}<span aria-hidden="true">Modifier</span></button><button class="btn sm ghost icon ct-act" type="button" data-act="ctMore" aria-haspopup="menu" aria-label="Plus d’actions">${icon('ellipsis', 'sm')}</button>`;
    const coords = [[c.email, 'Écrire', 'mail', m => 'mailto:' + m], [c.email_2, 'Écrire — 2ᵉ mail', 'mail', m => 'mailto:' + m], [c.phone, 'Appeler', 'phone', t => 'tel:' + tel(t)], [c.phone_2, 'Appeler — 2ᵉ numéro', 'phone', t => 'tel:' + tel(t)]].filter(([v]) => v);
    // V13 « carte de visite » : identité et coordonnées en colonne gauche, structures rattachées en colonne principale, notes et prospection en dessous
    const hero = `<header class="ct-hero rep-folio"><div class="rep-folio-id">${avatar(c, true)}<div class="ct-hero-t"><p class="rep-kind">Contact<span class="chip">Données fictives</span></p>
        <h1>${esc(nameOf(c))}${isStar(c) ? ' <span class="star" title="Contact principal (★) — marque portée par le contact, valable dans toutes ses structures" aria-label="contact principal">★</span>' : ''}</h1>
        <p class="ct-hero-p">${esc(p.join(' · ') || 'Poste non renseigné')}</p></div></div>
      <div class="ct-acts stc-hero-a">${acts}</div></header>
      ${coords.length ? `<ul class="ct-reach" aria-label="Coordonnées de ${esc(nameOf(c))}">${coords.map(([v, l, ic, h]) => `<li><a class="ct-tile" href="${esc(h(v))}"><span class="ct-tile-l">${icon(ic, 'sm')}${esc(l)}</span><span class="ct-tile-v">${esc(v)}</span></a></li>`).join('')}</ul>` : '<p class="muted ct-nocoord">Aucune coordonnée.</p>'}`;
    const foot = `<div class="ct-side">
      <section aria-labelledby="ct-pr-h"><h2 class="ct-h" id="ct-pr-h">Prospection</h2><p>${esc(prospection(c))}</p>
        <details class="ct-help"><summary>${icon('info', 'sm')}<span>Brevo et exclusion</span></summary><p>Le désabonnement Brevo n’est jamais modifié. Exclure ou remettre en prospection (motif demandé, action tracée) n’est pas simulé ici.</p></details></section>
      <section aria-labelledby="ct-no-h"><h2 class="ct-h" id="ct-no-h">Notes</h2>${c.notes ? `<div class="sv-md">${esc(c.notes)}</div>` : '<p class="muted">Aucune note.</p>'}</section></div>`;
    return `<div class="sv-top"><button class="btn ghost sm" type="button" data-act="ctBack">${icon('arrow-left', 'sm')}Contacts</button></div>
      <article class="ct-card ct-v13" aria-label="Fiche de ${esc(nameOf(c))}"><div class="ct-idcard">${hero}</div><div class="ct-cols"><div class="ct-sheet">${structSec(c)}</div>${foot}</div></article>`;
  }
  // Structures rattachées : fonction propre à la structure (contact_structures.role) ou postes du contact ; rattacher / retirer
  // V13 : prochaine date posée dans la structure (donnée de Booking, lecture seule) — situe la personne dans l'activité
  const nextAt = sid => { const B = window.MATRICE_BOOKING, n = B?.DB.shows.filter(x => x.structure_id === sid && x.date >= '2026-11-27' && B.stage(x.status) !== 'off' && !x.archived_at).sort((a, b) => a.date.localeCompare(b.date))[0];
    return n ? `<span class="ct-link-x">Prochaine date ${X().esc(B.fmtMed(n.date))} ${n.date.slice(0, 4)} — ${X().esc(B.projName(n.project_id))}</span>` : ''; };
  function structSec(c){
    const { esc, icon } = X(), ls = linksOf(c.id), linked = ls.map(l => l.structure_id);
    const choices = R().STRUCTURES.filter(s => !linked.includes(s.id) && !s.inactive_at).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const item = l => { const s = structById(l.structure_id); if (!s) return '';
      return `<li class="ct-link"><span class="stc-mono ${s.inactive_at ? 'off' : ''}" aria-hidden="true">${esc(s.name.replace(/[’']/g, ' ').split(/[\s-]+/).filter(w => w && !/^(le|la|les|l|de|des|du|d|et)$/i.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase())}</span>
        <div class="ct-link-t"><span class="ct-link-l"><button class="ct-link-n" type="button" data-act="ctStruct" data-id="${s.id}">${esc(s.name)}</button>
          <span class="ct-role ${l.role ? 'own' : ''}">${l.role ? esc(l.role) : `${esc(posts(c).join(', ') || 'Poste non renseigné')}<span class="sr"> (postes du contact)</span>`}</span></span>
          <span class="ct-link-m">${esc([s.tags?.[0], s.city, s.inactive_at ? 'inactive' : ''].filter(Boolean).join(' · '))}</span>${nextAt(s.id)}</div>
        <button class="btn ghost sm ct-unlink" type="button" data-act="ctUnlink" data-id="${s.id}" aria-label="Retirer le rattachement à ${esc(s.name)}">Retirer</button></li>`; };
    return `<section class="ct-links" aria-labelledby="ct-st-h"><div class="ct-links-h"><h2 class="ct-h" id="ct-st-h">Structures <span class="count">${ls.length}</span></h2>
        <details class="ct-help"><summary aria-label="Aide sur les structures rattachées">${icon('info', 'sm')}</summary><p>La fonction affichée est celle propre à la structure si elle existe (elle se modifie depuis la fiche de la structure) ; sinon, les postes du contact, en gris. On ne rattache que des structures actives ; une structure inactive se rattache après réactivation.</p></details></div>
      ${ls.length ? `<ul class="ct-links-l">${ls.map(item).join('')}</ul>` : '<p class="muted ct-none">Rattaché à aucune structure.</p>'}
      <label class="stc-attach ct-attach"><span class="sr">Rattacher à une structure</span>${icon('plus', 'sm')}<input class="input" id="ct-attach" list="ct-alls" placeholder="Rattacher à une structure…" autocomplete="off">
        <datalist id="ct-alls">${choices.map(s => `<option value="${esc(s.name)} — ${esc(s.city || '')}">`).join('')}</datalist></label></section>`;
  }
  function page(){
    if (CT.open){ const c = byId(CT.open); if (c) return fiche(c); CT.open = null; }
    return listPage();
  }

  // ───────────────────────── Formulaire (panneau latéral sur Mac, plein écran sur iPhone) — champs de editContact (main)
  function form(c, prefill = {}){
    const { panelShell, openPanel, esc, device } = X(), isNew = !c, v = c || { roles: [], ...prefill };
    const linked = c ? linksOf(c.id).map(l => l.structure_id) : (prefill._structures || []);
    const roles = [...new Set([...R().CONTACT_ROLES, ...R().CONTACTS.flatMap(x => x.roles || [])])].filter(r => r !== '★').sort((a, b) => a.localeCompare(b, 'fr'));
    const structs = R().STRUCTURES.filter(s => !s.inactive_at || linked.includes(s.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    CT.edit = { id: c?.id || null }; CT.dirty = false; X().EXT.guard = () => CT.dirty;
    const f = (k, l, type = 'text', o = '') => `<label class="field ${o}" for="ctf-${k}"><span>${l}</span><input class="input" id="ctf-${k}" name="${k}" type="${type}" value="${esc(v[k] || '')}" autocomplete="off" ${type === 'email' ? 'autocapitalize="off" spellcheck="false"' : ''}></label>`;
    openPanel('ctform', panelShell(isNew ? 'Nouveau contact' : nameOf(v), 'Contact', `<form id="ct-form" class="bk-form stc-form" novalidate>
      <fieldset><legend>Identité</legend>${f('first_name', 'Prénom')}${f('last_name', 'Nom')}<p class="hint full">Au moins un nom (ou un mail) est nécessaire.</p></fieldset>
      <fieldset><legend>Postes</legend><div class="field full"><span id="ctf-r-l">Poste(s)</span><div class="stc-tagpick" role="group" aria-labelledby="ctf-r-l">${roles.map(r => `<label class="chipchk"><input type="checkbox" name="roles" value="${esc(r)}" ${(v.roles || []).includes(r) ? 'checked' : ''}><span>${esc(r)}</span></label>`).join('')}</div>
        <input class="input stc-newtag" name="newrole" placeholder="Autre poste (le créer)…" aria-label="Créer un autre poste" autocomplete="off"></div>
        <label class="chk full"><input type="checkbox" name="star" ${isStar(v) ? 'checked' : ''}><span>★ Contact principal <span class="hint">— dans MATRICE, marque « ★ » parmi les postes : elle vaut pour toutes les structures du contact.</span></span></label></fieldset>
      <fieldset><legend>Coordonnées</legend>${f('email', 'Mail', 'email')}${f('email_2', 'Mail 2', 'email')}${f('phone', 'Téléphone', 'tel')}${f('phone_2', 'Téléphone 2', 'tel')}</fieldset>
      <fieldset><legend>Structures</legend><div class="field full"><span id="ctf-s-l">Structures rattachées</span><div class="stc-cpick" role="group" aria-labelledby="ctf-s-l">${structs.map(s => `<label class="chk"><input type="checkbox" name="structures" value="${s.id}" ${linked.includes(s.id) ? 'checked' : ''}><span>${esc(s.name)} <span class="hint">${esc(s.city || '')}${s.inactive_at ? ' · inactive' : ''}</span></span></label>`).join('')}</div></div></fieldset>
      <fieldset><legend>Notes</legend><label class="field full" for="ctf-notes"><span class="sr">Notes</span><textarea class="input" id="ctf-notes" name="notes" rows="4">${esc(v.notes || '')}</textarea></label></fieldset></form>`,
      `${isNew ? '' : '<button class="btn ghost danger" type="button" data-act="ctDelete">Supprimer…</button>'}<span class="grow"></span><button class="btn" type="button" data-act="closePanel">Annuler</button><button class="btn primary" type="submit" form="ct-form">${isNew ? 'Créer le contact' : 'Enregistrer'}</button>`), { full: device() === 'phone' });
  }
  const cap = t => String(t || '').trim().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());   // « cap » de main (initiales en capitale)
  const key = m => String(m || '').trim().toLowerCase();
  async function submit(e){
    const f = e.target; if (f.id !== 'ct-form' || !CT.edit) return; e.preventDefault();
    const fd = new FormData(f), v = Object.fromEntries(fd), id = CT.edit.id, before = id ? byId(id) : null;
    const first_name = cap(v.first_name), last_name = cap(v.last_name), email = v.email.trim(), email_2 = v.email_2.trim();
    const display_name = [first_name, last_name].filter(Boolean).join(' ') || before?.display_name || email || email_2;
    if (!display_name){ X().toast('Indique au moins un nom', 'triangle-alert'); f.elements.first_name.focus(); return; }
    // doublon par mail (main, décisions du 27/10) : à la création, ou pour une adresse ajoutée / modifiée ; jamais de fusion
    const old = before ? [before.email, before.email_2].map(key) : [], fresh = [email, email_2].filter(m => key(m) && !old.includes(key(m)));
    if (fresh.length){ const dups = R().CONTACTS.filter(c => c.id !== id && [c.email, c.email_2].some(m => fresh.map(key).includes(key(m))));
      if (dups.length){ const d = dups[0], mail = fresh.find(m => [d.email, d.email_2].map(key).includes(key(m))), st = structsOf(d.id).map(s => s.name).join(', ');
        const r = await X().askConfirm('Contact déjà présent', `Le mail ${mail} est déjà celui de « ${nameOf(d)} »${st ? ` (${st})` : ''}.\nAucune fusion n’est faite : tu peux ouvrir la fiche existante, ou enregistrer quand même un second contact.\nEn ouvrant la fiche existante, ce que tu viens de saisir ici n’est pas enregistré.`, 'Enregistrer quand même', 'Annuler', 'Ouvrir la fiche existante');
        if (r === 'alt'){ CT.dirty = false; X().closePanel({ force: true }); X().go('contacts'); open(d.id); return; }
        if (!r) return; } }
    const roles = [...new Set([...fd.getAll('roles'), ...(v.newrole.trim() ? [cap(v.newrole)] : []), ...(v.star ? ['★'] : [])])];
    const row = { first_name, last_name, display_name, roles, email, email_2, phone: v.phone.trim(), phone_2: v.phone_2.trim(), notes: v.notes };
    let cid = id;
    if (id) Object.assign(before, row); else { cid = 'cn' + Date.now(); R().CONTACTS.push({ id: cid, created_at: '2026-11-27', ...row }); }
    // structures : comme syncLinks de main — liens ajoutés / retirés, la fonction propre des liens conservés reste
    const want = fd.getAll('structures'), L = R().LINKS;
    for (let i = L.length - 1; i >= 0; i--) if (L[i].contact_id === cid && !want.includes(L[i].structure_id)) L.splice(i, 1);
    want.filter(s => !L.some(l => l.contact_id === cid && l.structure_id === s)).forEach(s => L.push({ contact_id: cid, structure_id: s, role: null }));
    CT.dirty = false; CT.edit = null; X().EXT.guard = null; X().closePanel({ force: true });
    X().toast(id ? 'Contact enregistré' : 'Contact créé');
    if (!id && X().S.tab === 'contacts') CT.open = cid;   // depuis une fiche Structure, on y reste (comme main)
    X().renderMain();
  }

  // ───────────────────────── Actions
  const rr = sel => { X().renderMain(); if (sel) X().$(sel)?.focus(); };
  function open(id){ CT.open = id; CT.linkOpen = false; X().renderMain(); const m = X().$('#main'); if (m) m.scrollTop = 0; }
  function unlink(cid, sid){ const L = R().LINKS; for (let i = L.length - 1; i >= 0; i--) if (L[i].contact_id === cid && L[i].structure_id === sid) L.splice(i, 1); }
  const ACTS = {
    ctOpen: b => open(b.dataset.id),
    ctBack: () => { CT.open = null; rr('#ct-q'); },
    ctNew: () => form(null),
    ctEdit: () => form(byId(CT.open)),
    ctClear: () => { CT.q = ''; rr('#ct-q'); },
    ctStruct: b => { X().go('structures'); ST()?.open(b.dataset.id); },
    ctMore: b => { if (X().$('.pop')?._from === b){ X().closePop(); return; }
      X().openPop(b, `<div class="menu" role="menu"><button type="button" role="menuitem" data-act="ctDelete">${X().icon('trash-2', 'sm')}Supprimer le contact…</button></div>`, { label: 'Plus d’actions', cls: 'bk-pop' }); },
    ctUnlink: async b => { const c = byId(CT.open), s = structById(b.dataset.id);
      if (!(await X().askConfirm('Retirer le rattachement ?', `Retirer ${nameOf(c)} de « ${s.name} » ? Le contact et la structure restent ; sa fonction propre à cette structure est perdue.`, 'Retirer'))) return;
      unlink(c.id, s.id); rr('#ct-attach'); X().toast(`Retiré·e de ${s.name}`); },
    ctDelete: async () => { X().closePop(); const c = byId(CT.edit?.id || CT.open); if (!c) return;
      if (!(await X().askConfirm('Supprimer le contact ?', `Supprimer le contact « ${nameOf(c)} » et ses liens avec les structures ? Les dates, suivis et échanges qui le citaient restent, sans contact. Brevo : une fiche créée par MATRICE est supprimée ; une fiche désabonnée, préexistante, protégée ou partagée avec un autre contact est conservée.`, 'Supprimer le contact'))) return;
      R().LINKS.filter(l => l.contact_id === c.id).map(l => l.structure_id).forEach(s => unlink(c.id, s)); R().CONTACTS.splice(R().CONTACTS.indexOf(c), 1);
      CT.dirty = false; CT.edit = null; X().closePanel({ force: true }); CT.open = null; rr('#ct-q'); X().toast('Contact supprimé'); },
  };
  function change(t){
    if (t.id === 'ct-q') return true;
    if (t.id === 'ct-attach'){ const s = R().STRUCTURES.find(x => !x.inactive_at && (t.value.startsWith(x.name + ' — ') || norm(x.name) === norm(t.value)));
      if (!s){ X().toast('Choisis une structure dans la liste', 'triangle-alert'); return true; }
      if (!R().LINKS.some(l => l.contact_id === CT.open && l.structure_id === s.id)) R().LINKS.push({ contact_id: CT.open, structure_id: s.id, role: null });
      t.value = ''; setTimeout(() => rr('#ct-attach')); X().toast(`Rattaché·e à ${s.name}`); return true; }
    if (t.closest?.('#ct-form')){ CT.dirty = true; return true; }
    return false;
  }
  function input(t){
    if (t.id === 'ct-q'){ CT.q = t.value; const pos = t.selectionStart; X().renderMain(); const q = X().$('#ct-q'); if (q){ q.focus(); q.setSelectionRange(pos, pos); } return true; }
    if (t.closest?.('#ct-form')){ CT.dirty = true; return true; }
    return false;
  }
  document.addEventListener('submit', submit);

  const prev = window.MX_EXT || {}, pc = prev.change, pi = prev.input, pd = prev.discard;
  window.MX_EXT = Object.assign(prev, {
    pages: { ...(prev.pages || {}), contacts: page },
    acts: { ...(prev.acts || {}), ...ACTS },
    change: (t, e) => change(t) || (pc ? pc(t, e) : false),
    input: (t, e) => input(t) || (pi ? pi(t, e) : false),
    discard: () => { CT.dirty = false; CT.edit = null; pd?.(); },
  });
  // Fiche Structure : « Nouveau contact » (prérempli avec la structure, comme main) et ouverture de la fiche d'un contact
  window.MATRICE_CONTACTS = { CT, open, form, newFor: sid => form(null, { _structures: [sid] }), rows };
})();

// MATRICE — prototype V11 : Répertoire › Projets (données fictives, aucune connexion).
// Référence fonctionnelle lue en lecture seule sur main : js/views/projects.js (cartes des artistes, inactifs repliés ; page projet et ses onglets
// Aperçu, Dates, Suivis, Tâches, Échanges, Liens, Fiche artiste, Drive, Modèles de mail, Administratif, Membres), js/forms.js (editProject),
// js/actions.js (openProject, closeProject, addLink, rmLink…), js/selectors.js (defaultCommission, projectCommission, tasksOfProject, projIds),
// js/constants.js (CONFIRMED_PROD, viaArtbo). Données : PROJECTS et SPECTACLES de js/booking.js (partagés), dates, suivis et tâches des autres modules.
(() => {
  'use strict';
  const X = () => window.MX, BK = () => window.MATRICE_BOOKING, SVM = () => window.MATRICE_SUIVI, R = () => window.MATRICE_REPERTOIRE;
  const TODAY = '2026-11-27';
  const PJ = { open: null, tab: 'overview', showInactive: false, showClosed: false, edit: null, dirty: false, linger: {} };
  const LINK_KINDS = ['YouTube', 'Spotify', 'Linktree', 'Instagram', 'Facebook', 'TikTok', 'Deezer', 'Apple Music', 'Bandcamp', 'SoundCloud', 'Site officiel', 'Presse / EPK'];
  const DRIVE_KINDS = ['Production', 'Communication', 'Technique', 'Contrats', 'Photos', 'Presse', 'Vidéos'];
  const CONFIRMED_PROD = ['Confirmée Salle', 'Confirmée Festival'];
  const ARTIST_ONLY = ['Option Artiste', 'Confirmée Artiste'];
  const viaArtbo = s => !ARTIST_ONLY.includes(s?.status);
  // Réglages › Pourcentages par défaut : valeurs de secours de main (booking 15 %, production 20 %) — les Réglages réels ne sont pas lus
  const defaultCommission = mode => mode === 'booking' ? 15 : 20;
  const projectCommission = p => p?.default_artbo_pct != null && p.default_artbo_pct !== '' ? Number(p.default_artbo_pct) : defaultCommission(p?.mode);
  // Échanges et membres de projet (project_logs, project_members) : fictifs, propres à ce module
  const LOGS = [
    { id: 'pl1', project_id: 'lune', date: '2026-11-18', kind: 'Mail', url: '', body: 'Envoi du dossier de presse Tournée Écume aux salles de l’Ouest.' },
    { id: 'pl2', project_id: 'lune', date: '2026-11-05', kind: 'Appel', url: '', body: 'Point avec l’équipe : jauge minimale 300, pas de date en janvier.' },
    { id: 'pl3', project_id: 'cobalt', date: '2026-11-20', kind: 'Lien', url: 'https://video.test/cobalt-live', body: 'Captation live transmise aux programmateurs.' },
  ];
  const MEMBERS = [
    { id: 'm1', project_id: 'lune', first_name: 'Maëlle', last_name: 'Riou', role: 'Chant', email: 'maelle@lune.test', phone: '06 00 00 02 01' },
    { id: 'm2', project_id: 'lune', first_name: 'Tom', last_name: 'Berthier', role: 'Guitare', email: 'tom@lune.test', phone: '06 00 00 02 02' },
    { id: 'm3', project_id: 'lune', first_name: 'Ana', last_name: 'Duval', role: 'Régie son', email: 'ana@lune.test', phone: '' },
    { id: 'm4', project_id: 'cobalt', first_name: 'Léon', last_name: 'Cobalt', role: 'Chant, guitare', email: 'leon@cobalt.test', phone: '06 00 00 02 04' },
    { id: 'm5', project_id: 'cobalt', first_name: 'Hugo', last_name: 'Cobalt', role: 'Batterie', email: '', phone: '' },
  ];
  const DOC_STEPS = 'Envoie ce lien à l’artiste : il remplit sa fiche et dépose ses fichiers (photos, logos, fiche technique, titres…), rangés tout seuls dans son dossier Drive. Il peut revenir sur le même lien pour corriger.';

  // ───────────────────────── Sélecteurs
  const P = () => BK().PROJECTS;
  const byId = id => P().find(p => p.id === id);
  const stage = st => BK().stage(st);
  const showsOf = id => BK().DB.shows.filter(s => s.project_id === id);
  const suivisOf = id => SVM().DB.prospects.filter(x => x.project_ids.includes(id));
  // tâches d'un projet : comme tasksOfProject (projIds) ; une tâche fictive sans projet propre reprend les artistes de son suivi (approximation signalée)
  const taskProj = t => t.project_ids?.length ? t.project_ids : (SVM().DB.prospects.find(x => x.id === t.prospect_id)?.project_ids || []);
  const tasksOf = id => SVM().DB.tasks.filter(t => taskProj(t).includes(id));
  const isDone = t => SVM().isDone(t);
  const logsOf = id => LOGS.filter(l => l.project_id === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const membersOf = id => MEMBERS.filter(m => m.project_id === id).sort((a, b) => String(a.last_name).localeCompare(String(b.last_name), 'fr'));
  const spectaclesOf = id => BK().SPECTACLES.filter(x => x.p === id);
  const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase();
  const fiscalYear = d => { if (!d) return 'Sans date'; const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return m >= 10 ? `${y}-${y + 1}` : `${y - 1}-${y}`; };   // 01/10 → 30/09
  const lingering = id => (PJ.linger[id] || 0) > Date.now();
  const sim = m => X().toast(m, 'info');
  const modeLabel = p => p.mode === 'booking' ? 'Booking seul' : 'Production';
  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const monthOf = d => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
  // V15 : la saison (exercice du 01/10 au 30/09) en 12 mois ; chaque date est une marque dont la forme dit le statut
  const SM = ['oct.', 'nov.', 'déc.', 'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.'];
  function season(p, big = false){
    const { esc } = X(), y0 = Number(TODAY.slice(5, 7)) >= 10 ? Number(TODAY.slice(0, 4)) : Number(TODAY.slice(0, 4)) - 1;
    const from = `${y0}-10-01`, to = `${y0 + 1}-09-30`, list = showsOf(p.id).filter(s => s.date >= from && s.date <= to && stage(s.status) !== 'off' && !s.archived_at);
    const mi = d => { const m = Number(d.slice(5, 7)); return m >= 10 ? m - 10 : m + 2; }, dim = d => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0).getDate();
    const nowM = mi(TODAY), nowX = Math.round((Number(TODAY.slice(8, 10)) - .5) / dim(TODAY) * 100), x = d => Math.round((Number(d.slice(8, 10)) - .5) / dim(d) * 100);
    const n = k => list.filter(s => stage(s.status) === k).length;
    const mk = s => `<i class="ss-m sg-${stage(s.status)}" style="left:${x(s.date)}%" title="${esc(BK().fmtMed(s.date) + ' ' + s.date.slice(0, 4) + ' — ' + s.venue + ' · ' + s.status)}"></i>`;
    const label = `Saison ${y0}-${y0 + 1} : ${n('conf')} confirmée${n('conf') > 1 ? 's' : ''}, ${n('opt')} option${n('opt') > 1 ? 's' : ''}, ${n('int')} intérêt${n('int') > 1 ? 's' : ''}`;
    if (!big){   // compacte (liste) : une ligne de 12 mois, marques sur trois hauteurs
      const cells = SM.map((m, i) => `<span class="ss-c ${i < nowM ? 'is-past' : ''}">${list.filter(s => mi(s.date) === i).map(mk).join('')}${i === nowM ? `<b class="ss-now" style="left:${nowX}%"></b>` : ''}</span>`).join('');
      return `<figure class="ss" aria-label="${esc(label)}"><div class="ss-g" aria-hidden="true">${cells}</div></figure>`;
    }
    // V15.1 : grande frise lue comme une table — une ligne par statut (libellé + nombre), une colonne par mois, aujourd'hui en accent
    const lanes = [['conf', 'Confirmées'], ['opt', 'Options'], ['int', 'Intérêts']];
    const head = `<span class="ss-h0">${y0}–${y0 + 1}</span>${SM.map((m, i) => `<span class="ss-mh ${i < nowM ? 'is-past' : ''} ${i === nowM ? 'is-now' : ''}"><span class="f">${esc(m)}</span><span class="i">${esc(m[0].toUpperCase())}</span></span>`).join('')}`;
    const rows = lanes.map(([k, l]) => `<span class="ss-ll"><span>${l}</span><b>${n(k)}</b></span>${SM.map((m, i) => `<span class="ss-c ${i < nowM ? 'is-past' : ''}">${list.filter(s => mi(s.date) === i && stage(s.status) === k).map(mk).join('')}${i === nowM ? `<b class="ss-now" style="left:${nowX}%"></b>` : ''}</span>`).join('')}`).join('');
    return `<figure class="ss is-big" aria-label="${esc(label)}"><div class="ss-t" aria-hidden="true">${head}${rows}</div></figure>`;
  }
  const photo = (p, big = false) => `<span class="pj-ph ${big ? 'big' : ''} ${p.active ? '' : 'off'}" aria-hidden="true">${X().esc(initials(p.name))}</span>`;

  // ───────────────────────── Liste : cartes des artistes (actifs, puis inactifs repliés)
  // V13 « line-up » : le nom de l'artiste en grand, ses prochaines dates comme des billets (jour, mois, lieu), l'activité en une phrase
  function card(p){
    const { esc } = X(), y = BK().B.year, yr = showsOf(p.id).filter(s => s.date && Number(s.date.slice(0, 4)) === y), open = tasksOf(p.id).filter(t => !isDone(t)).length;
    const next = showsOf(p.id).filter(s => s.date >= TODAY && stage(s.status) !== 'off' && !s.archived_at).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
    const conf = yr.filter(s => stage(s.status) === 'conf').length, enc = yr.filter(s => ['int', 'opt'].includes(stage(s.status))).length;
    return `<li><article class="pj-card ${p.active ? '' : 'is-off'}"><div class="pj-id"><h3><button class="pj-card-a" type="button" data-act="pjOpen" data-id="${p.id}" aria-label="${esc(`${p.name}. Ouvrir le projet`)}">${esc(p.name)}</button></h3>
        <p class="pj-sub">${esc(modeLabel(p))}${p.active ? '' : ' · inactif'}</p>
        ${season(p)}<dl class="pj-stats"><div><dd>${conf}</dd><dt>confirmée${conf > 1 ? 's' : ''} ${y}</dt></div><div><dd>${enc}</dd><dt>en cours</dt></div><div><dd>${open}</dd><dt>tâche${open > 1 ? 's' : ''}</dt></div></dl></div>
      ${next.length ? `<ol class="pj-tix" aria-label="Prochaines dates">${next.map(s => `<li><span class="pj-pd"><b>${esc(String(Number(s.date.slice(8, 10))))}</b><span>${esc(monthOf(s.date))}</span></span><span class="pj-tv">${esc(s.venue)}${s.city ? `<span class="pj-tcity"> · ${esc(s.city)}</span>` : ''}</span><span class="pj-tc">${esc(s.city || '')}</span></li>`).join('')}</ol>` : '<p class="pj-none">Aucune date à venir</p>'}</article></li>`;
  }
  function listPage(){
    const { pageHead, D, icon, device } = X(), t = { ...D.MODULES.flatMap(m => m.tabs.map(x => ({ ...x, module: m }))).find(x => x.id === 'projets') };
    const act = P().filter(p => p.active).sort((a, b) => a.name.localeCompare(b.name, 'fr')), ina = P().filter(p => !p.active).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const acts = `<button class="btn sm primary ${device() === 'phone' ? 'icon' : ''}" type="button" data-act="pjNew" ${device() === 'phone' ? 'aria-label="Nouveau projet"' : ''}>${icon('plus', 'sm')}${device() === 'phone' ? '' : 'Nouveau projet'}</button>`;
    return pageHead(t, { acts, sub: `${act.length} actif${act.length > 1 ? 's' : ''}` })
      + (act.length ? `<ul class="pj-cards" aria-label="Projets actifs">${act.map(card).join('')}</ul>` : '<div class="bk-empty"><p>Aucun projet actif.</p></div>')
      + (ina.length ? `<details class="sv-fold pj-fold" ${PJ.showInactive ? 'open' : ''} data-pjfold="showInactive"><summary>Projets inactifs <span class="count">${ina.length}</span></summary><ul class="pj-cards">${ina.map(card).join('')}</ul></details>` : '');
  }

  // ───────────────────────── Page projet
  const TABS = p => { const sh = showsOf(p.id), sv = suivisOf(p.id), tk = tasksOf(p.id);
    return [['overview', 'Aperçu'], ['dates', 'Dates', sh.length], ['suivis', 'Suivis', sv.filter(x => !SVM().suiviClosed(x)).length], ['tasks', 'Tâches', tk.filter(t => !isDone(t)).length],
      ['logs', 'Échanges', logsOf(p.id).length], ['links', 'Liens', (p.links || []).length], ['fiche', 'Fiche artiste', p.artist_submitted_at ? '✓' : ''], ['drive', 'Drive'],
      ['mails', 'Modèles de mail'], ['admin', 'Administratif'], ['members', 'Membres', membersOf(p.id).length]]; };
  function page(){
    if (PJ.open){ const p = byId(PJ.open); if (p) return projectPage(p); PJ.open = null; }
    return listPage();
  }
  function projectPage(p){
    const { esc, icon, device } = X(), phone = device() === 'phone', tab = PJ.tab, pct = projectCommission(p);
    const ab = (act, ic, l, cls = '', x = '') => `<button class="btn sm ${cls} ${phone ? 'icon' : ''}" type="button" data-act="${act}" ${x} ${phone ? `aria-label="${l}" title="${l}"` : ''}>${icon(ic, 'sm')}${phone ? '' : l}</button>`;
    const acts = `${ab('pjShowNew', 'calendar-plus', 'Nouvelle date', 'primary')}${ab('pjTaskNew', 'list-checks', 'Nouvelle tâche')}${ab('pjEdit', 'pencil', 'Modifier')}
      <button class="btn sm ghost icon" type="button" data-act="pjMore" aria-haspopup="menu" aria-label="Plus d’actions">${icon('ellipsis', 'sm')}</button>`;
    const meta = [modeLabel(p), p.active ? 'Actif' : 'Inactif', `Commission ${pct} %${p.default_artbo_pct != null && p.default_artbo_pct !== '' ? '' : ' (par défaut)'}`];
    // V13 « affiche » : bandeau de scène — l'artiste en grand, sa prochaine date à droite ; pas de bandeau de chiffres (repris dans l'agenda et les onglets)
    const nx = showsOf(p.id).filter(s => s.date >= TODAY && stage(s.status) !== 'off' && !s.archived_at).sort((a, b) => a.date.localeCompare(b.date))[0];
    const feat = nx ? `<button class="pj-feat" type="button" data-act="pjShow" data-id="${nx.id}"><span class="pj-feat-l">Prochaine date</span><span class="pj-feat-d"><b>${esc(String(Number(nx.date.slice(8, 10))))}</b><span>${esc(monthOf(nx.date))}</span></span>
        <span class="pj-feat-v">${esc(nx.venue)}</span><span class="pj-feat-c">${esc([nx.city, nx.status].filter(Boolean).join(' · '))}</span></button>` : '<p class="pj-feat is-none"><span class="pj-feat-l">Prochaine date</span><span class="pj-feat-c">Aucune date à venir</span></p>';
    const hero = `<header class="pj-stage pj-hero ${p.active ? '' : 'is-off'}"><div class="pj-stage-t"><p class="pj-meta">${meta.map(esc).join('<span aria-hidden="true"> · </span>')}<span class="chip">Données fictives</span></p><h1>${esc(p.name)}</h1>
        <p class="pj-drive">${p.drive_artist_folder_id ? `<a href="#" data-act="pjSim" data-m="Ouvre le dossier Drive de l’artiste (non simulé)">${icon('folder', 'sm')}Dossier Drive</a>` : `<button class="linkbtn" type="button" data-act="pjFolder">${icon('folder', 'sm')}Créer son dossier Drive</button>`}
          <button class="linkbtn" type="button" data-act="pjSim" data-m="Lien de la fiche artiste copié (simulé) : l’artiste remplit sa fiche et dépose ses fichiers">${icon('link', 'sm')}Copier le lien de la fiche artiste</button></p>
        <div class="pj-acts">${acts}</div></div>${feat}${season(p, true)}</header>`;
    const tabs = `<nav class="stc-tabs pj-tabs" aria-label="Onglets de ${esc(p.name)}">${TABS(p).map(([k, l, n]) => `<button type="button" class="${k === tab ? 'on' : ''}" data-act="pjTab" data-tab="${k}" aria-current="${k === tab ? 'page' : 'false'}">${esc(l)}${n !== undefined && n !== '' && n !== 0 ? ` <span class="count">${esc(String(n))}</span>` : ''}</button>`).join('')}</nav>`;
    const body = { overview, dates: datesTab, suivis: suivisTab, tasks: tasksTab, logs: logsTab, links: p2 => linkList(p2, 'links', LINK_KINDS, 'https://…'), fiche: ficheTab, drive: driveTab, mails: mailsTab, admin: adminTab, members: membersTab }[tab](p);
    return `<div class="sv-top"><button class="btn ghost sm" type="button" data-act="pjBack">${icon('arrow-left', 'sm')}Projets</button></div>${hero}${tabs}<div class="pj-body">${body}</div>`;
  }
  // Aperçu : exercices (01/10 → 30/09), accueil, spectacles, prochaines dates, en cours
  function overview(p){
    const { esc, eur, icon } = X(), shows = showsOf(p.id).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const help = `<details class="ct-help"><summary>${icon('info', 'sm')}<span>Comment sont comptés les cachets</span></summary><p>Cachets confirmés : dates confirmées qui passent par L’ArtBoristerie (les dates « Confirmée Artiste » restent comptées dans « Confirmées » mais pas dans les montants). La colonne « Commissions L’ArtBo nettes » de MATRICE n’est pas reprise dans le prototype.</p></details>`;
    const byYear = {}; shows.forEach(s => { const y = fiscalYear(s.date); (byYear[y] = byYear[y] || []).push(s); });
    const years = Object.entries(byYear).sort((a, b) => b[0].localeCompare(a[0]));
    const next = shows.filter(s => s.date >= TODAY && stage(s.status) !== 'off' && !s.archived_at).slice(0, 6), tasks = tasksOf(p.id).filter(t => !isDone(t)), open = suivisOf(p.id).filter(x => !SVM().suiviClosed(x));
    const yearRows = years.map(([y, l]) => { const conf = l.filter(s => stage(s.status) === 'conf');
      return `<tr><th scope="row"><b>${esc(y)}</b>${y.includes('-') ? `<span class="sv-sub">01/10/${y.slice(0, 4)} → 30/09/${y.slice(5)}</span>` : ''}</th><td class="num">${conf.length}</td><td class="num">${l.filter(s => stage(s.status) === 'opt').length}</td>
        <td class="num">${l.filter(s => stage(s.status) === 'int').length}</td><td class="num">${l.length}</td><td class="num"><b>${esc(eur(conf.filter(viaArtbo).reduce((a, s) => a + (Number(s.fee_ht) || 0), 0)))}</b></td></tr>`; }).join('');
    const years_ = `<section class="pj-sec" aria-labelledby="pj-y-h"><h2 class="pj-h" id="pj-y-h">Exercices</h2><p class="hint">Du 1er octobre au 30 septembre.</p>
      ${years.length && X().device() === 'phone' ? `<ul class="pj-ylist">${years.map(([y, l]) => { const conf = l.filter(s => stage(s.status) === 'conf'), n = (k, a, b) => `${k} ${k > 1 ? b : a}`;
          return `<li><b>${esc(y)}</b><span>${[n(conf.length, 'confirmée', 'confirmées'), n(l.filter(s => stage(s.status) === 'opt').length, 'option', 'options'), n(l.filter(s => stage(s.status) === 'int').length, 'intérêt', 'intérêts'), n(l.length, 'date', 'dates')].join(' · ')}</span>
            <span>Cachets confirmés <b>${esc(eur(conf.filter(viaArtbo).reduce((a, s) => a + (Number(s.fee_ht) || 0), 0)))}</b></span></li>`; }).join('')}</ul>${help}`
        : years.length ? `<div class="pj-yw"><table class="pj-ytbl"><thead><tr><th>Exercice</th><th class="num">Confirmées</th><th class="num">Options</th><th class="num">Intérêts</th><th class="num">Dates</th><th class="num">Cachets confirmés</th></tr></thead><tbody>${yearRows}</tbody></table></div>
        ${help}` : '<p class="muted">Aucune date.</p>'}</section>`;
    const cin = (k, l, ph = '') => `<label class="field" for="pjf-${k}"><span>${l}</span><input class="input" id="pjf-${k}" type="number" min="0" inputmode="numeric" data-pjin="${k}" value="${esc(p[k] ?? '')}" ${ph ? `placeholder="${esc(ph)}"` : ''}></label>`;
    const accueil = `<section class="pj-sec" aria-labelledby="pj-a-h"><h2 class="pj-h" id="pj-a-h">Accueil</h2><p class="hint">Repris dans les contrats et les mails. Enregistré dès que tu quittes le champ.</p>
      <div class="pj-kv">${cin('road_people', 'Personnes sur la route (= repas)')}${cin('setup_hours', 'Mise à disposition du lieu (montage, balances), en heures')}${cin('rooms_single', 'Chambres single')}${cin('rooms_twin', 'Chambres twin')}${cin('default_artbo_pct', 'Commission L’ArtBo (%)', String(defaultCommission(p.mode)))}</div></section>`;
    const sps = spectaclesOf(p.id), actifs = sps.filter(x => x.active), nOf = id => showsOf(p.id).filter(s => s.spectacle_id === id).length;
    const spect = `<section class="pj-sec" aria-labelledby="pj-s-h"><div class="stc-ps-h"><h2 class="pj-h" id="pj-s-h">Spectacles <span class="count">${sps.length}</span></h2><button class="btn ghost sm" type="button" data-act="pjSpNew">${icon('plus', 'sm')}Nouveau spectacle</button></div>
      ${actifs.length > 1 ? `<label class="field pj-spdef" for="pj-spdef"><span>Spectacle par défaut des nouvelles dates</span><select class="input" id="pj-spdef" data-pjspdef><option value="">À choisir sur chaque date</option>${actifs.map(x => `<option value="${x.id}" ${p.default_spectacle_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <p class="hint">Présélectionné dans chaque nouvelle date, toujours modifiable. Vide : le spectacle est demandé. Les dates existantes ne changent pas.</p>` : ''}
      ${sps.length ? `<ul class="pj-sps">${sps.map(sp => `<li><input class="input" value="${esc(sp.name)}" data-pjsp="${sp.id}" aria-label="Nom du spectacle"><span class="hint">${nOf(sp.id)} date${nOf(sp.id) > 1 ? 's' : ''}</span>
          <label class="chk"><input type="checkbox" data-pjspact="${sp.id}" ${sp.active ? 'checked' : ''}><span>Proposé pour les nouvelles dates</span></label></li>`).join('')}</ul>
        <p class="hint">Budget type de chaque spectacle : non repris dans le prototype.</p>` : '<p class="muted">Aucun spectacle : les dates prennent le budget type historique de l’artiste.</p>'}</section>`;
    // V13 : l'agenda se lit comme un programme (jour en grand, lieu, ville, statut en texte) ; le journal reprend les derniers échanges
    const nextS = `<section class="pj-sec pj-agenda" aria-labelledby="pj-n-h"><div class="stc-ps-h"><h2 class="pj-h" id="pj-n-h">À l’affiche</h2><button class="linkbtn" type="button" data-act="pjTab" data-tab="dates">Toutes les dates (${showsOf(p.id).length})</button></div>
      ${next.length ? `<ol class="pj-prog">${next.map(s => `<li><button type="button" data-act="pjShow" data-id="${s.id}"><span class="pj-pd"><b>${esc(String(Number(s.date.slice(8, 10))))}</b><span>${esc(monthOf(s.date))}</span></span>
        <span class="pj-pv"><b>${esc(s.venue)}</b><span>${esc([s.city, BK().struct(s.structure_id)?.name !== s.venue ? BK().struct(s.structure_id)?.name : ''].filter(Boolean).join(' · '))}</span></span><span class="pj-ps">${esc(s.status)}</span></button></li>`).join('')}</ol>` : '<p class="muted">Aucune date à venir.</p>'}</section>`;
    const enCours = `<section class="pj-sec" aria-labelledby="pj-e-h"><h2 class="pj-h" id="pj-e-h">En cours</h2><p class="pj-encours"><b>${tasks.length}</b> tâche${tasks.length > 1 ? 's' : ''} à faire · <b>${open.length}</b> suivi${open.length > 1 ? 's' : ''} ouvert${open.length > 1 ? 's' : ''}</p>${p.notes ? `<div class="sv-md pj-notes">${esc(p.notes)}</div>` : ''}</section>`;
    const lg = logsOf(p.id).slice(0, 4);
    const news = `<section class="pj-sec pj-journal" aria-labelledby="pj-l-h"><div class="stc-ps-h"><h2 class="pj-h" id="pj-l-h">Derniers échanges</h2>${logsOf(p.id).length ? `<button class="linkbtn" type="button" data-act="pjTab" data-tab="logs">Tous (${logsOf(p.id).length})</button>` : ''}</div>
      ${lg.length ? `<ol class="pj-lastlogs">${lg.map(x => `<li><span class="pj-ld">${x.date ? esc(BK().fmtMed(x.date)) : 'Sans date'} · ${esc(x.kind || '')}</span><span class="pj-lb">${esc(x.body || x.url || '')}</span></li>`).join('')}</ol>` : '<p class="muted">Aucun échange noté.</p>'}</section>`;
    return `<div class="pj-over"><div class="pj-main">${nextS}</div><aside class="pj-aside">${enCours}${news}</aside></div>
      <div class="pj-wings">${spect}${accueil}${years_}</div>`;
  }
  function datesTab(p){
    const { esc, eur, icon, device } = X(), list = showsOf(p.id).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const add = `<div class="stc-tabacts"><button class="btn sm primary" type="button" data-act="pjShowNew">${icon('plus', 'sm')}Nouvelle date</button></div>`;
    if (!list.length) return add + '<p class="bk-empty">Aucune date.</p>';
    if (device() === 'phone') return add + `<ul class="stc-dates">${list.map(s => `<li><button class="stc-dt" type="button" data-act="pjShow" data-id="${s.id}"><span class="mono">${esc(BK().fmtMed(s.date))} ${s.date.slice(0, 4)}</span><b>${esc(s.venue)}</b><span class="hint">${esc([s.city, BK().struct(s.structure_id)?.name].filter(Boolean).join(' · '))}${s.archived_at ? ' · date archivée' : ''}</span></button>${BK().statusSel(s)}</li>`).join('')}</ul>`;
    return add + `<div class="bk-tw"><table class="bkt stc-dtbl"><thead><tr><th>Date</th><th>Lieu</th><th>Structure</th><th>Statut</th><th class="num">Cachet</th><th>Contrat</th><th><span class="sr">Actions</span></th></tr></thead><tbody>
      ${list.map((s, i) => `<tr class="${i % 2 ? 'alt' : ''}"><td class="mono">${esc(BK().fmtD(s.date))}</td><td><b>${esc(s.venue)}</b>${s.archived_at ? ' <span class="tag">date archivée</span>' : ''}<span class="sv-sub">${esc(s.city || '')}</span></td>
        <td>${esc(BK().struct(s.structure_id)?.name || '')}</td><td>${BK().statusSel(s)}</td><td class="num">${s.fee_ht ? esc(eur(s.fee_ht)) : '<span class="muted">—</span>'}</td><td>${esc(s.contract_type || '')}</td>
        <td><button class="btn ghost sm" type="button" data-act="pjShow" data-id="${s.id}">Modifier</button></td></tr>`).join('')}</tbody></table></div>`;
  }
  function suivisTab(p){
    const { esc, icon } = X(), all = suivisOf(p.id), nClosed = all.filter(x => SVM().suiviClosed(x)).length;
    const list = all.filter(x => PJ.showClosed || !SVM().suiviClosed(x)).map(x => ({ x, last: SVM().lastExchange(x) })).sort((a, b) => (b.last || '').localeCompare(a.last || ''));
    return `<div class="stc-tabacts"><button class="btn sm" type="button" data-act="pjSim" data-m="Export des suivis de l’artiste (fichier) — non simulé">${icon('download', 'sm')}Exporter</button>
        ${nClosed ? `<button class="btn sm" type="button" data-act="pjClosed" aria-pressed="${PJ.showClosed}">${PJ.showClosed ? 'Masquer' : 'Afficher'} les suivis clos (${nClosed})</button>` : ''}</div>
      ${list.length ? `<ul class="stc-svlist">${list.map(({ x, last }) => { const st = BK().struct(x.structure_id);
        return `<li><button class="stc-sv" type="button" data-act="pjSuivi" data-id="${x.id}"><span class="stc-sv1"><b>${esc(st?.name || x.name || 'Sans structure')}</b>${SVM().stPill(x.status)}</span>
          <span class="hint">${esc(st?.city || '')} · dernier échange ${last ? esc(BK().fmtD(last)) : '—'}</span>${x.summary ? `<span class="stc-svs">${esc(x.summary.replace(/\*\*/g, '').replace(/^- /gm, '').replace(/\n/g, ' ').slice(0, 180))}</span>` : ''}</button></li>`; }).join('')}</ul>` : '<p class="bk-empty">Aucun suivi.</p>'}`;
  }
  function tasksTab(p){
    const { esc, icon } = X(), t = tasksOf(p.id).filter(x => !isDone(x) || lingering(x.id)).sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    return `<div class="stc-tabacts"><button class="btn sm primary" type="button" data-act="pjTaskNew">${icon('plus', 'sm')}Nouvelle tâche</button></div>
      <section class="pj-sheet pj-sec">${t.length ? `<ul class="sv-tasks">${t.map(x => { const u = SVM().urgency(x);
        return `<li class="${isDone(x) ? 'done' : ''}"><label class="sv-tchk"><input type="checkbox" data-pjtask="${x.id}" ${isDone(x) ? 'checked' : ''}><span class="sr">Marquer « ${esc(x.title)} » comme faite</span></label>
          <span class="sv-tt"><b>${esc(x.title)}</b></span>${u ? `<span class="sv-urg ${u.cls}">${esc(u.l)}</span>` : '<span></span>'}<span></span></li>`; }).join('')}</ul>` : '<p class="muted">Aucune tâche liée à ce projet.</p>'}</section>`;
  }
  function logsTab(p){
    const { esc, icon } = X(), l = logsOf(p.id);
    return `<section class="pj-sheet pj-sec"><form class="pj-logf" id="pj-logf" autocomplete="off"><input class="input" type="date" name="date" value="${TODAY}" aria-label="Date">
        <select class="input" name="kind" aria-label="Type">${['Note', 'Mail', 'Appel', 'Lien', 'Fichier'].map(k => `<option>${k}</option>`).join('')}</select>
        <input class="input" name="url" placeholder="Lien envoyé (facultatif)" aria-label="Lien">
        <textarea class="input" name="body" rows="2" placeholder="Ce qui a été échangé, envoyé, transmis…" aria-label="Notes"></textarea>
        <div class="pj-logf-a"><span class="hint">Fichiers joints : non simulés.</span><button class="btn sm primary" type="submit">Ajouter aux échanges</button></div></form></section>
      ${l.length ? `<ol class="stc-tl pj-logs">${l.map(x => `<li class="log"><div class="pj-log"><span class="stc-tl-d mono">${x.date ? esc(BK().fmtD(x.date)) : 'Sans date'}</span>
          <div class="pj-log-b"><b>${esc(x.kind || '')}</b>${x.body ? `<p>${esc(x.body)}</p>` : ''}${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.url)}</a>` : ''}</div>
          <button class="btn icon sm ghost danger" type="button" data-act="pjLogDel" data-id="${x.id}" aria-label="Supprimer l’échange du ${esc(x.date ? BK().fmtD(x.date) : '')}">${icon('trash-2', 'sm')}</button></div></li>`).join('')}</ol>` : '<p class="bk-empty">Aucun échange noté pour ce projet.</p>'}`;
  }
  function linkList(p, field, kinds, placeholder){
    const { esc, icon } = X(), list = p[field] || [];
    return `<section class="pj-sheet pj-sec">${list.length ? `<ul class="pj-links">${list.map((l, i) => `<li><input class="input" list="dl-${field}" value="${esc(l.label || '')}" data-pjlink="${field}" data-i="${i}" data-k="label" aria-label="Nom du lien" placeholder="Nom">
        <input class="input" value="${esc(l.url || '')}" data-pjlink="${field}" data-i="${i}" data-k="url" aria-label="Adresse du lien" placeholder="${esc(placeholder)}">
        <span class="pj-link-a">${l.url ? `<a class="btn icon sm" href="${esc(l.url)}" target="_blank" rel="noopener" aria-label="Ouvrir ${esc(l.label || 'le lien')}">${icon('external-link', 'sm')}</a>` : ''}<button class="btn icon sm ghost danger" type="button" data-act="pjLinkDel" data-field="${field}" data-i="${i}" aria-label="Supprimer le lien ${esc(l.label || '')}">${icon('trash-2', 'sm')}</button></span></li>`).join('')}</ul>`
      : '<p class="muted">Aucun lien pour l’instant.</p>'}<datalist id="dl-${field}">${kinds.map(k => `<option value="${esc(k)}">`).join('')}</datalist>
      <div class="stc-tabacts"><button class="btn sm" type="button" data-act="pjLinkAdd" data-field="${field}">${icon('plus', 'sm')}Ajouter un lien</button></div></section>`;
  }
  function ficheTab(p){
    const { esc, icon } = X(), docs = p.artist_docs || [];
    return `<section class="pj-sheet pj-sec"><p>${esc(DOC_STEPS)}</p><div class="stc-tabacts"><button class="btn sm primary" type="button" data-act="pjSim" data-m="Lien de la fiche artiste copié (simulé)">${icon('link', 'sm')}Copier le lien</button></div>
      <p>${p.artist_submitted_at ? `<b>Remplie le ${esc(BK().fmtD(p.artist_submitted_at))}</b>` : '<span class="muted">Pas encore remplie par l’artiste : tu peux aussi la remplir ici.</span>'}</p>
      ${docs.length ? `<h3 class="pj-h">Fichiers reçus</h3><ul class="pj-docs">${docs.map(d => `<li>${icon('file-text', 'sm')}<span>${esc(d.kind)} : ${esc(d.name)}</span></li>`).join('')}</ul>` : ''}
      <p class="hint">Les champs de la fiche (identité, structure administrative, technique, photos…) et leur enregistrement automatique ne sont pas repris dans le prototype.</p></section>`;
  }
  function driveTab(p){
    const { icon } = X();
    return `<section class="pj-sheet pj-sec"><div class="stc-ps-h"><h2 class="pj-h">Dossier de l’artiste</h2>${p.drive_artist_folder_id ? `<button class="btn sm primary" type="button" data-act="pjSim" data-m="Ouvre le dossier dans Google Drive (non simulé)">${icon('folder', 'sm')}Ouvrir dans Drive</button>`
        : `<span class="muted">pas encore de dossier Drive</span><button class="btn sm primary" type="button" data-act="pjFolder">${icon('folder', 'sm')}Créer le dossier Drive (modèle artiste)</button>`}</div></section>
      ${linkList(p, 'drive_links', DRIVE_KINDS, 'Lien du dossier Drive')}
      <details class="ct-help"><summary>${icon('info', 'sm')}<span>Où trouver le lien d’un dossier</span></summary><p>Colle le lien de chaque dossier (clic droit dans Drive → Partager → Copier le lien). Les liens s’ouvrent dans le navigateur ; avec Google Drive pour ordinateur, le même dossier est aussi dans le Finder sous « Google Drive ».</p></details>`;
  }
  const mailsTab = () => `<section class="pj-sheet pj-sec"><p>Modèles utilisés pour les mails de cet artiste (confirmation, boucles). Sans modèle ici, les modèles génériques des Réglages servent.</p><p class="muted">Aucun modèle propre à cet artiste.</p>
    <div class="stc-tabacts"><button class="btn sm" type="button" data-act="pjSim" data-m="Éditeur de modèle de mail — non repris dans le prototype">${X().icon('plus', 'sm')}Nouveau modèle</button></div></section>`;
  function adminTab(p){
    const { esc, icon } = X(), st = R().STRUCTURES.find(s => s.id === p.admin_structure_id), a = st?.admin || {};
    const keys = [['legal_name', 'Raison sociale'], ['legal_form', 'Forme juridique'], ['siret', 'SIRET'], ['licence', 'Licence(s)'], ['signatory', 'Représenté·e par'], ['email', 'Mail administratif']];
    return `<section class="pj-sheet pj-sec"><label class="field" for="pj-adm"><span>Structure juridique de l’artiste (association, label, société…)</span>
        <input class="input" id="pj-adm" list="pj-adm-l" value="${esc(st?.name || '')}" placeholder="Chercher la structure…" autocomplete="off"><datalist id="pj-adm-l">${R().STRUCTURES.map(s => `<option value="${esc(s.name)}">`).join('')}</datalist></label>
      ${st ? `<dl class="stc-facts pj-adm">${keys.map(([k, l]) => `<div><dt>${l}</dt><dd>${a[k] ? esc(a[k]) : '<span class="muted">—</span>'}</dd></div>`).join('')}</dl>
        <p class="hint">Ces informations sont celles de la fiche structure « ${esc(st.name)} » (onglet Coordonnées administratives). <button class="linkbtn" type="button" data-act="pjAdmOpen" data-id="${st.id}">Ouvrir la fiche ${icon('arrow-right', 'sm')}</button></p>`
        : '<p class="hint">Choisis la structure qui porte l’artiste pour renseigner ses coordonnées administratives. Créer une structure depuis ce champ n’est pas repris dans le prototype.</p>'}</section>`;
  }
  function membersTab(p){
    const { esc, icon } = X(), m = membersOf(p.id);
    const inp = (x, k, l, t = 'text') => `<input class="input" type="${t}" value="${esc(x[k] || '')}" data-pjmem="${x.id}" data-k="${k}" aria-label="${l} de ${esc([x.first_name, x.last_name].join(' ').trim() || 'ce membre')}" placeholder="${l}">`;
    return `<div class="stc-tabacts"><button class="btn sm primary" type="button" data-act="pjMemAdd">${icon('plus', 'sm')}Ajouter un membre</button></div>
      ${m.length ? `<section class="pj-sheet pj-sec" aria-label="Membres"><ul class="pj-mems">${m.map(x => `<li><span class="ct-av" aria-hidden="true">${esc(initials([x.first_name, x.last_name].join(' ')))}</span><div class="pj-mem-f">${inp(x, 'first_name', 'Prénom')}${inp(x, 'last_name', 'Nom')}${inp(x, 'role', 'Poste')}${inp(x, 'email', 'Mail', 'email')}${inp(x, 'phone', 'Téléphone', 'tel')}</div>
          <button class="btn icon sm ghost danger" type="button" data-act="pjMemDel" data-id="${x.id}" aria-label="Supprimer le membre ${esc([x.first_name, x.last_name].join(' '))}">${icon('trash-2', 'sm')}</button></li>`).join('')}</ul></section>`
        : '<p class="bk-empty">Aucun membre. Ajoute-les un par un ou importe l’export Movinmotion.</p>'}
      <p class="hint">Import d’un export Movinmotion (CSV), adresse, date de naissance et fiche salarié : non repris dans le prototype.</p>`;
  }

  // ───────────────────────── Formulaire projet (editProject de main)
  function form(p){
    const { panelShell, openPanel, esc, device } = X(), isNew = !p, v = p || { active: true, mode: 'production', default_artbo_pct: defaultCommission('production') };
    PJ.edit = { id: p?.id || null }; PJ.dirty = false; X().EXT.guard = () => PJ.dirty;
    const f = (k, l, o = {}) => `<label class="field ${o.full ? 'full' : ''}" for="pjm-${k}"><span>${l}${o.req ? ' <span class="req" aria-hidden="true">*</span>' : ''}</span><input class="input" id="pjm-${k}" name="${k}" type="${o.type || 'text'}" value="${esc(v[k] ?? '')}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.req ? 'required' : ''} autocomplete="off">${o.help ? `<span class="hint">${o.help}</span>` : ''}</label>`;
    openPanel('pjform', panelShell(isNew ? 'Nouveau projet' : v.name, 'Projet', `<form id="pj-form" class="bk-form stc-form" novalidate>
      <fieldset><legend>Projet</legend>${f('name', 'Nom', { full: true, req: true })}<label class="chk full"><input type="checkbox" name="active" ${v.active ? 'checked' : ''}><span>Projet actif</span></label>
        <label class="field full" for="pjm-mode"><span>Type de suivi</span><select class="input" id="pjm-mode" name="mode"><option value="production" ${v.mode !== 'booking' ? 'selected' : ''}>Production (L’ArtBo produit les dates)</option><option value="booking" ${v.mode === 'booking' ? 'selected' : ''}>Booking seul (commission facturée à l’artiste)</option></select>
          <span class="hint">Les dates existantes suivent, sauf celles réglées à la main et celles qui ont des opérations financières enregistrées (facture, versement, numéro, lien Pennylane) — non simulé dans le prototype.</span></label></fieldset>
      <fieldset><legend>Commission et acompte</legend>${f('default_artbo_pct', 'Commission L’ArtBo (%)', { type: 'number', help: 'Par défaut : booking 15 %, production 20 % (Réglages › Pourcentages par défaut).' })}
        ${f('default_acompte_pct', 'Acompte par défaut (% du cachet)', { type: 'number', ph: 'Réglages', help: 'Vide : Réglages. 0 : sans acompte. Une date garde l’acompte posé sur elle ; s’applique aux prochaines dates confirmées.' })}
        <label class="field" for="pjm-partner"><span>Co-producteur par défaut</span><select class="input" id="pjm-partner" name="default_partner_id"><option value=""></option>${BK().PARTNERS.map(x => `<option value="${x.id}" ${v.default_partner_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        ${f('default_partner_pct', '% partenaire sur la commission', { type: 'number' })}</fieldset>
      <fieldset><legend>Drive</legend>${v.drive_artist_folder_id ? '' : `<label class="chk full"><input type="checkbox" name="_make_folder" ${isNew ? 'checked' : ''}><span>Créer son dossier Drive à son nom (à partir du modèle artiste)</span></label>`}
        ${f('drive_artist_folder_id', 'Dossier Drive existant (lien ou identifiant) — sinon laisse vide', { full: true })}</fieldset>
      <fieldset><legend>Accueil (repris dans les contrats)</legend>${f('road_people', 'Personnes sur la route (= repas)', { type: 'number' })}${f('setup_hours', 'Mise à disposition du lieu (montage, balances) en heures', { type: 'number' })}${f('rooms_single', 'Chambres single', { type: 'number' })}${f('rooms_twin', 'Chambres twin', { type: 'number' })}</fieldset>
      <fieldset><legend>Modèles de contrat propres à l’artiste</legend><p class="hint full">Lien d’un Google Doc. Laisse vide pour utiliser le modèle général (Réglages › Contrats).</p>${f('contract_template_cc', 'Contrat de cession', { full: true, ph: 'https://docs.google.com/document/d/…' })}${f('contract_template_cr', 'Contrat de co-réalisation', { full: true, ph: 'https://docs.google.com/document/d/…' })}</fieldset>
      <fieldset><legend>Notes</legend><label class="field full" for="pjm-notes"><span class="sr">Notes</span><textarea class="input" id="pjm-notes" name="notes" rows="4">${esc(v.notes || '')}</textarea></label>
        ${isNew ? '' : '<p class="hint full">Agenda Google de l’artiste (lecture seule) : non repris dans le prototype.</p>'}</fieldset></form>`,
      `${isNew ? '' : '<button class="btn ghost danger" type="button" data-act="pjDelete">Supprimer…</button>'}<span class="grow"></span><button class="btn" type="button" data-act="closePanel">Annuler</button><button class="btn primary" type="submit" form="pj-form">${isNew ? 'Créer le projet' : 'Enregistrer'}</button>`), { full: device() === 'phone' });
  }
  function taskForm(p){
    const { panelShell, openPanel, esc, device } = X();
    PJ.edit = { task: p.id }; PJ.dirty = false; X().EXT.guard = () => PJ.dirty;
    openPanel('pjtask', panelShell('Nouvelle tâche', p.name, `<form id="pj-tform" class="bk-form stc-form" novalidate><fieldset><legend>Tâche</legend>
      <label class="field full" for="pjt-title"><span>Titre <span class="req" aria-hidden="true">*</span></span><input class="input" id="pjt-title" name="title" required autocomplete="off"></label>
      <label class="field" for="pjt-dl"><span>Échéance</span><input class="input" id="pjt-dl" name="deadline" type="date"></label>
      <p class="hint full">Tâche rattachée à ${esc(p.name)}. La fenêtre complète de To Do (personne, rappel, sous-tâches…) n’est pas reprise dans le prototype.</p></fieldset></form>`,
      '<span class="grow"></span><button class="btn" type="button" data-act="closePanel">Annuler</button><button class="btn primary" type="submit" form="pj-tform">Créer la tâche</button>'), { full: device() === 'phone' });
  }
  const num = v => v === '' || v == null ? null : Number(v);
  function submit(e){
    const f = e.target;
    if (f.id === 'pj-logf'){ e.preventDefault(); const v = Object.fromEntries(new FormData(f));
      if (!v.body.trim() && !v.url.trim()){ X().toast('Note ce qui a été échangé, ou un lien', 'triangle-alert'); f.elements.body.focus(); return; }
      LOGS.push({ id: 'pl' + Date.now(), project_id: PJ.open, date: v.date || null, kind: v.kind, url: v.url.trim(), body: v.body.trim() }); X().renderMain(); X().toast('Ajouté aux échanges'); return; }
    if (f.id === 'pj-tform'){ e.preventDefault(); const v = Object.fromEntries(new FormData(f));
      if (!v.title.trim()){ X().toast('Indique le titre de la tâche', 'triangle-alert'); f.elements.title.focus(); return; }
      SVM().DB.tasks.push({ id: 'tk' + Date.now(), title: v.title.trim(), deadline: v.deadline || null, status: 'To Do', project_ids: [PJ.edit.task] });
      PJ.dirty = false; PJ.edit = null; X().EXT.guard = null; X().closePanel({ force: true }); X().renderMain(); X().toast('Tâche créée'); return; }
    if (f.id !== 'pj-form' || !PJ.edit) return; e.preventDefault();
    const fd = new FormData(f), v = Object.fromEntries(fd), id = PJ.edit.id;
    if (!v.name.trim()){ X().toast('Indique le nom du projet', 'triangle-alert'); f.elements.name.focus(); return; }
    const ac = num(v.default_acompte_pct);
    if (ac != null && !(ac >= 0 && ac <= 100)){ X().toast('L’acompte doit être entre 0 et 100 %', 'triangle-alert'); f.elements.default_acompte_pct.focus(); return; }
    const row = { name: v.name.trim(), active: !!v.active, mode: v.mode, default_artbo_pct: num(v.default_artbo_pct), default_acompte_pct: ac, default_partner_id: v.default_partner_id || null,
      default_partner_pct: num(v.default_partner_pct), drive_artist_folder_id: (v.drive_artist_folder_id || '').trim(), road_people: num(v.road_people), setup_hours: num(v.setup_hours),
      rooms_single: num(v.rooms_single), rooms_twin: num(v.rooms_twin), contract_template_cc: v.contract_template_cc.trim(), contract_template_cr: v.contract_template_cr.trim(), notes: v.notes };
    if (v._make_folder && !row.drive_artist_folder_id) row.drive_artist_folder_id = 'drive-fictif-' + Date.now();   // création du dossier simulée
    let pid = id;
    if (id) Object.assign(byId(id), row);
    else { pid = 'pj' + Date.now(); P().push({ id: pid, links: [], drive_links: [], admin_structure_id: null, artist_submitted_at: null, artist_docs: [], default_spectacle_id: '', ...row }); }
    PJ.dirty = false; PJ.edit = null; X().EXT.guard = null; X().closePanel({ force: true });
    X().toast(id ? 'Projet enregistré' : `Projet créé${v._make_folder ? ' — dossier Drive créé (simulé)' : ''}`);
    if (!id){ PJ.open = pid; PJ.tab = 'overview'; }
    X().renderMain();
  }

  // ───────────────────────── Actions
  const rr = sel => { X().renderMain(); if (sel) X().$(sel)?.focus(); };
  const cur = () => byId(PJ.open);
  function open(id, tab = 'overview'){ PJ.open = id; PJ.tab = tab; X().renderMain(); const m = X().$('#main'); if (m) m.scrollTop = 0; }
  const ACTS = {
    pjOpen: b => open(b.dataset.id),
    pjBack: () => { PJ.open = null; rr(); },
    pjTab: b => { PJ.tab = b.dataset.tab; rr(`[data-act="pjTab"][data-tab="${b.dataset.tab}"]`); },
    pjNew: () => form(null),
    pjEdit: () => { X().closePop(); form(cur()); },
    pjSim: (b, e) => { e?.preventDefault?.(); X().closePop(); sim(b.dataset.m); },
    pjMore: b => { if (X().$('.pop')?._from === b){ X().closePop(); return; }
      X().openPop(b, `<div class="menu" role="menu"><button type="button" role="menuitem" data-act="pjSim" data-m="Photo de l’artiste : ajout et recadrage non simulés">${X().icon('image', 'sm')}${cur().photo_path ? 'Changer / recadrer la photo' : 'Ajouter une photo'}</button>
        <button type="button" role="menuitem" data-act="pjEdit">${X().icon('pencil', 'sm')}Modifier le projet</button></div>`, { label: 'Plus d’actions', cls: 'bk-pop' }); },
    pjFolder: () => { const p = cur(); p.drive_artist_folder_id = 'drive-fictif-' + Date.now(); rr(); X().toast('Dossier Drive créé à partir du modèle artiste (simulé)'); },
    pjShowNew: () => BK().openShow(null, { isNew: true, prefill: { project_id: PJ.open } }),
    pjShow: b => BK().openShow(b.dataset.id),
    pjSuivi: b => { X().go('suivi'); SVM().open(b.dataset.id); },
    pjClosed: () => { PJ.showClosed = !PJ.showClosed; rr('[data-act="pjClosed"]'); },
    pjTaskNew: () => taskForm(cur()),
    pjLinkAdd: b => { const p = cur(), f = b.dataset.field; p[f] = [...(p[f] || []), { label: '', url: '' }]; rr(`[data-pjlink="${f}"][data-i="${p[f].length - 1}"][data-k="label"]`); },
    pjLinkDel: async b => { const p = cur(), f = b.dataset.field, i = Number(b.dataset.i), l = p[f][i];
      if ((l.label || l.url) && !(await X().askConfirm('Supprimer le lien ?', `Supprimer le lien « ${l.label || l.url} » ?`, 'Supprimer'))) return;
      p[f] = p[f].filter((_, k) => k !== i); rr(); X().toast('Lien supprimé'); },
    pjLogDel: async b => { const l = LOGS.find(x => x.id === b.dataset.id);
      if (!(await X().askConfirm('Supprimer l’échange ?', `Supprimer l’échange du ${l.date ? BK().fmtD(l.date) : '(sans date)'} ?`, 'Supprimer'))) return;
      LOGS.splice(LOGS.indexOf(l), 1); rr(); X().toast('Échange supprimé'); },
    pjMemAdd: () => { const id = 'mn' + Date.now(); MEMBERS.push({ id, project_id: PJ.open, first_name: '', last_name: '', role: '', email: '', phone: '' }); rr(`[data-pjmem="${id}"][data-k="first_name"]`); },
    pjMemDel: async b => { const m = MEMBERS.find(x => x.id === b.dataset.id), n = [m.first_name, m.last_name].join(' ').trim();
      if (n && !(await X().askConfirm('Supprimer le membre ?', `Retirer ${n} des membres de ${cur().name} ?`, 'Supprimer'))) return;
      MEMBERS.splice(MEMBERS.indexOf(m), 1); rr(); X().toast('Membre supprimé'); },
    pjSpNew: () => { const id = 'spn' + Date.now(); BK().SPECTACLES.push({ id, p: PJ.open, name: 'Nouveau spectacle', active: true }); rr(`[data-pjsp="${id}"]`); X().toast('Spectacle créé'); },
    pjAdmOpen: b => { X().go('structures'); window.MATRICE_STRUCTURES?.open(b.dataset.id, 'admin'); },
    pjDelete: async () => { const p = byId(PJ.edit?.id); if (!p) return;
      if (!(await X().askConfirm('Supprimer l’artiste ?', `Supprimer l’artiste « ${p.name} » de la Matrice ?\nSes lignes de budget et ses modèles de mail propres sont supprimés avec lui ; ses dates, suivis et tâches restent, sans artiste.`, 'Supprimer l’artiste'))) return;
      BK().DB.shows.forEach(s => { if (s.project_id === p.id) s.project_id = ''; }); SVM().DB.prospects.forEach(x => { x.project_ids = x.project_ids.filter(i => i !== p.id); });
      P().splice(P().indexOf(p), 1); PJ.dirty = false; PJ.edit = null; X().closePanel({ force: true }); PJ.open = null; rr(); X().toast('Artiste supprimé'); },
  };
  function change(t){
    if (t.dataset.pjin){ const p = cur(); p[t.dataset.pjin] = num(t.value); X().toast('Enregistré'); if (t.dataset.pjin === 'default_artbo_pct') X().renderMain(); return true; }
    if (t.dataset.pjspdef !== undefined){ cur().default_spectacle_id = t.value; X().toast('Enregistré'); return true; }
    if (t.dataset.pjsp){ const sp = BK().SPECTACLES.find(x => x.id === t.dataset.pjsp); sp.name = t.value.trim() || sp.name; X().toast('Enregistré'); return true; }
    if (t.dataset.pjspact){ const sp = BK().SPECTACLES.find(x => x.id === t.dataset.pjspact); sp.active = t.checked; X().toast('Enregistré'); setTimeout(() => rr(`[data-pjspact="${sp.id}"]`)); return true; }
    if (t.dataset.pjlink){ const l = cur()[t.dataset.pjlink][Number(t.dataset.i)]; l[t.dataset.k] = t.value.trim(); X().toast('Enregistré'); setTimeout(() => rr(`[data-pjlink="${t.dataset.pjlink}"][data-i="${t.dataset.i}"][data-k="${t.dataset.k}"]`)); return true; }
    if (t.dataset.pjmem){ const m = MEMBERS.find(x => x.id === t.dataset.pjmem); let v = t.value.trim(); if (['first_name', 'last_name'].includes(t.dataset.k)) v = v.replace(/(^|[\s-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase()); m[t.dataset.k] = v; t.value = v; X().toast('Enregistré'); return true; }
    if (t.dataset.pjtask){ const k = SVM().DB.tasks.find(x => x.id === t.dataset.pjtask); k.status = t.checked ? 'Done' : 'To Do'; if (t.checked){ PJ.linger[k.id] = Date.now() + 5000; setTimeout(() => { if (X().S.tab === 'projets') X().renderMain(); }, 5050); X().toast('Tâche faite'); } rr(`[data-pjtask="${k.id}"]`); return true; }
    if (t.id === 'pj-adm'){ const s = R().STRUCTURES.find(x => X().norm(x.name) === X().norm(t.value)); if (!t.value.trim()){ cur().admin_structure_id = null; } else if (!s){ X().toast('Choisis une structure dans la liste', 'triangle-alert'); return true; } else cur().admin_structure_id = s.id;
      setTimeout(() => rr('#pj-adm')); X().toast('Enregistré'); return true; }
    if (t.closest?.('#pj-form, #pj-tform')){ PJ.dirty = true; return true; }
    if (t.closest?.('#pj-logf')) return true;
    return false;
  }
  function input(t){ if (t.closest?.('#pj-form, #pj-tform')){ PJ.dirty = true; return true; } return false; }
  document.addEventListener('submit', submit);
  document.addEventListener('toggle', e => { const d = e.target; if (d.dataset?.pjfold) PJ[d.dataset.pjfold] = d.open; }, true);

  const prev = window.MX_EXT || {}, pc = prev.change, pi = prev.input, pd = prev.discard;
  window.MX_EXT = Object.assign(prev, {
    pages: { ...(prev.pages || {}), projets: page },
    acts: { ...(prev.acts || {}), ...ACTS },
    change: (t, e) => change(t) || (pc ? pc(t, e) : false),
    input: (t, e) => input(t) || (pi ? pi(t, e) : false),
    discard: () => { PJ.dirty = false; PJ.edit = null; pd?.(); },
  });
  window.MATRICE_PROJETS = { PJ, open, LOGS, MEMBERS, projectCommission };
})();

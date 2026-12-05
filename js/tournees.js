/**
 * 🚐 Tour Management — chantier v2, §48 à §63 (règles : js/tournees-regles.js ; tables : migration v2_08 ; consultation : route.html).
 * Onglet « Tournées » : tournées d'un projet (ou date isolée), équipe, planning dynamique, hébergements, repas / per diem,
 * transports, matériel et carnets ATA, invitations, carte, feuilles de route (aperçu, impression, publication, liens privés,
 * annonces ciblées). Les données de Booking, Production, Projets, Structures, Contacts et Salariés sont reprises, jamais recopiées :
 * seuls les compléments propres à la tournée sont enregistrés (tournees.jours).
 */
import { S, touch } from './state.js';
import { insert, openStored, remove, save, sb } from './data.js';
import { byId, linksOfStructure, linkRole, projName, publicLink, setting, showCoords, showLabel } from './selectors.js';
import { isProductionShow, prodOf } from './production-budget.js';
import { coutVehicule, repartir } from './trajets-regles.js';
import { reelNdfLie } from './ndf-regles.js';
import { isBookingShow } from './calc.js';
import { prixCarburant, vehicules } from './trajets.js';
import { geocode, route } from './geo.js';
import { CHAMBRES, ETATS_MATERIEL, MOMENTS, POSTES, PRISES, PROVENANCES, RUBRIQUES, TRANSPORTS, TYPES_EVT, ataEcheances, ataListe, capaciteChambre, conflits, controleChambres,
  controleTransport, decaler, montantTransport, montantsHebergement, destinataires, droitsMembre, DROITS_DEFAUT, dupliquer, feuilleDeRoute, guestControle, guestEtat, hm, instant, labelDe, liensCarte, lignesBudgetRepas,
  listeChargement, num, parseHm, posteLabel, present, prochainsDeparts, resoudre, routeCompatible, totauxRepas, typeLabel } from './tournees-regles.js';
import { openModal } from './ui/modal.js';
import { askText, confirmAsk, copyText } from './ui/dialog.js';
import { tabsBar, curTab, viewHead } from './ui/bits.js';
import { downloadCSV, esc, eur2, fmtDate, fmtShort, today, toast } from './utils.js';
import { render } from './app.js';
import { feuilleHTML } from './feuille-rendu.js';
import { accesFinancier } from './securite.js';
import { conflitsMembre } from './espaces.js';
export { feuilleHTML };

const GEST_DEFAUT = ['anthony@lartboristerie.com', 'production@lartboristerie.com'];
export const gestionnaires = () => { const v = setting('tm_gestionnaires'); return Array.isArray(v) && v.length ? v.map(x => String(x).toLowerCase()) : GEST_DEFAUT; };
export const estGestionnaire = () => gestionnaires().includes(String(S.user?.email || '').toLowerCase());
const cfgPostes = () => { const v = setting('tm_postes'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const tbl = t => S.db[t] || [];
/** §9 (05/12/2026, v2_20) : les MONTANTS de la logistique sont dans « tournee_couts » (module Tour Management + accès financier) ;
 *  les tables logistiques n'en contiennent plus. Lecture : montants fusionnés à la ligne (null si le compte n'y a pas accès). */
const COUTS = {tournee_transports: ['transport', ['cout']], tournee_hebergements: ['hebergement', ['cout_prevu', 'cout_reel']], tournee_repas: ['repas', ['montant']]};
const coutDe = (objet, id) => tbl('tournee_couts').find(c => c.objet === objet && c.objet_id === id) || null;
export const avecCouts = (t, x) => { if (!x || !COUTS[t]) return x; const [objet, champs] = COUTS[t], c = coutDe(objet, x.id);
  return {...x, ...Object.fromEntries(champs.map(k => [k, c ? c[k] ?? null : null]))}; };
const sansCouts = (t, row) => { const r = {...row}; for (const k of (COUTS[t] || [, []])[1]) delete r[k]; return r; };
const byIdC = (t, id) => avecCouts(t, byId(t, id));
/** Versions publiées : complètes avec l'accès financier ; sinon lues SANS rubriques financières (fonction du serveur, v2_20) */
const PUBS_LOG = {};
export function pubsDe(t){
  if (accesFinancier()) return de('tournee_publications', t.id);
  if (!PUBS_LOG[t.id]){ PUBS_LOG[t.id] = {liste: [], charge: false};
    sb.rpc('tournee_publications_logistique', {p_tournee: t.id}).then(({data, error}) => { if (error) return; PUBS_LOG[t.id] = {liste: data || [], charge: true}; render(); }); }
  return PUBS_LOG[t.id].liste;
}
/** Enregistre les montants d'un élément (accès financier seulement ; sinon rien n'est écrit et les montants existants restent) */
async function enregistrerCouts(t, tourneeId, id, valeurs){
  if (!accesFinancier() || !COUTS[t]) return;
  const [objet, champs] = COUTS[t], v = Object.fromEntries(champs.map(k => [k, valeurs[k] ?? null])), c = coutDe(objet, id);
  if (c){ if (champs.some(k => (c[k] == null ? null : Number(c[k])) !== (v[k] == null ? null : Number(v[k])))) await save('tournee_couts', c.id, v, {rerender: false}); }
  else if (champs.some(k => v[k] != null)) await insert('tournee_couts', {tournee_id: tourneeId, objet, objet_id: id, ...v});
}
const de = (t, id) => tbl(t).filter(x => x.tournee_id === id).map(x => avecCouts(t, x));
const membresDe = id => de('tournee_membres', id).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.nom).localeCompare(String(b.nom)));
const nomM = id => byId('tournee_membres', id)?.nom || '—';
const showsDe = t => (t.show_ids || []).map(id => byId('shows', id)).filter(Boolean).sort((a, b) => String(a.date).localeCompare(String(b.date)));
const uid = () => crypto.randomUUID();
const tz = () => 'Europe/Paris';
const nouvelId = () => uid();

/** Jours de la tournée : dates des concerts + jours des autres événements, transports et hébergements, + séquences */
export function joursDe(t){
  const set = new Set(showsDe(t).map(s => s.date));
  for (const e of de('tournee_evenements', t.id)) if (e.date) set.add(e.date);
  for (const x of de('tournee_transports', t.id)) if (x.date) set.add(x.date);
  if (t.debut && t.fin) for (let d = t.debut, i = 0; d <= t.fin && i < 120; i++){ set.add(d); const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10); }
  return [...set].filter(Boolean).sort();
}
const showDuJour = (t, d) => showsDe(t).find(s => s.date === d) || null;

/** Contexte complet (données reprises des autres modules + compléments de la tournée) pour les règles et la feuille de route */
export function ctxTournee(t){
  const membres = membresDe(t.id).map(m => ({...m, telephone: m.telephone, mail: m.mail}));
  const jours = joursDe(t).map((d, i, arr) => {
    const s = showDuJour(t, d), st = s && byId('structures', s.structure_id), c = (t.jours || {})[d] || {}, co = s ? showCoords(s) : null;
    const contacts = st ? linksOfStructure(st.id).filter(x => !x.archived_at).slice(0, 8).map(x => ({nom: `${x.first_name || ''} ${x.last_name || ''}`.trim() || x.name || '—', fonction: linkRole(x.id, st.id) || x.role || null, telephone: x.phone || x.mobile || null, mail: x.email || null})) : [];
    return {date: d, titre: c.titre || (s ? null : 'Journée sans concert'),
      show: s ? {artiste: projName(s.project_id), salle: s.venue || null, ville: s.city || null, statut: s.status, contrat: s.contract_type || null, jauge: s.capacity ?? null} : null,
      lieu: s ? {nom: s.venue || st?.name || null, adresse: [s.address || st?.address, s.postal_code || st?.postal_code, s.city || st?.city].filter(Boolean).join(' ') || null, ville: s.city || st?.city || null,
        lat: co?.[0] ?? null, lng: co?.[1] ?? null, liens: co ? liensCarte({lat: co[0], lng: co[1]}) : null} : (c.lieu ? {nom: c.lieu} : null),
      contacts_locaux: [...contacts, ...(c.contacts_locaux || [])], technique: c.technique || null, acces: c.acces || null, consignes: c.consignes || null,
      documents: c.documents || [], vers_suivant: c.vers_suivant || null,
      finances: s && accesFinancier() ? {cachet_ht: s.fee_ht ?? null, contrat: s.contract_type || null} : null};
  });
  return {tournee: t, membres, jours, evts: de('tournee_evenements', t.id), hebergements: de('tournee_hebergements', t.id), repas: de('tournee_repas', t.id),
    transports: de('tournee_transports', t.id), cfgPostes: cfgPostes()};
}

/* ───────────────────────── vue ───────────────────────── */
export function viewTournees(){
  const t = S.tourneePage && byId('tournees', S.tourneePage);
  if (t) return pageTournee(t);
  const ts = tbl('tournees').filter(x => !S.projects.length || S.projects.includes(x.project_id)).sort((a, b) => String(b.debut || '').localeCompare(String(a.debut || '')));
  const carte = x => { const sh = showsDe(x); return `<tr data-tournee="${x.id}"><td><button class="link-btn" data-act="tmOuvrir" data-id="${x.id}"><b>${esc(x.nom)}</b></button>${x.isolee ? ' <span class="badge tag">date isolée</span>' : ''}</td>
    <td>${esc(projName(x.project_id) || '—')}</td><td>${sh.length ? `${fmtDate(sh[0].date)} → ${fmtDate(sh[sh.length - 1].date)}` : x.debut ? fmtDate(x.debut) : '—'}</td><td class="num">${sh.length}</td><td class="num">${membresDe(x.id).length}</td></tr>`; };
  return viewHead('Tournées', {sub: 'Tour Management : planning, équipe, hébergements, transports, matériel, invitations, feuilles de route',
    actions: `<button class="btn primary" data-act="tmNouvelle">Nouvelle tournée</button> <button class="btn" data-act="tmIsolee">Feuille de route d’une date</button> <button class="btn ghost" data-act="tmInventaire">Inventaire du matériel</button>`})
    + (ts.length ? `<div class="tbl-wrap"><table data-tournees><thead><tr><th>Tournée</th><th>Projet</th><th>Période</th><th class="num">Dates</th><th class="num">Équipe</th></tr></thead><tbody>${ts.map(carte).join('')}</tbody></table></div>`
      : '<p class="muted">Aucune tournée. Crée une tournée à partir des dates confirmées d’un projet, ou la feuille de route d’une date isolée.</p>')
    + (S.tmInventaire ? inventaireHTML(S.tmInventaire) : '');
}

const ONGLETS = [['planning', 'Planning'], ['equipe', 'Équipe'], ['hebergements', 'Hébergements'], ['repas', 'Repas'], ['transports', 'Transports'], ['carte', 'Carte'],
  ['materiel', 'Matériel'], ['ata', 'Carnets ATA'], ['invitations', 'Invitations'], ['feuilles', 'Feuilles de route'], ['annonces', 'Annonces']];
function pageTournee(t){
  const ctx = ctxTournee(t), key = 'tm:' + t.id, tab = curTab(key, 'planning');
  const dep = prochainsDeparts(ctx.evts, ctx.transports, Date.now(), 24);
  const pubs = [...pubsDe(t)], derniere = pubs.sort((a, b) => b.version - a.version)[0];
  const body = {planning: planningHTML, equipe: equipeHTML, hebergements: hebergementsHTML, repas: repasHTML, transports: transportsHTML, carte: carteHTML,
    materiel: materielHTML, ata: ataHTML, invitations: invitationsHTML, feuilles: feuillesHTML, annonces: annoncesHTML}[tab] || planningHTML;
  return viewHead(t.nom, {sub: `${esc(projName(t.project_id) || '')}${t.isolee ? ' · date isolée' : ''} · ${derniere ? `version publiée n° ${derniere.version} du ${fmtDate(derniere.publie_le)}` : 'jamais publiée'} · les modifications restent en préparation jusqu’à la publication`,
      actions: `<button class="btn ghost" data-act="tmRetour">← Tournées</button> <button class="btn" data-act="tmEditer" data-id="${t.id}">Dates et séquences</button> <button class="btn primary" data-act="tmPublier" data-id="${t.id}">Publier</button>`})
    + (dep.length ? `<p class="warn-txt" data-departs>Départs dans les 24 h : ${dep.map(d => `${esc(d.nom)} à ${new Date(d.quand).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit', timeZone: tz()})}`).join(' · ')}</p>` : '')
    + tabsBar(key, ONGLETS) + `<section class="tm-body" data-tm="${t.id}">${body(t, ctx)}</section>`;
}

/* ── planning ── */
function planningHTML(t, ctx){
  const h = resoudre(ctx.evts), cf = conflits(ctx.evts, ctx.membres), enConflit = new Set(cf.flatMap(c => [c.a, c.b]));
  const jour = j => { const evts = ctx.evts.filter(e => e.date === j.date).sort((a, b) => (h.get(a.id)?.debut ?? 1e9) - (h.get(b.id)?.debut ?? 1e9));
    return `<section class="panel pad mb-sm" data-jour="${j.date}"><div class="group-head"><h3 class="m0">${esc(fmtShort(j.date))}${j.show ? ` · ${esc(j.show.salle || '')}${j.show.ville ? ' (' + esc(j.show.ville) + ')' : ''}` : ` · ${esc(j.titre || '')}`}</h3>
      <span class="vh-actions"><button class="btn sm" data-act="tmEvt" data-t="${t.id}" data-date="${j.date}">Événement</button><button class="btn sm ghost" data-act="tmDecaler" data-t="${t.id}" data-date="${j.date}">Décaler</button>
      <button class="btn sm ghost" data-act="tmDupliquer" data-t="${t.id}" data-date="${j.date}">Dupliquer</button><button class="btn sm ghost" data-act="tmModele" data-t="${t.id}" data-date="${j.date}">Journée type</button>
      <button class="btn sm ghost" data-act="tmJour" data-t="${t.id}" data-date="${j.date}">Compléments</button></span></div>
      ${evts.length ? `<div class="tbl-wrap"><table data-planning><thead><tr><th>Début</th><th>Fin</th><th>Événement</th><th>Lieu</th><th>Participants</th><th></th></tr></thead><tbody>${evts.map(e => { const r = h.get(e.id);
        return `<tr data-evt="${e.id}"${enConflit.has(e.id) ? ' class="row-warn"' : ''}><td class="nowrap">${hm(r?.debut)}${e.rel?.ref ? ' <span class="small muted">relatif</span>' : ''}${e.tz && e.tz !== tz() ? ` <span class="small">${esc(e.tz)}</span>` : ''}</td><td>${r?.fin == null ? '' : hm(r.fin)}</td>
          <td>${esc(e.nom || typeLabel(e.type))}${r?.erreur ? ` <span class="warn-txt small">${esc(r.erreur)}</span>` : ''}${enConflit.has(e.id) ? ' <span class="warn-badge">conflit d’horaires</span>' : ''}</td><td>${esc(e.lieu || '')}</td>
          <td class="small">${(e.participants || []).length ? e.participants.map(nomM).map(esc).join(', ') : 'toute l’équipe présente'}</td>
          <td class="nowrap"><button class="btn sm" data-act="tmEvt" data-t="${t.id}" data-id="${e.id}">Modifier</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted m0">Aucun événement.</p>'}</section>`; };
  const modeles = [...new Set(tbl('tournee_evenements').filter(e => !e.tournee_id && e.project_id === t.project_id && e.modele).map(e => e.modele))];
  return `${cf.length ? `<p class="warn-txt" data-conflits>${cf.length} incompatibilité(s) horaire(s) : ${cf.map(c => `${esc(byId('tournee_evenements', c.a)?.nom || typeLabel(byId('tournee_evenements', c.a)?.type))} / ${esc(byId('tournee_evenements', c.b)?.nom || typeLabel(byId('tournee_evenements', c.b)?.type))} (${c.membres.map(nomM).map(esc).join(', ')})`).join(' ; ')}</p>` : ''}
    ${modeles.length ? `<p class="small">Journées types du projet : ${modeles.map(m => `<button class="btn sm ghost" data-act="tmAppliquerModele" data-t="${t.id}" data-modele="${esc(m)}">${esc(m)}</button>`).join(' ')}</p>` : ''}
    <p class="m0 mb-sm"><label class="small">Planning de <select data-change="tmPour" aria-label="Planning de"><option value="">toute l’équipe</option>${ctx.membres.map(m => `<option value="${m.id}"${S.tmPour === m.id ? ' selected' : ''}>${esc(m.nom)}</option>`).join('')}</select></label></p>
    ${(S.tmPour ? ctx.jours.filter(j => ctx.membres.find(m => m.id === S.tmPour) && feuilleDeRoute({...ctx}, ctx.membres.find(m => m.id === S.tmPour), ['planning']).jours.some(x => x.date === j.date)) : ctx.jours).map(jour).join('') || '<p class="muted">Ajoute des dates à la tournée.</p>'}`;
}

/* ── équipe ── */
function equipeHTML(t, ctx){
  const gest = estGestionnaire();
  return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="tmMembre" data-t="${t.id}">Ajouter une personne</button><button class="btn sm" data-act="tmEquipeProjet" data-t="${t.id}">Reprendre l’équipe habituelle du projet</button></div>
    ${ctx.membres.length ? `<div class="tbl-wrap"><table data-equipe><thead><tr><th>Personne</th><th>Fonctions</th><th>Présence</th><th>Coordonnées</th><th>Droits</th><th></th></tr></thead><tbody>${ctx.membres.map(m => { const d = droitsMembre(m, ctx.cfgPostes), ko = m.mail ? conflitsMembre(m.mail, ctx.jours.map(j => j.date).filter(x => present(m, x))) : [];
      return `<tr data-membre="${m.id}"><td><b>${esc(m.nom)}</b>${m.remplace_id ? ` <span class="small">remplace ${esc(nomM(m.remplace_id))}</span>` : ''}${m.employee_id ? ' <span class="badge tag">salarié</span>' : ''}</td>
        <td>${(m.postes || []).map(posteLabel).map(esc).join(', ') || '<span class="warn-txt small">fonction à indiquer</span>'}</td>
        <td class="small">${(m.periodes || []).length ? m.periodes.map(p => `${p.du ? fmtDate(p.du) : '…'} → ${p.au ? fmtDate(p.au) : '…'}`).join(', ') : 'toute la tournée'}${(m.absences || []).length ? ` · absent ${m.absences.map(fmtDate).join(', ')}` : ''}${ko.length ? `<br><span class="warn-badge" data-indispo>indisponible le ${ko.map(k => fmtDate(k.date)).join(', ')}${ko[0].note ? ' (' + esc(ko[0].note) + ')' : ''}</span>` : ''}</td>
        <td class="small">${esc(m.telephone || '')} ${esc(m.mail || '')}</td><td class="small">${d.general ? 'vision générale' : 'sa feuille'}${d.rubriques.has('finances') ? ' · finances' : ''}</td>
        <td class="nowrap"><button class="btn sm" data-act="tmMembre" data-t="${t.id}" data-id="${m.id}">Modifier</button>${gest ? `<button class="btn sm ghost" data-act="tmRegime" data-id="${m.id}">Régime / allergies</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Aucune personne dans l’équipe.</p>'}
    <p class="help">Régimes et allergies : visibles des seuls gestionnaires de tournée (Réglages) et saisis seulement avec l’accord de la personne.</p>`;
}

/* ── hébergements ── */
function hebergementsHTML(t, ctx){
  const ch = controleChambres(ctx.hebergements, ctx.membres);
  return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="tmHeb" data-t="${t.id}">Ajouter un hébergement</button></div>
    ${ch.alertes.map(a => `<p class="warn-txt small m0">${esc(a.texte)}${a.membre ? ' : ' + esc(nomM(a.membre)) + ' (' + fmtDate(a.nuit) + ')' : ''}</p>`).join('')}
    ${ch.nonLoges.length ? `<p class="small muted">Sans chambre : ${[...new Set(ch.nonLoges.map(x => `${nomM(x.membre)} (${fmtDate(x.nuit)})`))].map(esc).join(', ')}</p>` : ''}
    ${ctx.hebergements.sort((a, b) => String(a.arrivee).localeCompare(String(b.arrivee))).map(h => `<section class="panel pad mb-sm" data-heb="${h.id}"><p class="m0"><b>${esc(h.nom)}</b> · ${h.arrivee ? fmtDate(h.arrivee) : '?'} → ${h.depart ? fmtDate(h.depart) : '?'}${h.adresse ? ' · ' + esc(h.adresse) : ''}${h.reservation ? ' · réservation ' + esc(h.reservation) : ''}</p>
      <p class="small m0">${h.petit_dejeuner ? 'Petit-déjeuner : ' + esc(h.petit_dejeuner) + ' · ' : ''}${h.parking ? 'Parking : ' + esc(h.parking) + ' · ' : ''}${h.prise_en_charge ? 'Pris en charge : ' + esc(h.prise_en_charge) + ' · ' : ''}${accesFinancier() ? `prévu ${eur2(h.cout_prevu)} · réel ${eur2(h.cout_reel)}` : ''}</p>
      <ul class="m0">${(h.chambres || []).map(c => `<li data-chambre="${esc(c.id)}">${esc(labelDe(CHAMBRES, c.type))}${c.numero ? ' n° ' + esc(c.numero) : ''} (${capaciteChambre(c) ?? '?'} pl.) : ${(c.occupants || []).map(nomM).map(esc).join(', ') || '<span class="muted">libre</span>'} <button class="btn sm ghost" data-act="tmChambre" data-h="${h.id}" data-id="${esc(c.id)}">Modifier</button></li>`).join('')}</ul>
      <div class="vh-actions"><button class="btn sm" data-act="tmChambre" data-h="${h.id}">Ajouter une chambre</button><button class="btn sm ghost" data-act="tmHeb" data-t="${t.id}" data-id="${h.id}">Modifier</button></div></section>`).join('') || '<p class="muted">Aucun hébergement.</p>'}`;
}

/* ── repas ── */
function repasHTML(t, ctx){
  const tr = totauxRepas(ctx.repas);
  return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="tmRepas" data-t="${t.id}">Saisir des repas</button>${accesFinancier() ? `<button class="btn sm" data-act="tmRepasBudget" data-t="${t.id}">Reporter dans les budgets</button>` : ''}</div>${accesFinancier() ? '' : '<p class="help" data-sans-finances>Montants et budgets : réservés à l’accès financier (la logistique reste entièrement consultable et modifiable).</p>'}
    ${tr.doublons.length ? `<p class="warn-txt small">${tr.doublons.length} repas saisi(s) deux fois : compté(s) une fois.</p>` : ''}
    ${ctx.jours.map(j => { const rs = ctx.repas.filter(r => r.date === j.date); if (!rs.length) return ''; const d = tr.parDate[j.date] || {};
      const fin = accesFinancier();
      return `<section class="panel pad mb-sm" data-repas-jour="${j.date}"><p class="m0"><b>${esc(fmtShort(j.date))}</b>${fin ? ` · production ${eur2(d.production)} · per diem ${eur2(d.per_diem)}${d.aIndiquer ? ` · <span class="warn-txt">${d.aIndiquer} montant(s) à indiquer</span>` : ''}` : ''}</p>
        <div class="tbl-wrap"><table><thead><tr><th>Personne</th><th>Moment</th><th>Prise en charge</th>${fin ? '<th class="num">Montant</th>' : ''}<th></th></tr></thead><tbody>${rs.sort((a, b) => String(a.moment).localeCompare(String(b.moment))).map(r => `<tr><td>${esc(nomM(r.membre_id))}</td><td>${esc(labelDe(MOMENTS, r.moment))}</td><td>${esc(labelDe(PRISES, r.prise))}</td>${fin ? `<td class="num">${r.montant == null ? '—' : eur2(r.montant)}</td>` : ''}<td><button class="btn sm ghost" data-act="tmRepasSuppr" data-id="${r.id}">Retirer</button></td></tr>`).join('')}</tbody></table></div></section>`; }).join('') || '<p class="muted">Aucun repas saisi.</p>'}
    <p class="help">Chaque personne voit uniquement ses repas. Montants « production » et per diem reportés dans le budget de la date (une ligne par nature, recalculée : jamais comptée deux fois).</p>`;
}

/* ── transports ── */
function transportsHTML(t, ctx){
  const places = nomV => vehicules().find(v => v.nom === nomV || v.id === nomV)?.places;
  return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="tmTransport" data-t="${t.id}">Ajouter un déplacement</button></div>
    <p class="help">Le coût d’un déplacement va au budget de la date de concert du jour d’arrivée (sinon la suivante), sur une ligne « Déplacement » recalculée. Seul un déplacement payé par L’ArtBoristerie y entre ; payé par un membre et remboursé par note de frais, c’est la note de frais validée qui porte le coût (jamais deux fois) ; relié à un trajet estimé, c’est le trajet.</p>
    ${ctx.transports.length ? `<div class="tbl-wrap"><table data-transports><thead><tr><th>Date</th><th>Type</th><th>Trajet</th><th>Horaires</th><th>Chauffeur / passagers</th>${accesFinancier() ? '<th class="num">Coût</th>' : ''}<th>Contrôles</th><th></th></tr></thead><tbody>${ctx.transports.sort((a, b) => String(a.date).localeCompare(String(b.date)) || (num(a.depart) ?? 0) - (num(b.depart) ?? 0)).map(x => { const ko = controleTransport(x, {places: places(x.vehicule), evts: ctx.evts.filter(e => e.date === (x.date_arrivee || x.date)), membres: ctx.membres});
      return `<tr data-transport="${x.id}"><td>${fmtDate(x.date)}</td><td>${esc(labelDe(TRANSPORTS, x.type))}${x.libelle ? ' · ' + esc(x.libelle) : ''}</td><td class="small">${esc(x.lieu_depart || '?')} → ${esc(x.lieu_arrivee || '?')}${x.reference ? ' · ' + esc(x.reference) : ''}</td>
        <td class="nowrap">${hm(num(x.depart))} → ${num(x.arrivee) == null ? '?' : hm(num(x.arrivee))}</td><td class="small">${x.chauffeur ? '🚐 ' + esc(nomM(x.chauffeur)) + ' · ' : ''}${(x.passagers || []).map(nomM).map(esc).join(', ')}</td>
        ${accesFinancier() ? `<td class="num">${eur2(x.cout)}${x.payeur ? ` <span class="small">(${esc(payeurLabel(x.payeur))})</span>` : ''}</td>` : ''}<td>${ko.map(k => `<span class="warn-badge">${esc(k)}</span>`).join(' ')}</td>
        <td><button class="btn sm" data-act="tmTransport" data-t="${t.id}" data-id="${x.id}">Modifier</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Aucun déplacement.</p>'}`;
}

/* ── carte ── */
let TMAP = null, TMAP_EL = null, TLAYER = null;
const etapes = ctx => ctx.jours.filter(j => j.lieu?.lat != null).map(j => ({date: j.date, nom: j.lieu.nom, lat: j.lieu.lat, lng: j.lieu.lng}));
function carteHTML(t, ctx){
  const et = etapes(ctx), vs = vehicules(), vSel = vs.find(v => v.id === S.tmVehicule) || vs[0];
  const h = resoudre(ctx.evts); let total = 0, totalS = 0, complet = true;
  const lignes = et.slice(1).map((b, i) => { const a = et[i], r = S.routeCache[[a.lat, a.lng].join(',') + '|' + [b.lat, b.lng].join(',')];
    if (r?.km != null){ total += r.km; totalS += r.seconds || 0; } else complet = false;
    const finA = Math.max(...ctx.evts.filter(e => e.date === a.date).map(e => instant(e.date, h.get(e.id)?.fin ?? h.get(e.id)?.debut, e.tz || tz()) ?? -Infinity), -Infinity);
    const debB = Math.min(...ctx.evts.filter(e => e.date === b.date && !['repos', 'voyage', 'depart'].includes(e.type)).map(e => instant(e.date, h.get(e.id)?.debut, e.tz || tz()) ?? Infinity), Infinity);
    const ok = routeCompatible({finPrecedent: Number.isFinite(finA) ? finA : null, debutSuivant: Number.isFinite(debB) ? debB : null, dureeSecondes: r?.seconds ?? null});
    const l = liensCarte({lat: b.lat, lng: b.lng});
    return `<tr><td>${fmtDate(a.date)} → ${fmtDate(b.date)}</td><td>${esc(a.nom || '')} → ${esc(b.nom || '')}</td><td class="num">${r?.km ?? (r?.error ? esc(r.error) : '…')}</td><td>${esc(r?.time || '')}</td>
      <td>${ok.ok === false ? `<span class="warn-badge">temps de route supérieur au temps disponible (${-ok.marge} min)</span>` : ok.ok ? '<span class="small">compatible</span>' : '<span class="small muted">horaires à compléter</span>'}</td>
      <td class="nowrap small"><a href="${esc(l.apple)}" target="_blank" rel="noopener">Plans</a> · <a href="${esc(l.google)}" target="_blank" rel="noopener">Google Maps</a> · <a href="${esc(l.waze)}" target="_blank" rel="noopener">Waze</a></td></tr>`; }).join('');
  const cv = vSel ? coutVehicule({km_saisi: complet ? total : null}, {conso: vSel.conso, prix_carburant: prixCarburant(vSel.carburant)}) : null;
  return `<div id="tm-map" class="tm-map" data-tm-map="${t.id}"></div>
    ${et.length < 2 ? '<p class="muted">Au moins deux lieux localisés sont nécessaires pour les itinéraires.</p>' : `<div class="tbl-wrap"><table data-etapes><thead><tr><th>Dates</th><th>Étape</th><th class="num">km</th><th>Temps</th><th>Horaires</th><th>Ouvrir dans</th></tr></thead><tbody>${lignes}</tbody></table></div>
    <p data-tm-total>Kilométrage total : <b>${complet ? total + ' km' : 'calcul en cours…'}</b>${complet && totalS ? ` · ${Math.floor(totalS / 3600)} h ${String(Math.round(totalS % 3600 / 60)).padStart(2, '0')} de route` : ''}
      ${vs.length ? ` · véhicule <select data-change="tmVehiculeSel" aria-label="Véhicule">${vs.map(v => `<option value="${esc(v.id)}"${v === vSel ? ' selected' : ''}>${esc(v.nom)}</option>`).join('')}</select> : carburant estimé <b>${cv?.carburant == null ? (cv?.manque || []).join(', ') + ' à indiquer' : eur2(cv.carburant)}</b> (péages : voir les trajets)` : ' · aucun véhicule dans les Réglages'}</p>`}`;
}
/** Carte Leaflet de la tournée (après le rendu) ; itinéraires calculés au besoin puis nouvel affichage */
export function attachTourMap(){
  const slot = document.getElementById('tm-map'); if (!slot || !window.L) return;
  const t = byId('tournees', slot.dataset.tmMap); if (!t) return;
  const ctx = ctxTournee(t), et = etapes(ctx);
  // une seule carte, déplacée d'un affichage à l'autre (comme la carte de Booking) : jamais détruite pendant une animation
  if (!TMAP){ TMAP_EL = document.createElement('div'); TMAP_EL.className = 'tm-map-el'; slot.appendChild(TMAP_EL);
    TMAP = L.map(TMAP_EL, {scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false}).setView([46.6, 2.4], 6);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>', maxZoom: 18}).addTo(TMAP);
    TLAYER = L.layerGroup().addTo(TMAP);
  } else slot.appendChild(TMAP_EL);
  TMAP.invalidateSize(); TLAYER.clearLayers();
  et.forEach((p, i) => L.circleMarker([p.lat, p.lng], {radius: 8, color: '#FFFFFF', weight: 1.5, fillColor: '#283C63', fillOpacity: 1}).bindPopup(`${i + 1}. ${esc(fmtDate(p.date))} · ${esc(p.nom || '')}`).addTo(TLAYER));
  for (const hb of ctx.hebergements.filter(x => x.lat != null)) L.circleMarker([hb.lat, hb.lng], {radius: 6, color: '#283C63', weight: 2, fillColor: '#FFFFFF', fillOpacity: 1}).bindPopup('🛏 ' + esc(hb.nom)).addTo(TLAYER);
  if (et.length) TMAP.fitBounds(et.map(p => [p.lat, p.lng]), {padding: [30, 30], maxZoom: 11, animate: false});
  const manquants = et.slice(1).map((b, i) => [et[i], b]).filter(([a, b]) => !S.routeCache[[a.lat, a.lng].join(',') + '|' + [b.lat, b.lng].join(',')]);
  for (const [a, b] of et.slice(1).map((b, i) => [et[i], b])){ const r = S.routeCache[[a.lat, a.lng].join(',') + '|' + [b.lat, b.lng].join(',')]; if (r?.geometry) L.geoJSON(r.geometry, {style: {color: '#283C63', weight: 3, opacity: .7}}).addTo(TLAYER); }
  if (manquants.length) Promise.all(manquants.map(([a, b]) => route([a.lat, a.lng], [b.lat, b.lng]))).then(() => { if (S.view === 'tournees' && document.getElementById('tm-map')) render(); });
}

/* ── matériel ── */
const materielDe = pid => tbl('materiel').filter(m => m.project_id === pid && m.actif !== false);
function inventaireHTML(pid){
  const ms = materielDe(pid);
  return `<section class="group" data-inventaire="${pid}"><div class="group-head"><h2>Inventaire du matériel · ${esc(projName(pid) || '')}</h2><span class="count">${ms.length}</span>
    <span class="vh-actions"><button class="btn sm primary" data-act="tmMateriel" data-p="${pid}">Ajouter</button><button class="btn sm ghost" data-act="tmInventaireCsv" data-p="${pid}">Export</button></span></div>
    ${ms.length ? `<div class="tbl-wrap"><table><thead><tr><th>Désignation</th><th>Catégorie</th><th class="num">Qté</th><th>Provenance</th><th>Propriétaire</th><th>N° de série</th><th class="num">Valeur</th><th class="num">Poids (kg)</th><th>Origine</th><th>État</th><th></th></tr></thead><tbody>${ms.map(m => `<tr data-materiel="${m.id}"><td>${esc(m.designation)}${m.marque ? ' · ' + esc(m.marque) : ''}${m.modele ? ' ' + esc(m.modele) : ''}</td><td>${esc(m.categorie || '')}</td><td class="num">${m.quantite}</td>
      <td class="small">${esc(labelDe(PROVENANCES, m.provenance))}</td><td>${esc(m.proprietaire || '')}</td><td class="small">${esc(m.numero_serie || '')}</td><td class="num">${m.valeur == null ? '—' : eur2(m.valeur).replace('€', esc(m.devise || 'EUR'))}</td>
      <td class="num">${m.poids ?? '—'}</td><td>${esc(m.origine || '')}</td><td class="small">${esc(labelDe(ETATS_MATERIEL, m.etat))}</td><td><button class="btn sm" data-act="tmMateriel" data-p="${pid}" data-id="${m.id}">Modifier</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Inventaire vide.</p>'}</section>`;
}
function materielHTML(t){
  const ms = materielDe(t.project_id), aff = t.materiel || [];
  const parV = [...new Set(aff.map(a => a.vehicule || ''))];
  return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="tmAffecter" data-t="${t.id}">Affecter du matériel</button><button class="btn sm ghost" data-act="tmInventaireOuvrir" data-p="${t.project_id}">Inventaire du projet</button></div>
    ${parV.map(v => { const c = listeChargement(ms, aff, {vehicule: v || null});
      return `<section class="panel pad mb-sm" data-chargement="${esc(v)}"><p class="m0"><b>${esc(v || 'Sans véhicule')}</b> · ${c.pieces} pièce(s) · ${c.poids == null ? 'poids incomplet' : c.poids + ' kg'}</p>
        <ol class="m0">${c.lignes.map(l => `<li>${esc(l.designation)} × ${l.quantite}${(aff.find(a => a.materiel_id === l.materiel_id)?.dates || []).length ? ` <span class="small">(${aff.find(a => a.materiel_id === l.materiel_id).dates.map(fmtDate).join(', ')})</span>` : ''} <button class="btn sm ghost" data-act="tmDesaffecter" data-t="${t.id}" data-m="${l.materiel_id}">Retirer</button></li>`).join('')}</ol>
        <div class="vh-actions"><button class="btn sm ghost" data-act="tmChargementCsv" data-t="${t.id}" data-v="${esc(v)}">Liste de chargement</button><button class="btn sm ghost" data-act="tmChargementCsv" data-t="${t.id}" data-v="${esc(v)}" data-inverse="1">Liste de déchargement</button></div></section>`; }).join('') || '<p class="muted">Aucun matériel affecté à la tournée.</p>'}`;
}

/* ── ATA ── */
function ataHTML(t){
  const cs = tbl('ata_carnets').filter(c => c.tournee_id === t.id || (!c.tournee_id && c.project_id === t.project_id));
  return `<p class="help">MATRICE prépare la liste générale et suit les passages. Le carnet officiel est délivré par la CCI (en France : CCI Paris Île-de-France, plateforme GEFI) : ces documents sont <b>préparatoires</b>.</p>
    <div class="vh-actions mb-sm"><button class="btn sm primary" data-act="tmAta" data-t="${t.id}">Préparer un carnet</button></div>
    ${cs.map(c => { const l = ataListe(c.selection, tbl('materiel')), al = ataEcheances(c, today());
      return `<section class="panel pad mb-sm" data-ata="${c.id}"><p class="m0"><b>Carnet ${esc(c.numero || '(numéro à venir)')}</b> · ${esc(c.titulaire || '')} · pays : ${esc((c.pays || []).join(', ') || '—')} · validité ${c.valide_jusqu ? 'jusqu’au ' + fmtDate(c.valide_jusqu) : 'à indiquer'}${c.restitue_le ? ' · restitué le ' + fmtDate(c.restitue_le) : ''}</p>
        ${al.map(a => `<p class="${a.niveau === 'info' ? 'small muted' : 'warn-txt small'} m0">${esc(a.texte)}</p>`).join('')}
        <p class="small m0">${l.totaux.lignes} ligne(s) · ${l.totaux.pieces} pièce(s) · ${l.totaux.poids == null ? 'poids incomplet' : l.totaux.poids + ' kg'} · ${Object.entries(l.totaux.valeurs).map(([d, v]) => eur2(v).replace('€', esc(d))).join(' + ') || 'valeur à indiquer'}${l.manques.length ? ` · <span class="warn-txt">${l.manques.length} ligne(s) incomplète(s)</span>` : ''}${l.exclus.length ? ` · ${l.exclus.length} exclu(s) (organisateur)` : ''}</p>
        <p class="small m0">Passages : ${(c.passages || []).map(p => `${fmtDate(p.date)} ${esc(p.type)} ${esc(p.pays || '')}${p.bureau ? ' (' + esc(p.bureau) + ')' : ''}`).join(' · ') || 'aucun'}</p>
        <div class="vh-actions"><button class="btn sm" data-act="tmAta" data-t="${t.id}" data-id="${c.id}">Modifier</button><button class="btn sm" data-act="tmAtaPassage" data-id="${c.id}">Noter un passage</button>
          <button class="btn sm ghost" data-act="tmAtaExport" data-id="${c.id}">Liste générale (export)</button><button class="btn sm ghost" data-act="tmAtaImprimer" data-id="${c.id}">Version imprimable</button></div></section>`; }).join('') || '<p class="muted">Aucun carnet.</p>'}`;
}

/* ── invitations ── */
function invitationsHTML(t, ctx){
  const gest = estGestionnaire(), maintenant = today();
  return showsDe(t).map(s => { const cfg = s.guest_list || {}, ds = tbl('guest_demandes').filter(d => d.show_id === s.id), e = guestEtat(cfg, ds, {maintenant});
    const validees = e.valides, prevues = isProductionShow(s) ? num(prodOf(s).invitations) ?? 0 : null;
    return `<section class="panel pad mb-sm" data-guest="${s.id}"><p class="m0"><b>${esc(showLabel(s))}</b> · quota ${e.total ?? 'à définir'} · validées ${e.valides} · en attente ${e.attente}${e.restant != null ? ' · reste ' + e.restant : ''}
        ${e.verrouillee ? ' · <span class="badge">liste verrouillée</span>' : cfg.date_limite ? ` · dépôt jusqu’au ${fmtDate(cfg.date_limite)}` : ''}${cfg.transmise_le ? ` · transmise le ${fmtDate(cfg.transmise_le)}` : ''}</p>
      ${ds.length ? `<div class="tbl-wrap"><table><thead><tr><th>Invité</th><th class="num">Places</th><th>Accès</th><th>Demandé par</th><th>Statut</th><th></th></tr></thead><tbody>${ds.map(d => `<tr data-demande="${d.id}"><td>${esc(d.invite_nom)}${d.invite_prenom ? ' ' + esc(d.invite_prenom) : ''}</td><td class="num">${d.nombre}</td><td>${esc(d.acces || '')}</td>
        <td>${esc(byId('tournee_membres', d.demandeur)?.nom || d.demandeur)}</td><td>${d.statut === 'validee' ? '<span class="badge">validée</span>' : d.statut === 'refusee' ? `<span class="warn-badge" title="${esc(d.motif || '')}">refusée</span>` : 'demandée'}</td>
        <td class="nowrap">${gest && d.statut !== 'validee' ? `<button class="btn sm" data-act="tmGuestStatut" data-id="${d.id}" data-statut="validee">Valider</button>` : ''}${gest && d.statut === 'demandee' ? `<button class="btn sm ghost" data-act="tmGuestStatut" data-id="${d.id}" data-statut="refusee">Refuser</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="vh-actions"><button class="btn sm" data-act="tmGuestDemande" data-s="${s.id}" data-t="${t.id}"${e.verrouillee && !gest ? ' disabled' : ''}>Demander une invitation</button>
        ${gest ? `<button class="btn sm ghost" data-act="tmGuestCfg" data-s="${s.id}" data-t="${t.id}">Quotas et date limite</button><button class="btn sm ghost" data-act="tmGuestExport" data-s="${s.id}">Export</button>
        <button class="btn sm ghost" data-act="tmGuestTransmettre" data-s="${s.id}">Transmettre à l’organisateur</button>` : ''}
        ${gest && prevues != null ? `<button class="btn sm ghost" data-act="tmGuestBilletterie" data-s="${s.id}">Reprendre dans Ticketing (${validees} validée(s) ; prévu ${prevues})</button>` : ''}</div></section>`; }).join('') || '<p class="muted">Aucune représentation dans cette tournée.</p>';
}

/* ── feuilles de route ── */
const rubriquesChoisies = () => Array.isArray(S.tmRubriques) && S.tmRubriques.length ? S.tmRubriques : null;
function feuillesHTML(t, ctx){
  const pour = ctx.membres.find(m => m.id === S.tmApercu) || null, f = feuilleDeRoute(ctx, pour, rubriquesChoisies());
  const pubs = [...pubsDe(t)].sort((a, b) => b.version - a.version), liens = de('tournee_liens', t.id);
  return `<div class="panel pad mb-sm"><p class="m0">Aperçu pour <select data-change="tmApercuSel" aria-label="Aperçu pour"><option value="">vision générale</option>${ctx.membres.map(m => `<option value="${m.id}"${pour?.id === m.id ? ' selected' : ''}>${esc(m.nom)}</option>`).join('')}</select>
      · rubriques : ${RUBRIQUES.map(([k, l]) => `<label class="chk small"><input type="checkbox" data-change="tmRubriqueSel" value="${k}" ${!rubriquesChoisies() || rubriquesChoisies().includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join(' ')}</p>
    <div class="vh-actions mt-sm"><button class="btn sm" data-act="tmImprimer" data-t="${t.id}">Version imprimable / PDF</button><button class="btn sm" data-act="tmLien" data-t="${t.id}">Lien privé</button></div></div>
    <div class="tm-feuille" data-feuille>${feuilleHTML(f)}</div>
    <section class="group"><div class="group-head"><h2>Versions publiées</h2><span class="count">${pubs.length}</span></div>${pubs.map(p => `<p class="small m0">n° ${p.version} · ${fmtDate(p.publie_le)} · ${esc(p.publie_par || '')}${p.note ? ' · ' + esc(p.note) : ''}</p>`).join('') || '<p class="muted">Jamais publiée : les liens affichent « pas encore publiée ».</p>'}</section>
    <section class="group"><div class="group-head"><h2>Liens privés</h2><span class="count">${liens.filter(l => !l.revoque_le).length}</span></div>${liens.map(l => `<p class="small m0" data-lien="${l.id}">${esc(l.membre_id ? nomM(l.membre_id) : 'Vision générale')} · ${(l.rubriques || []).length ? esc(l.rubriques.map(r => labelDe(RUBRIQUES, r)).join(', ')) : 'toutes rubriques autorisées'}
      ${l.revoque_le ? ` · <span class="warn-txt">révoqué le ${fmtDate(l.revoque_le)}</span>` : ` · ${l.dernier_acces ? 'consulté le ' + fmtDate(l.dernier_acces) : 'jamais consulté'} <button class="btn sm ghost" data-act="tmLienCopier" data-id="${l.id}">Copier</button><button class="btn sm ghost" data-act="tmLienEnvoyer" data-id="${l.id}">Envoyer</button><button class="btn sm ghost danger" data-act="tmLienRevoquer" data-id="${l.id}">Révoquer</button>`}</p>`).join('') || '<p class="muted">Aucun lien.</p>'}</section>`;
}
/* ── annonces ── */
function annoncesHTML(t, ctx){
  const as = de('tournee_annonces', t.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return `<div class="vh-actions mb-sm"><button class="btn sm primary" data-act="tmAnnonce" data-t="${t.id}">Nouvelle annonce</button></div>
    ${as.map(a => `<section class="panel pad mb-sm" data-annonce="${a.id}"><p class="m0"><b>${esc(a.titre)}</b>${a.importante ? ' <span class="warn-badge">importante</span>' : ''} · ${fmtDate(a.created_at)} · lue par ${Object.keys(a.lectures || {}).length} / ${(a.destinataires || []).length}</p>
      ${a.texte ? `<p class="m0">${esc(a.texte)}</p>` : ''}<p class="small m0">Destinataires : ${(a.destinataires || []).map(id => `${esc(nomM(id))}${a.lectures?.[id] ? ' ✓' : ''}`).join(', ')}</p>
      ${(a.destinataires || []).some(id => !a.lectures?.[id]) ? `<div class="vh-actions"><button class="btn sm ghost" data-act="tmAnnonceRelancer" data-id="${a.id}">Rappel par mail aux non-lecteurs</button></div>` : ''}</section>`).join('') || '<p class="muted">Aucune annonce.</p>'}
    <p class="help">Les annonces apparaissent en tête de la feuille de route de chaque destinataire (lien privé), avec confirmation de lecture. « Préparer aussi un mail » et « Rappel par mail » ouvrent une fenêtre de rédaction préremplie (copie cachée) : rien n’est envoyé sans ta relecture. Envoi entièrement automatique : décision A18.</p>`;
}

/** §10 (05/12/2026, A18) : annonce aussi par mail — la fenêtre de rédaction s'ouvre PRÉREMPLIE (destinataires en copie cachée, objet,
 *  texte, lien privé de chaque personne non inclus : la feuille de route reste consultée par son lien) ; RIEN n'est envoyé sans toi.
 *  Rappel : même fenêtre pour les seules personnes qui n'ont pas confirmé la lecture. */
async function mailAnnonce(t, a, ids, rappel = false){
  const avec = ids.map(id => byId('tournee_membres', id)).filter(Boolean), mails = [...new Set(avec.map(m => String(m.mail || '').trim()).filter(Boolean))];
  const sans = avec.filter(m => !String(m.mail || '').trim()).map(m => m.nom);
  if (!mails.length) return toast('Aucune adresse mail pour ces destinataires (à compléter dans l’équipe)', true);
  const {compose} = await import('./mailbox.js');
  await compose('new', null, null, {cle: `mail:annonce:${a.id}:${rappel ? 'rappel' : 'envoi'}`, pre: {bcc: mails.join(', '),
    subject: `${rappel ? 'Rappel — ' : ''}${t.nom} : ${a.titre}`,
    html: `<p>Bonjour,</p><p>${esc(a.titre)}</p>${a.texte ? `<p>${esc(a.texte).replace(/\n/g, '<br>')}</p>` : ''}<p>Merci de confirmer la lecture depuis ta feuille de route (lien privé habituel).</p>`}});
  if (sans.length) toast(`Sans adresse mail : ${sans.join(', ')}`, true);
}

/* ───────────────────────── réglages ───────────────────────── */
export function tmReglagesPanel(){
  const cfg = cfgPostes();
  return `<div class="panel pad" id="tm-reglages"><h3 class="panel-title">Tour Management</h3>
    <p class="help mb">Gestionnaires de tournée (validation des invitations, régimes, liens « vision générale ») : ${gestionnaires().map(esc).join(', ')}${Array.isArray(setting('tm_gestionnaires')) ? '' : ' (par défaut)'}.</p>
    <div class="tbl-wrap"><table data-tm-droits><thead><tr><th>Poste</th><th>Vision générale</th><th>Rubriques visibles</th></tr></thead><tbody>${POSTES.map(([p, l]) => { const d = cfg[p] || DROITS_DEFAUT[p];
      return `<tr><td>${esc(l)}</td><td>${d.general ? 'oui' : 'non'}</td><td class="small">${(d.rubriques || []).map(r => esc(labelDe(RUBRIQUES, r))).join(', ')}</td></tr>`; }).join('')}</tbody></table></div>
    <button class="btn sm" data-act="tmReglages">Modifier</button></div>`;
}

/* ───────────────────────── actions ───────────────────────── */
const optsMembres = t => membresDe(t.id).map(m => [m.id, m.nom]);
const joursOpts = t => joursDe(t).map(d => [d, fmtShort(d)]);
const majJours = async (t, d, patch) => save('tournees', t.id, {jours: {...(t.jours || {}), [d]: {...((t.jours || {})[d] || {}), ...patch}}});
const imprimer = (titre, html) => { const w = window.open('', '_blank'); if (!w) return toast('Fenêtre bloquée par le navigateur', true);
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(titre)}</title><style>body{font-family:Helvetica,Arial,sans-serif;color:#16213A;margin:24px;font-size:13px}
    table{border-collapse:collapse;width:100%} td,th{border:1px solid #C9CDD4;padding:4px 6px} .fdr-jour{page-break-inside:avoid;border-top:2px solid #283C63;margin-top:16px} .n{text-align:right} h4{margin:8px 0 2px}</style></head><body>${html}</body></html>`);
  w.document.close(); };
async function upsertBudget(t, s, cle, label, montant, category){
  // montant : nombre (réel), null (réel inconnu), ou {amount, forecast} (§6 : prévu et réel séparés, jamais 0 € inventé)
  const m = montant != null && typeof montant === 'object' ? montant : {amount: montant};
  const l = tbl('budget_lines').find(x => x.tournee_id === t.id && x.show_id === s.id && x.tournee_cle === cle);
  const patch = {}; for (const k of ['amount', 'forecast']) if (k in m && (l ? (l[k] == null ? null : Number(l[k])) : null) !== (m[k] == null ? null : Number(m[k]))) patch[k] = m[k] == null ? null : m[k];
  if (l){ if (Object.keys(patch).length) await save('budget_lines', l.id, patch, {rerender: false}); return; }
  if (!m.amount && !m.forecast) return;   // rien de connu à reporter (0 € ou inconnu) : pas de ligne créée
  await insert('budget_lines', {project_id: s.project_id, show_id: s.id, category, label, amount: m.amount ?? null, forecast: m.forecast ?? null, vat_rate: null, payer: 'artbo', tournee_id: t.id, tournee_cle: cle});
}

/** Qui paie un déplacement de tournée (relecture du 04/12/2026) : seul « L'ArtBoristerie » entre au budget de la date ; payé par un
 *  membre puis remboursé par note de frais, c'est la NOTE DE FRAIS validée qui porte le coût (jamais deux fois) ; organisateur / autre : hors budget */
export const PAYEURS_TRANSPORT = [['artbo', 'L’ArtBoristerie (budget de la date)'], ['note_de_frais', 'Un membre, remboursé par note de frais'], ['organisateur', 'L’organisateur'], ['autre', 'Autre (hors budget)']];
const payeurLabel = v => (PAYEURS_TRANSPORT.find(p => p[0] === v) || [, v || ''])[1];

/** R14 (04/12/2026) : coût d'un déplacement de tournée → budget de la date desservie (date de concert du jour d'arrivée, sinon la
 *  suivante — même règle que les hébergements), une ligne « Déplacement : … » recalculée, jamais additionnée. Un déplacement relié à
 *  un trajet estimé n'est pas reporté (le trajet porte déjà le coût : pas de double compte) ; coût retiré → ligne remise à zéro. */
async function transportBudget(t, x){
  const jour = x.date_arrivee || x.date, s = showDuJour(t, jour) || showsDe(t).find(y => y.date >= (jour || ''));
  const ndf = s && x.payeur === 'note_de_frais' ? reelNdfLie(S.db.ndf_depenses, d => byId('ndf_notes', d.note_id)?.statut || '', 'transport_id', x.id, s.id,
    id => byId('shows', id) && !isBookingShow(byId('shows', id)), repartir).montant : null;
  const m = montantTransport(x, ndf), cle = 'transport:' + x.id;   // §6 : sans double compte, coût inconnu = « à renseigner » (null)
  const existe = tbl('budget_lines').find(l => l.tournee_id === t.id && l.tournee_cle === cle);
  if (existe && (!s || existe.show_id !== s.id)) await save('budget_lines', existe.id, {amount: 0}, {rerender: false});   // date desservie changée
  if (!s){ if (m) toast('Coût non reporté : aucune date de concert pour ce déplacement', true); return; }
  await upsertBudget(t, s, cle, `Déplacement : ${x.libelle || labelDe(TRANSPORTS, x.type)} ${x.lieu_depart || ''} → ${x.lieu_arrivee || ''}`.trim(), m, 'VHR');
}
/** Réel d'un déplacement « payé par note de frais » recalculé quand une note est validée (appelé par ndf.js) */
export async function transportBudgetDe(transportId){ const x = byIdC('tournee_transports', transportId), t = x && byId('tournees', x.tournee_id); if (t) await transportBudget(t, x); }

/** Documents d'une fiche du Tour Management (R51–R53, R57 ; 04/12/2026) : rangés dans le stockage privé de l'équipe (« suivi »,
 *  dossier tournees/…), jamais dans Drive ; une pièce retirée de la liste reste dans le stockage (aucune suppression de fichier). */
const docsChamps = (docs = []) => [{k: '_docs', type: 'html', full: true, html: `<p class="m0"><b>Documents</b></p>${docs.length
    ? `<ul class="tm-docs">${docs.map((d, i) => `<li><button type="button" class="btn sm ghost" data-act="tmDocOuvrir" data-path="${esc(d.path)}">${esc(d.name)}</button></li>`).join('')}</ul>`
    : '<p class="help m0">Aucun document.</p>'}`},
  {k: 'docs_ajout', label: 'Ajouter des documents (PDF, images…)', type: 'files'},
  ...(docs.length ? [{k: 'docs_retrait', label: 'Retirer de la liste', type: 'checks', full: true, options: docs.map(d => [d.path, d.name])}] : [])];
async function deposer(files, dossier){
  const out = [];
  for (const f of files || []){ const path = `${dossier}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, '_')}`;
    const {error} = await sb.storage.from('suivi').upload(path, f, {contentType: f.type || 'application/octet-stream'});
    if (error) toast(`« ${f.name} » non enregistré : ${error.message}`, true); else out.push({path, name: f.name}); }
  return out;
}
/** liste mise à jour : retraits cochés, puis fichiers ajoutés */
const docsApres = async (avant, v, dossier) => [...(avant || []).filter(d => !(v.docs_retrait || []).includes(d.path)), ...(await deposer(v.docs_ajout, dossier))];
const docsChanges = (avant, apres) => JSON.stringify(avant || []) !== JSON.stringify(apres);
/** « Lieu ; heure » par ligne (étapes d'un transport, R55) */
const lignesEtapes = txt => String(txt || '').split('\n').map(l => l.split(';').map(x => x.trim())).filter(x => x[0]).map(([lieu, heure]) => ({lieu, heure: heure || null}));
const lignesContacts = txt => String(txt || '').split('\n').map(l => l.split(';').map(x => x.trim())).filter(x => x[0]).map(([nom, fonction, telephone]) => ({nom, fonction: fonction || null, telephone: telephone || null}));
const texteContacts = cs => (cs || []).map(x => `${x.nom} ; ${x.fonction || ''} ; ${x.telephone || ''}`).join('\n');

export const TM_ACTIONS = {
  tmDocOuvrir: b => openStored(b.dataset.path),
  tmPour: el => { S.tmPour = el.value || null; render(); },
  tmApercuSel: el => { S.tmApercu = el.value || null; render(); },
  tmRubriqueSel: () => { const c = [...document.querySelectorAll('input[data-change="tmRubriqueSel"]')]; S.tmRubriques = c.every(x => x.checked) ? null : c.filter(x => x.checked).map(x => x.value); render(); },
  tmVehiculeSel: el => { S.tmVehicule = el.value; render(); },
  tmOuvrir: t => { S.tourneePage = t.dataset.id; S.tmInventaire = null; render(); },
  tmRetour: () => { S.tourneePage = null; render(); },
  tmInventaire: async () => { const pid = S.project || await new Promise(res => openModal({title: 'Inventaire du matériel', saveLabel: 'Ouvrir', fields: [{k: 'p', label: 'Projet', type: 'project'}], onSave: v => { res(v.p); return true; }}));
    if (pid){ S.tmInventaire = pid; S.tourneePage = null; render(); } },
  tmInventaireOuvrir: t => { S.tmInventaire = t.dataset.p; S.tourneePage = null; render(); },
  tmNouvelle: async () => {
    const shows = S.db.shows.filter(s => s.date && /^Confirm/.test(s.status || '') && !s.archived_at && s.date >= today().slice(0, 4) - 1 + '-01-01').sort((a, b) => String(a.date).localeCompare(String(b.date)));
    await openModal({title: 'Nouvelle tournée', saveLabel: 'Créer la tournée', wide: true, values: {project_id: S.project || '', reprendre: true},
      fields: [{k: 'project_id', label: 'Projet', type: 'project'}, {k: 'nom', label: 'Nom de la tournée'},
        {k: 'dates', label: 'Dates de la tournée (reprises de Booking)', type: 'checks', full: true, options: shows.map(s => [s.id, `${projName(s.project_id)} · ${showLabel(s)}`])},
        {k: 'reprendre', label: 'Reprendre l’équipe habituelle du projet', type: 'checkbox'}],
      onSave: async v => {
        if (!v.project_id) return toast('Choisis le projet', true), false;
        const sel = (v.dates || []).map(id => byId('shows', id)).filter(s => s && s.project_id === v.project_id).sort((a, b) => String(a.date).localeCompare(String(b.date)));
        if ((v.dates || []).length !== sel.length) return toast('Des dates choisies appartiennent à un autre projet', true), false;
        const t = await insert('tournees', {project_id: v.project_id, nom: v.nom || `Tournée ${projName(v.project_id)}`, show_ids: sel.map(s => s.id), debut: sel[0]?.date || null, fin: sel[sel.length - 1]?.date || null, isolee: false});
        if (!t) return false;
        if (v.reprendre) await TM_ACTIONS.tmEquipeProjet({dataset: {t: t.id}}, {silencieux: true});
        S.tourneePage = t.id; render(); return true; }});
  },
  tmIsolee: async () => {
    const shows = S.db.shows.filter(s => s.date && /^Confirm/.test(s.status || '') && !s.archived_at).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 80);
    await openModal({title: 'Feuille de route d’une date', saveLabel: 'Ouvrir', fields: [{k: 's', label: 'Date', type: 'select', options: shows.map(s => [s.id, `${projName(s.project_id)} · ${showLabel(s)}`])}],
      onSave: async v => { const s = byId('shows', v.s); if (!s) return false;
        const ex = tbl('tournees').find(x => x.isolee && (x.show_ids || []).includes(s.id));
        const t = ex || await insert('tournees', {project_id: s.project_id, nom: showLabel(s), show_ids: [s.id], debut: s.date, fin: s.date, isolee: true});
        if (!t) return false; S.tourneePage = t.id; render(); return true; }});
  },
  tmEditer: async b => { const t = byId('tournees', b.dataset.id); if (!t) return;
    const shows = S.db.shows.filter(s => s.project_id === t.project_id && s.date && !s.archived_at).sort((a, b2) => String(a.date).localeCompare(String(b2.date)));
    await openModal({title: 'Dates et séquences', wide: true, values: {nom: t.nom, dates: t.show_ids || [], debut: t.debut || '', fin: t.fin || '', sequences: (t.sequences || []).map(q => `${q.nom} ; ${q.du || ''} ; ${q.au || ''}`).join('\n')},
      fields: [{k: 'nom', label: 'Nom'}, {k: 'debut', label: 'Début (journées de voyage comprises)', type: 'date'}, {k: 'fin', label: 'Fin', type: 'date'},
        {k: 'dates', label: 'Représentations', type: 'checks', full: true, options: shows.map(s => [s.id, showLabel(s)])},
        {k: 'sequences', label: 'Séquences (une par ligne : nom ; du AAAA-MM-JJ ; au AAAA-MM-JJ)', type: 'textarea', full: true, rows: 3}],
      onSave: async v => save('tournees', t.id, {nom: v.nom || t.nom, show_ids: v.dates || [], debut: v.debut || null, fin: v.fin || null,
        sequences: String(v.sequences || '').split('\n').map(l => l.split(';').map(x => x.trim())).filter(x => x[0]).map(([nom, du, au]) => ({nom, du: du || null, au: au || null}))})});
  },
  tmEquipeProjet: async (b, {silencieux = false} = {}) => { const t = byId('tournees', b.dataset.t); if (!t) return;
    const deja = new Set(membresDe(t.id).map(m => m.project_member_id).filter(Boolean)), pms = tbl('project_members').filter(p => p.project_id === t.project_id && !deja.has(p.id));
    for (const p of pms){ const e = p.employee_id && byId('employees', p.employee_id);
      await insert('tournee_membres', {tournee_id: t.id, project_member_id: p.id, employee_id: p.employee_id || null, nom: `${p.first_name || e?.first_name || ''} ${p.last_name || e?.last_name || ''}`.trim() || 'Membre',
        mail: p.email || e?.email || null, telephone: p.phone || e?.phone || null, postes: POSTES.some(x => x[0] === String(p.role || '').toLowerCase()) ? [String(p.role).toLowerCase()] : [], periodes: [], absences: [], droits: {}, sort: p.sort ?? 0}); }
    if (!silencieux) toast(pms.length ? `${pms.length} personne(s) reprise(s) de l’équipe du projet` : 'Équipe du projet déjà reprise'); render();
  },
  tmMembre: async b => { const t = byId('tournees', b.dataset.t), m = b.dataset.id ? byId('tournee_membres', b.dataset.id) : null; if (!t) return;
    const emps = tbl('employees').filter(e => e.active !== false);
    await openModal({title: m ? 'Modifier la personne' : 'Ajouter une personne', wide: true,
      values: {source: m?.employee_id ? 'e:' + m.employee_id : '', nom: m?.nom || '', mail: m?.mail || '', telephone: m?.telephone || '', postes: m?.postes || [], periodes: (m?.periodes || []).map(p => `${p.du || ''} ; ${p.au || ''}`).join('\n'),
        absences: (m?.absences || []).join(', '), remplace_id: m?.remplace_id || '', ajouts: m?.droits?.ajouts || [], retraits: m?.droits?.retraits || [], general: m?.droits?.general == null ? '' : String(m.droits.general), loge_ailleurs: !!m?.loge_ailleurs, disponibilites: m?.disponibilites || ''},
      fields: [{k: 'source', label: 'Salarié (reprend nom et coordonnées)', type: 'select', options: emps.map(e => ['e:' + e.id, `${e.first_name || ''} ${e.last_name || ''}`.trim()])},
        {k: 'nom', label: 'Nom et prénom'}, {k: 'mail', label: 'Mail', type: 'email'}, {k: 'telephone', label: 'Téléphone'},
        {k: 'postes', label: 'Fonctions (plusieurs possibles)', type: 'checks', full: true, options: POSTES},
        {k: 'periodes', label: 'Périodes de présence (une par ligne : du AAAA-MM-JJ ; au AAAA-MM-JJ — vide = toute la tournée)', type: 'textarea', full: true, rows: 2},
        {k: 'absences', label: 'Jours d’absence (AAAA-MM-JJ, séparés par des virgules)', full: true}, {k: 'remplace_id', label: 'Remplace', type: 'select', options: optsMembres(t).filter(o => o[0] !== m?.id)},
        {k: 'general', label: 'Vision générale', type: 'select', options: [['', 'selon le poste'], ['true', 'oui'], ['false', 'non']]},
        {k: 'ajouts', label: 'Rubriques ajoutées à ses droits', type: 'checks', full: true, options: RUBRIQUES}, {k: 'retraits', label: 'Rubriques retirées', type: 'checks', full: true, options: RUBRIQUES},
        {k: 'loge_ailleurs', label: 'Logé par ses soins (pas de chambre à prévoir)', type: 'checkbox'}, {k: 'disponibilites', label: 'Disponibilités', type: 'textarea', full: true, rows: 2}],
      onDelete: m ? async () => remove('tournee_membres', m.id) : null, deleteAsk: 'Retirer cette personne de la tournée (ses repas et ses liens sont supprimés) ?',
      onSave: async v => { const e = v.source ? byId('employees', v.source.slice(2)) : null;
        const nom = v.nom || (e ? `${e.first_name || ''} ${e.last_name || ''}`.trim() : ''); if (!nom) return toast('Indique le nom', true), false;
        const dates = String(v.absences || '').split(/[,\s]+/).filter(Boolean); if (dates.some(d => !/^\d{4}-\d\d-\d\d$/.test(d))) return toast('Jours d’absence au format AAAA-MM-JJ', true), false;
        const periodes = String(v.periodes || '').split('\n').map(l => l.split(';').map(x => x.trim())).filter(x => x[0] || x[1]).map(([du, au]) => ({du: du || null, au: au || null}));
        const row = {nom, mail: v.mail || e?.email || null, telephone: v.telephone || e?.phone || null, employee_id: e?.id || m?.employee_id || null, postes: v.postes || [], periodes, absences: dates,
          remplace_id: v.remplace_id || null, droits: {ajouts: v.ajouts || [], retraits: v.retraits || [], ...(v.general ? {general: v.general === 'true'} : {})}, loge_ailleurs: !!v.loge_ailleurs, disponibilites: v.disponibilites || null};
        return m ? save('tournee_membres', m.id, row) : !!(await insert('tournee_membres', {tournee_id: t.id, ...row})); }});
  },
  tmRegime: async b => { if (!estGestionnaire()) return toast('Réservé aux gestionnaires de tournée', true);
    const m = byId('tournee_membres', b.dataset.id); if (!m) return;
    const {data} = await sb.from('tournee_regimes').select('*').eq('membre_id', m.id).maybeSingle();
    await openModal({title: `Régime et allergies · ${m.nom}`, values: {regime: data?.regime || '', allergies: data?.allergies || '', accord_le: data?.accord_le || ''},
      fields: [{k: '_i', type: 'html', full: true, html: '<p class="help m0">Donnée de santé : à saisir seulement si nécessaire et avec l’accord de la personne (date de l’accord obligatoire). Visible des seuls gestionnaires.</p>'},
        {k: 'regime', label: 'Régime alimentaire'}, {k: 'allergies', label: 'Allergies', type: 'textarea', rows: 2, full: true}, {k: 'accord_le', label: 'Accord de la personne le', type: 'date'}],
      onSave: async v => { if (!v.accord_le) return toast('Date de l’accord obligatoire', true), false;
        const {error} = await sb.from('tournee_regimes').upsert({membre_id: m.id, regime: v.regime || null, allergies: v.allergies || null, accord_le: v.accord_le, updated_by: S.user?.email || null});
        if (error) return toast('Non enregistré : ' + error.message, true), false; toast('Enregistré'); return true; }});
  },
  tmEvt: async b => { const t = byId('tournees', b.dataset.t), e = b.dataset.id ? byId('tournee_evenements', b.dataset.id) : null; if (!t) return;
    const autres = de('tournee_evenements', t.id).filter(x => x.id !== e?.id), h = resoudre(de('tournee_evenements', t.id));
    await openModal({title: e ? 'Modifier l’événement' : 'Nouvel événement', wide: true,
      values: {date: e?.date || b.dataset.date || '', type: e?.type || 'autre', nom: e?.nom || '', debut: e?.debut == null ? '' : hm(e.debut).replace(/ \(.*\)/, ''), fin: e?.fin == null ? '' : hm(e.fin).replace(/ \(.*\)/, ''),
        tz: e?.tz || tz(), ref: e?.rel?.ref || '', bord: e?.rel?.bord || 'debut', ecart: e?.rel?.ecart ?? '', lieu: e?.lieu || '', participants: e?.participants || [], responsable: e?.responsable || '',
        consignes: e?.consignes || '', vis: e?.visibilite?.mode || 'tous', vis_postes: e?.visibilite?.postes || [], vis_personnes: e?.visibilite?.personnes || [], parallele: !!e?.parallele, contacts: texteContacts(e?.contacts)},
      fields: [{k: 'date', label: 'Jour', type: 'select', blank: false, options: joursOpts(t)}, {k: 'type', label: 'Type', type: 'select', blank: false, options: TYPES_EVT}, {k: 'nom', label: 'Nom (vide = type)'},
        {k: 'debut', label: 'Début (HH:MM ; après minuit : 01:30 se place au lendemain)', placeholder: '21:00'}, {k: 'fin', label: 'Fin', placeholder: '22:30'},
        {k: 'tz', label: 'Fuseau horaire', type: 'select', blank: false, options: ['Europe/Paris', 'Europe/London', 'Europe/Lisbon', 'America/Montreal', 'America/New_York', 'Atlantic/Reunion', 'America/Martinique', 'Pacific/Noumea', 'Asia/Tokyo']},
        {k: 'ref', label: 'Relatif à', type: 'select', options: autres.map(x => [x.id, `${fmtDate(x.date)} · ${x.nom || typeLabel(x.type)} (${hm(h.get(x.id)?.debut)})`])},
        {k: 'bord', label: 'à partir de', type: 'select', blank: false, options: [['debut', 'son début'], ['fin', 'sa fin']]}, {k: 'ecart', label: 'Écart en minutes (−120 = 2 h avant)', type: 'number'},
        {k: 'lieu', label: 'Lieu'}, {k: 'participants', label: 'Participants (aucun coché = toute l’équipe présente)', type: 'checks', full: true, options: optsMembres(t)},
        {k: 'responsable', label: 'Responsable', type: 'select', options: optsMembres(t)}, {k: 'consignes', label: 'Consignes', type: 'textarea', full: true, rows: 2},
        {k: 'vis', label: 'Visible par', type: 'select', blank: false, options: [['tous', 'toute l’équipe'], ['concernes', 'les participants'], ['postes', 'certains postes'], ['personnes', 'certaines personnes']]},
        {k: 'vis_postes', label: 'Postes', type: 'checks', full: true, options: POSTES}, {k: 'vis_personnes', label: 'Personnes', type: 'checks', full: true, options: optsMembres(t)},
        {k: 'parallele', label: 'Compatible avec les événements simultanés (pas d’alerte de conflit)', type: 'checkbox'},
        {k: 'contacts', label: 'Contacts de l’événement (un par ligne : nom ; fonction ; téléphone)', type: 'textarea', rows: 2, full: true}, ...docsChamps(e?.documents)],
      onDelete: e ? async () => { const dep = autres.filter(x => x.rel?.ref === e.id); for (const x of dep) await save('tournee_evenements', x.id, {rel: null, debut: h.get(x.id)?.debut ?? null, fin: h.get(x.id)?.fin ?? null}, {rerender: false}); return remove('tournee_evenements', e.id); } : null,
      deleteAsk: 'Supprimer cet événement ? Les événements relatifs gardent leur horaire actuel.',
      onSave: async v => { const ref = de('tournee_evenements', t.id).find(x => x.id === v.ref), base = ref ? h.get(ref.id)?.debut : null;
        let debut = parseHm(v.debut), fin = parseHm(v.fin, {apres: debut});
        if (v.debut && debut == null || v.fin && fin == null) return toast('Heure au format HH:MM', true), false;
        if (v.debut && debut < 360 && (base ?? 0) >= 720) debut += 1440;   // 01:30 après un concert du soir : nuit suivante
        const row = {date: v.date, type: v.type, nom: v.nom || null, debut, fin, tz: v.tz, rel: v.ref ? {ref: v.ref, bord: v.bord, ecart: num(v.ecart) ?? 0} : null, lieu: v.lieu || null,
          participants: v.participants || [], responsable: v.responsable || null, consignes: v.consignes || null, parallele: !!v.parallele, contacts: lignesContacts(v.contacts),
          visibilite: {mode: v.vis, postes: v.vis === 'postes' ? v.vis_postes || [] : [], personnes: v.vis === 'personnes' ? v.vis_personnes || [] : []}};
        const essai = resoudre([...autres, {...row, id: e?.id || 'nouveau'}]); if (essai.get(e?.id || 'nouveau')?.erreur === 'horaires relatifs en boucle') return toast('Horaires relatifs en boucle', true), false;
        const r = e ? (await save('tournee_evenements', e.id, row, {rerender: false}) && byId('tournee_evenements', e.id)) : await insert('tournee_evenements', {tournee_id: t.id, ...row}); if (!r) return false;
        const docs = await docsApres(r.documents, v, `tournees/${t.id}/evenements/${r.id}`); if (docsChanges(r.documents, docs)) await save('tournee_evenements', r.id, {documents: docs}, {rerender: false});
        render(); return true; }});
  },
  tmDecaler: async b => { const t = byId('tournees', b.dataset.t); if (!t) return; const evts = de('tournee_evenements', t.id).filter(e => e.date === b.dataset.date);
    if (!evts.length) return toast('Aucun événement ce jour-là', true);
    await openModal({title: `Décaler les horaires · ${fmtShort(b.dataset.date)}`, values: {ids: evts.map(e => e.id), minutes: ''},
      fields: [{k: 'ids', label: 'Événements', type: 'checks', full: true, options: evts.map(e => [e.id, e.nom || typeLabel(e.type)])}, {k: 'minutes', label: 'Décalage en minutes (+30, −15…)', type: 'number'}],
      onSave: async v => { const p = decaler(de('tournee_evenements', t.id), v.ids || [], num(v.minutes)); for (const x of p){ const {id, ...patch} = x; await save('tournee_evenements', id, patch, {rerender: false}); }
        toast(`${p.length} événement(s) décalé(s) ; les horaires relatifs suivent`); render(); return true; }});
  },
  tmDupliquer: async b => { const t = byId('tournees', b.dataset.t); if (!t) return;
    await openModal({title: `Dupliquer le planning du ${fmtShort(b.dataset.date)}`, fields: [{k: 'vers', label: 'Vers le jour', type: 'select', blank: false, options: joursOpts(t).filter(o => o[0] !== b.dataset.date)}],
      onSave: async v => { for (const e of dupliquer(de('tournee_evenements', t.id).filter(e => e.date === b.dataset.date), v.vers, nouvelId)){ const {created_at, updated_at, ...row} = e; await insert('tournee_evenements', row); } render(); return true; }});
  },
  tmModele: async b => { const t = byId('tournees', b.dataset.t); if (!t) return;
    const nom = await askText({title: 'Enregistrer comme journée type', label: 'Nom de la journée type', placeholder: 'Concert en salle'}); if (!nom) return;
    for (const e of dupliquer(de('tournee_evenements', t.id).filter(e => e.date === b.dataset.date), null, nouvelId)){ const {created_at, updated_at, ...row} = e; await insert('tournee_evenements', {...row, tournee_id: null, project_id: t.project_id, modele: nom, participants: []}); }
    toast('Journée type enregistrée pour le projet'); render();
  },
  tmAppliquerModele: async b => { const t = byId('tournees', b.dataset.t); if (!t) return;
    await openModal({title: `Appliquer « ${b.dataset.modele} »`, fields: [{k: 'vers', label: 'Jour', type: 'select', blank: false, options: joursOpts(t)}],
      onSave: async v => { for (const e of dupliquer(tbl('tournee_evenements').filter(e => !e.tournee_id && e.project_id === t.project_id && e.modele === b.dataset.modele), v.vers, nouvelId)){ const {created_at, updated_at, ...row} = e; await insert('tournee_evenements', {...row, tournee_id: t.id, project_id: null, modele: null}); } render(); return true; }});
  },
  tmJour: async b => { const t = byId('tournees', b.dataset.t); if (!t) return; const c = (t.jours || {})[b.dataset.date] || {};
    await openModal({title: `Compléments du ${fmtShort(b.dataset.date)}`, wide: true, values: {titre: c.titre || '', lieu: c.lieu || '', acces: c.acces || '', technique: c.technique || '', consignes: c.consignes || '',
        contacts: (c.contacts_locaux || []).map(x => `${x.nom} ; ${x.fonction || ''} ; ${x.telephone || ''}`).join('\n')},
      fields: [{k: '_i', type: 'html', full: true, html: '<p class="help m0">Les informations du concert, du lieu et des contacts de la structure sont reprises automatiquement ; ce qui est saisi ici complète la feuille de route.</p>'},
        {k: 'titre', label: 'Titre du jour (voyage, repos…)'}, {k: 'lieu', label: 'Lieu (jour sans concert)'}, {k: 'acces', label: 'Stationnement et accès livraison', type: 'textarea', rows: 2, full: true},
        {k: 'technique', label: 'Informations techniques', type: 'textarea', rows: 2, full: true}, {k: 'consignes', label: 'Consignes particulières', type: 'textarea', rows: 2, full: true},
        {k: 'contacts', label: 'Autres contacts locaux (un par ligne : nom ; fonction ; téléphone)', type: 'textarea', rows: 2, full: true}, ...docsChamps(c.documents)],
      onSave: async v => majJours(t, b.dataset.date, {titre: v.titre || null, lieu: v.lieu || null, acces: v.acces || null, technique: v.technique || null, consignes: v.consignes || null,
        contacts_locaux: lignesContacts(v.contacts), documents: await docsApres(c.documents, v, `tournees/${t.id}/jours/${b.dataset.date}`)})});
  },
  tmHeb: async b => { const t = byId('tournees', b.dataset.t), h = b.dataset.id ? byIdC('tournee_hebergements', b.dataset.id) : null; if (!t) return; const fin = accesFinancier();
    await openModal({title: h ? 'Modifier l’hébergement' : 'Nouvel hébergement', wide: true, values: {...(h || {}), adresse: h?.adresse || ''},
      fields: [{k: 'nom', label: 'Nom'}, {k: 'adresse', label: 'Adresse', type: 'fulladdr'}, {k: 'telephone', label: 'Téléphone'}, {k: 'contact', label: 'Contact'},
        {k: 'arrivee', label: 'Arrivée le', type: 'date'}, {k: 'depart', label: 'Départ le', type: 'date'}, {k: 'heure_arrivee', label: 'Heure d’arrivée'}, {k: 'heure_depart', label: 'Heure de départ'},
        {k: 'reservation', label: 'Réservation (référence)'}, {k: 'petit_dejeuner', label: 'Petit-déjeuner'}, {k: 'parking', label: 'Parking'}, {k: 'infos', label: 'Informations pratiques', type: 'textarea', rows: 2, full: true},
        ...(fin ? [{k: 'prise_en_charge', label: 'Prise en charge', type: 'select', options: [['organisateur', 'Organisateur'], ['production', 'Production'], ['autre', 'Autre']]},
          {k: 'cout_prevu', label: 'Coût prévu', type: 'number'}, {k: 'cout_reel', label: 'Coût réel', type: 'number'}] : []), ...docsChamps(h?.documents)],
      onDelete: h ? async () => remove('tournee_hebergements', h.id) : null, deleteAsk: 'Supprimer cet hébergement et sa répartition des chambres ?',
      onSave: async v => { if (!v.nom) return toast('Indique le nom', true), false;
        const g = v.adresse && v.adresse !== h?.adresse ? await geocode(v.adresse).catch(() => null) : null;
        const row = {nom: v.nom, adresse: v.adresse || null, lat: g?.lat ?? (v.adresse === h?.adresse ? h?.lat : null) ?? null, lng: g?.lng ?? (v.adresse === h?.adresse ? h?.lng : null) ?? null, telephone: v.telephone || null, contact: v.contact || null,
          arrivee: v.arrivee || null, depart: v.depart || null, heure_arrivee: v.heure_arrivee || null, heure_depart: v.heure_depart || null, reservation: v.reservation || null,
          petit_dejeuner: v.petit_dejeuner || null, parking: v.parking || null, infos: v.infos || null, prise_en_charge: fin ? v.prise_en_charge || null : h?.prise_en_charge ?? null};
        const couts = {cout_prevu: num(v.cout_prevu), cout_reel: num(v.cout_reel)};
        const r = h ? (await save('tournee_hebergements', h.id, row, {rerender: false}) && byId('tournee_hebergements', h.id)) : await insert('tournee_hebergements', {tournee_id: t.id, chambres: [], ...row});
        if (!r) return false;
        await enregistrerCouts('tournee_hebergements', t.id, r.id, couts);
        const docs = await docsApres(r.documents, v, `tournees/${t.id}/hebergements/${r.id}`); if (docsChanges(r.documents, docs)) await save('tournee_hebergements', r.id, {documents: docs}, {rerender: false});
        if (fin && row.prise_en_charge === 'production'){ const s = showDuJour(t, row.arrivee) || showsDe(t).find(x => x.date >= (row.arrivee || '')); const m = montantsHebergement(couts);   // §6 : prévu en prévu, réel en réel
          if (s) await upsertBudget(t, s, 'hebergement:' + r.id, `Hébergement : ${row.nom}`, m, 'Accueil'); else toast('Coût non reporté : aucune date de concert pour cet hébergement', true); }
        render(); return true; }});
  },
  tmChambre: async b => { const h = byId('tournee_hebergements', b.dataset.h); if (!h) return; const t = byId('tournees', h.tournee_id), c = (h.chambres || []).find(x => x.id === b.dataset.id);
    await openModal({title: c ? 'Modifier la chambre' : 'Ajouter une chambre', values: {type: c?.type || 'single', capacite: c?.capacite ?? '', numero: c?.numero || '', occupants: c?.occupants || []},
      fields: [{k: 'type', label: 'Type', type: 'select', blank: false, options: CHAMBRES.map(x => [x[0], x[1]])}, {k: 'capacite', label: 'Capacité (chambre personnalisée)', type: 'number'}, {k: 'numero', label: 'Numéro'},
        {k: 'occupants', label: 'Occupants', type: 'checks', full: true, options: optsMembres(t)}],
      onDelete: c ? async () => save('tournee_hebergements', h.id, {chambres: (h.chambres || []).filter(x => x.id !== c.id)}) : null, deleteAsk: 'Retirer cette chambre ?',
      onSave: async v => { const x = {id: c?.id || uid(), type: v.type, capacite: num(v.capacite), numero: v.numero || null, occupants: v.occupants || []};
        const cap = capaciteChambre(x); if (cap != null && x.occupants.length > cap && !(await confirmAsk('Chambre trop petite', `${x.occupants.length} personnes pour ${cap} place(s). Enregistrer quand même ?`, 'Enregistrer'))) return false;
        return save('tournee_hebergements', h.id, {chambres: c ? h.chambres.map(y => y.id === c.id ? x : y) : [...(h.chambres || []), x]}); }});
  },
  tmRepas: async b => { const t = byId('tournees', b.dataset.t); if (!t) return;
    await openModal({title: 'Saisir des repas', values: {prise: 'production', moment: 'diner', membres: membresDe(t.id).map(m => m.id)},
      fields: [{k: 'date', label: 'Jour', type: 'select', blank: false, options: joursOpts(t)}, {k: 'moment', label: 'Moment', type: 'select', blank: false, options: MOMENTS},
        {k: 'prise', label: 'Prise en charge', type: 'select', blank: false, options: PRISES}, ...(accesFinancier() ? [{k: 'montant', label: 'Montant par personne (production, per diem)', type: 'number'}] : []),
        {k: 'lieu', label: 'Lieu'}, {k: 'membres', label: 'Personnes', type: 'checks', full: true, options: optsMembres(t)}],
      onSave: async v => { if (!(v.membres || []).length) return toast('Coche au moins une personne', true), false;
        const rows = v.membres.map(id => ({tournee_id: t.id, membre_id: id, date: v.date, moment: v.moment, prise: v.prise, lieu: v.lieu || null})), montant = ['production', 'per_diem'].includes(v.prise) ? num(v.montant) : null;
        for (const r of rows){ const ex = de('tournee_repas', t.id).find(x => x.membre_id === r.membre_id && x.date === r.date && x.moment === r.moment); const z = ex ? (await save('tournee_repas', ex.id, r, {rerender: false}) && ex) : await insert('tournee_repas', r); if (z) await enregistrerCouts('tournee_repas', t.id, z.id, {montant}); }
        render(); return true; }});
  },
  tmRepasSuppr: async b => { if (await confirmAsk('Retirer ce repas ?', '', 'Retirer')) await remove('tournee_repas', b.dataset.id); },
  tmRepasBudget: async b => { const t = byId('tournees', b.dataset.t); if (!t) return; const tr = totauxRepas(de('tournee_repas', t.id)); let n = 0;
    for (const s of showsDe(t).filter(s => isProductionShow(s))) for (const l of lignesBudgetRepas(s.date, tr)){ await upsertBudget(t, s, l.cle, l.label, l.montant, 'Accueil'); n++; }
    toast(n ? 'Budgets des dates produites mis à jour (montants recalculés, jamais additionnés)' : 'Aucune date produite dans cette tournée', !n); render();
  },
  tmTransport: async b => { const t = byId('tournees', b.dataset.t), x = b.dataset.id ? byIdC('tournee_transports', b.dataset.id) : null; if (!t) return; const fin = accesFinancier();
    await openModal({title: x ? 'Modifier le déplacement' : 'Nouveau déplacement', wide: true,
      values: {...(x || {}), etapes: (x?.etapes || []).map(e => `${e.lieu} ; ${e.heure || ''}`).join('\n'), depart: x?.depart == null ? '' : hm(x.depart).replace(/ \(.*\)/, ''), arrivee: x?.arrivee == null ? '' : hm(x.arrivee).replace(/ \(.*\)/, ''), passagers: x?.passagers || [], tz: x?.tz || tz(), type: x?.type || 'vehicule', payeur: x?.payeur || 'artbo'},
      fields: [{k: 'type', label: 'Type', type: 'select', blank: false, options: TRANSPORTS}, {k: 'libelle', label: 'Libellé (vol, train, groupe…)'}, {k: 'date', label: 'Jour', type: 'select', blank: false, options: joursOpts(t)},
        {k: 'depart', label: 'Heure de départ', placeholder: '09:00'}, {k: 'date_arrivee', label: 'Arrivée le (si autre jour)', type: 'date'}, {k: 'arrivee', label: 'Heure d’arrivée', placeholder: '13:30'},
        {k: 'tz', label: 'Fuseau du départ', type: 'select', blank: false, options: ['Europe/Paris', 'Europe/London', 'Europe/Lisbon', 'America/Montreal', 'America/New_York', 'Atlantic/Reunion']},
        {k: 'lieu_depart', label: 'Départ de'}, {k: 'lieu_arrivee', label: 'Arrivée à'},
        {k: 'etapes', label: 'Étapes intermédiaires (une par ligne : lieu ; heure)', type: 'textarea', rows: 2, full: true}, {k: 'vehicule', label: 'Véhicule', type: 'select', options: vehicules().map(v => [v.nom, v.nom])},
        {k: 'chauffeur', label: 'Chauffeur', type: 'select', options: optsMembres(t)}, {k: 'passagers', label: 'Passagers', type: 'checks', full: true, options: optsMembres(t)},
        {k: 'reference', label: 'Réservation / n° de vol ou de train'}, ...(fin ? [{k: 'cout', label: 'Coût', type: 'number'}, {k: 'payeur', label: 'Payé par', type: 'select', blank: false, options: PAYEURS_TRANSPORT},
        {k: 'trajet_id', label: 'Trajet estimé (budget)', type: 'select', options: (S.db.trajets || []).filter(y => (y.show_ids || []).some(id => (t.show_ids || []).includes(id))).map(y => [y.id, y.label])}] : []),
        {k: 'billets', label: 'Billets et justificatifs', type: 'files'}],
      onDelete: x ? async () => { if (fin) await transportBudget(t, {...x, cout: null}); return remove('tournee_transports', x.id); } : null, deleteAsk: fin ? 'Supprimer ce déplacement ? Sa ligne de budget est remise à zéro (jamais supprimée).' : 'Supprimer ce déplacement ? Sa ligne de budget (accès financier) n’est pas modifiée : à remettre à zéro par un compte qui a l’accès financier.',
      onSave: async v => { const dep = parseHm(v.depart), arr = parseHm(v.arrivee); if (v.depart && dep == null || v.arrivee && arr == null) return toast('Heure au format HH:MM', true), false;
        const row = {type: v.type, libelle: v.libelle || null, date: v.date, depart: dep, date_arrivee: v.date_arrivee || null, arrivee: arr != null && dep != null && !v.date_arrivee && arr < dep ? arr + 1440 : arr, tz: v.tz,
          lieu_depart: v.lieu_depart || null, lieu_arrivee: v.lieu_arrivee || null, vehicule: v.vehicule || null, chauffeur: v.chauffeur || null, passagers: v.passagers || [], reference: v.reference || null,
          payeur: fin ? v.payeur || null : x?.payeur ?? 'artbo', trajet_id: fin ? v.trajet_id || null : x?.trajet_id ?? null, etapes: lignesEtapes(v.etapes)};
        const r = x ? (await save('tournee_transports', x.id, row, {rerender: false}) && byId('tournee_transports', x.id)) : await insert('tournee_transports', {tournee_id: t.id, ...row}); if (!r) return false;
        await enregistrerCouts('tournee_transports', t.id, r.id, {cout: num(v.cout)});
        const docs = [...(r.billets || [])];
        for (const f of v.billets || []){ const path = `tournees/${t.id}/transports/${r.id}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, '_')}`;
          const {error} = await sb.storage.from('suivi').upload(path, f, {contentType: f.type || 'application/octet-stream'}); if (error) toast('Fichier non enregistré : ' + error.message, true); else docs.push({path, name: f.name}); }
        if (docs.length !== (r.billets || []).length) await save('tournee_transports', r.id, {billets: docs}, {rerender: false});
        if (fin) await transportBudget(t, byIdC('tournee_transports', r.id) || avecCouts('tournee_transports', r));
        render(); return true; }});
  },
  tmMateriel: async b => { const pid = b.dataset.p, m = b.dataset.id ? byId('materiel', b.dataset.id) : null;
    await openModal({title: m ? 'Modifier le matériel' : 'Ajouter du matériel', wide: true, values: {quantite: 1, devise: 'EUR', provenance: 'equipe', ...(m || {})},
      fields: [{k: 'designation', label: 'Désignation'}, {k: 'marque', label: 'Marque'}, {k: 'modele', label: 'Modèle'}, {k: 'categorie', label: 'Catégorie'}, {k: 'quantite', label: 'Quantité', type: 'number'},
        {k: 'identiques', label: 'Articles identiques (regroupables sur une ligne ATA)', type: 'checkbox'}, {k: 'provenance', label: 'Provenance', type: 'select', blank: false, options: PROVENANCES},
        {k: 'proprietaire', label: 'Propriétaire'}, {k: 'reference', label: 'Référence'}, {k: 'numero_serie', label: 'Numéro de série'}, {k: 'valeur', label: 'Valeur (neuf : prix ; usagé : remplacement)', type: 'number'},
        {k: 'devise', label: 'Devise', type: 'select', blank: false, options: ['EUR', 'CHF', 'GBP', 'USD', 'CAD']}, {k: 'poids', label: 'Poids total (kg)', type: 'number'}, {k: 'origine', label: 'Pays d’origine'},
        {k: 'etat', label: 'État', type: 'select', options: ETATS_MATERIEL}, {k: 'cout_location', label: 'Coût de location', type: 'number'}, ...docsChamps(m?.documents)],
      onDelete: m ? async () => save('materiel', m.id, {actif: false}) : null, deleteAsk: 'Retirer ce matériel de l’inventaire (gardé dans les carnets ATA déjà préparés) ?',
      onSave: async v => { if (!v.designation) return toast('Indique la désignation', true), false;
        const row = {designation: v.designation, marque: v.marque || null, modele: v.modele || null, categorie: v.categorie || null, quantite: Math.max(1, num(v.quantite) ?? 1), identiques: !!v.identiques, provenance: v.provenance,
          proprietaire: v.proprietaire || null, reference: v.reference || null, numero_serie: v.numero_serie || null, valeur: num(v.valeur), devise: v.devise, poids: num(v.poids), origine: v.origine || null, etat: v.etat || null, cout_location: num(v.cout_location)};
        const r = m ? (await save('materiel', m.id, row, {rerender: false}) && byId('materiel', m.id)) : await insert('materiel', {project_id: pid, ...row}); if (!r) return false;
        const docs = await docsApres(r.documents, v, `tournees/materiel/${pid}/${r.id}`); if (docsChanges(r.documents, docs)) await save('materiel', r.id, {documents: docs}, {rerender: false});
        render(); return true; }});
  },
  tmInventaireCsv: b => downloadCSV(`Inventaire ${projName(b.dataset.p) || ''}`.trim(), [['Désignation', 'Marque', 'Modèle', 'Catégorie', 'Quantité', 'Provenance', 'Propriétaire', 'Référence', 'N° de série', 'Valeur', 'Devise', 'Poids (kg)', 'Origine', 'État'],
    ...materielDe(b.dataset.p).map(m => [m.designation, m.marque, m.modele, m.categorie, m.quantite, labelDe(PROVENANCES, m.provenance), m.proprietaire, m.reference, m.numero_serie, m.valeur, m.devise, m.poids, m.origine, labelDe(ETATS_MATERIEL, m.etat)])]),
  tmAffecter: async b => { const t = byId('tournees', b.dataset.t); if (!t) return; const ms = materielDe(t.project_id); if (!ms.length) return toast('Inventaire du projet vide', true);
    await openModal({title: 'Affecter du matériel', wide: true, values: {quantite: ''},
      fields: [{k: 'materiel', label: 'Matériel', type: 'checks', full: true, options: ms.map(m => [m.id, `${m.designation} (${m.quantite})`])}, {k: 'quantite', label: 'Quantité (vide = tout)', type: 'number'},
        {k: 'vehicule', label: 'Véhicule', type: 'select', options: vehicules().map(v => [v.nom, v.nom])}, {k: 'dates', label: 'Dates (aucune = toute la tournée)', type: 'checks', full: true, options: joursOpts(t)}],
      onSave: async v => { const aff = (t.materiel || []).filter(a => !(v.materiel || []).includes(a.materiel_id));
        (v.materiel || []).forEach((id, i) => aff.push({materiel_id: id, quantite: num(v.quantite), vehicule: v.vehicule || null, dates: v.dates || [], ordre: aff.length + i + 1}));
        return save('tournees', t.id, {materiel: aff}); }});
  },
  tmDesaffecter: async b => { const t = byId('tournees', b.dataset.t); if (t) await save('tournees', t.id, {materiel: (t.materiel || []).filter(a => a.materiel_id !== b.dataset.m)}); },
  tmChargementCsv: b => { const t = byId('tournees', b.dataset.t); if (!t) return; const c = listeChargement(materielDe(t.project_id), t.materiel || [], {vehicule: b.dataset.v || null, dechargement: !!b.dataset.inverse});
    downloadCSV(`${b.dataset.inverse ? 'Déchargement' : 'Chargement'} ${t.nom} ${b.dataset.v || ''}`.trim(), [['Ordre', 'Désignation', 'Quantité', 'Poids (kg)', 'Coché'], ...c.lignes.map((l, i) => [i + 1, l.designation, l.quantite, l.poids, ''])]); },
  tmAta: async b => { const t = byId('tournees', b.dataset.t), c = b.dataset.id ? byId('ata_carnets', b.dataset.id) : null; if (!t) return; const ms = materielDe(t.project_id);
    await openModal({title: c ? 'Modifier le carnet ATA' : 'Préparer un carnet ATA', wide: true,
      values: {...(c || {}), pays: (c?.pays || []).join(', '), selection: (c?.selection || (t.materiel || []).map(a => ({materiel_id: a.materiel_id}))).map(s => s.materiel_id)},
      fields: [{k: '_i', type: 'html', full: true, html: '<p class="help m0">Liste générale : n° d’ordre, désignation commerciale (marque, modèle, numéro de série ou « NSN »), nombre de pièces, poids, valeur, pays d’origine. Validité : 12 mois au plus, date portée par le carnet délivré.</p>'},
        {k: 'numero', label: 'Numéro du carnet'}, {k: 'organisme', label: 'Organisme émetteur'}, {k: 'titulaire', label: 'Titulaire'}, {k: 'pays', label: 'Pays visités (séparés par des virgules)'},
        {k: 'delivre_le', label: 'Délivré le', type: 'date'}, {k: 'valide_jusqu', label: 'Valable jusqu’au', type: 'date'}, {k: 'retour_prevu', label: 'Retour prévu le', type: 'date'}, {k: 'restitue_le', label: 'Restitué le', type: 'date'},
        {k: 'selection', label: 'Matériel du voyage', type: 'checks', full: true, options: ms.map(m => [m.id, `${m.designation} (${m.quantite})`])}, {k: 'notes', label: 'Notes', type: 'textarea', rows: 2, full: true}, ...docsChamps(c?.documents)],
      onSave: async v => { const row = {numero: v.numero || null, organisme: v.organisme || null, titulaire: v.titulaire || null, pays: String(v.pays || '').split(',').map(x => x.trim()).filter(Boolean),
          delivre_le: v.delivre_le || null, valide_jusqu: v.valide_jusqu || null, retour_prevu: v.retour_prevu || null, restitue_le: v.restitue_le || null, notes: v.notes || null,
          selection: (v.selection || []).map(id => (c?.selection || []).find(s => s.materiel_id === id) || {materiel_id: id})};
        const r = c ? (await save('ata_carnets', c.id, row, {rerender: false}) && byId('ata_carnets', c.id)) : await insert('ata_carnets', {project_id: t.project_id, tournee_id: t.id, passages: [], ...row}); if (!r) return false;
        const docs = await docsApres(r.documents, v, `tournees/${t.id}/ata/${r.id}`); if (docsChanges(r.documents, docs)) await save('ata_carnets', r.id, {documents: docs}, {rerender: false});
        render(); return true; }});
  },
  tmAtaPassage: async b => { const c = byId('ata_carnets', b.dataset.id); if (!c) return;
    await openModal({title: 'Passage en douane', values: {date: today(), type: 'sortie'}, fields: [{k: 'date', label: 'Date', type: 'date'}, {k: 'type', label: 'Opération', type: 'select', blank: false,
      options: [['sortie', 'Sortie (exportation temporaire)'], ['entree', 'Entrée (importation temporaire)'], ['transit', 'Transit'], ['reimportation', 'Réimportation']]}, {k: 'pays', label: 'Pays'}, {k: 'bureau', label: 'Bureau de douane'}, {k: 'visa', label: 'Volet visé (n°)'}],
      onSave: async v => save('ata_carnets', c.id, {passages: [...(c.passages || []), {date: v.date, type: v.type, pays: v.pays || null, bureau: v.bureau || null, visa: v.visa || null}]})});
  },
  tmAtaExport: b => { const c = byId('ata_carnets', b.dataset.id); if (!c) return; const l = ataListe(c.selection, tbl('materiel'));
    downloadCSV(`ATA liste générale ${c.numero || 'préparatoire'}`, [['N° d’ordre', 'Désignation commerciale (marque, modèle)', 'Numéro de série', 'Nombre de pièces', 'Poids (kg)', 'Valeur', 'Devise', 'Pays d’origine', 'Propriétaire'],
      ...l.lignes.map(x => [x.n, x.designation, x.numero_serie, x.quantite, x.poids, x.valeur, x.devise, x.origine, x.proprietaire]), [], ['Total', '', '', l.totaux.pieces, l.totaux.poids, Object.entries(l.totaux.valeurs).map(([d, v]) => `${v} ${d}`).join(' + ')],
      ['Document préparatoire MATRICE — le carnet officiel est délivré par la CCI']]); },
  tmAtaImprimer: b => { const c = byId('ata_carnets', b.dataset.id); if (!c) return; const l = ataListe(c.selection, tbl('materiel'));
    imprimer(`Carnet ATA ${c.numero || ''}`, `<h1>Liste générale — document préparatoire</h1><p>Carnet ${esc(c.numero || '(à délivrer)')} · titulaire ${esc(c.titulaire || '—')} · pays ${esc((c.pays || []).join(', '))}</p>
      <p><b>Ce document n’est pas le carnet ATA : le carnet officiel est délivré par la Chambre de commerce et d’industrie.</b></p>
      <table><thead><tr><th>N°</th><th>Désignation commerciale</th><th>N° de série</th><th>Pièces</th><th>Poids (kg)</th><th>Valeur</th><th>Origine</th></tr></thead><tbody>${l.lignes.map(x => `<tr><td>${x.n}</td><td>${esc(x.designation)}</td><td>${esc(x.numero_serie)}</td><td class="n">${x.quantite}</td><td class="n">${x.poids ?? '—'}</td><td class="n">${x.valeur == null ? '—' : esc(eur2(x.valeur).replace('€', x.devise))}</td><td>${esc(x.origine || '—')}</td></tr>`).join('')}</tbody></table>
      <p>Total : ${l.totaux.pieces} pièce(s) · ${l.totaux.poids ?? '—'} kg · ${Object.entries(l.totaux.valeurs).map(([d, v]) => esc(eur2(v).replace('€', d))).join(' + ')}</p>${l.manques.length ? `<p>Lignes incomplètes : ${l.manques.map(m => `${m.n} (${m.manque.join(', ')})`).map(esc).join(' ; ')}</p>` : ''}`); },
  tmGuestCfg: async b => { const s = byId('shows', b.dataset.s), t = byId('tournees', b.dataset.t); if (!s) return; const cfg = s.guest_list || {};
    await openModal({title: `Invitations · ${showLabel(s)}`, values: {quota: cfg.quota ?? '', date_limite: cfg.date_limite || '', verrouillee: !!cfg.verrouillee, quotas: Object.entries(cfg.quotas || {}).map(([k, v]) => `${byId('tournee_membres', k)?.nom || k} ; ${v}`).join('\n')},
      fields: [{k: 'quota', label: 'Invitations disponibles', type: 'number'}, {k: 'date_limite', label: 'Date limite de dépôt', type: 'date'}, {k: 'verrouillee', label: 'Liste verrouillée', type: 'checkbox'},
        {k: 'quotas', label: 'Quota par personne (une par ligne : nom ; nombre)', type: 'textarea', rows: 3, full: true}],
      onSave: async v => { const quotas = {};
        for (const l of String(v.quotas || '').split('\n').map(x => x.split(';').map(y => y.trim())).filter(x => x[0])){ const m = t && membresDe(t.id).find(x => x.nom.toLowerCase() === l[0].toLowerCase()); if (!m) return toast(`« ${l[0]} » n’est pas dans l’équipe`, true), false; quotas[m.id] = num(l[1]) ?? 0; }
        return save('shows', s.id, {guest_list: {...cfg, quota: num(v.quota), date_limite: v.date_limite || null, verrouillee: !!v.verrouillee, quotas}}); }});
  },
  tmGuestDemande: async b => { const s = byId('shows', b.dataset.s), t = byId('tournees', b.dataset.t); if (!s || !t) return;
    await openModal({title: `Demande d’invitation · ${showLabel(s)}`, values: {nombre: 1},
      fields: [{k: 'demandeur', label: 'Demandée par', type: 'select', blank: false, options: optsMembres(t)}, {k: 'invite_nom', label: 'Nom de l’invité'}, {k: 'invite_prenom', label: 'Prénom'},
        {k: 'nombre', label: 'Nombre de places', type: 'number'}, {k: 'acces', label: 'Type d’accès (invitation, backstage…)'}],
      onSave: async v => { const d = {demandeur: v.demandeur, invite_nom: v.invite_nom, invite_prenom: v.invite_prenom || null, nombre: Math.max(1, num(v.nombre) ?? 1), acces: v.acces || null};
        const ko = guestControle(s.guest_list || {}, tbl('guest_demandes').filter(x => x.show_id === s.id), d, {maintenant: today()}); if (ko) return toast(ko[0].toUpperCase() + ko.slice(1), true), false;
        return !!(await insert('guest_demandes', {show_id: s.id, statut: 'demandee', ...d})); }});
  },
  tmGuestStatut: async b => { const d = byId('guest_demandes', b.dataset.id); if (!d) return; const s = byId('shows', d.show_id);
    if (b.dataset.statut === 'refusee'){ const motif = await askText({title: 'Refuser l’invitation', label: 'Motif'}); if (!motif) return; return save('guest_demandes', d.id, {statut: 'refusee', motif}); }
    const ko = guestControle(s?.guest_list || {}, tbl('guest_demandes').filter(x => x.show_id === d.show_id), d, {action: 'valider', maintenant: today()});
    if (ko && !(ko === 'liste verrouillée')) return toast(ko[0].toUpperCase() + ko.slice(1), true);
    await save('guest_demandes', d.id, {statut: 'validee', motif: null});
  },
  tmGuestExport: b => { const s = byId('shows', b.dataset.s); if (!s) return;
    downloadCSV(`Invitations ${showLabel(s)}`, [['Nom', 'Prénom', 'Places', 'Accès', 'Statut'], ...tbl('guest_demandes').filter(d => d.show_id === s.id && d.statut === 'validee').map(d => [d.invite_nom, d.invite_prenom, d.nombre, d.acces, 'validée'])]); },
  tmGuestTransmettre: async b => { const s = byId('shows', b.dataset.s); if (!s) return; const ds = tbl('guest_demandes').filter(d => d.show_id === s.id && d.statut === 'validee');
    if (!ds.length) return toast('Aucune invitation validée', true);
    await copyText(`Liste des invitations — ${showLabel(s)}\n` + ds.map(d => `${d.invite_nom}${d.invite_prenom ? ' ' + d.invite_prenom : ''} · ${d.nombre} place(s)${d.acces ? ' · ' + d.acces : ''}`).join('\n'), 'Liste copiée : à envoyer à l’organisateur', 'Liste à transmettre à l’organisateur');
    if (await confirmAsk('Liste transmise ?', 'Noter la liste comme transmise à l’organisateur (et la verrouiller) ?', 'Noter transmise')) await save('shows', s.id, {guest_list: {...(s.guest_list || {}), transmise_le: today(), verrouillee: true}});
  },
  tmGuestBilletterie: async b => { const s = byId('shows', b.dataset.s); if (!s || !isProductionShow(s)) return;
    const val = tbl('guest_demandes').filter(d => d.show_id === s.id && d.statut === 'validee').reduce((a, d) => a + (num(d.nombre) ?? 1), 0), p = prodOf(s);
    if (!(await confirmAsk('Reprendre dans Ticketing', `Invitations prévues : ${num(p.invitations) ?? 0} → ${val} (remplacées par le total validé, jamais additionnées).`, 'Reprendre'))) return;
    await save('shows', s.id, {production: {...(s.production || {}), invitations: val}});
  },
  tmImprimer: b => { const t = byId('tournees', b.dataset.t); if (!t) return; const ctx = ctxTournee(t);
    imprimer(`Feuille de route ${t.nom}`, feuilleHTML(feuilleDeRoute(ctx, ctx.membres.find(m => m.id === S.tmApercu) || null, rubriquesChoisies()))); },
  tmPublier: async b => { const t = byId('tournees', b.dataset.id); if (!t) return; const ctx = ctxTournee(t);
    const note = await askText({title: 'Publier les feuilles de route', text: 'La version publiée devient celle des liens privés et de l’espace individuel de chaque personne. Les modifications suivantes resteront en préparation jusqu’à la prochaine publication.', label: 'Note de version (facultatif)', required: false, ok: 'Publier'});
    if (note === null || note === undefined) return;
    const contenus = {general: feuilleDeRoute(ctx, null), membres: Object.fromEntries(ctx.membres.map(m => [m.id, feuilleDeRoute(ctx, m)]))};
    const version = Math.max(0, ...pubsDe(t).map(x => x.version)) + 1;   // numéro définitif posé par le serveur
    if (accesFinancier()){ const p = await insert('tournee_publications', {tournee_id: t.id, version, contenus, note: note || null}); if (!p) return; }
    else {   // §9 : sans accès financier, publication sans relecture du contenu complet (non lisible) ; contenu construit sans montants
      const {error} = await sb.from('tournee_publications').insert({tournee_id: t.id, version, contenus, note: note || null});
      if (error) return toast('Publication impossible : ' + error.message, true);
      delete PUBS_LOG[t.id]; }
    toast(accesFinancier() ? 'Version publiée' : 'Version publiée (sans montants : accès financier non attribué)'); render();
  },
  tmLien: async b => { const t = byId('tournees', b.dataset.t); if (!t) return;
    await openModal({title: 'Lien privé de consultation', values: {rubriques: []}, fields: [{k: 'membre', label: 'Pour', type: 'select', options: [...(estGestionnaire() && accesFinancier() ? [['', 'Vision générale (gestionnaires, accès financier)']] : []), ...optsMembres(t)], blank: false},
      {k: 'rubriques', label: 'Rubriques (aucune cochée = toutes celles autorisées)', type: 'checks', full: true, options: RUBRIQUES}],
      onSave: async v => { const l = await insert('tournee_liens', {tournee_id: t.id, membre_id: v.membre || null, rubriques: (v.rubriques || []).length ? v.rubriques : null}); if (!l) return false;
        await copyText(publicLink('route', l.token), 'Lien copié', 'Lien privé de la feuille de route'); return true; }});
  },
  tmLienCopier: b => { const l = byId('tournee_liens', b.dataset.id); if (l) copyText(publicLink('route', l.token), 'Lien copié', 'Lien privé de la feuille de route'); },
  tmLienEnvoyer: b => { const l = byId('tournee_liens', b.dataset.id); if (!l) return; const m = l.membre_id && byId('tournee_membres', l.membre_id), t = byId('tournees', l.tournee_id);
    const corps = `Bonjour${m ? ' ' + m.nom.split(' ')[0] : ''},\n\nVoici ta feuille de route « ${t?.nom || ''} » (dernière version publiée, consultable hors connexion une fois ouverte) :\n${publicLink('route', l.token)}\n`;
    if (m?.mail) window.open(`mailto:${encodeURIComponent(m.mail)}?subject=${encodeURIComponent('Feuille de route — ' + (t?.nom || ''))}&body=${encodeURIComponent(corps)}`, '_blank'); else copyText(corps, 'Message copié', 'Message à envoyer'); },
  tmLienRevoquer: async b => { if (await confirmAsk('Révoquer ce lien ?', 'La personne ne pourra plus consulter la feuille de route ; la copie gardée sur son téléphone est effacée à la prochaine connexion.', 'Révoquer', {danger: true})) await save('tournee_liens', b.dataset.id, {revoque_le: new Date().toISOString()}); },
  tmAnnonce: async b => { const t = byId('tournees', b.dataset.t); if (!t) return; const ctx = ctxTournee(t);
    await openModal({title: 'Nouvelle annonce', wide: true, values: {cible: 'tournee', importante: false},
      fields: [{k: 'cible', label: 'Destinataires', type: 'select', blank: false, options: [['tournee', 'Toute la tournée'], ['date', 'Présents sur une date'], ['evenement', 'Participants à un événement'], ['vehicule', 'Passagers d’un déplacement'], ['hebergement', 'Personnes logées dans un hébergement'], ['postes', 'Certains postes'], ['personnes', 'Personnes choisies']]},
        {k: 'date', label: 'Date', type: 'select', options: joursOpts(t)}, {k: 'evenement', label: 'Événement', type: 'select', options: ctx.evts.map(e => [e.id, `${fmtDate(e.date)} · ${e.nom || typeLabel(e.type)}`])},
        {k: 'transport', label: 'Déplacement', type: 'select', options: ctx.transports.map(x => [x.id, `${fmtDate(x.date)} · ${x.libelle || labelDe(TRANSPORTS, x.type)}`])}, {k: 'hebergement', label: 'Hébergement', type: 'select', options: ctx.hebergements.map(h => [h.id, h.nom])},
        {k: 'postes', label: 'Postes', type: 'checks', full: true, options: POSTES}, {k: 'personnes', label: 'Personnes', type: 'checks', full: true, options: optsMembres(t)},
        {k: 'titre', label: 'Titre', placeholder: 'Départ avancé de 30 minutes'}, {k: 'texte', label: 'Message', type: 'textarea', rows: 3, full: true}, {k: 'importante', label: 'Modification importante', type: 'checkbox'},
        {k: 'par_mail', label: 'Préparer aussi un mail aux destinataires (relu et envoyé par toi)', type: 'checkbox'}],
      onSave: async v => { if (!v.titre) return toast('Indique le titre', true), false;
        const cible = {type: v.cible, ref: {date: v.date, evenement: v.evenement, vehicule: v.transport, hebergement: v.hebergement}[v.cible] || null, ids: v.cible === 'postes' ? v.postes || [] : v.personnes || []};
        const ds = destinataires(cible, ctx); if (!ds.length) return toast('Aucun destinataire pour cette cible', true), false;
        const a = await insert('tournee_annonces', {tournee_id: t.id, cible, destinataires: ds, titre: v.titre, texte: v.texte || null, importante: !!v.importante}); if (!a) return false;
        if (v.par_mail) setTimeout(() => mailAnnonce(t, a, ds), 0);
        return true; }});
  },
  tmAnnonceRelancer: b => { const a = byId('tournee_annonces', b.dataset.id), t = a && byId('tournees', a.tournee_id); if (!t) return;
    const nonLus = (a.destinataires || []).filter(id => !a.lectures?.[id]); if (!nonLus.length) return toast('Tous les destinataires ont lu cette annonce');
    mailAnnonce(t, a, nonLus, true); },
  tmReglages: async () => { const cfg = cfgPostes();
    await openModal({title: 'Tour Management : réglages', wide: true, values: {gest: gestionnaires().join(', '), ...Object.fromEntries(POSTES.flatMap(([p]) => [[`g_${p}`, !!(cfg[p] || DROITS_DEFAUT[p]).general], [`r_${p}`, (cfg[p] || DROITS_DEFAUT[p]).rubriques]]))},
      fields: [{k: 'gest', label: 'Gestionnaires de tournée (adresses, séparées par des virgules)', full: true},
        ...POSTES.flatMap(([p, l]) => [{k: `g_${p}`, label: `${l} : vision générale`, type: 'checkbox'}, {k: `r_${p}`, label: `${l} : rubriques visibles`, type: 'checks', full: true, options: RUBRIQUES}])],
      onSave: async v => { const gest = String(v.gest || '').split(/[,\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
        const postes = Object.fromEntries(POSTES.map(([p]) => [p, {general: !!v[`g_${p}`], rubriques: v[`r_${p}`] || []}]));
        for (const [key, value] of [['tm_gestionnaires', gest], ['tm_postes', postes]]){ const {error} = await sb.from('settings').upsert({key, value}); if (error) return toast('Non enregistré : ' + error.message, true), false;
          const r = S.db.settings.find(x => x.key === key); if (r) r.value = value; else S.db.settings.push({key, value}); }
        touch('settings'); render(); return true; }});
  },
};

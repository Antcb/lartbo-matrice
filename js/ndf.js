/**
 * 🧾 Notes de frais — chantier v2, §69 à §75 (règles : js/ndf-regles.js ; tables ndf_* : migration v2_07).
 * Onglet « Frais » : dépenses saisies au fil de l'eau (téléphone compris), regroupées en notes ; soumission ; validation ou refus
 * motivés par les valideurs (Réglages › Notes de frais) ; avances ; remboursements ; document de la note (justificatifs dans l'ordre
 * des lignes) ; export Excel ; dépenses validées reportées dans le budget des dates (une seule fois).
 */
import { S } from './state.js';
import { CFG } from './config.js';
import { TEAM_NAMES } from './constants.js';
import { insert, save, sb } from './data.js';
import { byId, setting, showLabel } from './selectors.js';
import { isBookingShow } from './calc.js';
import { BUDGET_CAT, CATEGORIES, STATUTS, categorieLabel, doublons, indemnite, num, reelNdfLie, statutApresRemboursement, statutLabel, totauxDepense, totauxNote, transitionPermise } from './ndf-regles.js';
import { transportBudgetDe } from './tournees.js';
import { repartir } from './trajets-regles.js';
import { openModal } from './ui/modal.js';
import { askText, confirmAsk } from './ui/dialog.js';
import { viewHead } from './ui/bits.js';
import { esc, eur2, fmtDate, today, toast } from './utils.js';
import { render } from './app.js';

const VALIDEURS_DEFAUT = ['anthony@lartboristerie.com', 'production@lartboristerie.com'];
export const valideurs = () => { const v = setting('ndf_valideurs'); return Array.isArray(v) && v.length ? v.map(x => String(x).toLowerCase()) : VALIDEURS_DEFAUT; };
export const estValideur = () => valideurs().includes(String(S.user?.email || '').toLowerCase());
export const baremes = () => { const v = setting('ndf_baremes'); return Array.isArray(v) ? v : []; };
const cle = x => x.employee_id ? 'e:' + x.employee_id : 'u:' + String(x.personne_email || '').toLowerCase();
const personnes = () => [...new Set([...(CFG.TEAM || []), ...(S.user?.email ? [S.user.email] : [])].map(e => String(e).toLowerCase()))].map(e => ['u:' + e, TEAM_NAMES[e] || e]).concat(   // comptes configurés de l'équipe (et le compte connecté)
  (S.db.employees || []).filter(e => e.active !== false).map(e => ['e:' + e.id, `${e.first_name || ''} ${e.last_name || ''}`.trim() || 'Salarié']));
export const nomPersonne = k => (personnes().find(p => p[0] === k) || [null, k.replace(/^[ue]:/, '')])[1];
const versPersonne = k => k.startsWith('e:') ? {employee_id: k.slice(2), personne_email: null} : {employee_id: null, personne_email: k.slice(2)};
const depensesDe = noteId => (S.db.ndf_depenses || []).filter(d => d.note_id === noteId).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
const avancesDe = n => (S.db.ndf_avances || []).filter(a => a.note_id === n.id);

export function viewFrais(){
  const moi = 'u:' + String(S.user?.email || '').toLowerCase(), val = estValideur();
  const libres = (S.db.ndf_depenses || []).filter(d => !d.note_id && (val || cle(d) === moi));
  const notes = (S.db.ndf_notes || []).filter(n => val || cle(n) === moi).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  const ligne = d => { const t = totauxDepense(d);
    return `<tr data-depense="${d.id}"><td>${fmtDate(d.date)}</td><td>${esc(nomPersonne(cle(d)))}</td><td>${esc(categorieLabel(d.categorie))}${d.fournisseur ? ' · ' + esc(d.fournisseur) : ''}</td>
      <td class="num">${t.ht == null ? '<span class="muted">—</span>' : eur2(t.htEur ?? t.ht)}</td><td class="num">${t.tvaDeterminee ? eur2(t.tva) : '<span class="muted small">non déterminée</span>'}</td>
      <td class="num">${eur2(t.eur ?? t.ttc)}${t.devise !== 'EUR' ? ` <span class="small muted">(${eur2(t.ttc).replace('€', esc(t.devise))})</span>` : ''}</td><td class="num"><b>${eur2(t.remboursable)}</b></td>
      <td>${d.justificatif_path ? `<button class="btn sm ghost" data-act="ndfJustif" data-id="${d.id}">Justificatif</button>` : '<span class="warn-txt small">sans justificatif</span>'}</td>
      <td class="nowrap">${d.statut_ligne === 'refusee' ? `<span class="warn-badge" title="${esc(d.motif_ligne || '')}">refusée</span>` : d.statut_ligne === 'acceptee' ? '<span class="badge">acceptée</span>' : ''}
        <button class="btn sm" data-act="ndfDepense" data-id="${d.id}">Modifier</button></td></tr>`; };
  const table = ds => ds.length ? `<div class="tbl-wrap"><table data-ndf-depenses><thead><tr><th>Date</th><th>Personne</th><th>Nature</th><th class="num">HT</th><th class="num">TVA</th><th class="num">TTC (€)</th><th class="num">Remboursable</th><th>Pièce</th><th></th></tr></thead><tbody>${ds.map(ligne).join('')}</tbody></table></div>` : '<p class="muted">Aucune dépense.</p>';
  const carte = n => { const ds = depensesDe(n.id), tot = totauxNote(ds, avancesDe(n), n.remboursements);
    const btn = (st, lab, cls = '') => transitionPermise(n.statut, st, {valideur: val}) ? `<button class="btn sm ${cls}" data-act="ndfStatut" data-id="${n.id}" data-statut="${st}">${lab}</button>` : '';
    return `<section class="panel pad mb-sm" data-note="${n.id}"><p class="m0"><b>${esc(n.libelle || 'Note de frais')}</b> · ${esc(nomPersonne(cle(n)))} · <span class="badge">${esc(statutLabel(n.statut))}</span>
        ${n.periode_debut ? ` · du ${fmtDate(n.periode_debut)} au ${fmtDate(n.periode_fin)}` : ''}${n.motif ? ` <span class="small warn-txt">« ${esc(n.motif)} »</span>` : ''}</p>
      ${table(ds)}
      <p class="m0">Retenu <b>${eur2(tot.retenu)}</b> · avances ${eur2(tot.avances)} · remboursé ${eur2(tot.rembourse)} · ${tot.aRestituer ? `<b class="warn-txt">à restituer ${eur2(tot.aRestituer)}</b>` : `reste à rembourser <b>${eur2(tot.aRembourser)}</b>`}</p>
      <div class="vh-actions mt-sm">${n.statut === 'brouillon' || n.statut === 'a_corriger' ? `<button class="btn sm" data-act="ndfAjouter" data-id="${n.id}">Ajouter des dépenses</button>` : ''}
        ${btn('soumise', 'Soumettre', 'primary')}${btn('a_corriger', 'À corriger')}${btn('validee', 'Valider', 'primary')}${btn('refusee', 'Refuser', 'ghost danger')}
        ${val && ['soumise'].includes(n.statut) && ds.length ? `<button class="btn sm" data-act="ndfLignes" data-id="${n.id}">Accepter / refuser des lignes</button>` : ''}
        ${val && ['validee', 'partiellement_remboursee'].includes(n.statut) ? `<button class="btn sm" data-act="ndfRembourser" data-id="${n.id}">Noter un remboursement</button>` : ''}
        ${val ? `<button class="btn sm ghost" data-act="ndfAvance" data-note="${n.id}">Avance</button>` : ''}
        <button class="btn sm ghost" data-act="ndfPdf" data-id="${n.id}" title="Note et justificatifs (PDF et photos) dans l’ordre des lignes, en un seul fichier">PDF complet</button><button class="btn sm ghost" data-act="ndfDocument" data-id="${n.id}">Document de la note</button><button class="btn sm ghost" data-act="ndfExcel" data-id="${n.id}">Export Excel</button></div></section>`; };
  return viewHead('Notes de frais', {sub: val ? 'Toutes les notes (tu valides)' : 'Mes notes de frais', actions: `<button class="btn primary" data-act="ndfDepense">Nouvelle dépense</button> <button class="btn" data-act="ndfNote">Nouvelle note</button>`})
    + `<section class="group"><div class="group-head"><h2>Dépenses à regrouper</h2><span class="count">${libres.length}</span></div>${table(libres)}</section>`
    + `<section class="group"><div class="group-head"><h2>Notes</h2><span class="count">${notes.length}</span></div>${notes.map(carte).join('') || '<p class="muted">Aucune note.</p>'}</section>`
    + '<p class="help">Essence et péages réels d’abord ; indemnités kilométriques au barème des Réglages. Un même trajet ne se rembourse jamais deux fois. Une TVA absente n’est jamais inventée.</p>';
}

/** Dépenses validées → budget des dates (une seule fois) ; liées à un trajet : réel de la ligne du trajet */
export async function reporterBudget(n){
  const statutNote = x => byId('ndf_notes', x.note_id)?.statut || (x.note_id === n.id ? 'validee' : ''), datesOk = id => byId('shows', id) && !isBookingShow(byId('shows', id));
  const transports = new Set();
  for (const d of depensesDe(n.id).filter(x => x.statut_ligne !== 'refusee')){
    // §6 (05/12/2026) : dépense d'un déplacement de tournée « payé par note de frais » → réel de SA ligne de déplacement (recalculé,
    // jamais une ligne de plus : pas de double compte)
    if (d.transport_id){ transports.add(d.transport_id); continue; }
    const t = totauxDepense(d), montant = num(d.montant_accepte) ?? t.coutBudget; if (montant == null) continue;
    const shows = (d.show_ids || []).map(id => byId('shows', id)).filter(s => s && !isBookingShow(s)); if (!shows.length) continue;
    const parts = repartir(montant, shows.map(s => s.id));
    for (const p of parts){
      const s = byId('shows', p.show_id), lt = d.trajet_id && (S.db.budget_lines || []).find(l => l.trajet_id === d.trajet_id && l.show_id === s.id);
      if (lt){   // réel du trajet = somme des dépenses validées qui le concernent (recalculé : jamais additionné deux fois)
        const r = reelNdfLie(S.db.ndf_depenses, statutNote, 'trajet_id', d.trajet_id, s.id, datesOk, repartir);
        if (r.inconnues) toast(`${r.inconnues} dépense${r.inconnues > 1 ? 's' : ''} du trajet sans montant lisible : non comptée${r.inconnues > 1 ? 's' : ''}`, true);
        await save('budget_lines', lt.id, {amount: r.montant}, {rerender: false}); continue;
      }
      if ((S.db.budget_lines || []).some(l => l.ndf_depense_id === d.id && l.show_id === s.id)) continue;
      await insert('budget_lines', {project_id: s.project_id, show_id: s.id, category: BUDGET_CAT(d.categorie), label: `Note de frais : ${categorieLabel(d.categorie)}${d.fournisseur ? ' · ' + d.fournisseur : ''}`,
        supplier: nomPersonne(cle(d)), amount: p.montant, vat_rate: null, payer: 'artbo', doc_date: d.date, ndf_depense_id: d.id});
    }
  }
  for (const id of transports) await transportBudgetDe(id);
}

export const NDF_ACTIONS = {
  ndfDepense: async t => {
    const cur = t.dataset.id ? byId('ndf_depenses', t.dataset.id) : null, moi = 'u:' + String(S.user?.email || '').toLowerCase();
    const l = (cur?.lignes_tva || [])[0] || {}, l2 = (cur?.lignes_tva || [])[1] || {};
    const shows = S.db.shows.filter(s => s.date && /^Confirm/.test(s.status || '') && !s.archived_at && Math.abs(new Date(s.date) - Date.now()) < 400 * 864e5).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    await openModal({title: cur ? 'Modifier la dépense' : 'Nouvelle dépense', saveLabel: 'Enregistrer la dépense', wide: true,
      values: {personne: cur ? cle(cur) : moi, date: cur?.date || today(), categorie: cur?.categorie || 'carburant', fournisseur: cur?.fournisseur || '', description: cur?.description || '',
        ht: l.ht ?? '', taux: l.taux ?? '', tva: l.tva ?? '', ttc: l.ttc ?? '', ht2: l2.ht ?? '', taux2: l2.taux ?? '', tva2: l2.tva ?? '', ttc2: l2.ttc ?? '',
        tva_recuperable: !!cur?.tva_recuperable, montant_remboursable: cur?.montant_remboursable ?? '', devise: cur?.devise || 'EUR', taux_conversion: cur?.taux_conversion ?? '',
        shows: cur?.show_ids || [], trajet_id: cur?.trajet_id || '', transport_id: cur?.transport_id || '', km: cur?.ik?.km ?? '', bareme: cur?.ik?.bareme_id || '', commentaire: cur?.commentaire || ''},
      fields: [{k: 'personne', label: 'Personne qui a avancé les frais', type: 'select', blank: false, options: personnes()}, {k: 'date', label: 'Date', type: 'date'},
        {k: 'categorie', label: 'Nature', type: 'select', blank: false, options: CATEGORIES}, {k: 'fournisseur', label: 'Fournisseur'}, {k: 'description', label: 'Description', full: true},
        {k: '_h1', type: 'html', full: true, html: '<p class="help m0">Montants du justificatif : deux valeurs suffisent (TTC et taux, ou HT et TVA…). Sans TVA lisible, saisis le TTC seul : la TVA reste « non déterminée ».</p>'},
        {k: 'ht', label: 'HT', type: 'number'}, {k: 'taux', label: 'Taux de TVA (%)', type: 'number'}, {k: 'tva', label: 'TVA', type: 'number'}, {k: 'ttc', label: 'TTC', type: 'number'},
        {k: 'ht2', label: '2e taux — HT', type: 'number'}, {k: 'taux2', label: '2e taux — taux (%)', type: 'number'}, {k: 'tva2', label: '2e taux — TVA', type: 'number'}, {k: 'ttc2', label: '2e taux — TTC', type: 'number'},
        {k: 'tva_recuperable', label: 'TVA récupérable', type: 'checkbox'}, {k: 'montant_remboursable', label: 'Montant remboursable (vide = TTC en euros)', type: 'number'},
        {k: 'devise', label: 'Devise', type: 'select', blank: false, options: ['EUR', 'CHF', 'GBP', 'USD', 'CAD', 'Autre']}, {k: 'taux_conversion', label: 'Taux de conversion vers l’euro', type: 'number'},
        {k: 'shows', label: 'Dates concernées', type: 'checks', full: true, options: shows.slice(0, 40).map(s => [s.id, showLabel(s)])},
        {k: 'trajet_id', label: 'Trajet (frais de déplacement)', type: 'select', options: (S.db.trajets || []).map(x => [x.id, `${x.label}${x.date ? ' · ' + fmtDate(x.date) : ''}`])},
        {k: 'transport_id', label: 'Déplacement de tournée payé par note de frais', type: 'select', options: (S.db.tournee_transports || []).filter(x => x.payeur === 'note_de_frais').map(x => [x.id, `${byId('tournees', x.tournee_id)?.nom || 'Tournée'} · ${fmtDate(x.date)} · ${x.lieu_depart || ''} → ${x.lieu_arrivee || ''}`])},
        {k: 'km', label: 'Indemnités kilométriques : kilomètres', type: 'number'}, {k: 'bareme', label: 'Barème', type: 'select', options: baremes().map(b => [b.id, b.label])},
        {k: 'justificatif', label: 'Justificatif (photo ou PDF)', type: 'files'}, {k: 'commentaire', label: 'Commentaire', type: 'textarea', full: true, rows: 2}],
      onSave: async v => {
        const lignes = [{ht: v.ht, taux: v.taux, tva: v.tva, ttc: v.ttc}, {ht: v.ht2, taux: v.taux2, tva: v.tva2, ttc: v.ttc2}].filter(x => Object.values(x).some(y => y != null && y !== ''));
        let ik = null;
        if (v.categorie === 'ik'){ const r = indemnite(v.km, baremes().find(b => b.id === v.bareme)); if (r.montant == null){ toast(r.motif[0].toUpperCase() + r.motif.slice(1), true); return false; }
          ik = {km: num(v.km), bareme_id: v.bareme, montant: r.montant}; lignes.splice(0, lignes.length, {ttc: r.montant}); }
        if (!lignes.length){ toast('Indique au moins le montant TTC du justificatif', true); return false; }
        const row = {...versPersonne(v.personne), date: v.date, categorie: v.categorie, fournisseur: v.fournisseur || null, description: v.description || null, lignes_tva: lignes,
          tva_recuperable: !!v.tva_recuperable, montant_remboursable: num(v.montant_remboursable), devise: v.devise === 'Autre' ? 'XXX' : v.devise, taux_conversion: num(v.taux_conversion),
          show_ids: v.shows || [], trajet_id: v.trajet_id || null, transport_id: v.transport_id || null, ik, commentaire: v.commentaire || null};
        const t2 = totauxDepense(row); if (t2.manque.length){ toast('Indique le ' + t2.manque.join(', '), true); return false; }
        const dbl = doublons({...row, id: cur?.id, personne: cle(row)}, (S.db.ndf_depenses || []).map(x => ({...x, personne: cle(x), refuse: x.statut_ligne === 'refusee'})));
        if (dbl.length && !(await confirmAsk('Dépense en double ?', dbl.join(' ; ') + '. ' + (dbl.some(x => /trajet/.test(x)) ? 'Un même trajet ne se rembourse pas deux fois.' : 'Enregistrer quand même ?'), 'Enregistrer quand même'))) return false;
        if (dbl.some(x => /trajet/.test(x))){ toast('Refusé : ce trajet est déjà remboursé', true); return false; }
        const saved = cur ? (await save('ndf_depenses', cur.id, row, {rerender: false}) && byId('ndf_depenses', cur.id)) : await insert('ndf_depenses', row);
        if (!saved) return false;
        const f = (v.justificatif || [])[0];
        if (f){ const path = `ndf/${saved.id}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, '_')}`;
          const {error} = await sb.storage.from('suivi').upload(path, f, {contentType: f.type || 'application/octet-stream'});
          if (error) toast('Justificatif non enregistré : ' + error.message, true); else await save('ndf_depenses', saved.id, {justificatif_path: path, justificatif_nom: f.name}, {rerender: false}); }
        render(); return true;
      }});
  },
  ndfNote: async () => {
    const moi = 'u:' + String(S.user?.email || '').toLowerCase();
    await openModal({title: 'Nouvelle note de frais', saveLabel: 'Créer la note', values: {personne: moi, periode_debut: '', periode_fin: today()},
      fields: [{k: 'personne', label: 'Personne', type: 'select', blank: false, options: personnes()}, {k: 'libelle', label: 'Libellé (période, projet ou tournée)', full: true},
        {k: 'periode_debut', label: 'Du', type: 'date'}, {k: 'periode_fin', label: 'Au', type: 'date'}, {k: 'project_id', label: 'Projet', type: 'project'}],
      onSave: async v => { const n = await insert('ndf_notes', {...versPersonne(v.personne), statut: 'brouillon', libelle: v.libelle || null, periode_debut: v.periode_debut || null, periode_fin: v.periode_fin || null, project_id: v.project_id || null});
        if (!n) return false;
        const libres = (S.db.ndf_depenses || []).filter(d => !d.note_id && cle(d) === v.personne && (!v.periode_debut || d.date >= v.periode_debut) && (!v.periode_fin || d.date <= v.periode_fin));
        for (const d of libres) await save('ndf_depenses', d.id, {note_id: n.id}, {rerender: false});
        toast(`Note créée avec ${libres.length} dépense(s) de la période`); render(); return true; }});
  },
  ndfAjouter: async t => {
    const n = byId('ndf_notes', t.dataset.id); if (!n) return;
    const libres = (S.db.ndf_depenses || []).filter(d => !d.note_id && cle(d) === cle(n));
    if (!libres.length) return toast('Aucune dépense à regrouper pour cette personne', true);
    for (const d of libres) await save('ndf_depenses', d.id, {note_id: n.id}, {rerender: false});
    render();
  },
  ndfStatut: async t => {
    const n = byId('ndf_notes', t.dataset.id), st = t.dataset.statut; if (!n) return;
    let motif = null;
    if (['a_corriger', 'refusee'].includes(st)){ motif = await askText({title: st === 'refusee' ? 'Refuser la note' : 'Demander une correction', label: 'Motif'}); if (!motif) return; }
    else if (!(await confirmAsk(`${statutLabel(st)} ?`, `Note « ${n.libelle || 'Note de frais'} » de ${nomPersonne(cle(n))}.`, statutLabel(st)))) return;
    if (st === 'soumise' && depensesDe(n.id).some(d => !d.justificatif_path) && !(await confirmAsk('Justificatifs manquants', 'Des dépenses n’ont pas de justificatif. Soumettre quand même ?', 'Soumettre'))) return;
    if (await save('ndf_notes', n.id, {statut: st, motif}, {rerender: false})){ if (st === 'validee') await reporterBudget(byId('ndf_notes', n.id)); render(); }
  },
  ndfLignes: async t => {
    const n = byId('ndf_notes', t.dataset.id); if (!n) return; const ds = depensesDe(n.id);
    const values = {}; ds.forEach((d, i) => { values['acc_' + i] = d.statut_ligne !== 'refusee'; values['mont_' + i] = d.montant_accepte ?? totauxDepense(d).remboursable ?? ''; values['motif_' + i] = d.motif_ligne || ''; });
    await openModal({title: 'Lignes de la note', saveLabel: 'Enregistrer', wide: true, values,
      fields: ds.flatMap((d, i) => [{k: '_h' + i, type: 'html', full: true, html: `<p class="m0"><b>Ligne ${i + 1}</b> · ${fmtDate(d.date)} · ${esc(categorieLabel(d.categorie))} · ${eur2(totauxDepense(d).remboursable)}</p>`},
        {k: 'acc_' + i, label: 'Acceptée', type: 'checkbox'}, {k: 'mont_' + i, label: 'Montant accepté', type: 'number'}, {k: 'motif_' + i, label: 'Motif (refus ou montant réduit)'}]),
      onSave: async v => { for (const [i, d] of ds.entries()){ const acc = !!v['acc_' + i];
          if (!acc && !v['motif_' + i]){ toast(`Ligne ${i + 1} : motif obligatoire pour refuser`, true); return false; }
          await save('ndf_depenses', d.id, {statut_ligne: acc ? 'acceptee' : 'refusee', montant_accepte: acc ? num(v['mont_' + i]) : null, motif_ligne: v['motif_' + i] || null}, {rerender: false}); }
        render(); return true; }});
  },
  ndfRembourser: async t => {
    const n = byId('ndf_notes', t.dataset.id); if (!n) return; const tot = totauxNote(depensesDe(n.id), avancesDe(n), n.remboursements);
    await openModal({title: 'Remboursement', saveLabel: 'Enregistrer', values: {montant: tot.aRembourser, date: today()},
      fields: [{k: 'montant', label: 'Montant remboursé', type: 'number'}, {k: 'date', label: 'Date', type: 'date'}, {k: 'compte', label: 'Compte utilisé'}, {k: 'reference', label: 'Référence du virement'}],
      onSave: async v => { if (!(num(v.montant) > 0)){ toast('Montant à indiquer', true); return false; }
        const rb = [...(n.remboursements || []), {date: v.date, montant: num(v.montant), compte: v.compte || null, reference: v.reference || null}];
        const st = statutApresRemboursement(totauxNote(depensesDe(n.id), avancesDe(n), rb));
        return save('ndf_notes', n.id, {remboursements: rb, statut: st === n.statut ? n.statut : st}); }});
  },
  ndfAvance: async t => {
    const n = t.dataset.note ? byId('ndf_notes', t.dataset.note) : null;
    await openModal({title: 'Avance de frais', saveLabel: 'Enregistrer l’avance', values: {personne: n ? cle(n) : '', date: today()},
      fields: [{k: 'personne', label: 'Personne', type: 'select', blank: false, options: personnes()}, {k: 'date', label: 'Date', type: 'date'}, {k: 'montant', label: 'Montant', type: 'number'},
        {k: 'mode', label: 'Mode (virement, espèces…)'}, {k: 'reference', label: 'Référence'}],
      onSave: async v => { if (!(num(v.montant) > 0)){ toast('Montant à indiquer', true); return false; }
        return !!(await insert('ndf_avances', {...versPersonne(v.personne), note_id: n?.id || null, date: v.date, montant: num(v.montant), mode: v.mode || null, reference: v.reference || null})); }});
  },
  ndfJustif: async t => { const d = byId('ndf_depenses', t.dataset.id); if (!d?.justificatif_path) return; const {openStored} = await import('./data.js'); openStored(d.justificatif_path); },
  ndfDocument: async t => { const n = byId('ndf_notes', t.dataset.id); if (n) await documentNote(n); },
  ndfExcel: async t => { const n = byId('ndf_notes', t.dataset.id); if (n) await excelNote(n); },
  // R74 (05/12/2026) : un seul PDF, justificatifs fusionnés dans l'ordre exact des lignes (pdf-lib, licence MIT, copie locale)
  ndfPdf: async t => { const n = byId('ndf_notes', t.dataset.id); if (!n) return;
    try {
      const {construirePdfNote} = await import('./ndf-pdf.js');
      const lirePiece = async path => { const {data, error} = await sb.storage.from('suivi').download(path); if (error || !data) throw new Error(error?.message || 'introuvable'); return new Uint8Array(await data.arrayBuffer()); };
      const {octets, signalements} = await construirePdfNote({n, depenses: depensesDe(n.id), avances: avancesDe(n), personne: nomPersonne(cle(n)), lirePiece});
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([octets], {type: 'application/pdf'}));
      a.download = `Note de frais ${nomPersonne(cle(n))} ${n.libelle || ''}`.trim().replace(/[\\/:*?"<>|]+/g, '-') + '.pdf'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
      toast(signalements.length ? `PDF créé ; à joindre à part : ${signalements.join(' ; ')}` : 'PDF créé : note et justificatifs dans l’ordre des lignes', !!signalements.length);
    } catch (e) { toast('PDF non créé : ' + e.message, true); } },
};

/** Document de la note (§74) : identification, période, tableau numéroté, HT / TVA / TTC, totaux, avances, validation, puis les
 *  justificatifs DANS L'ORDRE DES LIGNES, chacun titré « Ligne n ». Impression depuis le navigateur ; le PDF complet (justificatifs
 *  PDF fusionnés) : « PDF complet » (ndf-pdf.js, 05/12/2026). */
export async function documentNote(n){
  const ds = depensesDe(n.id), tot = totauxNote(ds, avancesDe(n), n.remboursements), w = window.open('', '_blank'); if (!w) return toast('Fenêtre bloquée par le navigateur', true);
  const urls = await Promise.all(ds.map(async d => d.justificatif_path ? (await sb.storage.from('suivi').createSignedUrl(d.justificatif_path, 3600)).data?.signedUrl || null : null));
  const rows = ds.map((d, i) => { const t = totauxDepense(d); return `<tr><td>${i + 1}</td><td>${fmtDate(d.date)}</td><td>${esc(categorieLabel(d.categorie))}${d.fournisseur ? ' · ' + esc(d.fournisseur) : ''}</td><td class="n">${t.htEur == null ? '—' : eur2(t.htEur)}</td><td class="n">${t.tvaDeterminee ? eur2(t.tva) : 'n.d.'}</td><td class="n">${eur2(t.eur)}</td><td class="n">${d.statut_ligne === 'refusee' ? 'refusée' : eur2(num(d.montant_accepte) ?? t.remboursable)}</td></tr>`; }).join('');
  const pieces = ds.map((d, i) => `<section class="piece"><h2>Ligne ${i + 1} — ${fmtDate(d.date)} · ${esc(categorieLabel(d.categorie))}</h2>${!urls[i] ? '<p>Aucun justificatif.</p>' : /\.(png|jpe?g|gif|webp|heic)$/i.test(d.justificatif_nom || '') ? `<img src="${esc(urls[i])}" alt="Justificatif de la ligne ${i + 1}">` : `<p>Justificatif PDF : <a href="${esc(urls[i])}">${esc(d.justificatif_nom || 'document')}</a> (intégré dans « PDF complet »).</p>`}</section>`).join('');
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Note de frais — ${esc(nomPersonne(cle(n)))}</title><style>
    body{font-family:Helvetica,Arial,sans-serif;color:#16213A;margin:24px} table{border-collapse:collapse;width:100%} td,th{border:1px solid #C9CDD4;padding:4px 6px;font-size:12px} .n{text-align:right}
    .piece{page-break-before:always} .piece img{max-width:100%;max-height:90vh} h1{font-size:20px} h2{font-size:15px}</style></head><body>
    <h1>Note de frais — ${esc(n.libelle || '')}</h1><p>${esc(nomPersonne(cle(n)))} · ${n.periode_debut ? `du ${fmtDate(n.periode_debut)} au ${fmtDate(n.periode_fin)}` : ''} · statut : ${esc(statutLabel(n.statut))}${n.valideur ? ` · validée par ${esc(n.valideur)} le ${fmtDate(n.validee_le)}` : ''}</p>
    <table><thead><tr><th>N°</th><th>Date</th><th>Nature</th><th>HT</th><th>TVA</th><th>TTC</th><th>Retenu</th></tr></thead><tbody>${rows}</tbody></table>
    <p>Total retenu : <b>${eur2(tot.retenu)}</b> · avances : ${eur2(tot.avances)} · déjà remboursé : ${eur2(tot.rembourse)} · ${tot.aRestituer ? `à restituer : <b>${eur2(tot.aRestituer)}</b>` : `à rembourser : <b>${eur2(tot.aRembourser)}</b>`}</p>
    ${pieces}</body></html>`);
  w.document.close();
}
export async function excelNote(n){
  const {loadExcel, downloadXlsx} = await import('./exports.js'); const ExcelJS = await loadExcel(), wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Note de frais');
  ws.addRow(['N°', 'Date', 'Personne', 'Nature', 'Fournisseur', 'HT (€)', 'TVA (€)', 'TTC (€)', 'Devise', 'Retenu (€)', 'Statut de la ligne']);
  depensesDe(n.id).forEach((d, i) => { const t = totauxDepense(d); ws.addRow([i + 1, d.date, nomPersonne(cle(d)), categorieLabel(d.categorie), d.fournisseur || '', t.htEur, t.tvaDeterminee ? t.tva : null, t.eur, t.devise, d.statut_ligne === 'refusee' ? 0 : num(d.montant_accepte) ?? t.remboursable, d.statut_ligne]); });
  await downloadXlsx(wb, `Note de frais ${nomPersonne(cle(n))} ${n.libelle || ''}`.trim());
}
export { STATUTS };

/** Réglages › Notes de frais : personnes qui valident (configurable, §69) et barèmes kilométriques (aucun barème fourni d'office, §71) */
export function ndfReglagesPanel(){
  return `<div class="panel pad" id="ndf-reglages"><h3 class="panel-title">Notes de frais</h3>
    <p class="help mb">Personnes qui valident : ${valideurs().map(esc).join(', ')}${Array.isArray(setting('ndf_valideurs')) ? '' : ' (par défaut)'}.</p>
    <p class="help">Barèmes kilométriques : ${baremes().length ? baremes().map(b => `${esc(b.label)} (${eur2(b.par_km)} / km${num(b.fixe) ? ' + ' + eur2(b.fixe) : ''})`).join(' · ') : 'aucun — les indemnités kilométriques demandent un barème saisi ici (aucun barème n’est inventé)'}.</p>
    <button class="btn sm" data-act="ndfReglages">Modifier</button></div>`;
}
NDF_ACTIONS.ndfReglages = async () => {
  if (!estValideur()) return toast('Réservé aux personnes qui valident les notes de frais', true);
  await openModal({title: 'Réglages des notes de frais', saveLabel: 'Enregistrer',
    values: {valideurs: valideurs().join(', '), baremes: baremes().map(b => `${b.label} ; ${b.par_km} ; ${b.fixe ?? 0}`).join('\n')},
    fields: [{k: 'valideurs', label: 'Adresses des personnes qui valident (séparées par des virgules)', full: true},
      {k: 'baremes', label: 'Barèmes kilométriques : une ligne « Libellé ; € par km ; montant fixe »', type: 'textarea', full: true, rows: 4}],
    onSave: async v => {
      const vs = String(v.valideurs || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
      if (!vs.length || vs.some(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))){ toast('Adresses des valideurs à vérifier', true); return false; }
      const bs = String(v.baremes || '').split('\n').map(x => x.trim()).filter(Boolean).map((x, i) => { const [label, k, f] = x.split(';').map(y => y.trim()); return {id: 'b' + (i + 1), label, par_km: num(k), fixe: num(f) ?? 0}; });
      if (bs.some(b => !b.label || b.par_km == null || b.par_km < 0)){ toast('Barème illisible : « Libellé ; € par km ; montant fixe »', true); return false; }
      for (const [key, value] of [['ndf_valideurs', vs], ['ndf_baremes', bs]]){
        const {error} = await sb.from('settings').upsert({key, value}, {onConflict: 'key'}); if (error){ toast(error.message, true); return false; }
        const r = S.db.settings.find(x => x.key === key); if (r) r.value = value; else S.db.settings.push({key, value});
      }
      const {touch} = await import('./state.js'); touch('settings'); render(); return true;
    }});
};

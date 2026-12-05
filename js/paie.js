/**
 * 💶 Embauches et paie — Salariés › « Embauches et paie » (chantier v2, §76 à §81 ; règles : js/paie-regles.js ; étude : chantier-v2/R77_movinmotion.md).
 * Récapitulatif des embauches à faire par date, informations manquantes, rémunération (type, nombre, montant), suivi du traitement,
 * export pour Movinmotion (référence unique par recrutement), import des coûts employeurs définitifs (budgets actualisés).
 * Movinmotion garde la gestion officielle (contrats, déclarations, bulletins, documents). Aucun paiement automatique.
 */
import { S } from './state.js';
import { save } from './data.js';
import { projName } from './selectors.js';
import { RH_FIELDS } from './rh-fields.js';
import { COLONNES_EXPORT, STATUTS, TYPES, importCouts, lignesExport, recapitulatif } from './paie-regles.js';
import { openModal } from './ui/modal.js';
import { confirmAsk, copyText } from './ui/dialog.js';
import { downloadCSV, esc, eur2, fmtDate, parseCSV, today, toast } from './utils.js';
import { render } from './app.js';

/** R78 (04/12/2026) : sélection depuis une tournée — seules les dates de la tournée choisie (S.paieTournee) ; l'import des coûts
 *  définitifs reste sur toutes les dates (une référence d'une autre date n'est jamais refusée à cause du filtre) */
const tourneeChoisie = () => S.paieTournee ? (S.db.tournees || []).find(t => t.id === S.paieTournee) || null : null;
const recap = (filtre = true) => { const t = filtre ? tourneeChoisie() : null, ids = t ? new Set(t.show_ids || []) : null;
  return recapitulatif({shows: (S.db.shows || []).filter(s => s.date && !s.archived_at && s.prod_mode !== 'booking' && (ids ? ids.has(s.id) : s.date >= String(Number(today().slice(0, 4)) - 1) + '-01-01')),
    lignes: S.db.budget_lines || [], employes: S.db.employees || [], champs: RH_FIELDS}); };
export function paieHTML(){
  const r = recap(), aFaire = r.filter(x => !x.facture && x.statut === 'a_embaucher').length;
  return `<div class="vh-actions mb-sm"><button class="btn sm" data-act="paieExport">Export pour Movinmotion</button><label class="btn sm file-btn">Importer les coûts définitifs<input type="file" class="file-input" accept=".csv,text/csv" data-change="paieImport"></label>
    <button class="btn sm ghost" data-act="paieMessage">Message à Movinmotion (matrice d’import)</button>
    <label class="small">Tournée <select data-change="paieTournee" aria-label="Sélection depuis une tournée"><option value="">Toutes les dates</option>${(S.db.tournees || []).filter(t => !t.archived_at).sort((a, b) => String(b.debut || '').localeCompare(String(a.debut || ''))).map(t => `<option value="${t.id}"${t.id === S.paieTournee ? ' selected' : ''}>${esc(t.nom)} · ${esc(projName(t.project_id))}</option>`).join('')}</select></label></div>
    <p class="m0">${aFaire} embauche(s) à faire · ${r.filter(x => x.manque.length).length} ligne(s) incomplète(s)</p>
    <div class="tbl-wrap"><table data-paie><thead><tr><th>Date</th><th>Salarié</th><th>Poste</th><th>Rémunération</th><th class="num">Brut</th><th class="num">Coût prév.</th><th class="num">Coût définitif</th><th>Suivi</th><th>Manquant</th><th></th></tr></thead><tbody>${r.map(x => `<tr data-paie-ligne="${x.ligne_id}">
      <td class="nowrap">${fmtDate(x.show.date)}<br><span class="small">${esc(projName(x.show.project_id))} · ${esc(x.show.venue || '')}</span></td><td>${x.employe ? esc(`${x.employe.first_name || ''} ${x.employe.last_name || ''}`) : '<span class="warn-txt">—</span>'}</td><td>${esc(x.poste)}</td>
      <td class="small">${x.facture ? 'sur facture (aucun bulletin)' : `${esc((TYPES.find(t => t[0] === x.type) || [, ''])[1])}${x.unites != null ? ' × ' + x.unites : ''}${x.taux != null ? ' à ' + eur2(x.taux) : ''}`}</td>
      <td class="num">${eur2(x.brut)}</td><td class="num">${eur2(x.prev)}</td><td class="num">${eur2(x.def)}</td>
      <td>${x.facture ? '' : `<select data-t="budget_lines" data-id="${x.ligne_id}" data-f="paie_statut" aria-label="Suivi">${STATUTS.map(([k, l]) => `<option value="${k}"${k === x.statut ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`}</td>
      <td class="small warn-txt">${esc(x.manque.join(', '))}</td><td>${x.facture ? '' : `<button class="btn sm ghost" data-act="paieLigne" data-id="${x.ligne_id}">Rémunération</button>`}</td></tr>`).join('') || '<tr><td colspan="10" class="muted">Aucune ligne de salaire dans les budgets des dates produites.</td></tr>'}</tbody></table></div>
    <p class="help">Coût employeur prévisionnel : celui du budget ; définitif : saisi dans le budget ou importé (référence MATRICE-…). Frais d’émission des bulletins : ligne distincte, un par salarié et par date (Réglages). Aucun barème social n’est calculé par MATRICE.</p>`;
}
export const PAIE_ACTIONS = {
  paieLigne: async t => { const l = (S.db.budget_lines || []).find(x => x.id === t.dataset.id); if (!l) return;
    await openModal({title: 'Rémunération', values: {paie_type: l.paie_type || 'cachet', paie_unites: l.paie_unites ?? 1, paie_taux: l.paie_taux ?? '', remuneration_brute: l.remuneration_brute ?? ''},
      fields: [{k: 'paie_type', label: 'Type', type: 'select', blank: false, options: TYPES}, {k: 'paie_unites', label: 'Nombre (cachets, heures, jours…)', type: 'number'},
        {k: 'paie_taux', label: 'Montant brut unitaire', type: 'number'}, {k: 'remuneration_brute', label: 'Ou brut total saisi', type: 'number'}],
      onSave: async v => save('budget_lines', l.id, {paie_type: v.paie_type, paie_unites: v.paie_unites, paie_taux: v.paie_taux, remuneration_brute: v.remuneration_brute})});
  },
  paieTournee: el => { S.paieTournee = el.value || null; render(); },
  paieExport: () => { const r = recap(), inc = r.filter(x => !x.facture && x.manque.length).length, t = tourneeChoisie();
    downloadCSV(`Embauches MATRICE ${t ? t.nom + ' ' : ''}${today()}`, [COLONNES_EXPORT, ...lignesExport(r, projName)]);
    if (inc) toast(`${inc} ligne(s) exportée(s) avec des informations manquantes (colonne « Manquant »)`, true); },
  paieImport: async el => { const f = el.files?.[0]; el.value = ''; if (!f) return;
    const [tete = [], ...rows] = parseCSV(await f.text()), col = k => tete.findIndex(x => new RegExp(k, 'i').test(x));
    const ref = col('r[ée]f'), cout = col('co[uû]t'); if (ref < 0 || cout < 0) return toast('Colonnes « Référence » et « Coût » introuvables dans le fichier', true);
    const {maj, refus} = importCouts(rows.map(x => ({reference: x[ref], cout: x[cout]})), recap(false));
    if (!maj.length) return toast(`Aucun coût à mettre à jour${refus.length ? ` · ${refus.length} ligne(s) refusée(s) : ${refus.slice(0, 3).map(x => `ligne ${x.ligne} ${x.motif}`).join(' ; ')}` : ''}`, !!refus.length);
    if (!(await confirmAsk('Coûts employeurs définitifs', `${maj.length} ligne(s) de budget mises à jour${refus.length ? `, ${refus.length} refusée(s) (${refus.slice(0, 3).map(x => `ligne ${x.ligne} : ${x.motif}`).join(' ; ')})` : ''}.`, 'Mettre à jour'))) return;
    for (const m of maj) await save('budget_lines', m.ligne_id, {amount: m.amount}, {rerender: false}); toast('Budgets actualisés'); render(); },
  paieMessage: () => copyText(`Bonjour,\n\nNous utilisons Movinmotion pour les embauches de L'ArtBoristerie Productions. Pourriez-vous nous indiquer :\n- si une API est disponible pour créer ou mettre à jour les salariés et les recrutements, transmettre les éléments variables, récupérer les contrats et les coûts employeurs, et ses conditions d'accès et tarifaires ;\n- à défaut, nous transmettre la matrice Excel d'import des recrutements (option Premium) et son fichier explicatif, ainsi que le format d'export des coûts employeurs par recrutement.\n\nMerci d'avance,\nAnthony`, 'Message copié (aucun envoi automatique)', 'Message à envoyer à Movinmotion'),
};

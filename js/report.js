/**
 * (v1.74, L7 du point 02) Report d'une date — décision d'Anthony du 28/11/2026, 14 h 31 (règle : doc de projet point-02/
 * L7_report_regle.md). Même fiche ; on renseigne la nouvelle date de représentation et on joint l'avenant de report (lien, ajoutable
 * plus tard). Facture d'acompte : due à son échéance initiale, paiement gardé. Solde : seule sa date prévue de facturation suit la
 * nouvelle date (rappel J-7 calculé sur la date). Montants et conditions identiques ; aucun avoir, aucun remboursement, aucune
 * réémission. Écritures uniquement par les fonctions de la base (show_reporter, show_report_avenant) ; historique : show_reports.
 * Date confirmée ENGAGÉE : son jour ne change que par « Reporter la date » ; date sur plusieurs jours : début et fin décalés du même
 * nombre de jours (décisions d'Anthony du 29/11/2026, 11 h 40 ; garde de la base shows_report_guard).
 */
import { render } from './app.js';
import { refreshFor, sb } from './data.js';
import { calCheckBeforeSave } from './calendars.js';
import { dateEngagee } from './calc.js';
import { CONFIRMED_PROD } from './constants.js';
import { S } from './state.js';
import { byId } from './selectors.js';
import { openModal } from './ui/modal.js';
import { askText } from './ui/dialog.js';
import { esc, fmtDate, toast } from './utils.js';

const lien = j => /^https?:\/\//i.test(String(j || '')) ? `<a href="${esc(j)}" target="_blank" rel="noopener">avenant de report ↗</a>` : esc(j || '');
export const reportsOf = id => (S.db.show_reports || []).filter(r => r.show_id === id).sort((a, b) => String(a.at).localeCompare(String(b.at)));
/** Le jour demandé impose « Reporter la date » : date confirmée engagée dont le jour change (même garde côté base) */
export const reportRequis = (s, date) => !!s && !!s.date && !!date && date !== s.date && CONFIRMED_PROD.includes(s.status) && dateEngagee(s);
export const REPORT_REQUIS = 'Date confirmée engagée : son jour ne change que par « Reporter la date » (nouvelle date, motif, avenant de report).';

/** « Reporter la date » : nouvelle date, motif, avenant de report (lien, facultatif ici), confirmation ; rien d'autre ne change */
export async function reporterDate(id, nouvelle = ''){
  const s = byId('shows', id); if (!s) return;
  if (!CONFIRMED_PROD.includes(s.status)) return toast('Seule une date confirmée se reporte (date annulée : voir sa fiche d’annulation)', true);
  return openModal({title: 'Reporter la date', saveLabel: 'Reporter', cancelLabel: 'Fermer', values: {id: 'reporter:' + s.id, date: nouvelle || ''},
    extraTop: `<p class="help full">Même fiche, mêmes montants et conditions. La <b>facture d’acompte</b> reste due à son échéance initiale (paiement gardé) ; seule la
      <b>date prévue de facturation du solde</b> suit la nouvelle date (rappel J-7), ainsi que les boucles. Aucun avoir, aucun remboursement, aucune réémission.
      Date actuelle : <b>${esc(fmtDate(s.date) || '—')}</b>.${s.date_end ? ` Date sur plusieurs jours (fin le ${esc(fmtDate(s.date_end))}) : la fin est décalée du même nombre de jours, la durée est gardée.` : ''}</p>`,
    fields: [{k: 'date', label: 'Nouvelle date de représentation', type: 'date'}, {k: 'motif', label: 'Motif du report', type: 'textarea', rows: 2, full: true},
      {k: 'avenant', label: 'Lien de l’avenant de report (peut être ajouté plus tard)', placeholder: 'https://…', full: true}],
    onSave: async v => {
      const d = v.date, motif = String(v.motif || '').trim(), av = String(v.avenant || '').trim() || null;
      if (!d){ toast('Indique la nouvelle date de représentation', true); return false; }
      if (d === s.date){ toast('La nouvelle date est la même que la date actuelle', true); return false; }
      if (!motif){ toast('Indique le motif du report', true); return false; }
      // agenda Google de l'artiste : même avertissement qu'à l'enregistrement de la fenêtre de la date (poursuite possible)
      const fin = s.date_end && s.date ? new Date(Date.parse(s.date_end + 'T12:00:00Z') + (Date.parse(d + 'T12:00:00Z') - Date.parse(s.date + 'T12:00:00Z'))).toISOString().slice(0, 10) : s.date_end;
      if (!(await calCheckBeforeSave({...s, date: d, date_end: fin}, s))) return false;
      const {error} = await sb.rpc('show_reporter', {p_show: s.id, p_date: d, p_motif: motif, p_avenant: av});
      if (error){ toast(error.message, true); return false; }
      await refreshFor('shows', 'id', [s.id]); await refreshFor('show_reports', 'show_id', [s.id]);
      toast(`Date reportée au ${fmtDate(d)}${av ? '' : ' — avenant de report à joindre'}`); render(); return true;
    }});
}

/** Avenant de report joint plus tard (une fois ; jamais écrasé) */
export async function avenantReport(reportId){
  const r = (S.db.show_reports || []).find(x => x.id === reportId); if (!r || r.avenant_lien) return;
  const l = await askText({title: 'Avenant de report', text: `Report du ${fmtDate(r.date_avant)} au ${fmtDate(r.date_apres)}. Lien de l’avenant signé (il ne pourra plus être remplacé).`,
    label: 'Lien', ok: 'Joindre', check: v => String(v || '').trim() ? '' : 'Lien obligatoire'});
  if (l == null) return;
  const {error} = await sb.rpc('show_report_avenant', {p_report: r.id, p_lien: l});
  if (error) return toast(error.message, true);
  await refreshFor('show_reports', 'show_id', [r.show_id]); toast('Avenant de report joint'); render();
}

/** Historique des reports (en haut de la date, Production) */
export function reportsHTML(s){
  const rs = reportsOf(s.id); if (!rs.length) return '';
  return `<p class="small" data-reports>${rs.map(r => `<span data-report="${r.id}">Reportée du ${esc(fmtDate(r.date_avant) || '—')} au <b>${esc(fmtDate(r.date_apres))}</b>${r.fin_apres ? ` (fin : ${esc(fmtDate(r.fin_avant))} → ${esc(fmtDate(r.fin_apres))})` : ''}${r.auteur ? ` par ${esc(r.auteur)}` : ''} — ${esc(r.motif)} ·
    ${r.avenant_lien ? lien(r.avenant_lien) : `<span class="warn-txt">avenant de report à joindre</span> <button class="btn sm ghost" data-act="reportAvenant" data-id="${r.id}">Joindre…</button>`}</span>`).join('<br>')}</p>`;
}

export const REPORT_ACTIONS = {
  reporterDate: t => reporterDate(t.dataset.id),
  reportAvenant: t => avenantReport(t.dataset.id),
};

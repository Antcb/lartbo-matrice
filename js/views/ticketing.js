/**
 * Onglet Ticketing : dates confirmées concernées par le ticketing, par artiste et par date.
 * Jauge, break (point d'équilibre en billets), billets vendus → reste pour le break,
 * remplissage pour atteindre le break et pour le complet.
 */
import { lingering } from '../data.js';
import { projName, showsFiltered } from '../selectors.js';
import { S } from '../state.js';
import { filterBar, fold, viewHead } from '../ui/bits.js';
import { cChk, cIn, cUrl } from '../ui/cells.js';
import { esc, fmtDate, fmtWeekday, pct as fmtPct } from '../utils.js';
import { billetterieHTML, indicateursDe } from '../billetterie.js';
import { breakRetenu } from '../break.js';

const pct = (a, b) => b ? Math.round((a||0) / b * 100) : null;
const meter = (p, label) => p==null ? '<span class="muted">—</span>'
  : `<div class="meter" style="--c:${p>=100?'var(--ok)':p>=60?'var(--brand-2)':p>=30?'var(--warn)':'var(--danger)'}"><b>${fmtPct(p)}</b><div class="bar"><i style="width:${Math.min(p,100)}%"></i></div>${label?`<span class="muted small">${label}</span>`:''}</div>`;

/** Dates confirmées groupées par artiste : [[projectId, [dates]]] */
export function byArtist(shows){
  const g = {}; shows.forEach(s => (g[s.project_id||''] ||= []).push(s));
  return Object.entries(g).sort((a,b)=>projName(a[0]).localeCompare(projName(b[0])));
}

export const dateCell = s => `<td class="nowrap"><b>${fmtDate(s.date)}</b><span class="sub">${fmtWeekday(s.date)}</span></td>
  <td style="min-width:170px"><b>${esc(s.venue)}</b><span class="sub">${esc([s.city, s.department && '('+s.department+')'].filter(Boolean).join(' '))}</span></td>`;

export function viewTicketing(){
  const all = showsFiltered().filter(s => s.status && s.status.startsWith('Confirmée'));
  const shows = all.filter(s => s.ticketing_enabled || lingering(s.id));
  const others = all.filter(s => !s.ticketing_enabled && !lingering(s.id));
  const table = list => `<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Lieu</th><th class="num">Jauge</th><th class="num">Break</th><th class="num">Vendus</th><th class="num">Reste pour le break</th><th>Remplissage (break)</th><th>Remplissage (complet)</th><th>Billetterie</th><th>Suivi</th></tr></thead><tbody>
    ${list.map(s => {
      const k = indicateursDe(s), sold = k.dernier ? k.vendus : (s.tickets_sold || 0);   // chantier v2 : le dernier relevé fait référence
      const br = breakRetenu(s), brk = br?.n ?? null, rest = brk!=null ? Math.max(brk - sold, 0) : null;   // R28 : break saisi, sinon calculé
      return `<tr>${dateCell(s)}
        <td class="num">${cIn('shows',s.id,'capacity',s.capacity,'number','class="narrow" aria-label="Jauge"')}</td>
        <td class="num">${cIn('shows',s.id,'break_even',s.break_even,'number','class="narrow" aria-label="Break (billets pour être à l\'équilibre)"')}${br?.calcule ? `<span class="sub" data-break-calcule>calculé : ${brk}</span>` : ''}</td>
        <td class="num">${k.dernier ? `<b>${sold}</b><span class="sub">relevé du ${fmtDate(k.dernier.releve_le)}</span>` : cIn('shows',s.id,'tickets_sold',s.tickets_sold,'number','class="narrow" aria-label="Billets vendus"')}</td>
        <td class="num"><b>${rest==null?'—':rest===0?'<span style="color:var(--ok)">Atteint</span>':rest}</b></td>
        <td>${meter(pct(sold, brk), brk?`${sold} / ${brk}`:'')}</td>
        <td>${meter(pct(sold, s.capacity), s.capacity?`${sold} / ${s.capacity}`:'')}</td>
        <td>${cUrl('shows',s.id,'ticketing_url',s.ticketing_url,'Lien billetterie')}</td>
        <td>${cChk('shows',s.id,'ticketing_enabled',s.ticketing_enabled)}</td></tr>
        <tr class="bil-row"><td colspan="9">${fold('bil-' + s.id, 'Relevés, recettes et indicateurs', billetterieHTML(s), {count: (S.db.ticket_releves || []).filter(r => r.show_id === s.id && !r.annule_at).length})}</td></tr>`; }).join('')}
    </tbody></table></div>`;
  return viewHead('Ticketing', {sub: `${shows.length} date${shows.length>1?'s':''} suivie${shows.length>1?'s':''}`, filters: filterBar(), actions: '<button class="btn" data-act="relevesImport">Importer des relevés (CSV / Excel)</button>'})
    + (shows.length ? byArtist(shows).map(([pid, list]) => `<section class="group"><div class="group-head"><h2>${esc(projName(pid)||'Sans projet')}</h2><span class="count">${list.length}</span></div>${table(list)}</section>`).join('')
       : `<div class="empty panel">Aucune date suivie en ticketing. Ajoute une date depuis la liste ci-dessous.</div>`)
    + notConcerned(others, 'ticketing_enabled', 'ticketing')
    + '<p class="help">Break : nombre de billets à vendre pour être à l’équilibre. Le break du contrat saisi fait référence ; à défaut, pour une date produite, le break « calculé » du budget prévu (répartition prévue entre les tarifs) est utilisé. Décocher « Suivi » retire la date de cette page. Vendus : le dernier relevé fait référence (relevés dans « Relevés, recettes et indicateurs ») ; sans relevé, la case reste modifiable.</p>';
}

export function notConcerned(list, field, label){
  if (!list.length) return '';
  return fold('nc-'+label, `Dates confirmées non concernées par le ${label}`, `<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Lieu</th><th>Artiste</th><th>Contrat</th><th></th></tr></thead><tbody>${list.map(s=>`<tr>${dateCell(s)}<td>${esc(projName(s.project_id))}</td><td class="muted">${esc(s.contract_type||'')}</td>
      <td>${cChk('shows',s.id,field,false,'Ajouter')}</td></tr>`).join('')}</tbody></table></div>`, {count:list.length});
}

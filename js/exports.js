/**
 * 📤 Exports à envoyer aux partenaires : fichier Excel aux couleurs de L'ArtBoristerie (logo, titre, en-têtes),
 * ou CSV brut. Un CSV ne peut pas contenir d'image : le logo n'existe que dans la version Excel (.xlsx),
 * qui s'ouvre aussi dans Numbers et Google Sheets.
 */
import { STATUSES, isOff, lieuConfigLabel } from './constants.js';
import { montantsHT } from './export-dates.js';
import { venueSource } from './fiche-fields.js';
import { commissionAmount, commissionOf, showBudget } from './budget.js';
import { payAmount } from './calc.js';
import { byId, configOfShow, projName, showCommissionPct, structName } from './selectors.js';
import { S } from './state.js';
import { openModal } from './ui/modal.js';
import { downloadCSV, fmtDate, r2, toast, today } from './utils.js';

export const BRAND = 'FF283C63', TINT = 'FFE8ECF3';   // couleurs des fichiers Excel (aussi js/import-xlsx.js)
let EXCEL = null;
export function loadExcel(){   // (aussi lecture des fichiers importés, js/import-xlsx.js)
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return EXCEL ||= new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = 'assets/vendor/exceljs-4.4.0/exceljs.min.js';   // copie locale vérifiée (assets/vendor/README.md)
    s.onload = () => ok(window.ExcelJS); s.onerror = () => { EXCEL = null; ko(new Error('Module Excel indisponible (connexion ?)')); };
    document.head.appendChild(s);
  });
}
async function logoBase64(){
  const blob = await (await fetch('assets/logo.png')).blob();
  return new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
}
// Nom de fichier lisible : « 2026-10-12 Tour The Locos 2026 » (seuls les caractères interdits sont retirés)
export const safe = s => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * columns : [{header, key, width, type: 'text'|'date'|'eur'|'number'}] ; rows : objets {key: valeur}
 * format : 'xlsx' (avec logo) ou 'csv'
 */
export async function exportTable({name, title, subtitle = '', columns, rows, format = 'xlsx'}){
  const file = safe(`${today()} ${name}`);
  if (format === 'csv'){
    const fmt = (c, v) => v == null ? '' : c.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v;
    downloadCSV(file + '.csv', [columns.map(c => c.header), ...rows.map(r => columns.map(c => fmt(c, r[c.key])))]);
    return;
  }
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook(); wb.creator = "L'ArtBoristerie Productions"; wb.created = new Date();
  const ws = wb.addWorksheet(title.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '), {views: [{state: 'frozen', ySplit: 6, showGridLines: false}],
    pageSetup: {orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0}});
  ws.columns = columns.map(c => ({key: c.key, width: c.width || 18}));
  // En-tête : logo, titre, sous-titre, date d'export
  try { const img = wb.addImage({base64: await logoBase64(), extension: 'png'}); ws.addImage(img, {tl: {col: 0, row: 0}, ext: {width: 136, height: 51}}); } catch {}
  const last = String.fromCharCode(64 + columns.length);
  ws.getRow(1).height = 24; ws.getRow(2).height = 18; ws.getRow(3).height = 18;
  // le titre commence à la première colonne libre à droite du logo (≈ 7 px par unité de largeur)
  let px = 0, ci = 0; while (ci < columns.length - 1 && px < 150){ px += (columns[ci].width || 18) * 7; ci++; }
  const tc = String.fromCharCode(65 + Math.max(ci, 1));
  ws.getCell(tc + '1').value = title; ws.getCell(tc + '1').font = {name: 'Geist', size: 16, bold: true, color: {argb: BRAND}};
  ws.getCell(tc + '2').value = subtitle; ws.getCell(tc + '2').font = {name: 'Geist', size: 11, color: {argb: 'FF5B677D'}};
  ws.getCell(tc + '3').value = `Export du ${fmtDate(today())} · L'ArtBoristerie Productions · production@lartboristerie.com`;
  ws.getCell(tc + '3').font = {name: 'Geist', size: 9, color: {argb: 'FF8A94A6'}};
  // Ligne d'en-têtes
  const head = ws.getRow(6);
  columns.forEach((c, i) => { const cell = head.getCell(i + 1); cell.value = c.header;
    cell.font = {name: 'Geist', bold: true, color: {argb: 'FFFFFFFF'}}; cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: BRAND}};
    cell.alignment = {vertical: 'middle', wrapText: true}; cell.border = {bottom: {style: 'thin', color: {argb: BRAND}}}; });
  head.height = 30;
  rows.forEach((r, n) => {
    const row = ws.getRow(7 + n);
    columns.forEach((c, i) => {
      const cell = row.getCell(i + 1); let v = r[c.key];
      if (c.type === 'date' && v && /^\d{4}-\d{2}-\d{2}$/.test(v)){ v = new Date(v + 'T12:00:00'); cell.numFmt = 'dd/mm/yyyy'; }
      if (c.type === 'eur' && v != null && v !== ''){ v = Number(v); cell.numFmt = '#,##0 €;-#,##0 €'; }
      // montants comptables : centimes toujours affichés (§2.2) ; code (code postal) : texte, zéros initiaux gardés (v1.76)
      if (c.type === 'eur2' && v != null && v !== ''){ v = Number(v); cell.numFmt = '#,##0.00 €;-#,##0.00 €'; }
      if (c.type === 'code'){ v = v == null || v === '' ? null : String(v); cell.numFmt = '@'; }
      if (c.type === 'number' && v != null && v !== '') v = Number(v);
      cell.value = v ?? null;
      cell.font = {name: 'Geist', size: 10};
      cell.alignment = {vertical: 'top', wrapText: c.type === 'text' || !c.type};
      if (n % 2) cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: TINT}};
      cell.border = {bottom: {style: 'hair', color: {argb: 'FFDCE1E8'}}};
    });
  });
  ws.autoFilter = {from: {row: 6, column: 1}, to: {row: 6 + rows.length, column: columns.length}};
  ws.headerFooter.oddFooter = `&L&8L'ArtBoristerie Productions&R&8Page &P / &N`;
  if (last > tc){ ws.mergeCells(`${tc}1:${last}1`); ws.mergeCells(`${tc}2:${last}2`); ws.mergeCells(`${tc}3:${last}3`); }
  await downloadXlsx(wb, file);
}
/** Télécharge un classeur ExcelJS sous « nom.xlsx » (aussi js/import-xlsx.js) */
export async function downloadXlsx(wb, file){
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = file + '.xlsx'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}

export const FORMAT_FIELD = {k:'format', label:'Format', type:'select', blank:false, options:[['xlsx','Excel avec logo L’ArtBoristerie (.xlsx)'], ['csv','CSV brut (sans mise en forme)']]};

// ─────────────── Dates (Booking) ───────────────

/** Code postal et ville du lieu de représentation (vides s'ils manquent : jamais ceux d'un organisateur non confirmé comme lieu) */
const lieu = s => { const src = venueSource(s, byId('structures', s.structure_id)); return {cp: src.postal_code || null, ville: src.city || null}; };

/** Commission de la date telle que lue, sans le repli à 0 de commissionAmount (montant ou taux illisible → NaN : net vide) */
const commissionLue = s => { const p = commissionOf(s); return p ? payAmount(p) : Number.isFinite(showCommissionPct(s)) ? commissionAmount(s) : NaN; };

export function exportShows(){
  const y = new Date().getFullYear();
  const years = [...new Set(S.db.shows.map(s => (s.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  if (!years.includes(String(y))) years.unshift(String(y));
  openModal({title: 'Exporter les dates', saveLabel: 'Télécharger',
    values: {project: S.project || '', mode: 'year', year: String(S.year || y), statuses: STATUSES.filter(st => !isOff(st)), price: false, net: false, structure: false, config: false, format: 'xlsx'},
    fields: [
      {k:'project', label:'Artiste', type:'project', full:true},
      {k:'mode', label:'Période', type:'select', blank:false, options:[['year','Une année complète'], ['range','Des dates précises']]},
      {k:'year', label:'Année', type:'select', blank:false, options: years},
      {k:'from', label:'Du', type:'date'}, {k:'to', label:'Au', type:'date'},
      {k:'statuses', label:'Statuts', type:'checks', options: STATUSES.map(x => [x, x]), full:true},
      // v1.76 (point 14) : deux options indépendantes (l'une, les deux en colonnes séparées, ou aucune)
      {k:'price', label:'Cachet HT', type:'checkbox'},
      {k:'net', label:'Montant HT après déduction de la commission', type:'checkbox'},
      {k:'structure', label:'Inclure la structure', type:'checkbox'},
      {k:'config', label:'Inclure la configuration (intérieur, plein air, mixte)', type:'checkbox'},   // chantier v2, §40
      FORMAT_FIELD,
    ],
    onSave: async v => {
      if (!v.project){ toast('Choisis un artiste', true); return false; }
      if (!v.statuses.length){ toast('Coche au moins un statut', true); return false; }
      const from = v.mode === 'year' ? `${v.year}-01-01` : v.from, to = v.mode === 'year' ? `${v.year}-12-31` : v.to;
      if (v.mode === 'range' && (!from || !to)){ toast('Indique le début et la fin de la période', true); return false; }
      const list = S.db.shows.filter(s => !s.archived_at && s.project_id === v.project &&   // export des dates (liste de travail) : sans les archivées (v1.60.3)
         v.statuses.includes(s.status) && s.date && s.date >= from && s.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date));
      const artist = projName(v.project).replace(/\s*•.*$/, '');
      // Jour, date, lieu, code postal et ville du LIEU DE REPRÉSENTATION (venueSource : jamais l'organisateur non confirmé comme lieu ;
      // v1.76, point 14), département / pays, statut ; structure, cachet HT, montant HT après commission si cochés
      const columns = [
        {header:'Jour', key:'day', width:11}, {header:'Date', key:'date', type:'date', width:12},
        {header:'Salle / festival / événement', key:'venue', width:36}, {header:'Code postal', key:'cp', type:'code', width:10},
        {header:'Ville', key:'ville', width:18}, {header:'Dépt / pays', key:'department', width:11},
        {header:'Statut', key:'status', width:20},
        ...(v.structure ? [{header:'Structure', key:'structure', width:28}] : []),
        ...(v.config ? [{header:'Configuration', key:'config', width:14}] : []),
        ...(v.price ? [{header:'Cachet HT', key:'cachet', type:'eur2', width:14}] : []),
        ...(v.net ? [{header:'Montant HT après déduction de la commission', key:'net', type:'eur2', width:18}] : []),
      ];
      const rows = list.map(s => ({...s, venue: String(s.venue || '').replace(/\*\*/g, '').replace(/\s*•\s*[A-Z/]{1,5}(\s*\([^)]*\))?\s*$/, ''),
        config: (c => c.value ? lieuConfigLabel(c.value) : c.source === 'mixte' ? 'Mixte (à préciser)' : '')(configOfShow(s)),
        day: new Date(s.date + 'T12:00:00').toLocaleDateString('fr-FR', {weekday: 'long'}).replace(/^./, c => c.toUpperCase()), structure: structName(s.structure_id),
        ...lieu(s), ...montantsHT(showBudget(s), s.fee_ht, r2, commissionLue(s))}));
      const period = v.mode === 'year' ? `année ${v.year}` : `du ${from.split('-').reverse().join('/')} au ${to.split('-').reverse().join('/')}`;
      try { await exportTable({name: `Tour ${artist} ${v.mode === 'year' ? v.year : `${from} au ${to}`}`, title: `${artist} — Dates`,
        subtitle: `${list.length} date${list.length > 1 ? 's' : ''} · ${period}`, columns, rows, format: v.format}); }
      catch (err){ toast(err.message, true); return false; }
      toast(`${list.length} date(s) exportée(s)`);
    }});
  // Année ou dates précises : n'afficher que les champs utiles
  const dlg = document.querySelector('#modal');
  const sync = () => { const range = dlg.querySelector('[name=mode]').value === 'range';
    dlg.querySelector('[name=year]').closest('.field').hidden = range;
    ['from', 'to'].forEach(k => { const f = dlg.querySelector(`[name=${k}]`)?.closest('.field'); if (f) f.hidden = !range; }); };
  dlg.querySelector('[name=mode]').addEventListener('change', sync); sync();
}

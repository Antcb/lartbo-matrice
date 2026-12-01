/**
 * (v1.80, Partie I priorité 01) Fichiers Excel de l'import : modèle à télécharger (trois onglets, lignes d'exemple, consignes en
 * commentaire des en-têtes, codes postaux et téléphones en texte), lecture d'un classeur, fichier des lignes rejetées (mêmes
 * colonnes + motif : corrigé, il se réimporte tel quel) et récapitulatif daté d'un lot. Module Excel : copie locale d'ExcelJS
 * (js/exports.js loadExcel), aucune dépendance ajoutée. Règles : js/import-regles.js.
 */
import { BRAND, TINT, downloadXlsx, loadExcel, safe } from './exports.js';
import { EXEMPLES, ONGLETS, STATUTS, colonnesDe, estExemple, MODES } from './import-regles.js';
import { dayOf, fmtDate, fmtTime, norm, today } from './utils.js';

const ORDRE = ['structures', 'contacts', 'lieux'];
const TEXTE = new Set(['ref', 'id', 'postal_code', 'generic_phone', 'phone', 'sref', 'scp', 'email', 'generic_email', 'department']);   // écrites comme du texte
const LARGEUR = {name: 34, address: 30, email: 32, generic_email: 30, sref: 30, role: 26, tags: 28, notes: 30, website: 24, id: 24};
const LISTES = {lieux: {kind: ['Festival', 'Salle', 'Événement'], pricing: ['Payant', 'Gratuit', 'Prix libre']}, contacts: {star: ['Oui']}};
const police = (o = {}) => ({name: 'Geist', size: 10, ...o});

/** Onglet au format du modèle : en-têtes de la marque, consignes en commentaire, colonnes texte, listes de choix */
function onglet(wb, cle, lignes, {motif = false} = {}){
  const def = ONGLETS[cle], cols = [...(motif ? [['_statut', 'Statut', ''], ['_motif', 'Motif du rejet', '']] : []), ...def.colonnes];
  const ws = wb.addWorksheet(def.titre, {views: [{state: 'frozen', ySplit: 1}]});
  ws.columns = cols.map(([k]) => ({key: k, width: k === '_motif' ? 48 : LARGEUR[k] || 18, style: TEXTE.has(k) ? {numFmt: '@'} : {}}));
  const tete = ws.getRow(1); tete.height = 32;
  cols.forEach(([k, lib, aide], i) => { const c = tete.getCell(i + 1); c.value = lib;
    c.font = police({bold: true, color: {argb: 'FFFFFFFF'}}); c.alignment = {vertical: 'middle', wrapText: true};
    c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: k.startsWith('_') ? 'FFB42318' : BRAND}};
    if (aide) c.note = aide; });
  lignes.forEach((l, n) => { const row = ws.getRow(2 + n);
    cols.forEach(([k], i) => { const c = row.getCell(i + 1); const v = l[k]; c.value = v == null || v === '' ? null : v instanceof Date ? v : TEXTE.has(k) ? String(v) : v;
      c.font = police(); if (n % 2) c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: TINT}}; }); });
  // listes de choix (sur 1 000 lignes) ; une valeur hors liste reste possible mais est signalée par Excel
  for (const [k, vals] of Object.entries(LISTES[cle] || {})){ const i = cols.findIndex(([x]) => x === k); if (i < 0) continue;
    const L = String.fromCharCode(65 + i);
    for (let r = 2; r <= 1000; r++) ws.getCell(L + r).dataValidation = {type: 'list', allowBlank: true, showErrorMessage: false, formulae: ['"' + vals.join(',') + '"']}; }
  ws.autoFilter = {from: {row: 1, column: 1}, to: {row: 1, column: cols.length}};
  return ws;
}

/** Modèle d'import à télécharger (trois onglets, lignes d'exemple ignorées à l'import si elles sont laissées) */
export async function telechargerModele(){
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook(); wb.creator = "L'ArtBoristerie Productions"; wb.created = new Date();
  for (const k of ORDRE) onglet(wb, k, EXEMPLES[k]);
  await downloadXlsx(wb, 'Modèle import MATRICE (structures, contacts, salles et festivals)');
}

/** Valeur lisible d'une cellule ExcelJS (texte enrichi, lien, formule, date gardée en Date) */
function valeur(v, texte){
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object'){
    if (Array.isArray(v.richText)) return v.richText.map(t => t.text).join('');
    if ('result' in v) return valeur(v.result, texte);
    if ('text' in v) return typeof v.text === 'object' ? valeur(v.text, texte) : v.text || v.hyperlink || null;
    if ('error' in v) return null;
    return null;
  }
  if (typeof v === 'number' && texte) return String(v);
  if (typeof v === 'boolean') return v ? 'Oui' : '';
  return v;
}

/**
 * Lit un classeur .xlsx → {fichier: {structures, contacts, lieux}, notes: [...]} ; onglets reconnus par leur nom (Structures,
 * Contacts, Salles / Festivals), en-têtes sur la 1re ligne ; lignes vides et lignes d'exemple du modèle ignorées.
 */
export async function lireClasseur(file){
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(await file.arrayBuffer()); } catch { throw new Error('Fichier illisible : enregistre-le au format Excel (.xlsx) puis réessaie.'); }
  const fichier = {structures: [], contacts: [], lieux: []}, notes = [];
  const nom = ws => norm(ws.name).replace(/[^a-z]+/g, ' ').trim();
  const trouve = {structures: ws => /^structures?$/.test(nom(ws)), contacts: ws => /^contacts?$/.test(nom(ws)), lieux: ws => /salle|festival|lieu/.test(nom(ws))};
  for (const k of ORDRE){
    const ws = wb.worksheets.find(trouve[k]);
    if (!ws){ continue; }
    const entetes = []; ws.getRow(1).eachCell({includeEmpty: true}, (c, i) => { entetes[i - 1] = valeur(c.value, true); });
    const cles = colonnesDe(entetes, k, norm);
    const inconnues = entetes.filter((h, i) => h && !cles[i] && !/^(statut|motif du rejet)$/i.test(String(h).trim()));
    if (inconnues.length) notes.push(`Onglet « ${ws.name} » : colonne${inconnues.length > 1 ? 's' : ''} ignorée${inconnues.length > 1 ? 's' : ''} (non reconnue${inconnues.length > 1 ? 's' : ''}) : ${inconnues.map(h => `« ${h} »`).join(', ')}`);
    const manque = ONGLETS[k].colonnes.filter(([c, lib]) => /\*$/.test(lib) && !cles.includes(c));
    if (manque.length){ notes.push(`Onglet « ${ws.name} » : colonne obligatoire absente : ${manque.map(([, l]) => `« ${l} »`).join(', ')} — onglet ignoré`); continue; }
    let ex = 0;
    ws.eachRow({includeEmpty: false}, (row, n) => {
      if (n === 1) return;
      const l = {ligne: n};
      cles.forEach((c, i) => { if (c) l[c] = valeur(row.getCell(i + 1).value, TEXTE.has(c)); });
      if (!ONGLETS[k].colonnes.some(([c]) => l[c] != null && String(l[c]).trim() !== '')) return;   // ligne vide
      if (estExemple(k, l)){ ex++; return; }
      fichier[k].push(l);
    });
    if (ex) notes.push(`Onglet « ${ws.name} » : ${ex} ligne${ex > 1 ? 's' : ''} d’exemple du modèle ignorée${ex > 1 ? 's' : ''}`);
  }
  if (!ORDRE.some(k => wb.worksheets.find(trouve[k]))) throw new Error('Aucun onglet « Structures », « Contacts » ou « Salles / Festivals » dans ce fichier : pars du modèle à télécharger.');
  return {fichier, notes};
}

/** Lignes laissées de côté (rejetées ou à vérifier), par onglet, avec le motif : à corriger puis réimporter */
export async function telechargerRejets(lignes, fichierNom = ''){
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook(); wb.creator = "L'ArtBoristerie Productions"; wb.created = new Date();
  const cleDe = {Structures: 'structures', Contacts: 'contacts', 'Salles / Festivals': 'lieux'};
  for (const k of ORDRE){
    const ls = lignes.filter(r => cleDe[r.onglet] === k);
    if (ls.length) onglet(wb, k, ls.map(r => ({...r.brut, _statut: STATUTS[r.statut], _motif: `Ligne ${r.ligne} : ${r.motif}`})), {motif: true});
  }
  if (!wb.worksheets.length) return false;
  await downloadXlsx(wb, safe(`${today()} Lignes non importées ${fichierNom.replace(/\.xlsx$/i, '')}`));
  return true;
}

/** Récapitulatif daté d'un lot (tel qu'enregistré dans import_lots) : bilan, détail ligne par ligne, synchronisation Brevo */
export async function telechargerRecap(lot){
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook(); wb.creator = "L'ArtBoristerie Productions"; wb.created = new Date();
  const tete = (ws, cols) => { ws.columns = cols.map(([k, , w]) => ({key: k, width: w || 18})); const r = ws.getRow(1); r.height = 24;
    cols.forEach(([, lib], i) => { const c = r.getCell(i + 1); c.value = lib; c.font = police({bold: true, color: {argb: 'FFFFFFFF'}});
      c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: BRAND}}; c.alignment = {vertical: 'middle', wrapText: true}; });
    ws.views = [{state: 'frozen', ySplit: 1}]; };
  const ligne = (ws, vals) => { const r = ws.addRow(vals); r.font = police(); r.alignment = {vertical: 'top', wrapText: true}; };
  const r = wb.addWorksheet('Récapitulatif');
  tete(r, [['k', 'Lot', 34], ['v', '', 60]]);
  [['Date', `${fmtDate(lot.created_at)} à ${fmtTime(lot.created_at)}`], ['Par', lot.auteur], ['Fichier', lot.fichier || ''],
    ['Mode', MODES[lot.mode] || lot.mode], ['État', lot.statut],
    ...Object.entries(lot.bilan?.onglets || {}).map(([o, b]) => [o, Object.entries(b).map(([s, n]) => `${STATUTS[s] || s} : ${n}`).join(' · ')]),
    ['Écritures dans MATRICE', `${lot.bilan?.ecritures?.ok ?? 0} réussie(s) · ${lot.bilan?.ecritures?.echecs ?? 0} échec(s)`],
    ['Synchronisation Brevo', Object.entries((lot.brevo || []).reduce((m, x) => (m[x.etat] = (m[x.etat] || 0) + 1, m), {})).map(([e, n]) => `${e} : ${n}`).join(' · ') || '—'],
  ].forEach(v => ligne(r, v));
  const d = wb.addWorksheet('Détail');
  tete(d, [['o', 'Onglet', 18], ['l', 'Ligne', 8], ['n', 'Nom', 30], ['s', 'Statut', 20], ['m', 'Motif', 40], ['c', 'Changements (avant → après)', 60], ['e', 'Écriture dans MATRICE', 30]]);
  for (const x of lot.lignes || []) ligne(d, [x.onglet, x.ligne, x.nom, STATUTS[x.statut] || x.statut, x.motif || '',
    (x.details || []).map(c => `${c.champ} : ${c.avant ? `${c.avant} → ` : ''}${c.apres} (${c.sort})`).join('\n'), x.ecriture || '']);
  d.autoFilter = {from: {row: 1, column: 1}, to: {row: 1, column: 7}};
  if ((lot.brevo || []).length){
    const b = wb.addWorksheet('Brevo');
    tete(b, [['c', 'Contact', 30], ['m', 'E-mail', 32], ['e', 'Synchronisation Brevo', 24], ['d', 'Détail', 60]]);
    for (const x of lot.brevo) ligne(b, [x.nom, x.email || '', x.etat, x.erreur || '']);
  }
  await downloadXlsx(wb, safe(`${dayOf(lot.created_at)} Récapitulatif import ${(lot.fichier || '').replace(/\.xlsx$/i, '')}`));
}

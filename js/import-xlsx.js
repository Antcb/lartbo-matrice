/**
 * (v1.81, Partie I priorité 01 ; format unique du 02/12/2026) Fichiers Excel de l'import : UNE feuille « Structures et contacts »,
 * une ligne par structure avec ses blocs « Contact N » et « Salle ou festival N » (aucun identifiant ni code de rattachement à
 * saisir). Le même format sert au modèle vierge, au transfert d'un espace MATRICE à un autre (export complet, colonnes techniques
 * masquées « Réf. transfert ») et au fichier des lignes laissées de côté (corrigé, il se réimporte tel quel). Module Excel : copie
 * locale d'ExcelJS (js/exports.js loadExcel), aucune dépendance ajoutée. Règles : js/import-regles.js.
 */
import { BRAND, TINT, downloadXlsx, loadExcel, safe } from './exports.js';
import { EXEMPLES_FEUILLE, FEUILLE, STATUTS, VISIBLES, colonnesFeuille, entetesFeuille, estExempleRangee, estTexte, fichierDeFeuille, MODES } from './import-regles.js';
import { ADMIN_FIELDS } from './constants.js';
import { dayOf, fmtDate, fmtTime, norm, today } from './utils.js';

const LARGEUR = {name: 34, address: 30, email: 30, generic_email: 28, role: 24, tags: 28, notes: 28, website: 24, first_name: 16, last_name: 18, tref: 14};
const LISTES = {kind: ['Festival', 'Salle', 'Événement'], pricing: ['Payant', 'Gratuit', 'Prix libre'], star: ['Oui']};
const TEINTE_BLOC = {contact: 'FF3E5A8C', lieu: 'FF5B6B4A'};   // en-têtes des blocs : variantes de la couleur de la marque
const police = (o = {}) => ({name: 'Geist', size: 10, ...o});
const nbBlocs = (rangees, k, min) => Math.max(min, ...rangees.map(r => (r[k] || []).length));

/**
 * Feuille au format unique : en-têtes de la marque (consignes en commentaire), une ligne par rangée {s, c: [], l: [], _statut, _motif},
 * colonnes texte, listes de choix ; technique = colonnes « Réf. transfert » ajoutées et masquées ; motif = colonnes Statut / Motifs
 */
function feuille(wb, rangees, {nC = VISIBLES.contact, nL = VISIBLES.lieu, technique = false, motif = false} = {}){
  nC = nbBlocs(rangees, 'c', nC); nL = nbBlocs(rangees, 'l', nL);
  const cols = [...(motif ? [{cle: '_statut', lib: 'Statut', aide: ''}, {cle: '_motif', lib: 'Motifs (à corriger avant de réimporter)', aide: ''}] : []), ...entetesFeuille(nC, nL, technique, ADMIN_FIELDS)];
  const ws = wb.addWorksheet(FEUILLE, {views: [{state: 'frozen', ySplit: 1, xSplit: (motif ? 2 : 0) + 1}]});
  ws.columns = cols.map(c => ({key: c.bloc ? `${c.bloc}${c.n}_${c.cle}` : c.cle, width: c.cle === '_motif' ? 50 : LARGEUR[c.cle] || 16,
    style: estTexte(c.cle) ? {numFmt: '@'} : {}, hidden: !!c.tech}));
  const tete = ws.getRow(1); tete.height = 44;
  cols.forEach((c, i) => { const x = tete.getCell(i + 1); x.value = c.lib;
    x.font = police({bold: true, color: {argb: 'FFFFFFFF'}}); x.alignment = {vertical: 'middle', wrapText: true};
    x.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: c.cle.startsWith('_') ? 'FFB42318' : c.bloc ? TEINTE_BLOC[c.bloc] : BRAND}};
    if (c.aide) x.note = c.aide; });
  rangees.forEach((r, n) => { const row = ws.getRow(2 + n);
    cols.forEach((c, i) => { const x = row.getCell(i + 1);
      const v = c.cle === '_statut' ? r._statut : c.cle === '_motif' ? r._motif : c.bloc ? r[c.bloc === 'contact' ? 'c' : 'l']?.[c.n - 1]?.[c.cle] : r.s?.[c.cle];
      x.value = v == null || v === '' ? null : v instanceof Date ? v : estTexte(c.cle) ? String(v) : v;
      x.font = police(); if (n % 2) x.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: TINT}};
      if (c.cle === '_motif') x.alignment = {wrapText: true, vertical: 'top'}; }); });
  // listes de choix (1 000 lignes) ; une valeur hors liste reste possible mais est signalée par Excel
  const fin = Math.max(1000, rangees.length + 200);
  cols.forEach((c, i) => { const vals = c.bloc && LISTES[c.cle]; if (!vals) return; const L = ws.getColumn(i + 1).letter;
    for (let r = 2; r <= fin; r++) ws.getCell(L + r).dataValidation = {type: 'list', allowBlank: true, showErrorMessage: false, formulae: ['"' + vals.join(',') + '"']}; });
  ws.autoFilter = {from: {row: 1, column: 1}, to: {row: 1, column: cols.length}};
  return ws;
}

/** Onglet « Mode d'emploi » (ignoré à l'import) */
function modeEmploi(wb){
  const ws = wb.addWorksheet('Mode d’emploi'); ws.getColumn(1).width = 110;
  ['Import MATRICE — mode d’emploi',
    `• Une ligne = une structure (colonnes « Nom de la structure » à « Téléphone générique »), puis ses contacts (blocs « Contact 1 », « Contact 2 »…) et ses salles ou festivals (blocs « Salle ou festival 1 »…). Rien à relier à la main : le rattachement, c’est la ligne.`,
    '• Aucun identifiant MATRICE ni code à saisir. Une structure est retrouvée par son nom et son code postal ; un contact par son e-mail nominatif.',
    '• Plus de contacts que de blocs : ajoute des colonnes « Contact 4 — Prénom »…, ou répète la structure à l’identique sur une autre ligne.',
    '• Une même personne sur plusieurs lignes avec le même e-mail = une seule fiche, rattachée à chaque structure avec sa fonction.',
    '• Structure sans contact : laisse les blocs vides. Contact sans structure : laisse les colonnes de la structure vides (un e-mail est alors nécessaire).',
    '• Les trois lignes d’exemple sont ignorées si tu les laisses. Rien n’est écrit avant la prévisualisation et ta confirmation.',
  ].forEach((t, i) => { const c = ws.getCell(1 + i, 1); c.value = t; c.font = police(i ? {} : {bold: true, size: 12}); c.alignment = {wrapText: true, vertical: 'top'}; });
}

/** Modèle d'import vierge (lignes d'exemple ignorées à l'import si elles sont laissées) */
export async function telechargerModele(){
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook(); wb.creator = "L'ArtBoristerie Productions"; wb.created = new Date();
  feuille(wb, EXEMPLES_FEUILLE); modeEmploi(wb);
  await downloadXlsx(wb, 'Modèle import MATRICE (structures, contacts, salles et festivals)');
}

/** Transfert vers un autre espace MATRICE : même format, tous les contacts et lieux du périmètre, réf. transfert masquées */
export async function telechargerTransfert(rangees, titre){
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook(); wb.creator = "L'ArtBoristerie Productions"; wb.created = new Date();
  feuille(wb, rangees, {technique: true}); modeEmploi(wb);
  await downloadXlsx(wb, safe(`${today()} ${titre}`));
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
 * Lit un classeur .xlsx au format unique → {fichier (pour planImport), rangees (lignes lues, pour les rejets), notes} ; feuille
 * « Structures et contacts » (ou la première feuille dont les en-têtes sont reconnus) ; lignes vides et lignes d'exemple ignorées.
 */
export async function lireClasseur(file){
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(await file.arrayBuffer()); } catch { throw new Error('Fichier illisible : enregistre-le au format Excel (.xlsx) puis réessaie.'); }
  const entetesDe = ws => { const h = []; ws.getRow(1).eachCell({includeEmpty: true}, (c, i) => { h[i - 1] = valeur(c.value, true); }); return h; };
  const reconnues = ws => colonnesFeuille(entetesDe(ws), norm, ADMIN_FIELDS).filter(Boolean).length;
  const ws = wb.worksheets.find(w => norm(w.name) === norm(FEUILLE) && reconnues(w)) || wb.worksheets.slice().sort((a, b) => reconnues(b) - reconnues(a))[0];
  if (!ws || !reconnues(ws)){
    const ancien = wb.worksheets.some(w => /^contacts?$/i.test(w.name.trim()));
    throw new Error(ancien ? 'Ancien modèle à trois onglets : télécharge le nouveau modèle (une ligne par structure, ses contacts sur la même ligne).'
      : 'Aucune colonne reconnue (« Nom de la structure », « Contact 1 — Prénom »…) : pars du modèle à télécharger.');
  }
  const entetes = entetesDe(ws), cols = colonnesFeuille(entetes, norm, ADMIN_FIELDS), notes = [];
  const inconnues = entetes.filter((h, i) => h && !cols[i] && !/^(statut|motifs?\b.*)$/i.test(String(h).trim()));
  if (inconnues.length) notes.push(`Colonne${inconnues.length > 1 ? 's' : ''} ignorée${inconnues.length > 1 ? 's' : ''} (non reconnue${inconnues.length > 1 ? 's' : ''}) : ${inconnues.map(h => `« ${h} »`).join(', ')}`);
  const vues = new Set(); cols.forEach((c, i) => { if (!c) return; const k = c.bloc ? `${c.bloc}${c.n}_${c.cle}` : c.cle; if (vues.has(k)) notes.push(`Colonne « ${entetes[i]} » en double : seule la première est lue`); vues.add(k); });
  if (!cols.some(c => c?.cle === 'name' && !c.bloc)) notes.push('Colonne « Nom de la structure » absente : toutes les lignes sont lues comme des contacts sans structure');
  const rangees = []; let ex = 0;
  ws.eachRow({includeEmpty: false}, (row, n) => {
    if (n === 1) return;
    const r = {ligne: n, s: {}, c: [], l: []}, deja = new Set();
    cols.forEach((c, i) => { if (!c) return; const k = c.bloc ? `${c.bloc}${c.n}_${c.cle}` : c.cle; if (deja.has(k)) return; deja.add(k);
      const v = valeur(row.getCell(i + 1).value, estTexte(c.cle));
      if (!c.bloc){ r.s[c.cle] = v; return; }
      const t = c.bloc === 'contact' ? r.c : r.l; (t[c.n - 1] ||= {})[c.cle] = v; });
    r.c = Array.from(r.c, x => x || {}); r.l = Array.from(r.l, x => x || {});
    const vide = o => !Object.values(o).some(v => v != null && String(v instanceof Date ? 'd' : v).trim() !== '');
    if (vide(r.s) && r.c.every(vide) && r.l.every(vide)) return;   // ligne vide
    if (estExempleRangee(r)){ ex++; return; }
    rangees.push(r);
  });
  if (ex) notes.push(`${ex} ligne${ex > 1 ? 's' : ''} d’exemple du modèle ignorée${ex > 1 ? 's' : ''}`);
  return {fichier: fichierDeFeuille(rangees, norm), rangees, notes};
}

/** Lignes laissées de côté (au moins un élément rejeté ou à vérifier) : la ligne ENTIÈRE du fichier + ses motifs, à corriger puis réimporter */
export async function telechargerRejets(lignes, fichierNom = '', rangees = []){
  const parRangee = new Map();
  for (const r of lignes){ const n = r.brut?.rangee ?? r.rangee ?? parseInt(String(r.ligne), 10); if (!parRangee.has(n)) parRangee.set(n, []); parRangee.get(n).push(r); }
  const sortie = rangees.filter(r => parRangee.has(r.ligne)).map(r => ({...r, _statut: [...new Set(parRangee.get(r.ligne).map(x => STATUTS[x.statut]))].join(' · '),
    _motif: parRangee.get(r.ligne).map(x => `Ligne ${x.ligne}${x.nom && !x.nom.startsWith('(') ? ` (${x.nom})` : ''} : ${x.motif}`).join('\n')}));
  if (!sortie.length) return false;
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook(); wb.creator = "L'ArtBoristerie Productions"; wb.created = new Date();
  feuille(wb, sortie, {motif: true, technique: sortie.some(r => r.s?.stref || (r.c || []).some(c => c?.tref))});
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
  tete(d, [['o', 'Élément', 18], ['l', 'Ligne', 8], ['n', 'Nom', 30], ['s', 'Statut', 20], ['m', 'Motif', 40], ['c', 'Changements (avant → après)', 60], ['e', 'Écriture dans MATRICE', 30]]);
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

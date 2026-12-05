/**
 * 🧾 Note de frais en PDF (R74, §10 des consignes du 05/12/2026) : un seul fichier — page de la note (identification, période, tableau
 * numéroté, HT / TVA / TTC, retenu, totaux, avances, validation), puis les justificatifs DANS L'ORDRE EXACT DES LIGNES DU TABLEAU :
 * chaque page d'un justificatif PDF est reprise telle quelle et titrée « Ligne n » ; une photo (JPG, PNG) occupe une page titrée ;
 * un format non intégrable (HEIC, WEBP…) ou un PDF protégé / illisible est SIGNALÉ sur une page « Ligne n » (jamais omis en silence).
 * Bibliothèque : pdf-lib 1.17.1 (licence MIT, copie locale js/vendor, aucun service extérieur). Partie sans navigateur : ordrePieces.
 */
import { categorieLabel, num, statutLabel, totauxDepense, totauxNote } from './ndf-regles.js';

/** Justificatifs dans l'ordre des lignes : {ligne, path, nom, type: 'pdf' | 'image' | 'autre' | null} (null = aucun justificatif) */
export function ordrePieces(depenses){
  return (depenses || []).map((d, i) => {
    const nom = d.justificatif_nom || '', path = d.justificatif_path || null;
    const type = !path ? null : /\.pdf$/i.test(nom || path) ? 'pdf' : /\.(jpe?g|png)$/i.test(nom || path) ? 'image' : 'autre';
    return {ligne: i + 1, path, nom: nom || (path ? path.split('/').pop() : ''), type};
  });
}
/** Texte affichable avec la police standard du PDF (WinAnsi) : caractères hors de ce jeu remplacés par « ? » (jamais d'échec) */
export const winAnsi = s => String(s ?? '').replace(/[   ]/g, ' ').replace(/[^\x20-\x7e -ÿ€‘’‚“”„†‡•…‰‹›ŒœŠšŸŽžƒˆ˜–—™]/g, '?');
const eur = n => n == null || !Number.isFinite(Number(n)) ? '—' : Number(n).toLocaleString('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' €';
const jour = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '';

/**
 * Construit le PDF : n (note), depenses (lignes du tableau, dans l'ordre affiché), lirePiece(path) → Uint8Array (stockage),
 * personne (nom affiché). Renvoie {octets, signalements[]}.
 */
export async function construirePdfNote({n, depenses, avances = [], personne = '', lirePiece}){
  const {PDFDocument, StandardFonts, rgb} = await import('./vendor/pdf-lib.esm.min.js');
  const doc = await PDFDocument.create(), police = await doc.embedFont(StandardFonts.Helvetica), gras = await doc.embedFont(StandardFonts.HelveticaBold);
  const A4 = [595.28, 841.89], encre = rgb(0.086, 0.129, 0.227), gris = rgb(0.45, 0.47, 0.52), signalements = [];
  const ecrire = (p, t, x, y, {taille = 10, f = police, c = encre} = {}) => p.drawText(winAnsi(t), {x, y, size: taille, font: f, color: c});
  const tot = totauxNote(depenses, avances, n.remboursements);
  // page(s) de la note : tableau numéroté
  let p = doc.addPage(A4), y = 800;
  ecrire(p, `Note de frais — ${n.libelle || ''}`, 40, y, {taille: 16, f: gras}); y -= 20;
  ecrire(p, [personne, n.periode_debut ? `du ${jour(n.periode_debut)} au ${jour(n.periode_fin)}` : '', `statut : ${statutLabel(n.statut)}`, n.valideur ? `validée par ${n.valideur} le ${jour(n.validee_le)}` : ''].filter(Boolean).join(' · '), 40, y, {c: gris}); y -= 26;
  const cols = [[40, 'N°'], [62, 'Date'], [118, 'Nature'], [300, 'HT'], [360, 'TVA'], [420, 'TTC'], [480, 'Retenu']];
  const entete = () => { cols.forEach(([x, t]) => ecrire(p, t, x, y, {f: gras, taille: 9})); y -= 4; p.drawLine({start: {x: 40, y}, end: {x: 555, y}, thickness: 0.5, color: gris}); y -= 12; };
  entete();
  depenses.forEach((d, i) => {
    if (y < 80){ p = doc.addPage(A4); y = 800; entete(); }
    const t = totauxDepense(d), nature = `${categorieLabel(d.categorie)}${d.fournisseur ? ' · ' + d.fournisseur : ''}`.slice(0, 42);
    [[40, String(i + 1)], [62, jour(d.date)], [118, nature], [300, t.htEur == null ? '—' : eur(t.htEur)], [360, t.tvaDeterminee ? eur(t.tva) : 'n.d.'], [420, eur(t.eur)],
      [480, d.statut_ligne === 'refusee' ? 'refusée' : eur(num(d.montant_accepte) ?? t.remboursable)]].forEach(([x, v]) => ecrire(p, v, x, y, {taille: 9}));
    y -= 14;
  });
  y -= 8; if (y < 80){ p = doc.addPage(A4); y = 800; }
  ecrire(p, `Total retenu : ${eur(tot.retenu)} · avances : ${eur(tot.avances)} · déjà remboursé : ${eur(tot.rembourse)} · ${tot.aRestituer ? `à restituer : ${eur(tot.aRestituer)}` : `à rembourser : ${eur(tot.aRembourser)}`}`, 40, y, {f: gras, taille: 10});
  // justificatifs, ligne par ligne, dans l'ordre du tableau
  const titre = (page, x) => { const h = page.getHeight(); page.drawRectangle({x: 0, y: h - 26, width: page.getWidth(), height: 26, color: rgb(1, 1, 1), opacity: 0.85});
    ecrire(page, `Ligne ${x.ligne} — ${depenses[x.ligne - 1] ? jour(depenses[x.ligne - 1].date) + ' · ' + categorieLabel(depenses[x.ligne - 1].categorie) : ''} — ${x.nom}`.slice(0, 110), 20, h - 18, {taille: 10, f: gras}); };
  const signaler = (x, motif) => { signalements.push(`Ligne ${x.ligne} : ${motif}`); const q = doc.addPage(A4); titre(q, x); ecrire(q, motif, 40, 760, {taille: 11}); };
  for (const x of ordrePieces(depenses)){
    if (!x.type) continue;
    if (x.type === 'autre'){ signaler(x, `format « ${(x.nom.split('.').pop() || '?').toUpperCase()} » non intégrable dans un PDF : justificatif à joindre à part`); continue; }
    let octets; try { octets = await lirePiece(x.path); } catch (e) { signaler(x, `justificatif illisible (${e.message}) : à joindre à part`); continue; }
    if (x.type === 'pdf'){
      try { const src = await PDFDocument.load(octets, {ignoreEncryption: false});
        for (const pg of await doc.copyPages(src, src.getPageIndices())){ doc.addPage(pg); titre(pg, x); } }
      catch { signaler(x, 'PDF protégé ou illisible : non intégré, à joindre à part'); }
    } else if (x.type === 'image'){
      try { const img = /\.png$/i.test(x.nom || x.path) ? await doc.embedPng(octets) : await doc.embedJpg(octets), q = doc.addPage(A4);
        const k = Math.min(515 / img.width, 760 / img.height, 1); q.drawImage(img, {x: 40, y: 800 - 26 - img.height * k, width: img.width * k, height: img.height * k}); titre(q, x); }
      catch { signaler(x, 'image illisible : non intégrée, à joindre à part'); }
    }
  }
  return {octets: await doc.save(), signalements};
}

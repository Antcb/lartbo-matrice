// R74 (§10 des consignes du 05/12/2026) : note de frais en un seul PDF, justificatifs fusionnés dans l'ordre EXACT des lignes (js/ndf-pdf.js,
// pdf-lib 1.17.1 licence MIT, copie locale). Données FICTIVES, aucun réseau.
import assert from 'node:assert/strict';
const P = await import(new URL('../../js/ndf-pdf.js', import.meta.url));
const { PDFDocument } = await import(new URL('../../js/vendor/pdf-lib.esm.min.js', import.meta.url));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const pdf = async tailles => { const d = await PDFDocument.create(); for (const t of tailles) d.addPage([t, t]); return d.save(); };
// PNG 1×1 (pixel blanc)
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
const deps = [
  { date: '2026-11-02', categorie: 'train', lignes_tva: [{ ttc: 58.4, taux: 10 }], justificatif_path: 'ndf/1/billet.pdf', justificatif_nom: 'billet.pdf', statut_ligne: 'acceptee' },
  { date: '2026-11-03', categorie: 'repas', lignes_tva: [{ ttc: 24 }], justificatif_path: 'ndf/2/ticket.png', justificatif_nom: 'ticket.png', statut_ligne: 'acceptee' },
  { date: '2026-11-04', categorie: 'peage', lignes_tva: [{ ttc: 12.3 }], justificatif_path: null, statut_ligne: 'acceptee' },
  { date: '2026-11-05', categorie: 'taxi', lignes_tva: [{ ttc: 31 }], justificatif_path: 'ndf/4/recu.heic', justificatif_nom: 'reçu.heic', statut_ligne: 'acceptee' },
  { date: '2026-11-06', categorie: 'hebergement', lignes_tva: [{ ttc: 89 }], justificatif_path: 'ndf/5/hotel.pdf', justificatif_nom: 'hôtel.pdf', statut_ligne: 'refusee' }];
eq(P.ordrePieces(deps).map(x => [x.ligne, x.type]), [[1, 'pdf'], [2, 'image'], [3, null], [4, 'autre'], [5, 'pdf']], 'N74-1 : justificatifs dans l’ordre du tableau, type reconnu');
eq(P.winAnsi('Été — 12 € · Łódź ✓'), 'Été — 12 € · ?ód? ?', 'N74-2 : texte affichable sans échec (caractères hors police remplacés)');
const fichiers = { 'ndf/1/billet.pdf': await pdf([300, 301]), 'ndf/2/ticket.png': png, 'ndf/5/hotel.pdf': await pdf([305]) };
const r = await P.construirePdfNote({ n: { libelle: 'Tournée novembre', statut: 'validee', periode_debut: '2026-11-01', periode_fin: '2026-11-30' }, depenses: deps, personne: 'Membre Fictif',
  lirePiece: async p => { if (!fichiers[p]) throw new Error('absent'); return fichiers[p]; } });
const sortie = await PDFDocument.load(r.octets), tailles = sortie.getPages().map(p => Math.round(p.getWidth()));
eq(tailles, [595, 300, 301, 595, 595, 305], 'N74-3 : note, puis ligne 1 (2 pages PDF), ligne 2 (photo), ligne 4 (signalée), ligne 5 (PDF) — ordre exact, aucune page perdue');
eq(r.signalements, ['Ligne 4 : format « HEIC » non intégrable dans un PDF : justificatif à joindre à part'], 'N74-4 : format non intégrable signalé, jamais omis en silence');
const r2 = await P.construirePdfNote({ n: { libelle: 'x', statut: 'brouillon' }, depenses: [deps[0]], lirePiece: async () => { throw new Error('stockage indisponible'); } });
eq(r2.signalements, ['Ligne 1 : justificatif illisible (stockage indisponible) : à joindre à part'], 'N74-5 : justificatif illisible : signalé');
console.log(`ndf-pdf : ${n}/${n} essais passés`);

// v1.81 — Partie I priorité 01 : import Excel (structures, contacts, salles / festivals) et export prospection depuis Structures.
// Données FICTIVES ; écritures dans la fausse base ; synchronisation Brevo SIMULÉE (champs brevo_at / brevo_error posés comme le ferait
// brevo-sync) ; fichiers Excel relus avec la copie locale d'ExcelJS. Aucun service réel.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { openApp, preparePage, expectClean } from './helpers.js';
const ExcelJS = createRequire(import.meta.url)('../../assets/vendor/exceljs-4.4.0/exceljs.min.js');

/** Classeur au format unique (en-têtes du modèle : une ligne par structure, blocs Contact N / Salle ou festival N) déposé dans l'import */
async function deposer(page, rangees, nom = 'import-fictif.xlsx'){
  await page.evaluate(async ([rangees, nom]) => {
    const ExcelJS = await (await import('./js/exports.js')).loadExcel();
    const { entetesFeuille, FEUILLE } = await import('./js/import-regles.js');
    const nC = Math.max(1, ...rangees.map(r => (r.c || []).length)), nL = Math.max(1, ...rangees.map(r => (r.l || []).length));
    const cols = entetesFeuille(nC, nL), wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(FEUILLE);
    ws.addRow(cols.map(c => c.lib));
    for (const r of rangees) ws.addRow(cols.map(c => (c.bloc ? (r[c.bloc === 'contact' ? 'c' : 'l'] || [])[c.n - 1]?.[c.cle] : r.s?.[c.cle]) ?? null));
    const f = new File([await wb.xlsx.writeBuffer()], nom, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const inp = document.querySelector('#modal [data-imp-file]'), dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }, [rangees, nom]);
}
const ouvrirImport = async page => { await page.evaluate(async () => (await import('./js/app.js')).go('structures')); await page.locator('[data-act=importExcel]').click(); await expect(page.locator('#modal [data-imp-zone]')).toBeVisible(); };
const bilan = page => page.locator('#modal [data-imp-zone] table').first();
const importer = async page => {
  await page.locator('#modal .modal-foot .btn.primary').click();
  await page.locator('dialog[open]').last().getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(page.locator('#modal [data-imp-zone]')).toContainText('Récapitulatif', { timeout: 20000 });
};
/** Brevo simulé : chaque contact écrit avec une adresse reçoit une réponse (échec pour l'adresse désabonnée) */
const brevoSimule = page => page.evaluate(() => { window.__brevoSim = setInterval(() => { for (const c of window.__DB.contacts) if ((c.email || c.email_2) && !c.brevo_at){
  c.brevo_at = new Date(Date.now() + 1000).toISOString(); c.brevo_error = c.email === 'desabo@lucioles.example' ? 'Fiche désabonnée dans Brevo : changement d’adresse bloqué' : null; } }, 300); });
const DB = (page, t) => page.evaluate(t => window.__DB[t], t);

// une ligne par structure, ses contacts et lieux sur la même ligne ; aucun identifiant ni référence (Salle Exemple : déjà dans la base)
const FICHIER = [
  { s: { name: 'Salle des Lucioles', tags: 'Salle', postal_code: '01000', city: 'Bourg-en-Bresse', department: '01', generic_email: 'contact@lucioles.example', generic_phone: '04 74 00 00 00' },
    c: [{ first_name: 'Léa', last_name: 'Fictive', email: 'lea@lucioles.example', phone: '06 00 00 00 01', role: 'Programmation', star: 'Oui' }],
    l: [{ kind: 'Salle', name: 'Salle des Lucioles', capacity: '450', pricing: 'Payant' }] },
  { s: { name: 'Festival Vent d’Ouest', tags: 'Festival', postal_code: '29200', city: 'Brest' },
    c: [{ first_name: 'Léa', last_name: 'Fictive', email: 'lea@lucioles.example', role: 'Direction artistique' }, { first_name: 'Tom', last_name: 'Régie', role: 'Régie générale' }],
    l: [{ kind: 'Festival', name: 'Vent d’Ouest', date_start: '09/07/2027', date_end: '11/07/2027' }] },
  { s: { name: 'Salle Exemple' }, c: [{ first_name: 'Camille', last_name: 'Exemple', email: 'camille@example.com', role: 'Direction' }] },
];

test('modèle : une feuille, une ligne par structure, blocs Contact N / Salle ou festival N, aucun identifiant ; exemples ; textes ; consignes', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrirImport(page);
  // nom demandé par l'application (le navigateur de test remplace tout nom accentué par « download »)
  await page.evaluate(() => { window.__dlNoms = []; const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ if (this.download) window.__dlNoms.push(this.download); return c.call(this); }; });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#modal [data-imp=modele]').click()]);
  expect(await page.evaluate(() => window.__dlNoms)).toEqual(['Modèle import MATRICE (structures, contacts, salles et festivals).xlsx']);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(await dl.path()));
  expect(wb.worksheets.map(w => w.name)).toEqual(['Structures et contacts', 'Mode d’emploi']);
  const ws = wb.worksheets[0], tete = ws.getRow(1).values.slice(1);
  expect(tete.slice(0, 10)).toEqual(['Nom de la structure', 'Type de structure', 'Adresse', 'Code postal', 'Ville', 'Département', 'Pays', 'Site web', 'E-mail générique', 'Téléphone générique']);
  expect(tete.slice(10, 16)).toEqual(['Contact 1 — Prénom', 'Contact 1 — Nom', 'Contact 1 — E-mail', 'Contact 1 — Téléphone', 'Contact 1 — Fonction dans la structure', 'Contact 1 — Étoile']);
  expect(tete.filter(h => /^Contact \d/.test(h)).length).toBe(18);   // 3 blocs visibles
  expect(tete.filter(h => /^Salle ou festival \d/.test(h)).length).toBe(26);   // 2 blocs visibles (13 colonnes : code postal et configuration ajoutés, chantier v2 §40)
  expect(tete.filter(h => /identifiant|référence|réf\.|code de rattachement/i.test(h)), 'aucun identifiant ni code de rattachement').toEqual([]);
  const cp = ws.getCell('D2');
  expect([cp.value, cp.numFmt]).toEqual(['01000', '@']);
  expect(ws.getCell('D50').numFmt, 'colonne entière en texte (lignes à remplir)').toBe('@');
  expect(ws.getCell('M50').numFmt, 'e-mail du contact 1 en texte').toBe('@');
  expect([ws.getCell('K2').value, ws.getCell('L2').value, ws.getCell('Q2').value, ws.getCell('R2').value]).toEqual(['Léa', 'Exemple', 'Tom', 'Exemple']);   // deux contacts sur la même ligne
  expect(ws.getRow(4).values.slice(1, 11).filter(Boolean)).toEqual([]);   // exemple de contact sans structure
  expect(String(ws.getCell('A1').note?.texts?.[0]?.text ?? ws.getCell('A1').note)).toContain('Obligatoire');
  // le modèle réimporté tel quel : lignes d'exemple ignorées, rien à écrire
  const buf = readFileSync(await dl.path());
  await page.evaluate(async b => { const f = new File([new Uint8Array(b)], 'modele.xlsx'); const inp = document.querySelector('#modal [data-imp-file]'), dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); }, [...buf]);
  await expect(page.locator('#modal [data-imp-zone]')).toContainText('lignes d’exemple du modèle ignorées');
  await expect(page.locator('#modal .modal-foot .btn.primary')).toHaveText('Rien à importer');
  expectClean(ctx);
});

test('import mixte avec lieux, contact sur deux structures, Brevo distinct ; réimport sans doublon', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrirImport(page);
  const avant = { s: (await DB(page, 'structures')).length, c: (await DB(page, 'contacts')).length };
  await deposer(page, FICHIER);
  await expect(bilan(page)).toContainText('Création');
  const zone = page.locator('#modal [data-imp-zone]');
  await expect(zone).toContainText('Prévisualisation');
  expect(await page.evaluate(() => window.__calls.filter(c => c.op !== 'select' && c.table !== 'client_errors').length), 'aucune écriture avant confirmation').toBe(0);
  await brevoSimule(page);
  await importer(page);
  await expect(zone).toContainText('Dans MATRICE');
  await expect(zone).toContainText('Synchronisation Brevo');
  await expect(zone).toContainText('synchronisé : 2');   // Léa et Camille ; Tom (sans e-mail) : non concerné
  await expect(zone).toContainText('sans e-mail (non concerné) : 1');
  const st = await DB(page, 'structures'), ct = await DB(page, 'contacts'), cs = await DB(page, 'contact_structures'), ev = await DB(page, 'structure_events');
  expect(st.length).toBe(avant.s + 2);
  const luc = st.find(s => s.name === 'Salle des Lucioles'), vent = st.find(s => s.name === 'Festival Vent d’Ouest');
  expect([luc.postal_code, luc.generic_email, luc.generic_phone, luc.tags]).toEqual(['01000', 'contact@lucioles.example', '04 74 00 00 00', ['Salle']]);
  expect(ct.filter(c => c.email === 'lea@lucioles.example').length, 'une seule fiche pour Léa').toBe(1);
  const lea = ct.find(c => c.email === 'lea@lucioles.example');
  expect(lea.roles).toEqual(['★']);
  expect(cs.filter(l => l.contact_id === lea.id).map(l => [l.structure_id === luc.id ? 'S1' : 'S2', l.role]).sort()).toEqual([['S1', 'Programmation'], ['S2', 'Direction artistique']]);
  expect(cs.find(l => l.contact_id === 'ct-1' && l.structure_id === 'st-1').role, 'Camille : fonction ajoutée au rattachement existant').toBe('Direction');
  const tom = ct.find(c => c.display_name === 'Tom Régie'); expect(cs.some(l => l.contact_id === tom.id && l.structure_id === vent.id)).toBe(true);
  expect(ev.map(e => [e.structure_id === luc.id ? 'S1' : 'S2', e.kind, e.name, e.capacity ?? null, e.date_start ?? null]).sort()).toEqual([['S1', 'Salle', 'Salle des Lucioles', 450, null], ['S2', 'Festival', 'Vent d’Ouest', null, '2027-07-09']]);
  const lots = await DB(page, 'import_lots');
  expect(lots.length).toBe(1);
  expect([lots[0].statut, lots[0].mode, lots[0].fichier, lots[0].bilan.ecritures.echecs]).toEqual(['terminé', 'completer', 'import-fictif.xlsx', 0]);
  expect(lots[0].brevo.map(b => b.etat).sort()).toEqual(['sans e-mail (non concerné)', 'synchronisé', 'synchronisé']);
  // récapitulatif daté téléchargeable
  const [dl] = await Promise.all([page.waitForEvent('download'), zone.locator('[data-imp=recap]').click()]);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(await dl.path()));
  expect(wb.worksheets.map(w => w.name)).toEqual(['Récapitulatif', 'Détail', 'Brevo']);
  expect(wb.getWorksheet('Récapitulatif').getColumn(1).values).toContain('Synchronisation Brevo');
  // réimport du même fichier : rien à écrire, aucune fiche, aucun rattachement, aucun lieu recréé
  await zone.locator('[data-imp=autre]').click();
  const n0 = await page.evaluate(() => window.__calls.filter(c => c.op !== 'select' && c.table !== 'client_errors' && c.table !== 'import_lots').length);
  await deposer(page, FICHIER);
  await expect(bilan(page)).toContainText('Déjà à jour');
  await expect(bilan(page)).not.toContainText('Création');
  await expect(page.locator('#modal .modal-foot .btn.primary')).toHaveText('Rien à importer');
  await expect(page.locator('#modal .modal-foot .btn.primary')).toBeDisabled();
  expect(await page.evaluate(() => window.__calls.filter(c => c.op !== 'select' && c.table !== 'client_errors' && c.table !== 'import_lots').length)).toBe(n0);
  expect([(await DB(page, 'structures')).length, (await DB(page, 'contact_structures')).length, (await DB(page, 'structure_events')).length]).toEqual([st.length, cs.length, ev.length]);
  await page.evaluate(() => clearInterval(window.__brevoSim));
  expectClean(ctx);
});

test('conflit en mode compléter, puis mode « Mettre à jour les champs existants » avec avant / après ; cellule vide n’efface rien', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrirImport(page);
  const F = [{ s: { name: 'Salle Exemple', city: 'Autreville', website: 'salle-exemple.example', postal_code: '' } }];   // retrouvée par nom + code postal (vide des deux côtés)
  await deposer(page, F);
  const zone = page.locator('#modal [data-imp-zone]');
  await expect(bilan(page)).toContainText('Conflit (valeur gardée)');
  await expect(zone).toContainText('Villeexemple → Autreville (gardé (conflit))');
  await page.locator('#modal [data-imp-mode][value=mettre_a_jour]').check();
  await expect(bilan(page)).toContainText('Mise à jour');
  await expect(zone).toContainText('Villeexemple → Autreville (mis à jour)');
  await importer(page);
  const s = (await DB(page, 'structures')).find(x => x.id === 'st-1');
  expect([s.city, s.website, s.department_code, s.lat]).toEqual(['Autreville', 'salle-exemple.example', '75', 48.85]);
  expect((await DB(page, 'import_lots'))[0].mode).toBe('mettre_a_jour');
  expectClean(ctx);
});

test('import partiel : rejets et lignes à vérifier motivés, téléchargeables ; type nouveau accepté seulement après validation', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrirImport(page);
  const F = [
    { s: { name: 'Péniche Fictive', tags: 'Péniche', postal_code: '75019' } },
    { s: { name: '', city: 'Nulle part' }, c: [{ first_name: 'Zoé', last_name: 'Ailleurs', email: 'zoe@ailleurs.example' }] },
    { s: { name: 'Salle Valide', postal_code: '44000' }, c: [{ first_name: 'Ana', last_name: 'Valide', email: 'ana@valide.example' }, { first_name: 'Bad', last_name: 'Mail', email: 'bad@' }] },
  ];
  await deposer(page, F);
  await brevoSimule(page);
  const zone = page.locator('#modal [data-imp-zone]');
  await expect(zone).toContainText('Types de structure nouveaux');
  await expect(zone).toContainText('Type nouveau à valider : « Péniche »');
  await expect(zone).toContainText('E-mail invalide : « bad@ »');
  await expect(zone).toContainText('Structure de la ligne 3 non importée : Nom manquant');
  await expect(zone).toContainText('Nom manquant');
  // lignes non importées : téléchargées avec leur motif, aux colonnes du modèle (corrigées, elles se réimportent)
  const [dl] = await Promise.all([page.waitForEvent('download'), zone.locator('[data-imp=rejets]').click()]);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(await dl.path()));
  expect(wb.worksheets.map(w => w.name)).toEqual(['Structures et contacts']);   // même format : corrigé, il se réimporte tel quel
  const wr = wb.worksheets[0];
  expect(wr.getRow(1).values.slice(1, 4)).toEqual(['Statut', 'Motifs (à corriger avant de réimporter)', 'Nom de la structure']);
  expect(wr.getColumn(3).values.slice(2)).toEqual(['Péniche Fictive', undefined, 'Salle Valide']);
  const motifs = wr.getColumn(2).values.filter(Boolean).slice(1).join(' | ');
  expect(motifs).toMatch(/Ligne 2 \(Péniche Fictive\) : Type nouveau/);
  expect(motifs).toMatch(/Ligne 3 : Nom manquant/);
  expect(motifs).toMatch(/Ligne 3 · Contact 1 \(Zoé Ailleurs\) : Structure de la ligne 3/);
  expect(motifs).toMatch(/Ligne 4 · Contact 2 \(Bad Mail\) : E-mail invalide/);
  expect(wr.actualRowCount, 'les trois lignes du fichier concernées, entières').toBe(4);
  // type validé explicitement : la ligne devient une création
  await zone.locator('[data-imp-type][value="Péniche"]').check({ force: true });   // la prévisualisation est recalculée (case redessinée)
  await expect(zone.locator('[data-imp-type][value="Péniche"]')).toBeChecked();
  await expect(zone).not.toContainText('Type nouveau à valider');
  await importer(page);
  const noms = (await DB(page, 'structures')).map(s => s.name);
  expect(noms).toContain('Péniche Fictive'); expect(noms).toContain('Salle Valide');
  expect((await DB(page, 'structures')).find(s => s.name === 'Péniche Fictive').tags).toEqual(['Péniche']);
  const ct = await DB(page, 'contacts');
  expect(ct.some(c => c.email === 'ana@valide.example')).toBe(true);
  expect(ct.some(c => c.email === 'zoe@ailleurs.example' || c.last_name === 'Mail')).toBe(false);
  await expect(zone).toContainText('Lignes non importées (3)');
  expectClean(ctx);
});

test('import réservé : bouton absent hors de la liste ; base qui refuse le lot = rien d’écrit', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); S.db.settings.find(s => s.key === 'import_masse_emails').value = ['autre@example.com']; touch('settings');
    (await import('./js/app.js')).go('structures'); });
  await expect(page.locator('[data-act=importExcel]')).toHaveCount(0);
  await expect(page.locator('[data-act=exportProspection]')).toBeVisible();   // l'export reste ouvert à l'équipe
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); S.db.settings.find(s => s.key === 'import_masse_emails').value = ['testeur@example.com']; touch('settings');
    window.__INSERT_ERROR = { import_lots: { code: '42501', message: 'new row violates row-level security policy for table "import_lots"' } }; (await import('./js/app.js')).render(); });
  await ouvrirImport(page);
  await deposer(page, FICHIER);
  await expect(bilan(page)).toContainText('Création');
  const n = (await DB(page, 'structures')).length;
  await page.locator('#modal .modal-foot .btn.primary').click();
  await page.locator('dialog[open]').last().getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(page.locator('#modal [data-imp-zone]')).toContainText('Import refusé par la base, rien n’a été écrit');
  expect((await DB(page, 'structures')).length).toBe(n);
  expect(await page.evaluate(() => window.__calls.filter(c => c.op !== 'select' && !['client_errors', 'import_lots'].includes(c.table)).length)).toBe(0);
  ctx.errors.splice(0);   // message d'erreur attendu (toast), pas une erreur JavaScript
  expectClean(ctx);
});

test('export prospection : sélection, plusieurs postes cochés, plusieurs contacts, adresse partagée, replis, sans e-mail ; .xlsx et CSV', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const add = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(r); };
    add('structures', { id: 'x1', name: 'Zz Salle Multi', city: 'Ain-Ville', postal_code: '01000', department_code: '01', country: 'France', tags: ['Salle'], generic_phone: '04 00 00 00 00' });
    add('structures', { id: 'x2', name: 'Zz Café Partagé', city: 'Nantes', postal_code: '44000', country: 'France', tags: [] });
    add('structures', { id: 'x3', name: 'Zz Bar Partagé', city: 'Nantes', postal_code: '44100', country: 'France', tags: [] });
    add('structures', { id: 'x4', name: 'Zz Générique', city: 'Brest', postal_code: '29200', country: 'France', tags: [], generic_email: 'contact@generique.example', generic_phone: '02 00 00 00 00' });
    add('structures', { id: 'x5', name: 'Zz Sans Mail', city: 'Tulle', postal_code: '19000', country: 'France', tags: [] });
    for (const c of [{ id: 'y1', first_name: 'Léa', last_name: 'Prog', display_name: 'Léa Prog', email: 'lea@multi.example', roles: ['Programmation'] },
      { id: 'y2', first_name: 'Marc', last_name: 'Dir', display_name: 'Marc Dir', email: 'marc@multi.example', phone: '06 11 11 11 11', roles: ['Direction'] },
      { id: 'y3', first_name: 'Nina', last_name: 'Deux', display_name: 'Nina Deux', email: 'nina@multi.example', roles: ['Programmation', 'Direction'] },
      { id: 'y4', first_name: 'Ana', last_name: 'Partage', display_name: 'Ana Partage', email: 'partage@commun.example', roles: ['Programmation'], brevo_error: null }]) add('contacts', c);
    for (const [c, s] of [['y1', 'x1'], ['y2', 'x1'], ['y3', 'x1'], ['y4', 'x2'], ['y4', 'x3']]) add('contact_structures', { contact_id: c, structure_id: s });
    ['structures', 'contacts', 'contact_structures'].forEach(touch);
    const app = await import('./js/app.js'); app.go('structures'); S.search.structures = 'Zz'; app.render(); });
  // sélection de 4 structures sur 5 (Zz Sans Mail exportée ensuite par la liste filtrée)
  for (const id of ['x1', 'x2', 'x3', 'x4']){ await page.locator(`[data-act=selStruct][data-id=${id}]`).click(); await expect(page.locator(`[data-act=selStruct][data-id=${id}]`)).toBeChecked(); }
  await expect(page.locator('[data-act=exportProspection]')).toHaveText('Exporter la sélection (4)');
  await page.locator('[data-act=exportProspection]').click();
  const m = page.locator('#modal');
  await expect(m).toContainText('4 structures sélectionnées');
  await m.locator('input[name=fonctions][value=Programmation]').check({ force: true });
  await m.locator('input[name=fonctions][value=Direction]').check({ force: true });
  await m.locator('select[name=format]').selectOption('csv');
  const [csv] = await Promise.all([page.waitForEvent('download'), m.locator('.modal-foot .btn.primary').click()]);
  const lignes = readFileSync(await csv.path(), 'utf8').replace(/^﻿/, '').split('\r\n').map(l => l.split(';'));
  expect(lignes[0]).toEqual(['Nom de la structure', 'Type', 'Ville', 'Code postal', 'Département', 'Pays', 'Prénom', 'Nom', 'Fonction', 'E-mail', 'Téléphone', 'Lien MATRICE']);
  const corps = lignes.slice(1).map(l => [l[0], l[3], l[6], l[8], l[9], l[10]]);
  expect(corps).toEqual([
    ['Zz Bar Partagé', '44100', 'Ana', 'Programmation', 'partage@commun.example', ''],
    ['Zz Café Partagé', '44000', 'Ana', 'Programmation', 'partage@commun.example', ''],
    ['Zz Générique', '29200', '', '', 'contact@generique.example', '02 00 00 00 00'],
    ['Zz Salle Multi', '01000', 'Léa', 'Programmation', 'lea@multi.example', '04 00 00 00 00'],
    ['Zz Salle Multi', '01000', 'Marc', 'Direction', 'marc@multi.example', '06 11 11 11 11'],
    ['Zz Salle Multi', '01000', 'Nina', 'Programmation, Direction', 'nina@multi.example', '04 00 00 00 00'],
  ]);
  expect(lignes[1][11]).toMatch(/\/index\.html#structure=x3$/);
  // sans sélection : toute la liste filtrée ; .xlsx, codes postaux et téléphones en texte
  await page.locator('[data-act=selStructNone]').click();
  await expect(page.locator('[data-act=exportProspection]')).toHaveText('Exporter (5)');
  await page.locator('[data-act=exportProspection]').click();
  await expect(m).toContainText('5 structures');
  const [xl] = await Promise.all([page.waitForEvent('download'), m.locator('.modal-foot .btn.primary').click()]);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(await xl.path()));
  const ws = wb.worksheets[0];
  expect(ws.getRow(6).values.slice(1)).toEqual(lignes[0]);
  const rows = []; ws.eachRow((r, i) => { if (i > 6) rows.push(r.values.slice(1)); });
  expect(rows.length).toBe(5);
  const sansMail = rows.find(r => r[0] === 'Zz Sans Mail');
  expect([sansMail[9] ?? '', sansMail[3]], 'structure sans e-mail gardée, e-mail vide').toEqual(['', '19000']);
  const multi = rows.find(r => r[0] === 'Zz Salle Multi');
  expect(multi[3]).toBe('01000');
  let r7; ws.eachRow((r, i) => { if (r.getCell(1).value === 'Zz Salle Multi') r7 = r; });
  expect([r7.getCell(4).numFmt, typeof r7.getCell(4).value, r7.getCell(11).numFmt]).toEqual(['@', 'string', '@']);
  expectClean(ctx);
});

test('export prospection (01/12) : contact exclu jamais exporté (ni en repli) ; CSV protégé contre les formules ; zéros initiaux et +33 ; mention .xlsx', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const add = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(r); };
    add('structures', { id: 'q1', name: 'Qq Salle Formule', city: 'Bourg', postal_code: '01000', department_code: '01', country: 'France', tags: ['Salle'] });
    add('structures', { id: 'q2', name: 'Qq Exclu Seul', city: 'Brest', postal_code: '29200', country: 'France', tags: [], generic_email: 'contact@exclu-seul.example' });
    add('contacts', { id: 'qx', first_name: 'Exclu', last_name: 'Prog', display_name: 'Exclu Prog', email: 'exclu@formule.example', phone: '06 99 99 99 99', roles: ['Programmation'], prospection_exclue_at: '2026-11-09T10:00:00Z' });
    add('contacts', { id: 'qf', first_name: '=HYPERLINK("http://x")', last_name: '@Somme', display_name: 'Formule', email: 'ok@formule.example', phone: '+33 6 12 34 56 78', roles: ['-Direction'] });
    add('contacts', { id: 'qy', first_name: 'Seul', last_name: 'Exclu', display_name: 'Seul Exclu', email: 'seul@exclu.example', roles: ['Programmation'], prospection_exclue_at: '2026-11-09T10:00:00Z' });
    for (const [c, st] of [['qx', 'q1'], ['qf', 'q1'], ['qy', 'q2']]) add('contact_structures', { contact_id: c, structure_id: st });
    ['structures', 'contacts', 'contact_structures'].forEach(touch);
    const app = await import('./js/app.js'); app.go('structures'); S.search.structures = 'Qq'; app.render(); });
  await page.locator('[data-act=exportProspection]').click();
  const m = page.locator('#modal');
  await expect(m).toContainText('Format recommandé : .xlsx');
  await expect(m).toContainText('ne sont jamais exportés');
  await m.locator('input[name=fonctions][value=Programmation]').check({ force: true });
  await m.locator('select[name=format]').selectOption('csv');
  const [csv] = await Promise.all([page.waitForEvent('download'), m.locator('.modal-foot .btn.primary').click()]);
  const brut = readFileSync(await csv.path(), 'utf8').replace(/^\uFEFF/, '');
  expect(brut).not.toMatch(/exclu@formule|seul@exclu|06 99 99 99 99|;Exclu;|;Seul;/);   // ni nom, ni adresse, ni numéro d'un exclu
  const lignes = brut.split('\r\n').map(l => l.split(';'));
  const corps = lignes.slice(1).map(l => [l[0], l[3], l[6], l[7], l[8], l[9], l[10]]);
  expect(corps).toEqual([
    ['Qq Exclu Seul', '29200', '', '', '', 'contact@exclu-seul.example', ''],                      // seul contact exclu : générique
    // poste coché porté par un exclu : repli sur le contact éligible ; formules neutralisées (apostrophe), +33 gardé, 01000 gardé
    ['Qq Salle Formule', '01000', `"'=HYPERLINK(""http://x"")"`, "'@Somme", "'-Direction", 'ok@formule.example', "'+33 6 12 34 56 78"],
  ]);
  // .xlsx : valeurs gardées telles quelles, en texte (aucune formule), code postal et téléphone en texte
  await page.locator('[data-act=exportProspection]').click();
  await m.locator('input[name=fonctions][value=Programmation]').check({ force: true });
  const [xl] = await Promise.all([page.waitForEvent('download'), m.locator('.modal-foot .btn.primary').click()]);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(await xl.path()));
  let row; wb.worksheets[0].eachRow(r => { if (r.getCell(1).value === 'Qq Salle Formule') row = r; });
  expect([row.getCell(4).value, row.getCell(4).numFmt, row.getCell(7).value, row.getCell(7).type, row.getCell(11).value, row.getCell(11).numFmt])
    .toEqual(['01000', '@', '=HYPERLINK("http://x")', ExcelJS.ValueType.String, '+33 6 12 34 56 78', '@']);
  let tout = ''; wb.worksheets[0].eachRow(r => { tout += JSON.stringify(r.values); });
  expect(tout).not.toMatch(/exclu@formule|seul@exclu|06 99 99 99 99/);
  expectClean(ctx);
});

test('fiche Structure : e-mail et téléphone génériques (adresse contrôlée), lien direct vers la fiche', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => (await import('./js/forms.js')).editStructure('st-1'));
  const m = page.locator('#modal');
  await m.locator('[name=generic_email]').fill('pas-une-adresse');
  await m.locator('.modal-foot .btn.primary').click();
  await expect(m).toBeVisible();
  await m.locator('[name=generic_email]').fill('contact@salle-exemple.example');
  await m.locator('[name=generic_phone]').fill('01 23 45 67 89');
  await m.locator('.modal-foot .btn.primary').click();
  await expect(m).toBeHidden();
  const s = (await DB(page, 'structures')).find(x => x.id === 'st-1');
  expect([s.generic_email, s.generic_phone]).toEqual(['contact@salle-exemple.example', '01 23 45 67 89']);
  await page.evaluate(() => { location.hash = '#structure=st-1'; });
  await expect(page.locator('main')).toContainText('E-mail générique');
  await expect(page.locator('main')).toContainText('contact@salle-exemple.example');
  expect(await page.evaluate(() => location.hash)).toBe('');
  expectClean(ctx);
});

test('lien direct ouvert à froid (index.html#structure=…) : la fiche s’ouvre après le chargement', async ({ page }) => {
  const ctx = await preparePage(page);
  await page.goto('/index.html#structure=st-2');
  await expect(page.locator('main h1, main .view-head h2, main').first()).toContainText('Festival Fictif');
  expect(await page.evaluate(async () => (await import('./js/state.js')).S.structurePage)).toBe('st-2');
  expectClean(ctx);
});

test('Réglages : liste des personnes autorisées à l’import (ajout, refus de se retirer, adresse invalide)', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => (await import('./js/app.js')).go('settings'));
  const inp = page.locator('#set-import-masse');
  await expect(inp).toHaveValue('testeur@example.com');
  await inp.fill('testeur@example.com, Collegue@Example.com'); await inp.blur();
  await expect.poll(async () => (await DB(page, 'settings')).find(s => s.key === 'import_masse_emails').value).toEqual(['testeur@example.com', 'collegue@example.com']);
  await inp.fill('collegue@example.com'); await inp.blur();
  await expect(page.locator('.toast').last()).toContainText('Tu dois rester dans la liste');
  await inp.fill('testeur@example.com, pas-une-adresse'); await inp.blur();
  await expect(page.locator('.toast').last()).toContainText('Adresse invalide');
  expect((await DB(page, 'settings')).find(s => s.key === 'import_masse_emails').value).toEqual(['testeur@example.com', 'collegue@example.com']);
  ctx.errors.splice(0);
  expectClean(ctx);
});

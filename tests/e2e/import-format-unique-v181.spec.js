// v1.81 — format unique d'import (demande d'Anthony du 02/12/2026) : les deux essais demandés avant le feu vert, rejouables.
// 1. Modèle vierge téléchargé, rempli (une structure, deux contacts sur la même ligne, aucun identifiant), importé.
// 2. Transfert : export « pour transfert » d'un espace A (structures, contacts, salles / festivals), réimport TEL QUEL dans un espace
//    B vide (données et rattachements identiques, dont un contact lié à deux structures), puis rejeu sans doublon.
// Données FICTIVES ; espaces = fausse base de test (aucun service réel). ESSAIS_DIR (facultatif) : fichiers et captures gardés.
import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { openApp, expectClean } from './helpers.js';
const ExcelJS = createRequire(import.meta.url)('../../assets/vendor/exceljs-4.4.0/exceljs.min.js');
const DIR = process.env.ESSAIS_DIR || null;
if (DIR) mkdirSync(DIR, { recursive: true });
const garder = async (page, nom) => { if (DIR) await page.screenshot({ path: `${DIR}/${nom}.png`, fullPage: true }); };

const ouvrirImport = async page => { await page.evaluate(async () => (await import('./js/app.js')).go('structures')); await page.locator('[data-act=importExcel]').click(); await expect(page.locator('#modal [data-imp-zone]')).toBeVisible(); };
const zone = page => page.locator('#modal [data-imp-zone]');
/** Dépôt d'un fichier .xlsx dans le champ de l'import, comme le choix d'un fichier par l'utilisateur */
const deposer = (page, chemin, nom) => page.evaluate(([b, nom]) => {
  const f = new File([new Uint8Array(b)], nom, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const inp = document.querySelector('#modal [data-imp-file]'), dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files;
  inp.dispatchEvent(new Event('change', { bubbles: true }));
}, [[...readFileSync(chemin)], nom]);
const importer = async page => {
  await page.locator('#modal .modal-foot .btn.primary').click();
  await page.locator('dialog[open]').last().getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(zone(page)).toContainText('Récapitulatif', { timeout: 20000 });
};
/** Espace vidé de ses structures, contacts, rattachements et lieux (puis éventuellement rempli) */
const espace = (page, donnees = null) => page.evaluate(async d => {
  const { S, touch } = await import('./js/state.js');
  for (const t of ['structures', 'contacts', 'contact_structures', 'structure_events']){
    window.__DB[t].splice(0); S.db[t].splice(0);
    for (const r of d?.[t] || []){ window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); }
    touch(t);
  }
  (await import('./js/app.js')).go('structures');
}, donnees);
/** Contenu comparable d'un espace (sans identifiants techniques) */
const vue = page => page.evaluate(() => {
  const b = window.__DB, sN = new Map(b.structures.map(x => [x.id, x.name])), cN = new Map(b.contacts.map(x => [x.id, x.display_name]));
  return {
    structures: b.structures.map(x => [x.name, (x.tags || []).join(' ; '), x.address || '', x.postal_code || '', x.city || '', x.country || '', x.website || '', x.generic_email || '', x.generic_phone || '',
      x.notes || '', x.capacity_1 ?? '', x.capacity_2 ?? '', x.pricing || '', x.region || '', x.lat ?? '', x.lng ?? '', JSON.stringify(Object.entries(x.admin || {}).sort())]).sort(),
    contacts: b.contacts.map(x => [x.display_name, x.email || '', x.email_2 || '', x.phone || '', x.phone_2 || '', [...(x.roles || [])].sort().join(' ; ')]).sort(),
    rattachements: b.contact_structures.map(l => [cN.get(l.contact_id), sN.get(l.structure_id), l.role || '']).sort(),
    lieux: b.structure_events.map(e => [sN.get(e.structure_id), e.kind, e.name, String(e.date_start || '').slice(0, 10), String(e.date_end || '').slice(0, 10), e.period || '', e.city || '', e.capacity ?? '', e.pricing || '', e.price_avg ?? '', e.notes || '']).sort(),
  };
});
/** Brevo simulé (comme brevo-sync) : chaque contact avec adresse reçoit une réponse */
const brevoSimule = page => page.evaluate(() => { window.__brevoSim = setInterval(() => { for (const c of window.__DB.contacts) if ((c.email || c.email_2) && !c.brevo_at){ c.brevo_at = new Date(Date.now() + 1000).toISOString(); c.brevo_error = null; } }, 300); });
const ecritures = page => page.evaluate(() => window.__calls.filter(c => c.op !== 'select' && !['client_errors', 'import_lots'].includes(c.table)).length);

test('essai 1 — modèle vierge rempli à la main : une structure et deux contacts sur la même ligne, importés sans aucun identifiant', async ({ page }) => {
  const ctx = await openApp(page);
  await espace(page);
  await ouvrirImport(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#modal [data-imp=modele]').click()]);
  // remplissage « à la main » : les lignes d'exemple sont effacées, la ligne 2 reçoit la structure et ses deux contacts
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(await dl.path()));
  const ws = wb.getWorksheet('Structures et contacts'), tete = ws.getRow(1).values;
  const col = lib => { const i = tete.indexOf(lib); expect(i, lib).toBeGreaterThan(0); return i; };
  for (const r of [2, 3, 4]) ws.getRow(r).eachCell({ includeEmpty: true }, c => { c.value = null; });
  const remplir = (lib, v) => { ws.getRow(2).getCell(col(lib)).value = v; };
  remplir('Nom de la structure', 'Le Tétras Lyre'); remplir('Type de structure', 'Salle'); remplir('Code postal', '38000'); remplir('Ville', 'Grenoble');
  remplir('Contact 1 — Prénom', 'Nina'); remplir('Contact 1 — Nom', 'Lyre'); remplir('Contact 1 — E-mail', 'nina@tetras.example'); remplir('Contact 1 — Fonction dans la structure', 'Programmation'); remplir('Contact 1 — Étoile', 'Oui');
  remplir('Contact 2 — Prénom', 'Hugo'); remplir('Contact 2 — Nom', 'Lyre'); remplir('Contact 2 — Téléphone', '06 12 34 56 78'); remplir('Contact 2 — Fonction dans la structure', 'Régie');
  const fichier = test.info().outputPath('Essai 1 - modèle rempli.xlsx');
  writeFileSync(fichier, Buffer.from(await wb.xlsx.writeBuffer()));
  if (DIR) copyFileSync(fichier, `${DIR}/Essai 1 - modèle rempli.xlsx`);
  await deposer(page, fichier, 'Essai 1 - modèle rempli.xlsx');
  await expect(zone(page)).toContainText('Prévisualisation');
  await expect(zone(page).locator('table').first()).toContainText('Création');
  await expect(zone(page)).not.toContainText('À vérifier');
  await expect(zone(page)).not.toContainText('Rejetée');
  await expect(page.locator('#modal .modal-foot .btn.primary')).toHaveText('Importer (5 écritures)');   // 1 structure, 2 contacts, 2 rattachements
  await garder(page, 'Essai 1 - prévisualisation');
  await brevoSimule(page);
  await importer(page);
  await garder(page, 'Essai 1 - récapitulatif');
  expect(await vue(page)).toEqual({
    structures: [['Le Tétras Lyre', 'Salle', '', '38000', 'Grenoble', 'France', '', '', '', '', '', '', '', '', '', '', '[]']],
    contacts: [['Hugo Lyre', '', '', '06 12 34 56 78', '', ''], ['Nina Lyre', 'nina@tetras.example', '', '', '', '★']],
    rattachements: [['Hugo Lyre', 'Le Tétras Lyre', 'Régie'], ['Nina Lyre', 'Le Tétras Lyre', 'Programmation']],
    lieux: [],
  });
  // rejeu du même fichier : rien à écrire
  await zone(page).locator('[data-imp=autre]').click();
  const n0 = await ecritures(page);
  await deposer(page, fichier, 'Essai 1 - modèle rempli.xlsx');
  await expect(page.locator('#modal .modal-foot .btn.primary')).toHaveText('Rien à importer');
  expect(await ecritures(page)).toBe(n0);
  expectClean(ctx);
});

// Espace A (fictif) : un contact AVEC e-mail lié à deux structures, un contact SANS e-mail lié à deux structures, une adresse
// partagée par deux personnes, une structure avec 5 contacts et 3 lieux (plus que les blocs du modèle vierge), deux contacts sans structure
const A = {
  structures: [
    { id: 'ta-s1', name: 'Salle Alpha', tags: ['Salle', 'Scène de Musiques Actuelles'], address: '1 rue des Alpes', postal_code: '01000', city: 'Bourg-en-Bresse', department_code: '01', country: 'France', website: 'alpha.example', generic_email: 'contact@alpha.example', generic_phone: '04 74 00 00 01' },
    { id: 'ta-s2', name: 'Festival Beta', tags: ['Festival'], postal_code: '29200', city: 'Brest', department_code: '29', country: 'France' },
    { id: 'ta-s3', name: 'Grosse Salle Gamma', tags: ['Salle'], postal_code: '75011', city: 'Paris', department_code: '75', country: 'France', notes: 'Accès décors par la cour', capacity_1: 1200, capacity_2: 800,
      pricing: 'Payant', region: 'Île-de-France', lat: 48.8566, lng: 2.3789, admin: { legal_name: 'SAS Grosse Salle Gamma', siret: '01234567800011', vat: 'FR12012345678', vat_subject: 'Oui', signatory: 'A. Signataire', signatory_role: 'Président' } },
    // deux structures DISTINCTES aux champs identiques : rattachements, lieux et informations administratives différents
    { id: 'ta-j1', name: 'Salle Jumelle', tags: ['Salle'], postal_code: '69001', city: 'Lyon', department_code: '69', country: 'France', admin: { legal_name: 'Association Jumelle Nord', vat_subject: 'Non' } },
    { id: 'ta-j2', name: 'Salle Jumelle', tags: ['Salle'], postal_code: '69001', city: 'Lyon', department_code: '69', country: 'France', admin: { legal_name: 'SARL Jumelle Sud', vat: 'FR99000000001', vat_subject: 'Oui' } },
  ],
  contacts: [
    { id: 'ta-c1', first_name: 'Lou', last_name: 'Deuxfois', display_name: 'Lou Deuxfois', email: 'lou@deuxfois.example', email_2: 'lou.perso@ailleurs.example', phone: '06 00 00 00 01', phone_2: '01 00 00 00 01', roles: ['★', 'Programmation'] },
    { id: 'ta-c2', first_name: 'Max', last_name: 'Sansmail', display_name: 'Max Sansmail', phone: '06 00 00 00 02', roles: ['Régie'] },
    { id: 'ta-c3', first_name: 'Paul', last_name: 'Partage', display_name: 'Paul Partage', email: 'equipe@beta.example', roles: [] },
    { id: 'ta-c4', first_name: 'Paula', last_name: 'Partage', display_name: 'Paula Partage', email: 'equipe@beta.example', roles: [] },
    { id: 'ta-c5', first_name: 'Libre', last_name: 'Seul', display_name: 'Libre Seul', email: 'libre@seul.example', roles: [] },
    { id: 'ta-c6', first_name: 'Sans', last_name: 'Rien', display_name: 'Sans Rien', roles: [] },
    { id: 'ta-n1', first_name: 'Nora', last_name: 'Nord', display_name: 'Nora Nord', email: 'nora@jumelle-nord.example', roles: [] },
    { id: 'ta-s', first_name: 'Sacha', last_name: 'Sud', display_name: 'Sacha Sud', roles: [] },
    ...[1, 2, 3, 4, 5].map(i => ({ id: 'ta-g' + i, first_name: 'Membre', last_name: 'Gamma ' + i, display_name: 'Membre Gamma ' + i, email: `membre${i}@gamma.example`, roles: [] })),
  ],
  contact_structures: [
    { contact_id: 'ta-c1', structure_id: 'ta-s1', role: 'Programmation' }, { contact_id: 'ta-c1', structure_id: 'ta-s2', role: 'Direction artistique' },
    { contact_id: 'ta-c2', structure_id: 'ta-s1', role: 'Régie' }, { contact_id: 'ta-c2', structure_id: 'ta-s2', role: 'Régie générale' },
    { contact_id: 'ta-c3', structure_id: 'ta-s2', role: null }, { contact_id: 'ta-c4', structure_id: 'ta-s2', role: 'Communication' },
    { contact_id: 'ta-n1', structure_id: 'ta-j1', role: 'Programmation' }, { contact_id: 'ta-s', structure_id: 'ta-j2', role: 'Régie' }, { contact_id: 'ta-c1', structure_id: 'ta-j2', role: 'Conseil' },
    ...[1, 2, 3, 4, 5].map(i => ({ contact_id: 'ta-g' + i, structure_id: 'ta-s3', role: 'Équipe ' + i })),
  ],
  structure_events: [
    { id: 'ta-e1', structure_id: 'ta-s1', kind: 'Salle', name: 'Salle Alpha', city: 'Bourg-en-Bresse', capacity: 400, pricing: 'Payant', price_avg: 18 },
    { id: 'ta-e2', structure_id: 'ta-s2', kind: 'Festival', name: 'Beta Fest', date_start: '2027-07-09', date_end: '2027-07-11', period: '2e week-end de juillet', city: 'Brest', capacity: 5000, pricing: 'Payant', price_avg: 32 },
    { id: 'ta-e3', structure_id: 'ta-s2', kind: 'Événement', name: 'Beta Off', pricing: 'Gratuit', notes: 'Scène gratuite du centre-ville' },
    ...[1, 2, 3].map(i => ({ id: 'ta-x' + i, structure_id: 'ta-s3', kind: 'Salle', name: 'Club Gamma ' + i, capacity: 100 * i })),
    { id: 'ta-je1', structure_id: 'ta-j1', kind: 'Salle', name: 'Grande salle', capacity: 300 }, { id: 'ta-je2', structure_id: 'ta-j2', kind: 'Salle', name: 'Grande salle', capacity: 900 },
  ],
};

test('essai 2 — transfert : export d’un espace A, réimport TEL QUEL dans un espace B vide, données et rattachements identiques ; rejeu sans doublon', async ({ page }) => {
  const ctx = await openApp(page);
  // ── espace A : export pour transfert (toute la liste + contacts sans structure) ──
  await espace(page, A);
  const vueA = await vue(page);
  await page.locator('[data-act=exportTransfert]').click();
  const m = page.locator('#modal');
  await expect(m).toContainText('5 structures');
  await expect(m.locator('input[name=sans_structure]')).toBeChecked();
  const [dl] = await Promise.all([page.waitForEvent('download'), m.locator('.modal-foot .btn.primary').click()]);
  const fichier = test.info().outputPath('Essai 2 - transfert espace A.xlsx');
  await dl.saveAs(fichier);
  if (DIR) copyFileSync(fichier, `${DIR}/Essai 2 - transfert espace A.xlsx`);
  // le fichier : même format que le modèle, une ligne par structure, tous les contacts (5 blocs pour Gamma) et lieux, réf. masquées
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(fichier));
  const ws = wb.getWorksheet('Structures et contacts'), tete = ws.getRow(1).values.slice(1);
  expect(tete.filter(h => / — Prénom$/.test(h)).length, 'autant de blocs Contact que nécessaire').toBe(5);
  expect(tete.filter(h => / — Nom$/.test(h) && /^Salle ou festival/.test(h)).length).toBe(3);
  const tech = tete.map((h, i) => [h, i + 1]).filter(([h]) => /Réf\. transfert/.test(h));
  expect(tech.length, '5 contacts + la réf. de la structure').toBe(6);
  expect(tech.every(([, i]) => ws.getColumn(i).hidden), 'colonnes techniques masquées').toBe(true);
  expect(ws.actualRowCount, '5 structures + 2 contacts sans structure + en-tête').toBe(8);
  expect(tete.filter(h => /^Administratif — /.test(h)).length, 'informations administratives (dont TVA)').toBeGreaterThan(10);
  expect(tete).toEqual(expect.arrayContaining(['Notes de la structure', 'Jauge 1', 'Jauge 2', 'Tarification', 'Région', 'Latitude', 'Longitude', 'Administratif — N° TVA intracommunautaire']));
  // ── espace B (vide) : import du fichier tel quel ──
  await espace(page);
  await ouvrirImport(page);
  await deposer(page, fichier, 'Essai 2 - transfert espace A.xlsx');
  await expect(zone(page)).toContainText('Prévisualisation');
  await expect(zone(page)).not.toContainText('À vérifier');
  await expect(zone(page)).not.toContainText('Rejetée');
  await expect(zone(page)).not.toContainText('Types de structure nouveaux');
  // bilan : contacts comptés une fois (fiches uniques), rattachements à part
  const lignesBilan = await zone(page).locator('table').first().locator('tbody tr').evaluateAll(trs => trs.map(tr => [...tr.cells].map(td => td.textContent.trim())));
  expect(lignesBilan).toEqual([['Structures', '5'], ['Contacts (fiches)', String(A.contacts.length)], ['Rattachements', String(A.contact_structures.length)], ['Salles / Festivals', String(A.structure_events.length)]]);
  await garder(page, 'Essai 2 - prévisualisation espace B');
  await brevoSimule(page);
  await importer(page);
  await garder(page, 'Essai 2 - récapitulatif espace B');
  const vueB = await vue(page);
  expect(vueB.structures).toEqual(vueA.structures);
  expect(vueB.contacts).toEqual(vueA.contacts);
  expect(vueB.rattachements).toEqual(vueA.rattachements);
  expect(vueB.lieux).toEqual(vueA.lieux);
  const db = await page.evaluate(() => window.__DB);
  const lou = db.contacts.filter(c => c.display_name === 'Lou Deuxfois'), max = db.contacts.filter(c => c.display_name === 'Max Sansmail');
  expect([lou.length, max.length], 'une seule fiche chacun').toEqual([1, 1]);
  expect(db.contact_structures.filter(l => l.contact_id === lou[0].id).length, 'Lou : trois structures (dont une jumelle)').toBe(3);
  expect(db.contact_structures.filter(l => l.contact_id === max[0].id).length, 'Max (sans e-mail) : deux structures').toBe(2);
  // deux structures identiques : chacune ses propres contacts, lieux et informations administratives
  const jumelles = b => b.structures.filter(x => x.name === 'Salle Jumelle').map(x => [x.admin?.legal_name, b.contact_structures.filter(l => l.structure_id === x.id).map(l => b.contacts.find(c => c.id === l.contact_id).display_name + ' (' + l.role + ')').sort(),
    b.structure_events.filter(e => e.structure_id === x.id).map(e => e.name + ' ' + e.capacity)]).sort((a, c) => a[0].localeCompare(c[0]));
  expect(jumelles(db)).toEqual([['Association Jumelle Nord', ['Nora Nord (Programmation)'], ['Grande salle 300']], ['SARL Jumelle Sud', ['Lou Deuxfois (Conseil)', 'Sacha Sud (Régie)'], ['Grande salle 900']]]);
  // ── rejeu dans B : aucun doublon, aucune écriture ──
  await zone(page).locator('[data-imp=autre]').click();
  const n0 = await ecritures(page);
  await deposer(page, fichier, 'Essai 2 - transfert espace A.xlsx');
  await expect(zone(page).locator('table').first()).toContainText('Déjà à jour');
  await expect(zone(page).locator('table').first()).not.toContainText('Création');
  await expect(page.locator('#modal .modal-foot .btn.primary')).toHaveText('Rien à importer');
  expect(await zone(page).locator('table').first().locator('tbody tr').evaluateAll(trs => trs.map(tr => [...tr.cells].map(td => td.textContent.trim()))))
    .toEqual([['Structures', '5'], ['Contacts (fiches)', String(A.contacts.length)], ['Rattachements', String(A.contact_structures.length)], ['Salles / Festivals', String(A.structure_events.length)]]);
  await expect(zone(page).locator('table').first().locator('thead')).toHaveText(/Élément\s*Déjà à jour/);
  await garder(page, 'Essai 2 - rejeu espace B');
  expect(await ecritures(page)).toBe(n0);
  expect(await vue(page)).toEqual(vueB);
  expectClean(ctx);
});

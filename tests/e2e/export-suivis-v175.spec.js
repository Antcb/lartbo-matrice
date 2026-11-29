// v1.75 — point 06 : export Excel des suivis depuis Suivi › Exporter (données FICTIVES de la fausse base).
// Filtres actifs repris, téléchargement direct du .xlsx (sans aperçu), une ligne par personne de la structure destinataire ou en copie
// d'un mail lié (une fois par suivi), sinon une ligne avec le contact de repli (étoilé, programmation, direction, première adresse).
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openApp, expectClean } from './helpers.js';

async function preparer(page, { status = '', recherche = '', luc = false } = {}) {
  await page.evaluate(async ({ st, recherche, luc }) => {
    const { S } = await import('./js/state.js'); const app = await import('./js/app.js');
    const ajout = {
      // fiche de « Salle Exemple » : Paul (accueil, première adresse), Jean (directeur), Camille (programmation)
      contacts: [
        { id: 'ct-2', display_name: 'Jean Directeur', email: 'jean@example.com', phone: '01 00 00 00 02', roles: ['Directeur'] },
        { id: 'ct-3', display_name: 'Paul Accueil', email: 'paul@example.com', email_2: 'paul.bis@example.com', roles: ['Accueil'] },
      ],
      contact_structures: [{ contact_id: 'ct-3', structure_id: 'st-1' }, { contact_id: 'ct-2', structure_id: 'st-1' }],
      prospects: [
        // pr-1 : mail de prospection à Paul, mail importé de Jean (expéditeur) avec Camille en copie, message synchronisé à Camille, Paul en copie
        // pr-2 : même structure, aucun mail → programmation (Camille) avant la direction et la première adresse
        { id: 'pr-2', name: 'Suivi', project_ids: ['art-a'], project_id: 'art-a', structure_id: 'st-1', status: 'Option', venue: 'Grande salle' },
        { id: 'pr-3', name: 'Suivi', project_ids: ['art-b'], project_id: 'art-b', structure_id: 'st-1', status: 'Interest' },   // autre artiste
        { id: 'pr-4', name: 'Suivi', project_ids: ['art-a'], project_id: 'art-a', structure_id: 'st-1', status: 'Closed' },     // clos, masqué
        { id: 'pr-5', name: 'Suivi', project_ids: ['art-a'], project_id: 'art-a', structure_id: 'st-2', status: 'Mailed' },     // aucun contact
        // pr-6 : mail d'une date (boucle communication) envoyé depuis la Matrice à Jean → sa ligne, pas le repli
        { id: 'pr-6', name: 'Suivi', project_ids: ['art-a'], project_id: 'art-a', structure_id: 'st-1', status: 'Mailed' },
      ],
      prospect_logs: [{ id: 'lg-3', prospect_id: 'pr-1', date: '2026-11-02', kind: 'Mail', import_key: 'msgid:<x@example.com>',
        body: 'Reçu — **Réponse**\n**De :** Jean <jean@example.com> · **À :** Anthony <anthony@lartboristerie.com> · **Cc :** Camille <camille@example.com>\n\nBonjour' },
        { id: 'lg-4', prospect_id: 'pr-6', date: '2026-11-03', kind: 'Mail', contact_name: 'jean@example.com', body: '**Boucle communication envoyée** · Salle Exemple\n**Objet :** Boucle com\n\nBonjour' },
        { id: 'lg-5', prospect_id: 'pr-6', date: '2026-11-04', kind: 'Mail', contact_name: 'paul@example.com', body: '**Prospection _(brouillon, pas encore envoyé)_** · Artiste Alpha\n**Objet :** Brouillon' }],
      mail_messages: [{ id: 'mm-1', thread_id: 'th-x', mailbox: 'anthony', prospect_log_id: 'lg-2', to_addrs: ['Camille <camille@example.com>'], cc_addrs: ['PAUL@example.com'] }],
    };
    for (const db of [window.__DB, S.db]) {
      for (const [t, rows] of Object.entries(ajout)) db[t] = [...(db[t] || []), ...JSON.parse(JSON.stringify(rows))];
      Object.assign(db.prospects.find(p => p.id === 'pr-1'), { mail_to: 'Paul <paul@example.com>', project_ids: ['art-a'] });
      Object.assign(db.contacts.find(c => c.id === 'ct-1'), { phone: '06 00 00 00 01' });
      // ordre de la fiche : Paul, Jean, Camille
      // directeur technique placé avant le directeur ; programmation retirée (repli « Direction » à départager)
      if (luc && !db.contacts.some(c => c.id === 'ct-4')) {
        db.contacts.push({ id: 'ct-4', display_name: 'Luc Technique', email: 'luc@example.com', roles: ['Directeur adjoint technique'] },
          { id: 'ct-6', display_name: 'Max Régie', email: 'max@example.com', roles: ['Directeur-technique'] },
          { id: 'ct-5', display_name: 'Inès Assistante', email: 'ines@example.com', roles: ['Assistante à la direction'] });
        db.contact_structures.push({ contact_id: 'ct-4', structure_id: 'st-1' }, { contact_id: 'ct-5', structure_id: 'st-1' }, { contact_id: 'ct-6', structure_id: 'st-1' });
        db.contacts.find(c => c.id === 'ct-1').roles = ['Accueil'];
        db.contacts.find(c => c.id === 'ct-3').email = ''; db.contacts.find(c => c.id === 'ct-3').email_2 = '';
      }
      db.contact_structures.sort((a, b) => ['ct-3', 'ct-4', 'ct-5', 'ct-6', 'ct-2', 'ct-1'].indexOf(a.contact_id) - ['ct-3', 'ct-4', 'ct-5', 'ct-6', 'ct-2', 'ct-1'].indexOf(b.contact_id));
    }
    const { touch } = await import('./js/state.js'); for (const t of ['contacts', 'contact_structures', 'prospects', 'prospect_logs']) touch(t);
    S.projects = ['art-a']; S.search.prospects = recherche; S.suiviStatus = st; S.showClosed = false; S.suiviPage = null;
    window.__calls.length = 0;
    app.go('prospects'); app.render();
  }, { st: status, recherche, luc });
  await page.locator('[data-act="exportSuivis"]').first().click();
  return page.locator('#modal');
}

async function lireXlsx(page, d) {
  const b64 = readFileSync(await d.path()).toString('base64');
  return page.evaluate(async b => {
    const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer);
    const ws = wb.worksheets[0], out = [];
    ws.eachRow((r, i) => { if (i >= 6) out.push(r.values.slice(1).map(v => v ?? '')); });
    return out;
  }, b64);
}

test('Exporter : filtres repris, .xlsx direct, destinataires et copies dédoublonnés, repli par priorité', async ({ page }) => {
  const ctx = await openApp(page);
  const dlg = await preparer(page);
  // filtres actifs repris : artiste Alpha seul, statuts ouverts (clos non affichés)
  const coches = async k => dlg.locator(`input[name="${k}"]:checked`).evaluateAll(l => l.map(i => i.value));
  expect(await coches('artistes')).toEqual(['art-a']);
  expect(await coches('statuses')).toEqual(['Mailed', 'Interest', 'Option']);
  await expect(dlg.locator('[name="format"]'), 'Excel seulement').toHaveCount(0);
  const telechargement = page.waitForEvent('download');
  await dlg.getByRole('button', { name: 'Télécharger' }).click();
  const d = await telechargement;
  expect(d.suggestedFilename()).toMatch(/Suivis Artiste Alpha\.xlsx$/);
  const t = await lireXlsx(page, d);
  expect(t[0]).toEqual(['Nom de la structure', 'Nom du festival ou de la salle', 'Ville', 'Département', 'Pays', 'Statut', 'Personne concernée',
    'Mail de la personne concernée', 'Téléphone de la personne concernée', 'Artiste concerné']);
  const lignes = t.slice(1).map(r => [r[0], r[5], r[6], r[7], r[8], r[9]]);
  expect(lignes.length, 'pr-3 (autre artiste) et pr-4 (clos) exclus').toBe(5);
  // pr-6 : destinataire du mail envoyé depuis la date (Jean) ; le brouillon à Paul ne compte pas
  expect(lignes.filter(r => r[1] === 'Mail envoyé' && r[0] === 'Salle Exemple')).toEqual([['Salle Exemple', 'Mail envoyé', 'Jean Directeur', 'jean@example.com', '01 00 00 00 02', 'Artiste Alpha']]);
  // Festival Fictif (pr-5) : aucun contact → une ligne, champs de contact vides, structure renseignée
  expect(lignes).toContainEqual(['Festival Fictif', 'Mail envoyé', '', '', '', 'Artiste Alpha']);
  // pr-1 : Paul (À du mail de prospection et Cc du message, deux fois) et Camille (Cc du .eml et À du message) une seule fois chacun ;
  // Jean, expéditeur du .eml, n'est pas destinataire
  const pr1 = lignes.filter(r => r[1] === 'Intérêt');
  expect(pr1).toEqual([['Salle Exemple', 'Intérêt', 'Paul Accueil', 'paul@example.com', '', 'Artiste Alpha'],
    ['Salle Exemple', 'Intérêt', 'Camille Exemple', 'camille@example.com', '06 00 00 00 01', 'Artiste Alpha']]);
  // pr-2 : aucun mail → une ligne, la programmatrice avec adresse, avant le directeur et la première adresse de la fiche (Paul)
  expect(lignes.filter(r => r[1] === 'Option')).toEqual([['Salle Exemple', 'Option', 'Camille Exemple', 'camille@example.com', '06 00 00 00 01', 'Artiste Alpha']]);
  expect(t.slice(1).find(r => r[5] === 'Option')[1], 'nom de la salle du suivi').toBe('Grande salle');
  expect(t.slice(1).find(r => r[5] === 'Option').slice(2, 5)).toEqual(['Villeexemple', '75', 'France']);
  // lecture seule : aucune écriture
  expect(await page.evaluate(() => window.__calls.filter(c => c.op !== 'select').length)).toBe(0);
  expectClean(ctx);
});

test('Exporter : statut filtré repris ; sans statut ou artiste coché, rien ne se télécharge', async ({ page }) => {
  const ctx = await openApp(page);
  const dlg = await preparer(page, { status: 'Mailed' });
  expect(await dlg.locator('input[name="statuses"]:checked').evaluateAll(l => l.map(i => i.value))).toEqual(['Mailed']);
  let telecharge = false; page.on('download', () => { telecharge = true; });
  await dlg.locator('input[name="statuses"][value="Mailed"]').uncheck({ force: true });
  await dlg.getByRole('button', { name: 'Télécharger' }).click();
  await expect(page.locator('.toast').last()).toContainText('Coche au moins un statut');
  await dlg.locator('input[name="statuses"][value="Mailed"]').check({ force: true });
  await dlg.locator('input[name="artistes"][value="art-a"]').uncheck({ force: true });
  await dlg.getByRole('button', { name: 'Télécharger' }).click();
  await expect(page.locator('.toast').last()).toContainText('Coche au moins un artiste');
  expect(telecharge).toBe(false);
  expectClean(ctx);
});

test('Projet › Suivis › Exporter : artiste du projet, sans choix d’artiste, fichier direct', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page);
  await page.keyboard.press('Escape');
  await page.evaluate(async () => { const { exportSuivis } = await import('./js/forms.js'); exportSuivis('art-b'); });
  const dlg = page.locator('#modal');
  await expect(dlg).toContainText('Exporter les suivis — Artiste Bêta');
  await expect(dlg.locator('input[name="artistes"]')).toHaveCount(0);
  const telechargement = page.waitForEvent('download');
  await dlg.getByRole('button', { name: 'Télécharger' }).click();
  const t = await lireXlsx(page, await telechargement);
  // pr-3 (Artiste Bêta) : aucun mail → programmation (Camille)
  expect(t.slice(1).map(r => [r[0], r[5], r[6], r[9]])).toEqual([['Salle Exemple', 'Intérêt', 'Camille Exemple', 'Artiste Bêta']]);
  expectClean(ctx);
});

test('Recherche saisie dans Suivi : reprise dans la fenêtre et appliquée à l’export', async ({ page }) => {
  const ctx = await openApp(page);
  const dlg = await preparer(page, { recherche: 'bourg-test' });
  await expect(dlg.locator('[name="recherche"]')).toHaveValue('bourg-test');
  const telechargement = page.waitForEvent('download');
  await dlg.getByRole('button', { name: 'Télécharger' }).click();
  const t = await lireXlsx(page, await telechargement);
  expect(t.slice(1).map(r => r[0])).toEqual(['Festival Fictif']);
  expectClean(ctx);
});

test('Repli « Direction » : ni « Directeur adjoint technique », ni « Directeur-technique », ni « Assistante à la direction » ; destinataires, ils restent exportés', async ({ page }) => {
  const ctx = await openApp(page);
  const dlg = await preparer(page, { luc: true });
  // pr-6 envoyé à Luc et Inès en plus de Jean : tous trois exportés
  await page.evaluate(async () => {
    const { S, touch } = await import('./js/state.js');
    for (const db of [window.__DB, S.db]) db.prospect_logs.find(l => l.id === 'lg-4').contact_name = 'jean@example.com, luc@example.com, ines@example.com, max@example.com';
    touch('prospect_logs');
  });
  const telechargement = page.waitForEvent('download');
  await dlg.getByRole('button', { name: 'Télécharger' }).click();
  const t = (await lireXlsx(page, await telechargement)).slice(1);
  // pr-2 (aucun mail, plus de programmation) : le directeur, pas le directeur technique ni l'assistante placés avant lui
  expect(t.filter(r => r[5] === 'Option').map(r => [r[6], r[7]])).toEqual([['Jean Directeur', 'jean@example.com']]);
  expect(t.filter(r => r[5] === 'Mail envoyé' && r[0] === 'Salle Exemple').map(r => r[6])).toEqual(['Luc Technique', 'Inès Assistante', 'Max Régie', 'Jean Directeur']);
  expectClean(ctx);
});

test('Recherche : même filtre qu’à l’écran (mot du résumé)', async ({ page }) => {
  const ctx = await openApp(page);
  const dlg = await preparer(page, { recherche: 'fictif' });
  const ecran = await page.locator('[data-search="prospects"]').inputValue();
  expect(ecran).toBe('fictif');
  const telechargement = page.waitForEvent('download');
  await dlg.getByRole('button', { name: 'Télécharger' }).click();
  // « fictif » : structure Festival Fictif (pr-5) et résumé « Échange fictif » (pr-1), comme la liste de Suivi
  expect([...new Set((await lireXlsx(page, await telechargement)).slice(1).map(r => r[0] + ' / ' + r[5]))].sort()).toEqual(['Festival Fictif / Mail envoyé', 'Salle Exemple / Intérêt']);
  expectClean(ctx);
});

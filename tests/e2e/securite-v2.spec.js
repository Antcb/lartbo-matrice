// Chantier v2 — §15 à §18 du cahier des charges du 03/12/2026 : profils et droits, double authentification, historique, corbeille. Données FICTIVES.
import { test, expect } from '@playwright/test';
import { preparePage, openApp, expectClean } from './helpers.js';

test('Profil restreint : onglets non autorisés masqués (la base applique les mêmes droits)', async ({ page }) => {
  const ctx = await preparePage(page);
  await page.addInitScript(() => { window.__DROITS = { modules: { tournees: ['consultation'], booking: ['consultation'] }, financier: false, administratif: false, projets: null, profil: 'Technicien' }; });
  await page.goto('/index.html');
  await expect(page.locator('nav.tabs')).toBeVisible();
  const onglets = await page.locator('nav.tabs [data-view]').evaluateAll(b => b.map(x => x.dataset.view));
  expect(onglets).toEqual(['booking', 'prospects', 'tournees']);
  expectClean(ctx);
});

test('Administrateur : profil créé depuis un profil type, attribué à un compte avec ajustement ; sans profil, tous les onglets', async ({ page }) => {
  const ctx = await openApp(page);
  expect(await page.locator('nav.tabs [data-view]').count()).toBeGreaterThan(12);
  await page.evaluate(async () => (await import('./js/app.js')).go('settings'));
  const panel = page.locator('#securite-panel'), m = page.locator('#modal');
  await expect(panel).toContainText('aucun profil : un compte sans profil n’a aucun droit');
  await panel.getByRole('button', { name: 'Nouveau profil' }).click();
  await m.locator('[name=modele]').selectOption('booking');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  const profils = await page.evaluate(() => JSON.parse(JSON.stringify(window.__DB.profils)));
  expect(profils[0]).toMatchObject({ cle: 'booking', nom: 'Booking', droits: { financier: false, administratif: false } });
  expect(profils[0].droits.modules.booking).toEqual(['consultation', 'creation', 'modification', 'export', 'validation']);   // A31 : Valider = confirmer une date
  const ligne = panel.locator('[data-compte-droits]').first();
  await ligne.getByRole('button', { name: 'Modifier' }).click();
  await m.locator('[name=profil_id]').selectOption({ index: 1 });
  await m.locator('input[name=plus_booking][value=suppression]').check({ force: true });
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(JSON.stringify(window.__DB.utilisateur_profils))[0]?.ajustements)).toEqual({ ajouts: { booking: ['suppression'] }, retraits: {} });
  await expect(panel.locator('[data-compte-droits]').first()).toContainText('Booking');
  expectClean(ctx);
});

// Décisions du 04/12/2026 (A30, A31, A34, comptes sans profil)
test('Compte de l’équipe sans profil (réponse de la base) : aucun onglet de données', async ({ page }) => {
  const ctx = await preparePage(page);
  await page.addInitScript(() => { window.__DROITS = { modules: {}, financier: false, administratif: false, projets: [], sans_projet: false, profil: null }; });
  await page.goto('/index.html');
  await expect(page.locator('nav.tabs')).toBeVisible();
  expect(await page.locator('nav.tabs [data-view]').count()).toBe(0);
  expectClean(ctx);
});

test('A34 : « Paramètres opérationnels » sans le droit Réglages : seulement ses préférences et Véhicules et carburant', async ({ page }) => {
  const ctx = await preparePage(page);
  await page.addInitScript(() => { window.__DROITS = { modules: { booking: ['consultation'], parametres: ['consultation', 'modification'] }, financier: false, administratif: false, projets: null, profil: 'Booking terrain' }; });
  await page.goto('/index.html');
  await expect(page.locator('nav.tabs')).toBeVisible();
  await page.evaluate(async () => (await import('./js/app.js')).go('settings'));
  await expect(page.locator('#vehicules-panel')).toBeVisible();
  await expect(page.locator('#securite-panel')).toHaveCount(0);
  await expect(page.getByText('Pourcentages par défaut')).toHaveCount(0);
  expectClean(ctx);
});

test('A30 : profil limité à des projets, case « éléments sans projet » enregistrée', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => (await import('./js/app.js')).go('settings'));
  const panel = page.locator('#securite-panel'), m = page.locator('#modal');
  await panel.getByRole('button', { name: 'Nouveau profil' }).click();
  await m.locator('[name=modele]').selectOption('');
  await m.locator('[name=nom]').fill('Booking P1');
  await m.locator('input[name=booking][value=consultation]').check({ force: true });
  await m.locator('input[name=projets]').first().check({ force: true });
  await m.locator('[name=sans_projet]').check();
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  const p = await page.evaluate(() => JSON.parse(JSON.stringify(window.__DB.profils)).find(x => x.nom === 'Booking P1'));
  expect([p.droits.sans_projet, p.droits.projets.length]).toEqual([true, 1]);
  expectClean(ctx);
});

test('A31 : confirmer une date sans accès financier — lignes créées par la base, suite financière mise en attente, aucun montant affiché', async ({ page }) => {
  const ctx = await preparePage(page);
  await page.addInitScript(() => { window.__DROITS = { modules: { booking: ['consultation', 'creation', 'modification', 'validation'], production: ['consultation'], projets: ['consultation'] }, financier: false, administratif: false, projets: null, profil: 'Booking' }; });
  await page.goto('/index.html');
  await expect(page.locator('nav.tabs')).toBeVisible();
  await page.evaluate(() => import('./js/app.js').then(m => m.go('booking')));
  await page.locator('.gig[data-id="sh-2"] .what').click();
  await page.locator('#fld-status').selectOption('Confirmée Salle');
  await page.locator('#modal button[type=submit]').click();
  const m = page.locator('#modal');
  await expect(m).toContainText('Les lignes de facturation sont créées automatiquement');
  await expect(m).not.toContainText('Cachet HT');
  await m.getByRole('button', { name: 'Compris' }).click();
  await expect.poll(() => page.evaluate(() => window.__DB.shows.find(s => s.id === 'sh-2'))).toMatchObject({ status: 'Confirmée Salle', confirmation_a_finaliser: true });
  expect(await page.evaluate(() => window.__calls.filter(c => c.table === 'budget_lines' && c.op !== 'select').length), 'budget type : attend une personne qui a l’accès financier').toBe(0);
  expectClean(ctx);
});

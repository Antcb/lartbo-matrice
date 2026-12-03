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
  await expect(panel).toContainText('aucun : chaque compte a tous les droits');
  await panel.getByRole('button', { name: 'Nouveau profil' }).click();
  await m.locator('[name=modele]').selectOption('booking');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  const profils = await page.evaluate(() => JSON.parse(JSON.stringify(window.__DB.profils)));
  expect(profils[0]).toMatchObject({ cle: 'booking', nom: 'Booking', droits: { financier: false, administratif: false } });
  expect(profils[0].droits.modules.booking).toEqual(['consultation', 'creation', 'modification', 'export']);
  const ligne = panel.locator('[data-compte-droits]').first();
  await ligne.getByRole('button', { name: 'Modifier' }).click();
  await m.locator('[name=profil_id]').selectOption({ index: 1 });
  await m.locator('input[name=plus_booking][value=suppression]').check({ force: true });
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(JSON.stringify(window.__DB.utilisateur_profils))[0]?.ajustements)).toEqual({ ajouts: { booking: ['suppression'] }, retraits: {} });
  await expect(panel.locator('[data-compte-droits]').first()).toContainText('Booking');
  expectClean(ctx);
});

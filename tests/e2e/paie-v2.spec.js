// Chantier v2 — §76 à §81 du cahier des charges du 03/12/2026 : embauches et paie (Movinmotion). Données FICTIVES.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

test('Embauches et paie : récapitulatif, manquants, rémunération, suivi, export, import des coûts définitifs', async ({ page }) => {
  const ctx = await openApp(page);
  const Y = new Date().getFullYear();
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('shows', { id: 'pa-s', project_id: 'art-a', date: `${y}-06-13`, venue: 'Salle Exemple', city: 'Villeexemple', status: 'Confirmée Salle', contract_type: 'Production', prod_mode: 'production' });
    put('employees', { id: 'pa-e', first_name: 'Alex', last_name: 'Fictif', email: 'alex@exemple.invalid', active: true, info: {} });
    put('budget_lines', { id: 'pa-l1', show_id: 'pa-s', project_id: 'art-a', category: 'Staff', employee_id: 'pa-e', label: 'Musicien', forecast: 420 });
    put('budget_lines', { id: 'pa-l2', show_id: 'pa-s', project_id: 'art-a', category: 'Staff', pay_mode: 'facture', label: 'Ingé son', amount: 300 });
    ['shows', 'employees', 'budget_lines'].forEach(touch); S.tab.sal = 'paie'; (await import('./js/app.js')).go('employees'); }, Y);
  const l1 = page.locator('[data-paie-ligne="pa-l1"]');
  await expect(l1).toContainText('N° de sécurité sociale');                       // informations manquantes du questionnaire RH
  await expect(page.locator('[data-paie-ligne="pa-l2"]')).toContainText('sur facture (aucun bulletin)');
  await l1.getByRole('button', { name: 'Rémunération' }).click();
  const m = page.locator('#modal'); await m.locator('[name=paie_unites]').fill('2'); await m.locator('[name=paie_taux]').fill('150'); await m.locator('button[type=submit]').click();
  await expect(page.locator('[data-paie-ligne="pa-l1"]')).toContainText('300,00');
  await page.locator('[data-paie-ligne="pa-l1"] select').selectOption('embauche');
  await expect.poll(() => page.evaluate(() => window.__DB.budget_lines.find(l => l.id === 'pa-l1').paie_statut)).toBe('embauche');
  const dl = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export pour Movinmotion' }).click(); const f = await dl;
  const csv = await (await import('node:fs/promises')).readFile(await f.path(), 'utf8');
  expect(csv).toContain('MATRICE-pa-l1'); expect(csv).not.toContain('MATRICE-pa-l2');
  await page.locator('input[data-change=paieImport]').setInputFiles({ name: 'couts.csv', mimeType: 'text/csv', buffer: Buffer.from('Référence;Coût employeur\nMATRICE-pa-l1;431,27\nINCONNUE;10\n') });
  await page.locator('dialog.ask button', { hasText: 'Mettre à jour' }).click();
  await expect.poll(() => page.evaluate(() => window.__DB.budget_lines.find(l => l.id === 'pa-l1').amount)).toBe(431.27);
  expectClean(ctx);
});

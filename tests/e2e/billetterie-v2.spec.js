// Chantier v2 — §23 à §29 : billetterie (relevés, évolution, recette estimée ou ventilée, reprise dans le budget, frais, encaissements,
// import CSV avec doublons). Données FICTIVES.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const Y = new Date().getFullYear();
const SHOW = { id: 'bt-1', project_id: 'art-a', structure_id: 'st-1', venue: 'Salle Billets', city: 'Villeexemple', date: `${Y}-12-20`, status: 'Confirmée Salle',
  contract_type: 'Production', prod_mode: 'production', capacity: 320, break_even: 240, ticketing_enabled: true,
  production: { invitations: 20, tickets: [{ label: 'Plein tarif', qty: 200, price: 25 }, { label: 'Tarif réduit', qty: 100, price: 15 }] } };
async function seed(page) {
  await page.evaluate(async s => { const { S, touch } = await import('./js/state.js');
    window.__DB.shows.push(structuredClone(s)); S.db.shows.push(structuredClone(s)); touch('shows');
    const app = await import('./js/app.js'); app.go('ticketing'); S.tab['fold:bil-bt-1'] = true; app.render(); }, SHOW);
}
const db = (page, t) => page.evaluate(t => structuredClone(window.__DB[t] || []), t);
const jour = async (m, v) => { const t = m.locator('.dt:has(input.dt-val[name=releve_le]) input.dt-txt'); await t.fill(v); await t.blur();
  await expect(m.locator('input.dt-val[name=releve_le]')).toHaveValue(v.split('/').reverse().join('-')); };   // date prise avant l'enregistrement (essai stable sous charge)
const bloc = page => page.locator('[data-billetterie="bt-1"]');

test('Relevé global (recette estimée) puis ventilé : évolution, indicateurs, reprise dans le budget de production', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await expect(bloc(page)).toContainText('Aucun relevé');
  await bloc(page).getByRole('button', { name: 'Nouveau relevé' }).click();
  const m = page.locator('#modal');
  await jour(m, `01/12/${Y}`);
  await m.locator('[name=total_vendus]').fill('120');
  await m.locator('button[type=submit]').click();
  await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'ticket_releves')).length).toBe(1);
  await expect(bloc(page)).toContainText('Recette brute estimée');
  await expect(bloc(page)).toContainText('2 600,40');   // 120 × prix moyen prévisionnel 21,67 €
  // budget : relevé global → pas de billets vendus par tarif (estimation seulement), total repris
  expect((await db(page, 'shows')).find(s => s.id === 'bt-1').tickets_sold).toBe(120);
  // relevé ventilé une semaine plus tard
  await bloc(page).getByRole('button', { name: 'Nouveau relevé' }).click();
  await m.locator('[name=total_vendus]').fill('190');
  await m.locator('[name=invitations]').fill('12');
  await m.locator('[name=t_0]').fill('130'); await m.locator('[name=t_1]').fill('60');
  await jour(m, `08/12/${Y}`);
  await m.locator('button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'ticket_releves')).length).toBe(2);
  await expect(bloc(page)).toContainText('Recette brute');
  await expect(bloc(page)).toContainText('4 150,00');
  await expect(bloc(page).locator('[data-releves] tbody tr').first()).toContainText('+70');
  await expect(bloc(page)).toContainText('Reste pour le break');
  const prod = (await db(page, 'shows')).find(s => s.id === 'bt-1').production;
  expect(prod.tickets.map(t => t.real_qty)).toEqual([130, 60]);
  expect(prod.real_invitations).toBe(12);
  expectClean(ctx);
});

test('Frais et encaissements : vendu ≠ encaissé ; annulation d’un relevé avec motif ; import CSV avec doublons', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const r = { id: 'rl-1', show_id: 'bt-1', releve_le: `${y}-12-08`, total_vendus: 190, invitations: 12, par_tarif: { 0: 130, 1: 60 }, source: 'saisie', corrections: [] };
    window.__DB.ticket_releves.push(structuredClone(r)); S.db.ticket_releves.push(structuredClone(r)); touch('ticket_releves'); (await import('./js/app.js')).render(); }, Y);
  await bloc(page).getByRole('button', { name: 'Frais et encaissements' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=frais_pct]').fill('2');
  await m.locator('[name=enc_montant]').fill('1000');
  await m.locator('[name=enc_origine]').fill('Plateforme fictive');
  await m.locator('button[type=submit]').click();
  await expect(bloc(page)).toContainText('Encaissé');
  await expect(bloc(page)).toContainText('reste à recevoir 3 067,00');   // 4 150 − 83 de frais − 1 000 encaissés
  // annulation : motif obligatoire, jamais effacé
  await bloc(page).locator('[data-act=releveAnnuler]').click();
  await page.locator('dialog.ask input, dialog.ask textarea').first().fill('Erreur de saisie');
  await page.locator('dialog.ask button', { hasText: 'Annuler le relevé' }).click();
  await expect.poll(async () => (await db(page, 'ticket_releves'))[0].annule_motif).toBe('Erreur de saisie');
  await expect(bloc(page)).toContainText('Aucun relevé');
  // import CSV : un nouveau relevé, un doublon du fichier, une date introuvable
  await page.evaluate(() => { const orig = document.createElement.bind(document); document.createElement = (t, o) => { const el = orig(t, o); if (t === 'input') window.__fileInput = el; return el; }; });
  await page.locator('[data-act=relevesImport]').click();
  const csv = `Date;Relevé le;Vendus;Invitations\n20/12/${Y};10/12/${Y};210;12\n20/12/${Y};10/12/${Y};211;12\n21/12/${Y};10/12/${Y};5;0\n`;
  await page.evaluate(async t => { const f = new File([t], 'releves.csv', { type: 'text/csv' }); const dt = new DataTransfer(); dt.items.add(f); window.__fileInput.files = dt.files; window.__fileInput.dispatchEvent(new Event('change')); }, csv);
  const t = page.locator('#modal [data-import-releves]');
  await expect(t).toContainText('Nouveau relevé'); await expect(t).toContainText('doublon dans le fichier'); await expect(t).toContainText('date introuvable');
  await page.locator('#modal button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'ticket_releves')).filter(r => r.source === 'import').map(r => r.total_vendus)).toEqual([210]);
  expectClean(ctx);
});

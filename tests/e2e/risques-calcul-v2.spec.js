// Chantier v2 — §6 des consignes du 05/12/2026 : risques de calcul, essais numérotés avec la valeur AVANT et APRÈS correction.
// Données FICTIVES. Base : tests/outils/risques-v219-pg.sh (C1 à C5 côté SQL) ; règles pures : tests/static (C1, C2, C4, C8).
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const Y = new Date().getFullYear();
async function seed(page, tables) {
  await page.evaluate(async t => {
    const { S, touch } = await import('./js/state.js');
    for (const [table, rows] of Object.entries(t)) {
      for (const r of rows) { window.__DB[table].push(structuredClone(r)); (S.db[table] ||= []).push(structuredClone(r)); }
      touch(table);
    }
  }, tables);
}
const openTab = (page, id, tab) => page.evaluate(async ([i, t]) => {
  const { S } = await import('./js/state.js'); const app = await import('./js/app.js');
  app.go('production'); S.openProd.clear(); S.openProd.add(i); S.tab['prod:' + i] = t; app.render();
}, [id, tab]);
const PROD = { project_id: 'art-a', structure_id: 'st-1', venue: 'Salle Témoin', city: 'Villeexemple', department: '75', status: 'Confirmée Salle', prod_mode: 'production',
  vat_rate: 5.5, id: 'rc-p', date: `${Y}-12-28`, contract_type: 'Production', fee_ht: 0, capacity: 600,
  production: { vat: 5.5, sacem_pct: 0, artbo_share: 100, tickets: [{ label: 'Plein', qty: 500, price: 21.1 }] },
  billetterie: { frais_fixe: 1, frais_pct: 0, frais_forfait: 50, frais_a_charge: 'organisateur' } };

test('§6 C3 : frais de billetterie à la charge de la production déduits du résultat, une seule fois (ligne « billetterie » prioritaire)', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page, { shows: [PROD], budget_lines: [{ id: 'rc-l1', show_id: 'rc-p', project_id: 'art-a', category: 'Salle', label: 'Location salle', forecast: 3000, sort: 1 }] });
  const calc = () => page.evaluate(async () => { const { productionBudget } = await import('./js/production-budget.js'), { byId } = await import('./js/selectors.js');
    const f = productionBudget(byId('shows', 'rc-p')); return { fees: f.ticketFees, result: f.result }; });
  // 500 billets × 21,10 = 10 550 TTC → 10 000 HT ; CNM 3,5 % = 350 → net 9 650 ; − 3 000 = 6 650 AVANT ; frais 500 × 1 + 50 = 550 → 6 100 APRÈS
  expect(await calc()).toEqual({ fees: 550, result: 6100 });
  await openTab(page, 'rc-p', 'budget');
  await expect(page.locator('[data-frais-billetterie]')).toContainText('550,00');
  // une ligne de budget « Gestion billetterie » renseignée porte déjà les frais : plus comptés deux fois
  await seed(page, { budget_lines: [{ id: 'rc-l2', show_id: 'rc-p', project_id: 'art-a', category: 'Salle', label: 'Gestion billetterie', forecast: 600, sort: 2 }] });
  expect(await calc()).toEqual({ fees: 0, result: 6650 - 600 });
  // frais payés par le public : hors résultat
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); for (const db of [S.db, window.__DB]) { db.budget_lines.splice(db.budget_lines.findIndex(l => l.id === 'rc-l2'), 1); db.shows.find(s => s.id === 'rc-p').billetterie.frais_a_charge = 'public'; } touch('shows'); touch('budget_lines'); });
  expect(await calc()).toEqual({ fees: 0, result: 6650 });
  expectClean(ctx);
});

test('§6 C5 / C8 : cachet inconnu → montants inconnus (jamais 0 €), avertissement ; TVA par défaut signalée', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page, { shows: [{ ...PROD, id: 'rc-q', contract_type: 'Cession', fee_ht: null, vat_rate: null, production: undefined, billetterie: undefined }],
    show_payments: [{ id: 'rc-a', show_id: 'rc-q', kind: 'acompte', pct: 30, sort: 1 }, { id: 'rc-s', show_id: 'rc-q', kind: 'solde', sort: 2 }] });
  const montants = () => page.evaluate(async () => { const { payAmount } = await import('./js/calc.js'), { byId } = await import('./js/selectors.js');
    return ['rc-a', 'rc-s'].map(id => payAmount(byId('show_payments', id))); });
  expect(await montants()).toEqual([null, null]);   // avant v2_19 : [0, 0]
  await openTab(page, 'rc-q', 'factures');
  await expect(page.locator('[data-cachet-inconnu]')).toBeVisible();
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); for (const db of [S.db, window.__DB]) db.shows.find(s => s.id === 'rc-q').fee_ht = 2000; touch('shows'); (await import('./js/app.js')).render(); });
  expect(await montants()).toEqual([600, 1400]);
  await expect(page.locator('[data-tva-defaut]').first()).toContainText('TVA par défaut 5,5 %');
  expectClean(ctx);
});

test('§6 C4 / C5 : dépense — prévu, engagé, réalisé, payé distincts ; estimation initiale gardée au premier réel', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page, { shows: [{ ...PROD, id: 'rc-r', contract_type: 'Cession', fee_ht: 3000, production: undefined, billetterie: undefined }],
    budget_lines: [{ id: 'rc-b1', show_id: 'rc-r', project_id: 'art-a', category: 'Technique', label: 'Régie', qty: 2, unit_cost: 150, sort: 1 },
      { id: 'rc-b2', show_id: 'rc-r', project_id: 'art-a', category: 'Technique', label: 'Son', forecast: 400, doc_number: 'DEV-1', sort: 2 },
      { id: 'rc-b3', show_id: 'rc-r', project_id: 'art-a', category: 'Technique', label: 'Lumière', forecast: 200, amount: 210, sort: 3 },
      { id: 'rc-b4', show_id: 'rc-r', project_id: 'art-a', category: 'Technique', label: 'Backline', forecast: 100, amount: 100, paid_at: `${Y - 1}-12-01`, sort: 4 },
      { id: 'rc-b5', show_id: 'rc-r', project_id: 'art-a', category: 'Autres', label: 'Divers', sort: 5 }] });
  const etats = () => page.evaluate(async () => { const { etatLigne } = await import('./js/budget.js'), { byId } = await import('./js/selectors.js');
    return ['rc-b1', 'rc-b2', 'rc-b3', 'rc-b4', 'rc-b5'].map(id => etatLigne(byId('budget_lines', id))); });
  expect(await etats()).toEqual(['prevu', 'engage', 'realise', 'paye', 'inconnu']);   // avant : prévu / pièce reçue / pièce reçue / payé / prévu
  // premier réel sur la ligne « 2 × 150 » : le prévu de 300 € est gardé (avant : il suivait la quantité ensuite)
  await page.evaluate(async () => { const { save } = await import('./js/data.js'); await save('budget_lines', 'rc-b1', { amount: 320 }); await save('budget_lines', 'rc-b1', { qty: 3 }); });
  const l = await page.evaluate(() => window.__DB.budget_lines.find(x => x.id === 'rc-b1'));
  expect([l.forecast, l.amount, l.qty]).toEqual([300, 320, 3]);
  expectClean(ctx);
});

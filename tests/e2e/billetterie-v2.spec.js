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
  // reprise dans le budget : enregistrée après le relevé (attente, jamais lue trop tôt)
  await expect.poll(async () => { const p = (await db(page, 'shows')).find(s => s.id === 'bt-1').production; return [p.tickets.map(t => t.real_qty), p.real_invitations]; }).toEqual([[130, 60], 12]);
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
  await expect(m.locator('[name=frais_pct]')).toBeEditable();
  await m.locator('[name=frais_pct]').fill('2');
  await m.locator('[name=enc_montant]').fill('1000');
  await m.locator('[name=enc_origine]').fill('Plateforme fictive');
  await expect(m.locator('[name=frais_pct]')).toHaveValue('2');   // (05/12) la fenêtre peut se redessiner à l'ouverture : saisie vérifiée avant l'envoi
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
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

test('R26 / R28 : sans break du contrat, break calculé (répartition prévue) signalé « calculé » ; résultats prévisionnel, actualisé, réel repris du budget', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async s => { const { S, touch } = await import('./js/state.js');
    const sh = {...structuredClone(s), break_even: null}; window.__DB.shows.push(structuredClone(sh)); S.db.shows.push(sh);
    const l = { id: 'bl-bt', show_id: 'bt-1', project_id: 'art-a', category: 'Salle', label: 'Location fictive', forecast: 3000 };
    window.__DB.budget_lines.push(structuredClone(l)); S.db.budget_lines.push(l); touch('shows'); touch('budget_lines');
    const app = await import('./js/app.js'); app.go('ticketing'); S.tab['fold:bil-bt-1'] = true; app.render(); }, SHOW);
  const attendu = await page.evaluate(async () => { const { breakRetenu } = await import('./js/break.js'); const { byId } = await import('./js/selectors.js');
    const { resultatsBilletterie } = await import('./js/billetterie.js'); const s = byId('shows', 'bt-1'); return { b: breakRetenu(s), r: resultatsBilletterie(s) }; });
  expect(attendu.b.calcule).toBe(true); expect(attendu.b.n).toBeGreaterThan(0); expect(attendu.b.n).toBeLessThanOrEqual(300);
  await expect(page.locator('[data-break-calcule]')).toHaveText(`calculé : ${attendu.b.n}`);
  const res = bloc(page).locator('[data-resultats]');
  await expect(res).toContainText('Résultat prévisionnel'); expect(attendu.r.previsionnel).not.toBeNull();
  await expect(res).toContainText('aucun relevé'); await expect(res).toContainText('budget réel incomplet');
  expect(attendu.r.actualise).toBeNull(); expect(attendu.r.reel).toBeNull();
  // relevé global de 150 billets : actualisé = prévu avec 150 billets répartis selon les quotas (coûts prévus)
  const act = await page.evaluate(async () => { const { S } = await import('./js/state.js'); const { byId } = await import('./js/selectors.js');
    const { resultatsBilletterie } = await import('./js/billetterie.js'); const { productionBudget } = await import('./js/production-budget.js');
    S.db.ticket_releves.push({ id: 'rl-x', show_id: 'bt-1', releve_le: new Date().toISOString().slice(0, 10), total_vendus: 150, invitations: 0 });
    const s = byId('shows', 'bt-1'), r = resultatsBilletterie(s);
    const q = productionBudget({...s, production: {...s.production, tickets: [{ label: 'Plein tarif', qty: 100, price: 25 }, { label: 'Tarif réduit', qty: 50, price: 15 }]}}).resultDl;
    (await import('./js/app.js')).render(); return { r, q }; });
  expect(act.r.actualiseEstime).toBe(true); expect(act.r.actualise).toBe(act.q);
  await expect(res).toContainText('billets vendus répartis selon les quotas');
  // break du contrat saisi : prioritaire, la mention « calculé » disparaît
  await page.evaluate(async () => { const { S } = await import('./js/state.js'); S.db.shows.find(s => s.id === 'bt-1').break_even = 150; (await import('./js/app.js')).render(); });
  await expect(page.locator('[data-break-calcule]')).toHaveCount(0);
  expectClean(ctx);
});

test('R24 : catégories tarifaires d’une date en cession (information seulement) ; relevé ventilé par catégorie, recette de l’organisateur', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async s => { const { S, touch } = await import('./js/state.js');
    const sh = {...structuredClone(s), contract_type: 'Cession', production: null, break_even: null}; window.__DB.shows.push(structuredClone(sh)); S.db.shows.push(sh); touch('shows');
    const app = await import('./js/app.js'); app.go('ticketing'); S.tab['fold:bil-bt-1'] = true; app.render(); }, SHOW);
  const m = page.locator('#modal');
  await bloc(page).getByRole('button', { name: 'Catégories tarifaires' }).click();
  await m.locator('[name=categories]').fill('Plein tarif ; 25 ; 200\nTarif réduit ; abc');
  await m.locator('button[type=submit]').click(); await expect(page.locator('.toast').last()).toContainText('Ligne 2');
  await m.locator('[name=categories]').fill('Plein tarif ; 25 ; 200 ; 5,5\nTarif réduit ; 15 ; 100\nInvitations ; 0 ; 20');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'shows')).find(s => s.id === 'bt-1').billetterie?.tarifs?.map(t => [t.label, t.price, t.qty, t.key]))
    .toEqual([['Plein tarif', 25, 200, 'c0'], ['Tarif réduit', 15, 100, 'c1'], ['Invitations', 0, 20, 'c2']]);
  await expect(bloc(page).locator('[data-categories]')).toContainText('aucune recette dans les comptes');
  await bloc(page).getByRole('button', { name: 'Nouveau relevé' }).click();
  await jour(m, `01/12/${Y}`); await m.locator('[name=total_vendus]').fill('30');
  await m.locator('[name=t_c0]').fill('20'); await m.locator('[name=t_c1]').fill('10');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'ticket_releves'))[0]?.par_tarif).toEqual({ c0: 20, c1: 10 });
  await expect(bloc(page)).toContainText('650,00');   // 20 × 25 + 10 × 15, sans estimation
  await expect(bloc(page).locator('[data-resultats]')).toHaveCount(0);   // pas de résultat L'ArtBo pour une cession
  // renommer une autre catégorie garde la clé des catégories inchangées
  await bloc(page).getByRole('button', { name: 'Catégories tarifaires' }).click();
  await m.locator('[name=categories]').fill('Tarif réduit ; 15 ; 100\nPlein tarif ; 25 ; 200\nPrévente ; 22');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'shows')).find(s => s.id === 'bt-1').billetterie?.tarifs?.map(t => t.key)).toEqual(['c1', 'c0', 'c3']);
  expectClean(ctx);
});

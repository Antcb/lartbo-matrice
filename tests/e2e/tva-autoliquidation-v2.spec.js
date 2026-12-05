// Chantier v2 — §10 du cahier des charges du 03/12/2026 : TVA des factures et autoliquidation. Données FICTIVES, aucun appel réel.
//  - règle par parties (Réglages) : appliquée aux factures PAS encore émises ; une facture émise garde son montant (suggestion « à qualifier ») ;
//  - deux traitements pour un même artiste (commission L'ArtBo en autoliquidation, part du partenaire à 20 %) ;
//  - TVA absente : 20 % « présumés », signalés ; autoliquidation distincte d'un taux à 0 % ;
//  - TTC réellement facturé (relevé Pennylane) : référence affichée (570 € et non 684 €) ;
//  - qualification d'une facture émise par « Déverrouiller pour corriger » (régime, motif, journal), aucun appel à Pennylane.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const Y = new Date().getFullYear();
const ESP = { id: 'st-esp', name: 'Structure Ibérique Fictive', city: 'Ciudad Ficticia', country: 'Espagne' };
const SHOW = { id: 'bk-1', project_id: 'art-b', structure_id: 'st-1', venue: 'Salle Exemple', city: 'Villeexemple', date: `${Y}-11-28`, status: 'Confirmée Salle',
  contract_type: 'Cession', fee_ht: 3800, prod_mode: 'booking', artbo_pct: 15, partner_id: 'part-1', partner_pct: 10 };
const PAYS = [
  { id: 'c-emise', show_id: 'bk-1', kind: 'artbo', label: 'Commission émise', amount: 570, invoice_number: 'F-FICTIF-11-31', sent_at: `${Y}-11-30`, sort: 1 },
  { id: 'c-a-venir', show_id: 'bk-1', kind: 'artbo', label: 'Commission à émettre', amount: 300, sort: 2 },
  { id: 'c-part', show_id: 'bk-1', kind: 'partner', label: 'Part du partenaire', amount: 100, sort: 3 },
];
async function seed(page) {
  await page.evaluate(async ([esp, show, rows]) => {
    const { S, touch } = await import('./js/state.js');
    const add = (t, r) => { (window.__DB[t] ||= []).push(structuredClone(r)); (S.db[t] ||= []).push(structuredClone(r)); };
    add('structures', esp); add('shows', show); rows.forEach(r => add('show_payments', r));
    for (const db of [window.__DB, S.db]) db.projects.find(p => p.id === 'art-b').admin_structure_id = esp.id;
    ['structures', 'shows', 'show_payments', 'projects'].forEach(touch);
    window.__calls.length = 0;
  }, [ESP, SHOW, PAYS]);
}
const openSettings = page => page.evaluate(async () => { (await import('./js/app.js')).go('settings'); });
const openBilling = page => page.evaluate(async () => { const { S } = await import('./js/state.js'); const app = await import('./js/app.js');
  S.openProd.add('bk-1'); S.tab['prod:bk-1'] = 'factures'; app.go('production'); app.render(); });
const row = (page, id) => page.locator(`tr:has([data-id="${id}"][data-f="label"])`);
const vat = (page, id) => page.evaluate(async i => { const c = await import('./js/calc.js'); const { byId } = await import('./js/selectors.js');
  const p = byId('show_payments', i), v = c.vatInfo(p); return {taux: v.taux, regime: v.regime, source: v.source, sugg: v.suggestion?.regime || null, ttc: c.factureTtc(p)}; }, id);

test('Règle par parties : autoliquidation pour les commissions à émettre, facture émise inchangée mais à qualifier, partenaire à 20 %', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  // sans règle : comportement d'avant, TVA présumée signalée
  expect(await vat(page, 'c-emise')).toMatchObject({taux: 20, source: 'defaut', ttc: 684});
  await openSettings(page);
  const panel = page.locator('#tva-panel');
  await expect(panel).toContainText('Aucune règle');
  await expect(panel.locator('[data-tva-aq] tbody tr')).toHaveCount(1);
  await expect(panel.locator('[data-tva-aq]')).toContainText('TVA non renseignée (présumée)');
  // nouvelle règle : L'ArtBoristerie → structure ibérique, autoliquidation
  await panel.getByRole('button', { name: 'Ajouter une règle' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=emetteur]').selectOption('artbo');
  await m.locator('.ac-input').fill('Ibérique');
  await m.locator('.ac-item', { hasText: 'Structure Ibérique Fictive' }).first().click();
  await m.locator('[name=regime]').selectOption('autoliquidation');
  await m.locator('[name=note]').fill('Client établi dans l’Union européenne');
  await m.locator('button[type=submit]').click();
  await expect.poll(() => page.evaluate(() => window.__DB.settings.find(s => s.key === 'vat_rules')?.value?.regles)).toEqual([
    {emetteur: 'artbo', destinataire: 'st-esp', nature: '*', regime: 'autoliquidation', note: 'Client établi dans l’Union européenne'}]);
  expect(await page.evaluate(() => window.__DB.settings.find(s => s.key === 'vat_rules').value.historique.map(h => h.action))).toEqual(['ajout']);
  await expect(panel).toContainText('L’ArtBoristerie → Structure Ibérique Fictive · toutes les factures : autoliquidation');
  // facture émise : montant inchangé (684 € suivis), « TTC selon la règle » 570 €
  await expect(panel.locator('[data-tva-aq] tbody tr')).toContainText(['570,00']);
  expect(await vat(page, 'c-emise')).toMatchObject({taux: 20, source: 'defaut', sugg: 'autoliquidation', ttc: 684});
  expect(await vat(page, 'c-a-venir')).toMatchObject({taux: 0, regime: 'autoliquidation', source: 'regle', ttc: 300});
  expect(await vat(page, 'c-part')).toMatchObject({taux: 20, source: 'defaut'});   // même artiste, autre émetteur : 20 %
  // tableau des factures : badges
  await openBilling(page);
  await expect(row(page, 'c-a-venir').locator('[data-tva=autoliquidation]')).toBeVisible();
  await expect(row(page, 'c-emise').locator('[data-tva=suggestion]')).toHaveText('TVA à qualifier');
  expect(await page.evaluate(() => window.__calls.filter(c => c.fn === 'pennylane').length), 'aucun appel à Pennylane').toBe(0);
  expectClean(ctx);
});

test('Facture émise qualifiée « autoliquidation » par la correction (motif, journal) ; TTC relevé dans Pennylane pris comme référence', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await openBilling(page);
  await row(page, 'c-emise').locator('[data-act="fixInvoice"]').click();
  const m = page.locator('#modal');
  await expect(m).toContainText('20 % présumés (TVA non renseignée)');
  await m.locator('[name=vat_regime]').selectOption('autoliquidation');
  await m.locator('[name=vat_rate]').fill('20');
  await m.locator('[name=motif]').fill('Facture émise en autoliquidation');
  await m.locator('button[type=submit]').click();
  await expect(page.locator('body')).toContainText('la TVA facturée est de 0 %');
  await m.locator('[name=vat_rate]').fill('');
  await m.locator('button[type=submit]').click();
  const dlg = page.locator('dialog.ask');
  await expect(dlg).toContainText('régime taux → autoliquidation');
  await expect(dlg).toContainText('TTC 570,00');
  await expect(dlg).toContainText('Pennylane n’est pas modifié');
  await dlg.locator('button', { hasText: 'Enregistrer la correction' }).click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.rpc === 'facture_corriger').map(c => c.args?.p_regime ?? c.params?.p_regime ?? null))).toEqual(['autoliquidation']);
  expect(await page.evaluate(() => window.__DB.facture_corrections.at(-1).after.vat_regime)).toBe('autoliquidation');
  await expect(row(page, 'c-emise').locator('[data-tva=autoliquidation]')).toBeVisible();
  expect(await vat(page, 'c-emise')).toMatchObject({taux: 0, regime: 'autoliquidation', ttc: 570});
  // montants relevés dans Pennylane par la synchronisation (simulés ici) : référence du TTC
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const p = S.db.show_payments.find(x => x.id === 'c-emise'); p.vat_regime = null; p.invoiced_ttc = 570; p.invoiced_ht = 570; touch('show_payments'); (await import('./js/app.js')).render(); });
  expect(await vat(page, 'c-emise')).toMatchObject({taux: 0, source: 'facture', ttc: 570});
  await expect(row(page, 'c-emise')).toContainText('570,00');
  // le TTC relevé ne se saisit pas dans la Matrice
  const refus = await page.evaluate(async () => { const { changeBlocked } = await import('./js/calc.js'); return changeBlocked('show_payments', 'c-emise', {invoiced_ttc: 684}); });
  expect(refus).toContain('se relève dans Pennylane');
  expect(await page.evaluate(() => window.__calls.filter(c => c.fn === 'pennylane').length), 'aucun appel à Pennylane').toBe(0);
  expectClean(ctx);
});

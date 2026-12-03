// Chantier v2 — §40 du cahier des charges du 03/12/2026 : typologie des salles et festivals (Intérieur, Plein air, Mixte, non renseigné).
// Fiche du lieu (tableau des salles / festivals, avec code postal), reprise par défaut sur la représentation (sans rien écrire), lieu
// mixte à préciser sur la date, filtre des structures, export des dates. Données FICTIVES, aucun service réel.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const EVTS = [
  { id: 'ev-plein', structure_id: 'st-2', name: 'Festival Fictif', kind: 'Festival', city: 'Bourg-Test', configuration: 'plein_air' },
  { id: 'ev-mixte', structure_id: 'st-1', name: 'Salle Exemple', kind: 'Salle', city: 'Villeexemple', configuration: 'mixte' },
];
async function charger(page, evts = EVTS) {
  await page.evaluate(async evts => { const { S, touch } = await import('./js/state.js');
    for (const r of evts) { (window.__DB.structure_events ||= []).push(structuredClone(r)); (S.db.structure_events ||= []).push(structuredClone(r)); } touch('structure_events');
    window.__calls.length = 0; }, evts);
}
const ecritures = page => page.evaluate(() => window.__calls.filter(c => c.op !== 'select' && c.table !== 'client_errors').map(c => c.table + ':' + c.op));

test('Représentation : configuration reprise du lieu (intérieur / plein air) sans rien écrire ; lieu mixte à préciser ; valeur de la date prioritaire', async ({ page }) => {
  const ctx = await openApp(page);
  await charger(page);
  const cfg = id => page.evaluate(async id => { const { configOfShow, byId } = await import('./js/selectors.js'); return configOfShow(byId('shows', id)); }, id);
  expect(await cfg('sh-1')).toEqual({ value: 'plein_air', source: 'lieu' });   // Festival Fictif, plein air
  expect(await cfg('sh-2')).toEqual({ value: null, source: 'mixte' });         // Salle Exemple, mixte : à préciser
  expect(await ecritures(page), 'calcul seulement, rien n’est écrit').toEqual([]);
  // fenêtre de la date : champ « Configuration de la représentation » avec l'aide de ce qui s'applique quand il est vide
  await page.evaluate(() => { import('./js/forms.js').then(m => m.editShow('sh-1')); });
  const champ = page.locator('#modal [name=configuration]');
  await expect(champ).toHaveValue('');
  await expect(page.locator('#modal')).toContainText('Vide : Plein air, comme le lieu « Festival Fictif ».');
  await page.locator('#modal [data-act=close], #modal button:has-text("Annuler")').first().click();
  await page.evaluate(() => { import('./js/forms.js').then(m => m.editShow('sh-2')); });
  await expect(page.locator('#modal')).toContainText('Lieu mixte : précise la configuration de cette représentation.');
  await page.locator('#modal [name=configuration]').selectOption('interieur');
  await page.locator('#modal button[type=submit], #modal button:has-text("Enregistrer")').first().click();
  await expect.poll(() => page.evaluate(() => window.__DB.shows.find(s => s.id === 'sh-2').configuration)).toBe('interieur');
  expect(await cfg('sh-2')).toEqual({ value: 'interieur', source: 'date' });
  expectClean(ctx);
});

test('Fiche structure : code postal et configuration modifiables dans le tableau des salles et festivals ; filtre « configuration des lieux »', async ({ page }) => {
  const ctx = await openApp(page);
  await charger(page);
  await page.evaluate(async () => { const { S } = await import('./js/state.js'); const app = await import('./js/app.js');
    app.go('structures'); S.structurePage = 'st-1'; S.tab['structure:st-1'] = 'events'; S.tab.structure = 'events'; app.render(); });
  await page.locator('[data-act=structTab][data-tab=events], [data-tab=events]').first().click().catch(() => {});
  const sel = page.locator('select[data-t=structure_events][data-id=ev-mixte][data-f=configuration]');
  await expect(sel).toHaveValue('mixte');
  await sel.selectOption('plein_air');
  await expect.poll(() => page.evaluate(() => window.__DB.structure_events.find(e => e.id === 'ev-mixte').configuration)).toBe('plein_air');
  const cp = page.locator('[data-t=structure_events][data-id=ev-mixte][data-f=postal_code]');
  await cp.fill('75011'); await cp.blur();
  await expect.poll(() => page.evaluate(() => window.__DB.structure_events.find(e => e.id === 'ev-mixte').postal_code)).toBe('75011');
  // liste des structures : filtre par configuration de leurs lieux
  await page.evaluate(async () => { const { S } = await import('./js/state.js'); S.structurePage = null; (await import('./js/app.js')).render(); });
  await page.locator('select[data-struct-config]').selectOption('plein_air');
  await expect(page.locator('main')).toContainText('2 structures');
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); S.db.structure_events.find(e => e.id === 'ev-mixte').configuration = 'interieur'; touch('structure_events'); (await import('./js/app.js')).render(); });
  await expect(page.locator('main')).toContainText('1 structure');
  await page.locator('select[data-struct-config]').selectOption('non_renseigne');
  await expect(page.locator('main')).toContainText('0 structure');
  expectClean(ctx);
});

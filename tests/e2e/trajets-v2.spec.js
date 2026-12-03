// Chantier v2 — §11 à §14 du cahier des charges du 03/12/2026 : véhicules, carburant, trajets, affectation aux budgets.
// Données FICTIVES ; itinéraire simulé (aucun appel à OSRM ni au géocodage réels).
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const Y = new Date().getFullYear();
const SHOWS = [
  { id: 'tj-1', project_id: 'art-a', structure_id: 'st-1', venue: 'Salle Exemple', city: 'Villeexemple', date: `${Y}-03-13`, status: 'Confirmée Salle', contract_type: 'Cession', fee_ht: 3000, prod_mode: 'production', lat: 48.85, lng: 2.35 },
  { id: 'tj-2', project_id: 'art-a', structure_id: 'st-2', venue: 'Festival Fictif', city: 'Bourg-Test', date: `${Y}-03-14`, status: 'Confirmée Festival', contract_type: 'Cession', fee_ht: 3000, prod_mode: 'production', lat: 47.45, lng: -0.55 },
];
async function seed(page) {
  await page.route(/router\.project-osrm\.org/, r => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ routes: [{ distance: 300000, duration: 10800, geometry: { type: 'LineString', coordinates: [] } }] }) }));
  await page.route(/data\.geopf\.fr|nominatim/, r => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ features: [{ geometry: { coordinates: [1.9, 47.9] }, properties: { score: 0.9, label: '1 rue Fictive 45000 Ville', city: 'Ville', context: '45, Loiret, Centre', type: 'housenumber', name: '1 rue Fictive' } }] }) }));
  await page.evaluate(async shows => { const { S, touch } = await import('./js/state.js');
    for (const s of shows){ window.__DB.shows.push(structuredClone(s)); S.db.shows.push(structuredClone(s)); }
    touch('shows'); window.__calls.length = 0; }, SHOWS);
}
const db = (page, t) => page.evaluate(t => structuredClone(window.__DB[t] || []), t);

test('Réglages : véhicule créé (contrôles), prix du carburant daté et historisé, lieu habituel localisé', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async () => (await import('./js/app.js')).go('settings'));
  const panel = page.locator('#vehicules-panel');
  await panel.getByRole('button', { name: 'Ajouter un véhicule' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=nom]').fill('Utilitaire fictif');
  await m.locator('[name=carburant]').selectOption('gazole');
  await m.locator('button[type=submit]').click();
  await expect(page.locator('body')).toContainText('Consommation aux 100 km à indiquer');
  await m.locator('[name=conso]').fill('9,5');
  await m.locator('[name=classe_peage]').selectOption('2');
  await m.locator('[name=places]').fill('3');
  await m.locator('button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'settings')).find(s => s.key === 'vehicles')?.value?.[0]).toMatchObject({ nom: 'Utilitaire fictif', carburant: 'gazole', conso: 9.5, classe_peage: '2', places: 3 });
  await expect(panel.locator('[data-vehicules]')).toContainText('Utilitaire fictif');
  // prix de référence : daté, historique gardé
  await panel.locator('[data-fuel=gazole]').fill('1.8'); await panel.locator('[data-fuel=gazole]').blur();
  await expect.poll(async () => (await db(page, 'settings')).find(s => s.key === 'fuel_prices')?.value?.prix?.gazole?.prix).toBe(1.8);
  await page.locator('#vehicules-panel [data-fuel=gazole]').fill('1.9'); await page.locator('#vehicules-panel [data-fuel=gazole]').blur();
  await expect.poll(async () => (await db(page, 'settings')).find(s => s.key === 'fuel_prices')?.value?.historique?.map(h => [h.prix, h.avant])).toEqual([[1.8, null], [1.9, 1.8]]);
  await expect(page.locator('#vehicules-panel')).toContainText('mis à jour le');
  // lieu habituel
  await page.locator('#vehicules-panel [data-act=trajetDepartEdit]').click();
  await page.locator('#modal .ac-input').fill('1 rue Fictive 45000 Ville');
  await page.locator('#modal .ac-input').press('Tab');   // liste de suggestions fermée avant l'enregistrement (essai stable en parallèle)
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'settings')).find(s => s.key === 'trajet_depart')?.value).toMatchObject({ label: '1 rue Fictive 45000 Ville', lat: 47.9, lng: 1.9 });
  expectClean(ctx);
});

test('Trajet sur deux dates : distance calculée, carburant = km × conso ÷ 100 × prix, péage, parts égales dans les budgets ; réel saisi gardé ; suppression', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const set = (key, value) => { for (const d of [window.__DB, S.db]) { const r = d.settings.find(x => x.key === key); if (r) r.value = structuredClone(value); else d.settings.push({ key, value: structuredClone(value) }); } };
    set('vehicles', [{ id: 've-1', nom: 'Utilitaire fictif', carburant: 'gazole', conso: 9.5 }]);
    set('fuel_prices', { prix: { gazole: { prix: 1.8 } }, historique: [] });
    set('trajet_depart', { label: 'Base fictive', lat: 47.9, lng: 1.9 });
    touch('settings');
    const app = await import('./js/app.js'); app.go('production'); S.openProd.add('tj-1'); S.tab['prod:tj-1'] = 'budget'; app.render(); });
  const bloc = page.locator('[data-trajets="tj-1"]');
  await expect(bloc).toContainText('Aucun trajet pour cette date');
  await bloc.getByRole('button', { name: 'Nouveau trajet' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=label]').fill('Tournée de mars');
  await m.locator('[name=depart]').selectOption('habituel');
  await m.locator('input[name=dates][value="tj-2"]').check({ force: true });
  await m.locator('[name=retour]').check({ force: true });
  await expect(m.locator('input[name=vehicules][value="ve-1"]')).toBeChecked();   // seul véhicule : proposé
  await m.locator('[name="peage_ve-1"]').fill('40');
  await m.locator('button[type=submit]').click();
  // 3 tronçons simulés de 300 km : 900 km × 9,5 ÷ 100 × 1,80 = 153,90 € + 40 € de péage = 193,90 €
  await expect.poll(async () => (await db(page, 'trajets'))[0]).toMatchObject({ label: 'Tournée de mars', km_calcule: 900, show_ids: ['tj-1', 'tj-2'], retour: true,
    vehicules: [{ vehicle_id: 've-1', conso: 9.5, prix_carburant: 1.8, prix_source: 'Réglages', peage: 40 }] });
  await expect.poll(async () => (await db(page, 'budget_lines')).filter(l => l.trajet_id).map(l => [l.show_id, l.category, l.forecast]).sort()).toEqual([['tj-1', 'VHR', 96.95], ['tj-2', 'VHR', 96.95]]);
  await expect(page.locator('[data-trajets="tj-1"] .trajet')).toContainText('part de cette date 96,95');
  // le prix des Réglages change : le trajet garde sa référence
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); S.db.settings.find(x => x.key === 'fuel_prices').value.prix.gazole.prix = 2.5; touch('settings'); (await import('./js/app.js')).render(); });
  await expect(page.locator('[data-trajets="tj-1"] .trajet')).toContainText('153,90');
  // frais réel saisi sur la ligne de tj-2, puis la date tj-2 est retirée du trajet : la ligne est gardée (détachée)
  const l2 = (await db(page, 'budget_lines')).find(l => l.show_id === 'tj-2' && l.trajet_id);
  await page.evaluate(async id => { const { save } = await import('./js/data.js'); await save('budget_lines', id, { amount: 110 }); }, l2.id);
  await page.locator('[data-trajets="tj-1"] [data-act=trajetEdit][data-id]').click();
  await m.locator('input[name=dates][value="tj-2"]').uncheck({ force: true });
  await m.locator('button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'budget_lines')).find(l => l.id === l2.id)).toMatchObject({ amount: 110, trajet_id: null });
  // prévu et réel distincts et consultables sur la carte du trajet (cahier §14)
  const l1 = (await db(page, 'budget_lines')).find(l => l.show_id === 'tj-1' && l.trajet_id);
  await page.evaluate(async id => { const { save } = await import('./js/data.js'); await save('budget_lines', id, { amount: 180.5 }); }, l1.id);
  await expect(page.locator('[data-trajet-budget]')).toContainText('142,60');   // prévu recalculé (seule date restante : aller-retour 600 km)
  await expect(page.locator('[data-trajet-budget]')).toContainText('180,50');   // réel saisi
  // autre frais (train) : HT / TVA / TTC
  await page.locator('[data-trajets="tj-1"] [data-act=trajetFrais]').click();
  await m.locator('[name=type]').selectOption('train');
  await m.locator('[name=ttc]').fill('66'); await m.locator('[name=tva]').fill('6');
  await m.locator('button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'trajets'))[0].frais).toEqual([{ type: 'train', label: null, ht: 60, tva: 6, ttc: 66, paye_le: null }]);
  // suppression : les parts prévues sans réel disparaissent ; celles qui ont un réel restent (détachées)
  await page.locator('[data-trajets="tj-1"] [data-act=trajetRemove]').click();
  await page.locator('dialog.ask button', { hasText: 'Supprimer' }).click();
  await expect.poll(async () => (await db(page, 'trajets')).length).toBe(0);
  await expect.poll(async () => (await db(page, 'budget_lines')).filter(l => /^Trajet/.test(l.label)).map(l => l.amount).sort((a, b) => a - b)).toEqual([110, 180.5]);
  expectClean(ctx);
});

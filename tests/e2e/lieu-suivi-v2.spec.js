// Chantier v2 — §8 du cahier des charges du 03/12/2026 : « Lieu du concert » d'un suivi sans manipulation.
// Au clic : SEULEMENT les salles et festivals de la structure suivie (leurs adresse, code postal, ville) ; dès la saisie : recherche
// élargie automatique, groupes distincts (lieux de la structure d'abord, autres lieux connus, villes et adresses, nom libre) ; ville
// seule et nom libre possibles ; clavier ; aucune fermeture pendant la saisie, aucune perte du texte, aucune écriture avant un choix ;
// pas de doublon. Données FICTIVES, géocodage simulé (aucun service réel).
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const EVTS = [
  { id: 'ev-a', structure_id: 'st-1', name: 'Zz Grande Salle', place: '3 rue du Lieu', postal_code: '44000', city: 'Ailleurs-Ville' },
  { id: 'ev-b', structure_id: 'st-1', name: 'Zz Fest d’Été', place: null, city: 'Ville-Fest' },
  { id: 'ev-c', structure_id: 'st-2', name: 'Zz Grande Halle', place: null, city: 'Bourg-Test' },   // d'une AUTRE structure
  { id: 'ev-d', structure_id: 'st-2', name: 'Zz Grande Salle', place: '3 rue du Lieu', city: 'Ailleurs-Ville' },   // doublon exact d'ev-a
];
async function ouvrir(page) {
  const geo = [];
  await page.route(/data\.geopf\.fr/, r => { geo.push(r.request().url()); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: [
    { geometry: { coordinates: [-1.55, 47.21] }, properties: { score: 0.9, city: 'Grandeville', postcode: '44100', citycode: '44109', context: '44, Loire-Atlantique, Pays de la Loire', label: 'Grandeville', name: 'Grandeville', type: 'municipality' } },
  ] }) }); });
  await page.route(/photon\.komoot\.io/, r => r.fulfill({ contentType: 'application/json', body: '{"features":[]}' }));
  await page.evaluate(async evts => {
    const { S, touch } = await import('./js/state.js');
    for (const r of evts) { (window.__DB.structure_events ||= []).push(structuredClone(r)); (S.db.structure_events ||= []).push(structuredClone(r)); } touch('structure_events');
    window.__calls.length = 0;
    await (await import('./js/actions.js')).ACTIONS.openSuivi({ dataset: { id: 'pr-1' } });
  }, EVTS);
  return geo;
}
const ecritures = page => page.evaluate(() => window.__calls.filter(c => c.op !== 'select' && c.table !== 'client_errors').map(c => c.table + ':' + c.op));
const lieu = page => page.evaluate(() => { const p = window.__DB.prospects.find(p => p.id === 'pr-1'); return { venue: p.venue ?? null, address: p.address ?? null, city: p.city ?? null, postal_code: p.postal_code ?? null }; });
const groupes = page => page.locator('.ac-list .ac-group').allTextContents();

test('Clic : uniquement les lieux de la structure, avec leurs propres coordonnées ; aucun bouton « Rechercher un autre lieu »', async ({ page }) => {
  const ctx = await openApp(page);
  const geo = await ouvrir(page);
  await expect(page.locator('[data-act=suiviLieuLarge]')).toHaveCount(0);
  const inp = page.locator('.ws-who .ac[data-ac=lieuxSuivi] .ac-input');
  await inp.click();
  expect(await groupes(page)).toEqual(['Salles et festivals de Salle Exemple']);
  const items = page.locator('.ac-list .ac-item');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText('Zz Grande Salle'); await expect(items.nth(0)).toContainText('3 rue du Lieu, Ailleurs-Ville');
  await expect(items.nth(1)).toContainText('Zz Fest d’Été');
  await page.waitForTimeout(300);
  expect(geo.length, 'aucune recherche extérieure au simple clic').toBe(0);
  expect(await ecritures(page)).toEqual([]);
  expectClean(ctx);
});

test('Saisie : recherche élargie automatique, groupes distincts, lieux de la structure en premier, sans doublon ; liste et texte conservés', async ({ page }) => {
  const ctx = await openApp(page);
  const geo = await ouvrir(page);
  const inp = page.locator('.ws-who .ac[data-ac=lieuxSuivi] .ac-input');
  await inp.click();
  // saisie lettre à lettre : la liste ne se ferme jamais, le champ garde le focus et le texte
  await inp.pressSequentially('Grande', { delay: 40 });
  await expect(inp).toBeFocused(); await expect(inp).toHaveValue('Grande');
  await expect(page.locator('.ac-list')).toBeVisible();
  await expect.poll(() => groupes(page)).toEqual(['Salles et festivals de Salle Exemple', 'Autres lieux connus', 'Villes et adresses', 'Nom libre']);
  const textes = await page.locator('.ac-list .ac-item').allTextContents();
  expect(textes[0]).toContain('Zz Grande Salle');                       // lieu de la structure d'abord
  expect(textes.filter(t => t.includes('Zz Grande Salle')).length, 'doublon exact (même nom, même ville) retiré').toBe(1);
  expect(textes.some(t => t.includes('Zz Grande Halle'))).toBe(true);   // autre structure, groupe suivant
  expect(textes.some(t => t.includes('Grandeville') && /ville · /.test(t))).toBe(true);
  expect(textes.at(-1)).toContain('Garder « Grande » comme nom du lieu');
  expect(geo.length, 'recherche élargie partie sans clic').toBeGreaterThan(0);
  expect(await ecritures(page), 'aucune écriture avant un choix').toEqual([]);
  // quitter sans choisir : rien n'est modifié, le texte d'origine revient
  await page.keyboard.press('Escape'); await inp.blur(); await page.waitForTimeout(250);
  expect(await ecritures(page)).toEqual([]);
  expectClean(ctx);
});

test('Clavier : ↑ ↓ sautent les titres de groupe, Entrée choisit ; une ville seule se choisit (salle encore inconnue)', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrir(page);
  const inp = page.locator('.ws-who .ac[data-ac=lieuxSuivi] .ac-input');
  await inp.click(); await inp.fill('Grandeville');
  await expect(page.locator('.ac-item', { hasText: 'Grandeville' }).filter({ has: page.locator('small', { hasText: /^ville/ }) })).toHaveCount(1);
  // 1re ligne sélectionnable surlignée (jamais un titre)
  await expect(page.locator('.ac-list .ac-item.on')).toHaveCount(1);
  await expect(page.locator('.ac-list .ac-group.on')).toHaveCount(0);
  await expect(page.locator('.ac-list .ac-item.on')).toContainText('Grandeville');
  await page.keyboard.press('ArrowDown'); await expect(page.locator('.ac-list .ac-item.on')).toContainText('Garder « Grandeville »');
  await page.keyboard.press('ArrowUp'); await expect(page.locator('.ac-list .ac-item.on')).toContainText('Grandeville');
  await page.keyboard.press('Enter');
  await expect.poll(() => lieu(page)).toEqual({ venue: null, address: null, city: 'Grandeville', postal_code: '44100' });
  expectClean(ctx);
});

test('Nom libre conservé tel quel, sans coordonnées inventées', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrir(page);
  const inp = page.locator('.ws-who .ac[data-ac=lieuxSuivi] .ac-input');
  await inp.click(); await inp.fill('Zz Chapiteau Provisoire');
  await page.locator('.ac-item', { hasText: 'Garder « Zz Chapiteau Provisoire » comme nom du lieu' }).dispatchEvent('mousedown');
  await expect.poll(() => lieu(page)).toEqual({ venue: 'Zz Chapiteau Provisoire', address: null, city: null, postal_code: null });
  expectClean(ctx);
});

// v1.79 — point 15 (demande d'Anthony du 30/11/2026) : pertinence des recherches. Données FICTIVES, aucun service réel appelé.
// 1. Structures : « Naute » → « La Naute » en tête (nom exact une fois l'article initial neutralisé), avant les noms qui commencent par
//    le mot, puis les mots du nom, puis le mot trouvé au milieu d'un mot (« Communauté »), puis les autres champs (ville, contacts) ;
//    classement AVANT la limite d'affichage (300 lignes) ; filtres et recherches par ville / contact gardés. Même règle dans le
//    composant partagé de suggestions (champ « Structure » d'un suivi).
// 2. Suivi, « Lieu du concert » : seulement les lieux de la structure ; sans correspondance, « Rechercher un autre lieu ou une ville »
//    proposé dans la liste ; recherche élargie seulement après ce clic ; lieu enregistré inchangé tant qu'aucun lieu n'est choisi.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const COMMUNAUTES = Array.from({ length: 320 }, (_, i) => ({ id: `cc-${i}`, name: `Communauté de communes Fictive ${String(i).padStart(3, '0')}`, city: 'Bourg', tags: ['Salle'] }));
const STRUCTS = [
  ...COMMUNAUTES,
  { id: 'st-argo', name: 'Théâtre des Argonautes', city: 'Ailleurs', tags: ['Salle'] },
  { id: 'st-fest', name: 'Naute Festival', city: 'Autre', tags: ['Festival'] },
  { id: 'st-naute', name: 'La Naute', city: 'Champagnat', tags: ['Salle'] },
  { id: 'st-ville', name: 'Salle Bleue', city: 'Nauteville', tags: ['Salle'] },
  { id: 'st-contact', name: 'Salle du Contact', city: 'Loin', tags: ['Salle'] },
];
const CONTACTS = [{ id: 'ct-n', display_name: 'Jean Nautelier', email: 'jean@exemple.invalid' }];
const LIENS = [{ contact_id: 'ct-n', structure_id: 'st-contact' }];

async function charger(page) {
  await page.evaluate(async t => { const { S, touch } = await import('./js/state.js');
    for (const [table, rows] of Object.entries(t)) { for (const r of rows) { (window.__DB[table] ||= []).push(structuredClone(r)); (S.db[table] ||= []).push(structuredClone(r)); } touch(table); }
  }, { structures: STRUCTS, contacts: CONTACTS, contact_structures: LIENS });
}
async function liste(page, q, tags = []) {
  return page.evaluate(async ([q, tags]) => { const { S } = await import('./js/state.js'); const app = await import('./js/app.js');
    app.go('structures'); S.search.structures = q; S.structTags = tags; app.render();
    return [...document.querySelectorAll('tr[data-act=openStructure]')].map(tr => tr.dataset.id); }, [q, tags]);
}

test('Structures : « Naute » → « La Naute » en tête, classement avant la limite d’affichage, filtres et recherches ville / contact gardés', async ({ page }) => {
  const ctx = await openApp(page);
  await charger(page);
  const ids = await liste(page, 'Naute');
  console.log('Naute → 5 premiers :', ids.slice(0, 5).join(', '), '· La Naute en position', ids.indexOf('st-naute') + 1, 'sur', ids.length, 'lignes affichées');
  expect(ids[0], 'nom exact sans l’article « La »').toBe('st-naute');
  expect(ids[1], 'nom qui commence par le mot').toBe('st-fest');
  // mot trouvé au milieu d'un mot du nom (Argonautes, Communauté…) : après ; autres champs (ville, contact) : en dernier
  expect(ids.slice(0, 2)).not.toContain('st-argo');
  expect(ids.length).toBe(300);   // limite d'affichage : La Naute y est, en tête (classement fait avant la limite)
  // minuscules, accents, article tapé : même tête de liste
  expect((await liste(page, 'la naute'))[0]).toBe('st-naute');
  expect((await liste(page, 'NAUTE'))[0]).toBe('st-naute');
  // filtre actif gardé : type « Festival » → seulement Naute Festival
  expect(await liste(page, 'Naute', ['Festival'])).toEqual(['st-fest']);
  // recherches utiles par ville et par contact gardées
  expect(await liste(page, 'Champagnat')).toEqual(['st-naute']);
  expect(await liste(page, 'Nautelier')).toEqual(['st-contact']);
  expect((await liste(page, 'Nauteville'))).toEqual(['st-ville']);
  // niveaux de pertinence (nameRank) : nom exact sans article < début du nom < mots du nom < milieu d'un mot < autre champ
  const niveaux = await page.evaluate(async () => { const { nameRank, norm } = await import('./js/utils.js'); const w = norm('Naute').split(' ');
    return Object.fromEntries(['La Naute', 'L’Naute', 'Naute Festival', 'Festival de la Naute', 'Théâtre des Argonautes', 'Communauté de communes', 'Salle Bleue'].map(n => [n, nameRank(n, w)])); });
  expect(niveaux).toEqual({ 'La Naute': 0, 'L’Naute': 0, 'Naute Festival': 1, 'Festival de la Naute': 2, 'Théâtre des Argonautes': 3, 'Communauté de communes': 3, 'Salle Bleue': 5 });
  expectClean(ctx);
});

test('Composant partagé (champ « Structure » d’un suivi) : « Naute » → « La Naute » en premier, même au-delà de 3 000 correspondances', async ({ page }) => {
  const ctx = await openApp(page);
  // 3 000 correspondances placées AVANT La Naute dans les données : le classement doit se faire avant toute limite
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    for (let i = 0; i < 3000; i++){ const r = { id: `cx-${i}`, name: `Communauté Fictive Bis ${i}`, city: 'Bourg' }; window.__DB.structures.push({ ...r }); S.db.structures.push(r); } touch('structures'); });
  await charger(page);
  await page.evaluate(async () => (await import('./js/actions.js')).ACTIONS.openSuivi({ dataset: { id: 'pr-1' } }));
  const inp = page.locator('.ws-who .ac[data-ac=structures] .ac-input');
  await inp.fill('Naute');
  const items = page.locator('.ac-list .ac-item');
  await expect(items.first()).toBeVisible();
  const noms = await items.allTextContents();
  console.log('Champ Structure → 3 premiers :', noms.slice(0, 3).map(t => t.split('Communauté')[0].slice(0, 40)).join(' | '));
  await expect(items.nth(0)).toContainText('La Naute');
  await expect(items.nth(1)).toContainText('Naute Festival');
  await page.keyboard.press('Escape');
  expectClean(ctx);
});

const EVTS = [
  { id: 'ev-a', structure_id: 'st-1', name: 'Zz Grande Salle', place: '3 rue du Lieu', city: 'Ailleurs-Ville' },
  { id: 'ev-b', structure_id: 'st-1', name: 'Zz Fest d’Été', place: null, city: 'Ville-Fest' },
  { id: 'ev-c', structure_id: 'st-2', name: 'Zz Autre Festival', place: null, city: 'Bourg-Test' },
];
test('Suivi, « Lieu du concert » : lieux de la structure seulement ; sans correspondance, « Rechercher un autre lieu ou une ville » ; recherche élargie après ce clic seulement ; lieu enregistré inchangé', async ({ page }) => {
  const ctx = await openApp(page);
  const appels = { geo: 0 };
  await page.route(/data\.geopf\.fr|photon\.komoot\.io/, r => { appels.geo++; r.fulfill({ contentType: 'application/json', body: '{"features":[]}' }); });
  await charger(page);
  await page.evaluate(async evts => { const { S, touch } = await import('./js/state.js');
    for (const r of evts) { (window.__DB.structure_events ||= []).push(structuredClone(r)); (S.db.structure_events ||= []).push(structuredClone(r)); } touch('structure_events');
    const { save } = await import('./js/data.js');
    await save('prospects', 'pr-1', { project_ids: ['art-a'], venue: 'Zz Lieu Enregistré', city: 'Rennes', lat: 48.11, lng: -1.68 }, { rerender: false });
    window.__calls.length = 0;
    await (await import('./js/actions.js')).ACTIONS.openSuivi({ dataset: { id: 'pr-1' } }); }, EVTS);
  const ecritures = () => page.evaluate(() => window.__calls.filter(c => c.op !== 'select').map(c => c.table + ':' + c.op));
  const lieu = () => page.evaluate(() => { const p = window.__DB.prospects.find(p => p.id === 'pr-1'); return [p.venue, p.city]; });
  const inp = page.locator('.ws-who .ac[data-ac=lieuxStructure] .ac-input');
  await expect(inp).toHaveValue('Zz Lieu Enregistré');
  // ouverture du champ : les lieux de la structure, rien d'autre
  await inp.focus();
  const items = page.locator('.ac-list .ac-item');
  await expect(items).toHaveCount(2);
  expect(await items.allTextContents()).toEqual([expect.stringContaining('Zz Grande Salle'), expect.stringContaining('Zz Fest d’Été')]);
  // recherche locale : un lieu de la structure
  await inp.fill('fest');
  await expect(items).toHaveCount(1); await expect(items.first()).toContainText('Zz Fest d’Été');
  // aucun lieu ne correspond (lieu d'une AUTRE structure, ville) : « Rechercher un autre lieu ou une ville » proposé, rien d'extérieur
  for (const q of ['Zz Autre Festival', 'La Naute', 'Rennes']) {
    await inp.fill(q);
    await expect(items, q).toHaveCount(1);
    await expect(items.first()).toContainText('Rechercher un autre lieu ou une ville');
  }
  await page.waitForTimeout(400);
  expect(appels.geo, 'aucune recherche élargie avant le clic').toBe(0);
  expect(await ecritures(), 'rien de modifié').toEqual([]);
  // clic : la recherche élargie s'ouvre (ses suggestions ne partent qu'après ce clic), le lieu enregistré n'a pas bougé
  await items.first().dispatchEvent('mousedown');
  const large = page.locator('.ws-who [data-lieu-large]');
  await expect(large).toBeVisible();
  await expect(large).toBeFocused();
  expect(await lieu()).toEqual(['Zz Lieu Enregistré', 'Rennes']);
  await large.fill('La Naute');
  await expect(page.locator('.ac-list .ac-item').first()).toContainText('La Naute');   // lieux connus (toutes structures) en recherche élargie
  await expect.poll(() => appels.geo, 'recherche en ligne après le clic').toBeGreaterThan(0);
  // quitter sans choisir : lieu inchangé
  await page.keyboard.press('Escape'); await large.blur(); await page.waitForTimeout(300);
  expect(await lieu()).toEqual(['Zz Lieu Enregistré', 'Rennes']);
  expect(await ecritures()).toEqual([]);
  // suivi refermé puis rouvert : de nouveau les lieux de la structure (la recherche élargie ne reste pas ouverte d'elle-même)
  await page.evaluate(async () => { const { ACTIONS } = await import('./js/actions.js'); await ACTIONS.closeSuivi(); await ACTIONS.openSuivi({ dataset: { id: 'pr-1' } }); });
  await expect(page.locator('.ws-who [data-lieu-large]')).toHaveCount(0);
  await expect(inp).toHaveValue('Zz Lieu Enregistré');
  const g = appels.geo; await inp.focus();
  await expect(items).toHaveCount(2);
  await inp.fill('Rennes'); await expect(items.first()).toContainText('Rechercher un autre lieu ou une ville');
  await page.waitForTimeout(400); expect(appels.geo).toBe(g);
  // un lieu de la structure choisi : seul ce choix modifie le lieu
  await inp.fill('Grande');
  await page.locator('.ac-item', { hasText: 'Zz Grande Salle' }).dispatchEvent('mousedown');
  await expect.poll(lieu).toEqual(['Zz Grande Salle', 'Ailleurs-Ville']);
  expectClean(ctx);
});

test('Suivi, « Lieu du concert » (cas c1, option A du 01/12) : recherche élargie fermée sans choix → rouvert dans le même suivi, seulement les lieux de la structure ; recliquer pour élargir ; lieu intact, aucune écriture', async ({ page }) => {
  const ctx = await openApp(page);
  const geo = []; await page.route(/data\.geopf\.fr|photon\.komoot\.io/, r => { geo.push(r.request().url()); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: [
    { geometry: { coordinates: [2.35, 48.85] }, properties: { score: 0.9, city: 'Ville-Externe', postcode: '75000', citycode: '75056', context: '75, Paris', label: '1 rue Extérieure 75000 Ville-Externe', name: '1 rue Extérieure', type: 'housenumber' } }] }) }); });
  await charger(page);
  await page.evaluate(async evts => { const { S, touch } = await import('./js/state.js');
    for (const r of evts) { (window.__DB.structure_events ||= []).push(structuredClone(r)); (S.db.structure_events ||= []).push(structuredClone(r)); } touch('structure_events');
    const { save } = await import('./js/data.js');
    await save('prospects', 'pr-1', { project_ids: ['art-a'], venue: 'Zz Lieu Enregistré', city: 'Rennes', lat: 48.11, lng: -1.68 }, { rerender: false });
    window.__calls.length = 0;
    await (await import('./js/actions.js')).ACTIONS.openSuivi({ dataset: { id: 'pr-1' } }); }, EVTS);
  const lieu = () => page.evaluate(() => { const p = window.__DB.prospects.find(p => p.id === 'pr-1'); return [p.venue, p.city]; });
  const ecritures = () => page.evaluate(() => window.__calls.filter(c => c.op !== 'select' && c.table !== 'client_errors').map(c => c.table + ':' + c.op));
  const items = page.locator('.ac-list .ac-item');
  const externes = async () => (await items.allTextContents()).filter(t => !/Zz Grande Salle|Zz Fest d’Été|Rechercher un autre lieu/.test(t));
  // clic explicite : recherche élargie, des lieux extérieurs apparaissent (normal)
  await page.locator('.ws-who [data-act=suiviLieuLarge]').first().click();
  const large = page.locator('.ws-who [data-lieu-large]');
  await expect(large).toBeFocused();
  await large.fill('Ville');
  await expect.poll(externes).not.toEqual([]);
  // fermeture sans choix : on quitte le champ (clic ailleurs dans le suivi)
  await page.keyboard.press('Escape');
  await page.locator('.ws-who').first().click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(300);
  const g0 = geo.length;
  // réouverture du champ, même suivi, sans nouveau clic : seulement les lieux de la structure
  await page.locator('.ws-who .ac[data-ac=lieuxStructure] .ac-input, .ws-who [data-lieu-large]').first().focus();
  const local = page.locator('.ws-who .ac[data-ac=lieuxStructure] .ac-input');
  await expect(local).toBeFocused();
  await expect(page.locator('.ws-who [data-lieu-large]')).toHaveCount(0);
  await expect(items).toHaveCount(2);
  expect(await externes()).toEqual([]);
  await page.waitForTimeout(400);
  expect(geo.length, 'aucune recherche élargie à la réouverture').toBe(g0);
  expect(await lieu()).toEqual(['Zz Lieu Enregistré', 'Rennes']);
  expect(await ecritures(), 'la fermeture n’écrit rien').toEqual([]);
  // recliquer « Rechercher un autre lieu ou une ville » élargit de nouveau
  await page.keyboard.press('Escape');
  await page.locator('.ws-who [data-act=suiviLieuLarge]').first().click();
  await expect(page.locator('.ws-who [data-lieu-large]')).toBeFocused();
  // un clic sur un bouton qui fait quitter le champ n'est pas perdu (pas de réaffichage à la sortie)
  await page.locator('.ws-who [data-act=suiviLieuLocal]').first().click();
  await expect(page.locator('.ws-who [data-lieu-large]')).toHaveCount(0);
  expect(await lieu()).toEqual(['Zz Lieu Enregistré', 'Rennes']);
  expect(await ecritures()).toEqual([]);
  expectClean(ctx);
});

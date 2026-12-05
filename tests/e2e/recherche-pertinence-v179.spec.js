// v1.79 — point 15 (demande d'Anthony du 30/11/2026) : pertinence des recherches. Données FICTIVES, aucun service réel appelé.
// 1. Structures : « Naute » → « La Naute » en tête (nom exact une fois l'article initial neutralisé), avant les noms qui commencent par
//    le mot, puis les mots du nom, puis le mot trouvé au milieu d'un mot (« Communauté »), puis les autres champs (ville, contacts) ;
//    classement AVANT la limite d'affichage (300 lignes) ; filtres et recherches par ville / contact gardés. Même règle dans le
//    composant partagé de suggestions (champ « Structure » d'un suivi).
// 2. Suivi, « Lieu du concert » : remplacé par le fonctionnement du chantier v2 (§8 du cahier du 03/12/2026 : recherche élargie
//    automatique dès la saisie) — cas dans tests/e2e/lieu-suivi-v2.spec.js.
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

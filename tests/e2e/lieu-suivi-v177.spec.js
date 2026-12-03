// v1.77 — point 12 : lieu du concert dans un suivi (données FICTIVES ; géocodage simulé, aucun service réel appelé).
// Au clic : salles et festivals de la structure suivie ; recherche élargie automatique dès la saisie (v2, §8 du cahier du 03/12/2026),
// « Lieu à confirmer » (suivi et dates liées) et ses deux sorties, conservation des lieux existants.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const EVTS = [
  { id: 'ev-a', structure_id: 'st-1', name: 'Zz Grande Salle', place: '3 rue du Lieu', city: 'Ailleurs-Ville' },
  { id: 'ev-b', structure_id: 'st-1', name: 'Zz Fest d’Été', place: null, city: 'Ville-Fest' },
  { id: 'ev-c', structure_id: 'st-2', name: 'Zz Autre Festival', place: null, city: 'Bourg-Test' },   // d'une AUTRE structure
];
// date liée au suivi (même structure, même artiste) avec SON propre lieu : jamais modifiée
const SH_PROPRE = { id: 'sh-propre', project_id: 'art-a', structure_id: 'st-1', venue: 'Zz Théâtre Propre', address: '9 quai Propre', postal_code: '35400',
  city: 'Saint-Malo', department: '35', lat: 48.65, lng: -2.0, date: `${new Date().getFullYear() + 1}-02-02`, status: 'Option Salle' };

async function ouvrir(page, { evts = EVTS, geo = 0 } = {}) {
  const appels = { geo: 0 };
  await page.route(/data\.geopf\.fr/, r => { appels.geo++; r.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: [
    { geometry: { coordinates: [-1.68, 48.11] }, properties: { score: 0.9, city: 'Rennes', postcode: '35000', citycode: '35238', context: '35, Ille-et-Vilaine, Bretagne', label: 'Rennes', name: 'Rennes', type: 'municipality' } },
  ] }) }); });
  await page.route(/photon\.komoot\.io/, r => r.fulfill({ contentType: 'application/json', body: '{"features":[]}' }));
  await page.evaluate(async ({ evts, SH }) => {
    const { S, touch } = await import('./js/state.js');
    for (const [t, rows] of [['structure_events', evts], ['shows', [SH]]]) { for (const r of rows) { (window.__DB[t] ||= []).push(structuredClone(r)); (S.db[t] ||= []).push(structuredClone(r)); } touch(t); }
    const { save } = await import('./js/data.js'); await save('prospects', 'pr-1', { project_ids: ['art-a'] }, { rerender: false });
    window.__calls.length = 0;
    await (await import('./js/actions.js')).ACTIONS.openSuivi({ dataset: { id: 'pr-1' } });
  }, { evts, SH: SH_PROPRE });
  return appels;
}
const ecritures = page => page.evaluate(() => window.__calls.filter(c => c.op !== 'select').map(c => c.table + ':' + c.op));
const lieuSuivi = page => page.evaluate(() => { const p = window.__DB.prospects.find(p => p.id === 'pr-1');
  return { venue: p.venue ?? null, address: p.address ?? null, city: p.city ?? null, postal_code: p.postal_code ?? null, lat: p.lat ?? null, lng: p.lng ?? null }; });

test('Au clic : seulement les salles et festivals de la structure suivie ; en tapant : recherche élargie automatique en groupes ; ouvrir ou quitter ne modifie rien', async ({ page }) => {
  const ctx = await openApp(page);
  const appels = await ouvrir(page);
  // ouverture du suivi : aucune écriture
  expect(await ecritures(page)).toEqual([]);
  const inp = page.locator('.ws-who .ac[data-ac=lieuxSuivi] .ac-input');
  await inp.focus();
  const items = page.locator('.ac-list .ac-item');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText('Zz Grande Salle');
  await expect(items.nth(0)).toContainText('3 rue du Lieu, Ailleurs-Ville');   // SES adresse et ville
  await expect(items.nth(1)).toContainText('Zz Fest d’Été');
  // v2 (§8 du cahier) : en tapant, la recherche élargie part toute seule — lieux connus d'autres structures, puis villes et adresses,
  // dans des groupes distincts (titres non sélectionnables) ; aucun bouton à cliquer, la liste reste ouverte, le texte reste
  await inp.fill('Zz Autre Festival');
  await expect(page.locator('.ac-list .ac-group', { hasText: 'Autres lieux connus' })).toBeVisible();
  await expect(items.first()).toContainText('Zz Autre Festival');
  await inp.fill('Rennes');
  await expect(page.locator('.ac-list .ac-group', { hasText: 'Villes et adresses' })).toBeVisible();
  await expect(page.locator('.ac-item', { hasText: 'Rennes' }).filter({ hasText: 'ville' })).toHaveCount(1);
  await expect(inp).toHaveValue('Rennes');
  await expect(page.locator('[data-act=suiviLieuLarge]'), 'plus de bouton de recherche élargie').toHaveCount(0);
  await page.keyboard.press('Escape'); await inp.blur(); await page.waitForTimeout(250);
  expect(appels.geo, 'recherche élargie automatique dès la saisie').toBeGreaterThan(0);
  expect(await ecritures(page), 'quitter sans choisir : rien n’est modifié').toEqual([]);
  // festival dont seule la ville est connue : choix gardé, « Adresse du lieu à préciser », localisé par SA ville (jamais l'organisateur)
  await inp.focus();
  await page.locator('.ac-item', { hasText: 'Zz Fest d’Été' }).dispatchEvent('mousedown');
  await expect.poll(() => lieuSuivi(page)).toMatchObject({ venue: 'Zz Fest d’Été', address: null, city: 'Ville-Fest' });
  await expect(page.locator('.ws-who')).toContainText('Adresse du lieu à préciser');
  const l = await lieuSuivi(page);
  expect([l.lat, l.lng]).not.toEqual([48.85, 2.35]);   // coordonnées de l'organisateur (Salle Exemple) : jamais
  expectClean(ctx);
});

test('Structure sans lieu enregistré : le champ explique, la saisie cherche tout de suite ; une ville seule se choisit', async ({ page }) => {
  const ctx = await openApp(page);
  const appels = await ouvrir(page, { evts: [EVTS[2]] });
  const inp = page.locator('.ws-who .ac[data-ac=lieuxSuivi] .ac-input');
  await inp.focus();
  await expect(page.locator('.ac-list .ac-group')).toContainText('Aucune salle ni aucun festival sur la fiche de la structure');
  await expect(page.locator('.ac-list .ac-item')).toHaveCount(0);
  expect(await ecritures(page)).toEqual([]);
  await inp.fill('Rennes');
  const ville = page.locator('.ac-item', { hasText: 'Rennes' }).filter({ hasText: 'ville' }).first();
  await expect(ville).toBeVisible();
  expect(appels.geo).toBeGreaterThan(0);
  await ville.dispatchEvent('mousedown');
  await expect.poll(() => lieuSuivi(page)).toEqual({ venue: null, address: null, city: 'Rennes', postal_code: '35000', lat: 48.11, lng: -1.68 });
  expectClean(ctx);
});

test('« Lieu à confirmer » du suivi : « Le concert a lieu à cette adresse », puis date posée avec le lieu confirmé', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrir(page);
  const bloc = page.locator('.ws-who [data-lieu-a-confirmer]');
  await expect(bloc).toContainText('Lieu à confirmer');
  await expect(bloc).toContainText('la carte utilise provisoirement la localisation de la structure');
  await bloc.getByRole('button', { name: 'Le concert a lieu à cette adresse' }).click();
  await expect.poll(() => lieuSuivi(page)).toEqual({ venue: 'Salle Exemple', address: null, city: 'Villeexemple', postal_code: null, lat: 48.85, lng: 2.35 });
  await expect(page.locator('.ws-who [data-lieu-a-confirmer]')).toHaveCount(0);
  // date posée depuis le suivi : lieu repris, case « Utiliser l'adresse de la structure… » cochée (lieu confirmé)
  await page.evaluate(async () => (await import('./js/actions.js')).ACTIONS.wsShow({ dataset: { id: 'pr-1' } }));
  await expect(page.locator('#modal .ac[data-ac=lieux] .ac-input')).toHaveValue('Salle Exemple');
  await expect(page.locator('#modal [name=venue_is_structure]')).toBeChecked();
  expectClean(ctx);
});

test('« Lieu à confirmer » du suivi : « Choisir le lieu du concert » ouvre la liste ; lieu choisi repris à la création d’une date', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrir(page);
  await page.locator('[data-act=suiviLieuChoisir]').click();
  await expect(page.locator('.ws-who .ac[data-ac=lieuxSuivi] .ac-input')).toBeFocused();
  await expect(page.locator('.ac-list .ac-item')).toHaveCount(2);
  expect(await ecritures(page)).toEqual([]);
  await page.locator('.ac-item', { hasText: 'Zz Grande Salle' }).dispatchEvent('mousedown');
  await expect.poll(() => lieuSuivi(page)).toMatchObject({ venue: 'Zz Grande Salle', address: '3 rue du Lieu', city: 'Ailleurs-Ville' });
  await page.evaluate(async () => (await import('./js/actions.js')).ACTIONS.wsShow({ dataset: { id: 'pr-1' } }));
  await expect(page.locator('#modal .ac[data-ac=lieux] .ac-input')).toHaveValue('Zz Grande Salle');
  await expect(page.locator('#modal .ac:has([name=address]) .ac-input')).toHaveValue('3 rue du Lieu');
  await expect(page.locator('#modal .ac:has([name=city]) .ac-input')).toHaveValue('Ailleurs-Ville');
  await expect(page.locator('#modal [name=venue_is_structure]')).not.toBeChecked();
  expectClean(ctx);
});

test('« Lieu à confirmer » d’une date liée : explication, puis les deux sorties ; une date avec son propre lieu le conserve', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrir(page);
  // sh-2 (Salle Exemple, sans coordonnées) : lieu à confirmer, cliquable ; sh-propre (son lieu) : aucun message
  const ligne2 = page.locator('.plan-row[data-id="sh-2"]');
  await expect(page.locator('.plan-row[data-id="sh-propre"] [data-act=lieuAConfirmer]')).toHaveCount(0);
  // bulle de la carte du suivi : « Lieu à confirmer » cliquable aussi
  expect(await page.evaluate(async () => { const { S } = await import('./js/state.js'); S.wsTarget = S.db.shows.find(s => s.id === 'sh-2').date; (await import('./js/app.js')).render();
    return S.mapData.points.find(p => p.showId === 'sh-2')?.label || ''; })).toContain('data-act="lieuAConfirmer"');
  // date avec seulement un code postal propre : l'adresse de la structure ne peut pas être confirmée telle quelle
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); S.db.shows.find(s => s.id === 'sh-2').postal_code = '75011'; touch('shows'); (await import('./js/app.js')).render(); });
  await ligne2.locator('[data-act=lieuAConfirmer]').click();
  await expect(page.locator('dialog.ask')).toContainText('ne peut pas être confirmée telle quelle');
  await expect(page.locator('dialog.ask').getByRole('button', { name: 'Le concert a lieu à cette adresse' })).toHaveCount(0);
  await page.locator('dialog.ask').getByRole('button', { name: 'Annuler' }).click();
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); S.db.shows.find(s => s.id === 'sh-2').postal_code = null; touch('shows'); (await import('./js/app.js')).render(); });
  await ligne2.locator('[data-act=lieuAConfirmer]').click();
  const dlg = page.locator('dialog.ask');
  await expect(dlg).toContainText('La carte place provisoirement cette date');
  await expect(dlg).toContainText('Salle Exemple');
  // sortie 1 : « Choisir le lieu du concert » → la date s'ouvre sur son champ du lieu, rien n'est modifié
  await dlg.getByRole('button', { name: 'Choisir le lieu du concert' }).click();
  await expect(page.locator('#modal .ac[data-ac=lieux] .ac-input')).toBeFocused();
  expect(await ecritures(page)).toEqual([]);
  await page.locator('#modal [data-act=close], #modal button:has-text("Annuler")').first().click();
  // sortie 2 : « Le concert a lieu à cette adresse » → adresse de la structure confirmée sur la date
  await page.locator('.plan-row[data-id="sh-2"] [data-act=lieuAConfirmer]').click();
  await page.locator('dialog.ask').getByRole('button', { name: 'Le concert a lieu à cette adresse' }).click();
  await expect.poll(() => page.evaluate(() => { const s = window.__DB.shows.find(s => s.id === 'sh-2'); return [s.venue_is_structure, s.lat, s.lng]; })).toEqual([true, 48.85, 2.35]);
  expect(await page.evaluate(async () => { const { showPlace, byId } = await import('./js/selectors.js'); return showPlace(byId('shows', 'sh-2')).state; })).toBe('own');
  await expect(page.locator('.plan-row[data-id="sh-2"] [data-act=lieuAConfirmer]')).toHaveCount(0);
  // un lieu choisi pour le suivi ne touche pas la date qui a déjà son propre lieu
  await page.locator('.ws-who .ac[data-ac=lieuxSuivi] .ac-input').focus();
  await page.locator('.ac-item', { hasText: 'Zz Grande Salle' }).dispatchEvent('mousedown');
  await expect.poll(() => lieuSuivi(page)).toMatchObject({ venue: 'Zz Grande Salle' });
  expect(await page.evaluate(() => { const s = window.__DB.shows.find(s => s.id === 'sh-propre'); return [s.venue, s.address, s.postal_code, s.city, s.lat, s.lng, s.venue_is_structure ?? null]; }))
    .toEqual(['Zz Théâtre Propre', '9 quai Propre', '35400', 'Saint-Malo', 48.65, -2.0, null]);
  expect((await ecritures(page)).filter(w => w.startsWith('shows')), 'seule sh-2 a été écrite (confirmation explicite)').toEqual(['shows:update']);
  expectClean(ctx);
});

test('« Lieu à confirmer » : date dont seul le département diffère de la structure → seulement « Choisir le lieu du concert » (v1.77.2)', async ({ page }) => {
  const ctx = await openApp(page);
  await ouvrir(page);
  // sh-2 : ni adresse, ni code postal, même ville que la structure (Villeexemple, 75) ; seul son département diffère
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js'); const s = S.db.shows.find(s => s.id === 'sh-2');
    Object.assign(s, { department: '92', address: null, postal_code: null, city: 'Villeexemple' }); touch('shows'); (await import('./js/app.js')).render(); });
  await page.locator('.plan-row[data-id="sh-2"] [data-act=lieuAConfirmer]').click();
  const dlg = page.locator('dialog.ask');
  await expect(dlg).toContainText('ne peut pas être confirmée telle quelle');
  await expect(dlg).toContainText('département 92');
  await expect(dlg.getByRole('button', { name: 'Le concert a lieu à cette adresse' })).toHaveCount(0);
  await expect(dlg.getByRole('button', { name: 'Choisir le lieu du concert' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  // même département (« 75 ») ou département de la date non renseigné : la confirmation reste proposée
  for (const dep of ['75', null]) {
    await page.evaluate(async d => { const { S, touch } = await import('./js/state.js'); S.db.shows.find(s => s.id === 'sh-2').department = d; touch('shows'); (await import('./js/app.js')).render(); }, dep);
    await page.locator('.plan-row[data-id="sh-2"] [data-act=lieuAConfirmer]').click();
    await expect(page.locator('dialog.ask').getByRole('button', { name: 'Le concert a lieu à cette adresse' })).toBeVisible();
    await page.locator('dialog.ask').getByRole('button', { name: 'Annuler' }).click();
  }
  expect(await ecritures(page)).toEqual([]);
  expectClean(ctx);
});

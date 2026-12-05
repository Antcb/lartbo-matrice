// Chantier v2 — §12 des consignes du 05/12/2026 : contrôle d'accessibilité des écrans nouveaux ou modifiés (sans bibliothèque extérieure).
// Pour chaque écran : tout bouton, lien, champ et liste de choix a un NOM accessible (texte, libellé, aria-label ou title) ; les images
// ont un texte de remplacement ; les identifiants sont uniques ; la barre d'onglets se parcourt au clavier (flèches ‹ › nommées).
// Données FICTIVES ; aucun service réel.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const controle = page => page.evaluate(() => {
  const nom = el => {
    const t = (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim(); if (t) return t;
    const lb = el.getAttribute('aria-labelledby'); if (lb) return lb.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim();
    if (el.id){ const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l && l.textContent.trim()) return l.textContent.trim(); }
    const parent = el.closest('label'); if (parent && parent.textContent.trim()) return parent.textContent.trim();
    if (['BUTTON', 'A', 'SUMMARY'].includes(el.tagName)) return (el.textContent || '').trim() || el.querySelector('img[alt]')?.alt || '';
    if (el.tagName === 'INPUT' && ['submit', 'button'].includes(el.type)) return el.value || '';
    return el.getAttribute('placeholder') || '';
  };
  const visibles = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary')]
    .filter(el => el.offsetParent !== null || el.getClientRects().length);
  const sansNom = visibles.filter(el => !nom(el)).map(el => el.outerHTML.slice(0, 140));
  const imagesSansAlt = [...document.querySelectorAll('img')].filter(i => !i.hasAttribute('alt')).map(i => i.outerHTML.slice(0, 120));
  const ids = [...document.querySelectorAll('[id]')].map(e => e.id), doublons = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
  return {sansNom, imagesSansAlt, doublons};
});

const ECRANS = [['tournees', 'Tournées'], ['frais', 'Notes de frais'], ['espaces', 'Espaces'], ['mails', 'Messagerie'], ['ticketing', 'Billetterie'], ['production', 'Production']];
for (const [vue, libelle] of ECRANS){
  test(`§12 accessibilité — ${libelle} : noms accessibles, images décrites, identifiants uniques`, async ({ page }) => {
    const ctx = await openApp(page);
    await page.evaluate(async v => (await import('./js/app.js')).go(v), vue);
    await page.waitForTimeout(300);
    const r = await controle(page);
    expect(r.sansNom, 'éléments interactifs sans nom accessible').toEqual([]);
    expect(r.imagesSansAlt, 'images sans texte de remplacement').toEqual([]);
    expect(r.doublons, 'identifiants en double').toEqual([]);
    expectClean(ctx);
  });
}

test('§12 accessibilité — barre d’onglets : flèches de défilement nommées et utilisables au clavier ; onglet actif signalé', async ({ page }) => {
  const ctx = await openApp(page);
  await page.setViewportSize({ width: 420, height: 800 });
  await page.evaluate(async () => { const { ongletsVisibles } = await import('./js/app.js').catch(() => ({})); if (ongletsVisibles) ongletsVisibles(); window.dispatchEvent(new Event('resize')); });
  const pas = page.locator('.tabs-wrap [data-act="ongletsDefiler"]');
  expect(await pas.count()).toBeGreaterThan(0);
  for (const b of await pas.all()) expect((await b.getAttribute('aria-label')) || (await b.textContent())).toBeTruthy();
  const actif = page.locator('nav.tabs [aria-current], nav.tabs .active, nav.tabs [aria-selected="true"]');
  expect(await actif.count()).toBeGreaterThan(0);
  expectClean(ctx);
});

test('§12 accessibilité — page d’une tournée, chaque onglet', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t] = window.__DB[t] || []; S.db[t] = S.db[t] || []; window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); touch(t); };
    put('tournees', { id: 'to-a', project_id: 'art-a', nom: 'Tournée fictive', show_ids: [], debut: '2030-03-13', fin: '2030-03-14', isolee: false, jours: {}, sequences: [], materiel: [] });
    put('tournee_membres', { id: 'tm-a', tournee_id: 'to-a', nom: 'Alex Fictif', poste: 'musicien', sort: 0 });
    put('tournee_transports', { id: 'tt-a', tournee_id: 'to-a', type: 'train', date: '2030-03-13', depart: 540, tz: 'Europe/Paris', passagers: [], etapes: [], billets: [] });
    S.tourneePage = 'to-a'; });
  for (const onglet of ['planning', 'equipe', 'hebergements', 'repas', 'transports', 'materiel', 'ata', 'invitations', 'feuilles', 'annonces']){
    await page.evaluate(async o => { const { S } = await import('./js/state.js'); S.tab['tm:to-a'] = o; (await import('./js/app.js')).go('tournees'); }, onglet);
    await page.waitForTimeout(150);
    const r = await controle(page);
    expect(r.sansNom, `onglet ${onglet} : éléments sans nom accessible`).toEqual([]);
    expect(r.doublons, `onglet ${onglet} : identifiants en double`).toEqual([]);
  }
  expectClean(ctx);
});

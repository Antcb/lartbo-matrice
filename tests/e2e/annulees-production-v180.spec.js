// v1.80 — dates annulées dans Production (demande d'Anthony du 01/12/2026) : toutes les dates « Annulée » de l'année apparaissent
// dans la liste avec les autres dates de l'artiste (fond rouge pâle, étiquette), avec ou sans fiche d'annulation, et comptent dans
// les chiffres ; sans fiche, seules leurs lignes émises ou payées comptent (jamais un montant prévu ni le cachet initial).
// « Sans Suite » reste hors de Production. Données FICTIVES (« Lune Ardente »).
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const Y = new Date().getFullYear() + 1;
const shows = [
  // confirmée en booking : commission 600 € émise (référence)
  { id: 'v180-c', project_id: 'art-a', venue: 'Salle Confirmée', city: 'Nantes', date: `${Y}-05-10`, status: 'Confirmée Salle', contract_type: 'Cession', fee_ht: 4000, artbo_pct: 15, prod_mode: 'booking' },
  // annulée SANS fiche, booking : commission 600 € émise et payée → comptée
  { id: 'v180-a', project_id: 'art-a', venue: 'Salle Annulée', city: 'Limoges', date: `${Y}-05-16`, status: 'Annulée', contract_type: 'Co-Réalisation', fee_ht: 4000, artbo_pct: 15, prod_mode: 'booking' },
  // annulée SANS fiche, production : cachet 5 000 € jamais facturé, commission prévue non versée → rien ne compte
  { id: 'v180-p', project_id: 'art-a', venue: 'Salle Prévue', city: 'Brest', date: `${Y}-05-20`, status: 'Annulée', contract_type: 'Cession', fee_ht: 5000, artbo_pct: 15, prod_mode: 'production' },
  // sans suite : hors de Production
  { id: 'v180-s', project_id: 'art-a', venue: 'Salle Sans Suite', city: 'Lyon', date: `${Y}-05-25`, status: 'Sans Suite', contract_type: 'Cession', fee_ht: 3000, artbo_pct: 15, prod_mode: 'booking' },
];
const payments = [
  { id: 'v180-c-c', show_id: 'v180-c', kind: 'artbo', label: 'Commission L’ArtBo', amount: 600, vat_rate: 0, sort: 30, invoice_number: 'F-TEST-180-C' },
  { id: 'v180-a-c', show_id: 'v180-a', kind: 'artbo', label: 'Commission L’ArtBo', amount: 600, vat_rate: 0, sort: 30, invoice_number: 'F-TEST-180-A', paid_at: `${Y}-01-07` },
  { id: 'v180-p-a', show_id: 'v180-p', kind: 'acompte', label: 'Acompte', pct: 30, amount: null, sort: 1 },
  { id: 'v180-p-s', show_id: 'v180-p', kind: 'solde', label: 'Solde', pct: 70, amount: null, sort: 2 },
  { id: 'v180-p-c', show_id: 'v180-p', kind: 'artbo', label: 'Commission L’ArtBo', amount: null, sort: 30 },
];

test('v1.80 — dates annulées dans la liste de Production, fond rouge pâle, montants émis seulement ; « Sans Suite » absente', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async ([shows, payments, Y]) => {
    const { S, touch } = await import('./js/state.js'); const app = await import('./js/app.js');
    for (const db of [S.db, window.__DB]){
      db.shows.push(...structuredClone(shows)); db.show_payments.push(...structuredClone(payments));
      db.annulations ||= []; db.reglements ||= []; db.pennylane_avoirs ||= [];
    }
    for (const t of ['shows', 'show_payments', 'annulations']) touch(t);
    S.year = Y; app.go('production'); app.render();
  }, [shows, payments, Y]);

  // dans la liste, avec les autres dates de l'artiste (même groupe), dans l'ordre des dates
  const groupe = page.locator('section.group').filter({ has: page.locator('#prod-v180-c') });
  await expect(groupe.locator('#prod-v180-a')).toHaveCount(1);
  await expect(groupe.locator('#prod-v180-p')).toHaveCount(1);
  const ordre = await groupe.locator('.prod-row[id^="prod-v180"]').evaluateAll(els => els.map(e => e.id));
  expect(ordre).toEqual(['prod-v180-c', 'prod-v180-a', 'prod-v180-p']);
  // différenciées : classe, étiquette, fond rouge pâle (jeton --danger-tint) ; la date confirmée ne l'est pas
  await expect(page.locator('#prod-v180-a.prod-annulee .annulee-tag')).toHaveText('Annulée');
  await expect(page.locator('#prod-v180-c')).not.toHaveClass(/prod-annulee/);
  const fonds = await page.evaluate(() => [getComputedStyle(document.querySelector('#prod-v180-a > .prod-head')).backgroundColor,
    getComputedStyle(document.querySelector('#prod-v180-c > .prod-head')).backgroundColor]);
  expect(fonds[0]).toBe('rgb(251, 228, 225)');
  expect(fonds[1]).not.toBe(fonds[0]);
  // « Sans Suite » : hors de Production ; compteur : confirmées à part, annulées signalées
  await expect(page.locator('#prod-v180-s')).toHaveCount(0);
  await expect(page.locator('body')).toContainText('1 date confirmée · 2 annulées');
  // chiffres : commission annulée émise comptée (600 + 600) ; cachet et commission seulement prévus de la date annulée sans fiche : rien
  await expect(page.locator('.stat-row .stat').first()).toContainText('1 200,00');
  const calc = await page.evaluate(async () => {
    const c = await import('./js/calc.js'); const { S } = await import('./js/state.js');
    const s = id => S.db.shows.find(x => x.id === id);
    return { reste: c.financeOf([s('v180-p')]).resteProd, netA: c.netArtbo(s('v180-a')), netP: c.netArtbo(s('v180-p')) };
  });
  expect(calc).toEqual({ reste: 0, netA: 600, netP: 0 });
  // « Tout déplier » ouvre aussi les dates annulées
  await page.locator('[data-act=expandAll]').click();
  await expect(page.locator('#prod-v180-a')).toHaveClass(/open/);
  expectClean(ctx);
});

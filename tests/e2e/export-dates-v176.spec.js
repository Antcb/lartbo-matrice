// v1.76 — point 14 : export des dates (Booking › Exporter), données FICTIVES de la fausse base.
// Code postal et ville du LIEU DE REPRÉSENTATION (jamais l'organisateur domicilié ailleurs), codes postaux en texte ;
// « Cachet HT » et « Montant HT après déduction de la commission » : options indépendantes.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openApp, expectClean } from './helpers.js';

async function ouvrir(page) {
  await page.evaluate(async () => {
    const { S, touch } = await import('./js/state.js'); const app = await import('./js/app.js');
    const y = new Date().getFullYear();
    const ajout = {
      structures: [
        // organisateur domicilié à Paris, concert à Saint-Malo
        { id: 'st-9', name: 'Asso Organisatrice', address: '1 rue du Siège', postal_code: '75011', city: 'Paris', country: 'France', department_code: '75' },
        // organisateur de l'Ain, code postal à zéro initial
        { id: 'st-8', name: 'Salle de l’Ain', address: '2 place du Marché', postal_code: '01000', city: 'Bourg-en-Bresse', country: 'France', department_code: '01' },
      ],
      shows: [
        { id: 'sh-9', project_id: 'art-a', structure_id: 'st-9', venue: 'Théâtre du Port', date: `${y}-03-10`, address: '5 quai Est', postal_code: '35400',
          city: 'Saint-Malo', department: '35', status: 'Confirmée Salle', contract_type: 'Cession', fee_ht: 2000, prod_mode: 'production' },
        // lieu non renseigné, organisateur non confirmé comme lieu : cellules vides (jamais Paris / 75011)
        { id: 'sh-10', project_id: 'art-a', structure_id: 'st-9', venue: 'Lieu à préciser', date: `${y}-04-10`, status: 'Option Salle', fee_ht: 1500 },
        // structure confirmée comme lieu : son code postal, zéro initial gardé ; commission explicitement nulle
        { id: 'sh-11', project_id: 'art-a', structure_id: 'st-8', venue: 'Salle de l’Ain', date: `${y}-05-10`, venue_is_structure: true,
          status: 'Confirmée Salle', contract_type: 'Cession', fee_ht: 1500, prod_mode: 'booking' },
        // coproduction sans ligne de commission : commission 0 → net = cachet ; cachet non renseigné : cellules vides
        { id: 'sh-12', project_id: 'art-a', structure_id: 'st-8', venue: 'Copro Test', date: `${y}-06-20`, status: 'Confirmée Salle', contract_type: 'Co-Production', fee_ht: 1000 },
        { id: 'sh-13', project_id: 'art-a', structure_id: 'st-8', venue: 'Sans cachet', date: `${y}-07-20`, status: 'Option Salle' },
        // commission inconnue (montant illisible sur la ligne ; la fiche l'affiche à 0) : net vide, cachet gardé
        { id: 'sh-14', project_id: 'art-a', structure_id: 'st-8', venue: 'Commission inconnue', date: `${y}-08-20`, status: 'Confirmée Salle', contract_type: 'Cession', fee_ht: 1200 },
      ],
      show_payments: [
        { id: 'pa-9', show_id: 'sh-9', kind: 'artbo', label: "Commission L'ArtBo", amount: 300, sort: 30 },
        { id: 'pa-11', show_id: 'sh-11', kind: 'artbo', label: "Commission L'ArtBo", amount: 0, sort: 30 },
        { id: 'pa-14', show_id: 'sh-14', kind: 'artbo', label: "Commission L'ArtBo", amount: 'illisible', sort: 30 },
      ],
    };
    for (const db of [window.__DB, S.db]) for (const [t, rows] of Object.entries(ajout)) db[t] = [...(db[t] || []), ...JSON.parse(JSON.stringify(rows))];
    for (const t of Object.keys(ajout)) touch(t);
    S.project = 'art-a'; S.year = y; window.__calls.length = 0;
    app.go('booking'); app.render();
  });
  await page.locator('[data-act="exportShows"]').first().click();
  return page.locator('#modal');
}

async function lire(page, d) {
  const b64 = readFileSync(await d.path()).toString('base64');
  return page.evaluate(async b => {
    const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer);
    const ws = wb.worksheets[0], out = [];
    ws.eachRow({ includeEmpty: false }, (r, i) => { if (i >= 6) out.push(Array.from({ length: ws.columnCount }, (_, j) => { const v = r.getCell(j + 1).value;
      return { v: v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null, t: typeof v, fmt: r.getCell(j + 1).numFmt || '' }; })); });
    return out;
  }, b64);
}
const telecharger = async (page, dlg) => { const d = page.waitForEvent('download'); await dlg.getByRole('button', { name: 'Télécharger' }).click(); return lire(page, await d); };

test('Lieu de représentation dans une autre commune que l’organisateur : sa ville et son code postal, jamais ceux de l’organisateur', async ({ page }) => {
  const ctx = await openApp(page);
  const dlg = await ouvrir(page);
  // options de montant décochées par défaut : aucune colonne de montant
  await expect(dlg.locator('[name="price"]')).not.toBeChecked();
  await expect(dlg.locator('[name="net"]')).not.toBeChecked();
  const t = await telecharger(page, dlg);
  const h = t[0].map(c => c.v);
  expect(h).toEqual(['Jour', 'Date', 'Salle / festival / événement', 'Code postal', 'Ville', 'Dépt / pays', 'Statut']);
  const ligne = nom => { const r = t.find(r => r[2].v === nom); return Object.fromEntries(h.map((k, i) => [k, r[i]])); };
  const port = ligne('Théâtre du Port');
  expect([port['Code postal'].v, port.Ville.v]).toEqual(['35400', 'Saint-Malo']);
  expect(JSON.stringify(t)).not.toContain('75011');
  expect(JSON.stringify(t)).not.toContain('Paris');
  // lieu non renseigné : cellules vides
  const vide = ligne('Lieu à préciser');
  expect([vide['Code postal'].v, vide.Ville.v]).toEqual([null, null]);
  // structure confirmée comme lieu : code postal en texte, zéro initial gardé
  const ain = ligne('Salle de l’Ain');
  expect(ain['Code postal']).toEqual({ v: '01000', t: 'string', fmt: '@' });
  expect(ain.Ville.v).toBe('Bourg-en-Bresse');
  expect(await page.evaluate(() => window.__calls.filter(c => c.op !== 'select').length)).toBe(0);
  expectClean(ctx);
});

test('Deux montants : cachet 2 000 € HT, commission 300 € HT → 1 700 € HT après commission ; options indépendantes', async ({ page }) => {
  const ctx = await openApp(page);
  let dlg = await ouvrir(page);
  await dlg.locator('[name="price"]').check({ force: true });
  await dlg.locator('[name="net"]').check({ force: true });
  let t = await telecharger(page, dlg);
  let h = t[0].map(c => c.v);
  expect(h.slice(-2)).toEqual(['Cachet HT', 'Montant HT après déduction de la commission']);
  const val = (nom, col) => t.find(r => r[2].v === nom)[h.indexOf(col)];
  expect(val('Théâtre du Port', 'Cachet HT')).toMatchObject({ v: 2000, fmt: '#,##0.00 €;-#,##0.00 €' });
  expect(val('Théâtre du Port', 'Montant HT après déduction de la commission')).toMatchObject({ v: 1700, fmt: '#,##0.00 €;-#,##0.00 €' });
  // commission explicitement nulle : net = cachet
  expect(val('Salle de l’Ain', 'Montant HT après déduction de la commission').v).toBe(1500);
  // commission inconnue : net vide, cachet gardé ; commission à 0 (sh-11, ci-dessus) : net = cachet
  expect([val('Commission inconnue', 'Cachet HT').v, val('Commission inconnue', 'Montant HT après déduction de la commission').v]).toEqual([1200, null]);
  // coproduction sans ligne de commission : net = cachet ; cachet non renseigné : cellules vides
  expect(val('Copro Test', 'Montant HT après déduction de la commission').v).toBe(1000);
  expect([val('Sans cachet', 'Cachet HT').v, val('Sans cachet', 'Montant HT après déduction de la commission').v]).toEqual([null, null]);
  // date pas encore confirmée, sans ligne de commission : taux applicable, comme la fiche ; date d'exemple sh-1 : 15 % de 6 000 → 5 100
  expect(val('Festival Fictif', 'Montant HT après déduction de la commission').v).toBe(5100);
  // chaque ligne = la fiche de la date (onglet Budget : cachet avant commission, net après commission)
  const fiche = await page.evaluate(async () => { const { showBudget } = await import('./js/budget.js'); const { S } = await import('./js/state.js');
    return Object.fromEntries(S.db.shows.filter(s => s.project_id === 'art-a' && s.fee_ht != null && s.id !== 'sh-14').map(s => { const b = showBudget(s);
      return [s.venue, [b.fee, Math.round((b.gross - b.com) * 100) / 100]]; })); });
  for (const r of t.slice(1)) if (fiche[r[2].v]) expect([r[h.indexOf('Cachet HT')].v, r[h.indexOf('Montant HT après déduction de la commission')].v], r[2].v).toEqual(fiche[r[2].v]);
  expect(fiche['Lieu à préciser'][1]).toBeLessThan(1500);

  // le net seul
  await page.keyboard.press('Escape').catch(() => {});
  dlg = page.locator('#modal');
  await page.locator('[data-act="exportShows"]').first().click();
  await dlg.locator('[name="net"]').check({ force: true });
  t = await telecharger(page, dlg);
  h = t[0].map(c => c.v);
  expect(h.includes('Cachet HT')).toBe(false);
  expect(h.at(-1)).toBe('Montant HT après déduction de la commission');
  expectClean(ctx);
});

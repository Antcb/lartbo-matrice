// Chantier v2 — §69 à §75 : notes de frais (saisie, regroupement, soumission, validation, lignes, report au budget, remboursement,
// document dans l'ordre des lignes, doublon de trajet refusé). Données FICTIVES.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const Y = new Date().getFullYear();
async function seed(page) {
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const add = (t, r) => { (window.__DB[t] ||= []).push(structuredClone(r)); (S.db[t] ||= []).push(structuredClone(r)); };
    add('shows', { id: 'nf-1', project_id: 'art-a', structure_id: 'st-1', venue: 'Salle Frais', city: 'Villeexemple', date: `${y}-06-10`, status: 'Confirmée Salle', contract_type: 'Cession', prod_mode: 'production', fee_ht: 1000 });
    for (const d of [window.__DB, S.db]) d.settings.push({ key: 'ndf_valideurs', value: ['testeur@example.com'] }, { key: 'ndf_baremes', value: [{ id: 'b1', label: 'Barème fictif', par_km: 0.5, fixe: 0 }] });
    ['shows', 'settings'].forEach(touch); (await import('./js/app.js')).go('frais'); }, Y);
}
const db = (page, t) => page.evaluate(t => structuredClone(window.__DB[t] || []), t);

test('Dépense → note → soumise → lignes → validée (budget) → remboursée ; document dans l’ordre des lignes', async ({ page, context }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.getByRole('button', { name: 'Nouvelle dépense' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=categorie]').selectOption('peage');
  await m.locator('[name=fournisseur]').fill('Autoroute fictive');
  await m.locator('[name=ttc]').fill('24'); await m.locator('[name=taux]').fill('20');
  await m.locator('input[name=shows][value="nf-1"]').check({ force: true });
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle dépense' }).click();
  await m.locator('[name=categorie]').selectOption('repas');
  await m.locator('[name=ttc]').fill('15');   // TVA illisible : non inventée
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'ndf_depenses')).length).toBe(2);
  await expect(page.locator('[data-ndf-depenses]').first()).toContainText('non déterminée');
  // note de la période
  await page.getByRole('button', { name: 'Nouvelle note' }).click();
  await m.locator('[name=libelle]').fill('Juin fictif');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'ndf_depenses')).filter(d => d.note_id).length).toBe(2);
  const note = page.locator('section[data-note]');
  await note.getByRole('button', { name: 'Soumettre' }).click();
  await page.locator('dialog.ask button', { hasText: 'Soumise' }).click();
  await page.locator('dialog.ask button', { hasText: 'Soumettre' }).click();   // justificatifs manquants : confirmé
  await expect.poll(async () => (await db(page, 'ndf_notes'))[0].statut).toBe('soumise');
  await expect(note).toContainText('Soumise');
  // lignes : la 2e refusée avec motif
  await note.getByRole('button', { name: 'Accepter / refuser des lignes' }).click();
  await m.locator('[name=acc_1]').uncheck();
  await m.locator('button[type=submit]').click();
  await expect(page.locator('body')).toContainText('motif obligatoire');
  await m.locator('[name=motif_1]').fill('Repas hors mission');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await note.getByRole('button', { name: 'Valider' }).click();
  await page.locator('dialog.ask button', { hasText: 'Validée' }).click();
  await expect.poll(async () => (await db(page, 'budget_lines')).filter(l => l.ndf_depense_id).map(l => [l.show_id, l.category, l.amount])).toEqual([['nf-1', 'VHR', 24]]);
  await expect(note).toContainText('reste à rembourser 24,00');
  await note.getByRole('button', { name: 'Noter un remboursement' }).click();
  await m.locator('[name=compte]').fill('Compte fictif'); await m.locator('[name=reference]').fill('VIR-FICTIF');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'ndf_notes'))[0].statut).toBe('remboursee');
  // document : tableau numéroté puis une page par ligne, dans le même ordre
  const [doc] = await Promise.all([context.waitForEvent('page'), page.locator('section[data-note] [data-act=ndfDocument]').click()]);
  await doc.waitForLoadState();
  const titres = await doc.locator('.piece h2').allTextContents();
  expect(titres.map(t => t.split(' — ')[0])).toEqual(['Ligne 1', 'Ligne 2']);
  await expect(doc.locator('body')).toContainText('à rembourser');
  expectClean(ctx);
});

test('Indemnités kilométriques : barème obligatoire ; même trajet déjà remboursé en frais réels → refusé', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const tr = { id: 'tr-1', label: 'Aller fictif', show_ids: ['nf-1'], vehicules: [] };
    const dep = { id: 'dp-1', personne_email: 'testeur@example.com', date: '2026-06-09', categorie: 'carburant', trajet_id: 'tr-1', lignes_tva: [{ ttc: 80 }], statut_ligne: 'en_attente' };
    for (const d of [window.__DB, S.db]) { d.trajets.push(structuredClone(tr)); d.ndf_depenses.push(structuredClone(dep)); }
    touch('trajets'); touch('ndf_depenses'); (await import('./js/app.js')).render(); });
  await page.getByRole('button', { name: 'Nouvelle dépense' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=categorie]').selectOption('ik');
  await m.locator('[name=km]').fill('300');
  await m.locator('button[type=submit]').click();
  await expect(page.locator('body')).toContainText('Barème à choisir');
  await m.locator('[name=bareme]').selectOption('b1');
  await m.locator('[name=trajet_id]').selectOption('tr-1');
  await m.locator('button[type=submit]').click();
  await page.locator('dialog.ask button', { hasText: 'Enregistrer quand même' }).click();
  await expect(page.locator('body')).toContainText('ce trajet est déjà remboursé');
  expect((await db(page, 'ndf_depenses')).length).toBe(1);
  expectClean(ctx);
});

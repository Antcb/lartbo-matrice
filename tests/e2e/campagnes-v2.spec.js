// Chantier v2 — §41 à §47 du cahier des charges du 03/12/2026 : campagnes Brevo. Données FICTIVES ; fonction Brevo simulée (aucun appel réel).
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const BREVO = {
  campagnes: { ok: true, campaigns: [{ id: 11, name: 'Lettre de printemps', subject: 'Nouveautés', status: 'draft', statistics: { globalStats: { sent: 0 } } },
    { id: 12, name: 'Lettre d’hiver', subject: 'Bilan', status: 'sent', sentDate: '2026-12-01T10:00:00Z', statistics: { globalStats: { sent: 200, delivered: 190, uniqueViews: 95, uniqueClicks: 19 } } }] },
  modeles: { ok: true, templates: [{ id: 5, name: 'Modèle maison', subject: 'Objet type' }] },
  expediteurs: { ok: true, senders: [{ id: 1, name: 'L’ArtBo', email: 'newsletter@exemple.invalid', active: true }] },
  listes: { ok: true, lists: [{ id: 7, name: 'Programmateurs', uniqueSubscribers: 120 }] },
};
async function preparer(page) {
  await page.evaluate(async b => {
    window.__FN_DATA = { 'brevo-campagnes': body => body.action in b ? b[body.action] : { ok: true, id: 99 } };
    const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('structures', { id: 'cs-1', name: 'Festival Fictif', tags: ['Festival'], department_code: '45' });
    put('contacts', { id: 'cc-1', first_name: 'Prog', email: 'prog@festival.invalid', roles: ['Programmateur'] });
    put('contacts', { id: 'cc-2', first_name: 'Double', email: 'PROG@festival.invalid' });
    put('contact_structures', { contact_id: 'cc-1', structure_id: 'cs-1' }); put('contact_structures', { contact_id: 'cc-2', structure_id: 'cs-1' });
    ['structures', 'contacts', 'contact_structures'].forEach(touch);
    S.tab.com = 'campagnes'; (await import('./js/app.js')).go('communication'); }, BREVO);
}
const appels = page => page.evaluate(() => window.__calls.filter(c => c.fn === 'brevo-campagnes').map(c => c.body));

test('Campagnes Brevo : liste et statistiques, création depuis un modèle (copie), envoi seulement avec confirmation écrite', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page);
  const t = page.locator('[data-campagnes]');
  await expect(t).toContainText('Lettre de printemps'); await expect(t.locator('[data-campagne="12"]')).toContainText('50 %');
  await expect(t.locator('[data-campagne="12"]')).not.toContainText('Envoyer');                          // envoyée : ni modification ni envoi
  await page.locator('[data-key=camp][data-tab=modeles]').click();
  await page.locator('[data-modele="5"]').getByRole('button', { name: 'Campagne à partir de ce modèle' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=nom]').fill('Rentrée'); await m.locator('[name=objet]').fill('La rentrée');
  await m.locator('input[name=listes][value="7"]').check({ force: true });
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  expect((await appels(page)).find(b => b.action === 'creer')).toMatchObject({ nom: 'Rentrée', modele_id: 5, listes: [7], expediteur: { id: 1 } });
  await page.locator('[data-key=camp][data-tab=campagnes]').click();
  await page.locator('[data-campagne="11"]').getByRole('button', { name: 'Envoyer…' }).click();
  await page.locator('dialog.ask #ask-input').fill('envoyer'); await page.locator('dialog.ask button', { hasText: 'Valider' }).click();
  await expect(page.locator('dialog.ask .help.err')).toContainText('Écris ENVOYER');
  await page.locator('dialog.ask #ask-input').fill('ENVOYER'); await page.locator('dialog.ask button', { hasText: 'Valider' }).click();
  await expect.poll(async () => (await appels(page)).filter(b => b.action === 'envoyer')).toEqual([{ action: 'envoyer', id: '11', confirmation: 'ENVOYER' }]);
  expectClean(ctx);
});

test('Destinataires : une adresse = un envoi, exclusions expliquées ; lettre par blocs avec aperçus ordinateur et téléphone', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page);
  await page.locator('[data-key=camp][data-tab=destinataires]').click();
  await page.getByRole('button', { name: 'Critères' }).click();
  await page.locator('#modal input[name=tags][value="Festival"]').check({ force: true }); await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('[data-decompte]')).toContainText('1 adresse(s) retenue(s)');
  await expect(page.locator('[data-decompte]')).toContainText('même adresse qu’un autre contact (un seul envoi) : 1');
  await page.locator('[data-key=camp][data-tab=lettres]').click();
  await page.getByRole('button', { name: 'Nouvelle lettre' }).click(); await page.locator('dialog.ask #ask-input').fill('Lettre fictive'); await page.locator('dialog.ask button', { hasText: 'Valider' }).click();
  await page.getByRole('button', { name: '+ Bouton' }).click();
  await expect(page.locator('[data-blocs] li')).toHaveCount(2);
  await page.locator('[data-act=campBlocMove][data-i="1"][data-s="-1"]').click();
  await expect.poll(() => page.evaluate(() => window.__DB.campagnes_lettres[0].blocs.map(b => b.type))).toEqual(['bouton', 'texte']);
  await expect.poll(() => page.locator('.camp-tel').evaluate(e => e.shadowRoot?.innerHTML || '')).toContain('contact.PRENOM');
  expectClean(ctx);
});

// (relecture) programmation = envoi réel différé : même confirmation écrite ; heure de Paris quel que soit le fuseau de l'appareil
test.describe('appareil à New York', () => {
  test.use({ timezoneId: 'America/New_York' });
  test('Programmer : confirmation ENVOYER exigée, heure de Paris convertie', async ({ page }) => {
    const ctx = await openApp(page);
    await preparer(page);
    await page.locator('[data-campagne="11"]').getByRole('button', { name: 'Programmer' }).click();
    const m = page.locator('#modal');
    await m.locator('[name=jour]').fill('2027-07-15'); await m.locator('[name=heure]').fill('14:30');
    await m.locator('button[type=submit]').click();
    await page.locator('dialog.ask #ask-input').fill('ENVOYER'); await page.locator('dialog.ask button', { hasText: 'Valider' }).click();
    await expect.poll(async () => (await appels(page)).filter(b => b.action === 'programmer')).toEqual([{ action: 'programmer', id: '11', quand: '2027-07-15T12:30:00.000Z', confirmation: 'ENVOYER' }]);
    expectClean(ctx);
  });
});

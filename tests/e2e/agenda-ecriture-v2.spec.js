// Chantier v2 — §20 à §22 du cahier des charges du 03/12/2026 : écriture des dates Option / Confirmé dans l'agenda de l'artiste.
// Données FICTIVES ; fonction serveur simulée (aucun agenda réel).
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

test('Agenda : activation par agenda, prévisualisation de la première synchronisation, validation, erreurs affichées', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const cal = { id: 'cal-1', project_id: S.db.projects[0].id, calendar_id: 'agenda-fictif@group.calendar.google.com', calendar_name: 'Agenda fictif', status: 'actif', last_ok_at: new Date().toISOString(), ecriture: false };
    for (const db of [S.db, window.__DB]) db.artist_calendars = [structuredClone(cal)]; touch('artist_calendars');
    window.__FN_DATA = { 'agenda-ecrire': b => b.mode === 'apercu'
      ? { ok: true, plan: { creer: [{ show_id: 's1', evenement: { summary: 'Option — Salle Exemple — Villeexemple', start: { date: '2027-03-13' } } }], recreer: [], modifier: [], supprimer: [], inchanges: 2 } }
      : { ok: true, resultat: { crees: 1, modifies: 0, supprimes: 0, erreurs: [] } } };
    const { editProject } = await import('./js/forms.js'); editProject(S.db.projects[0].id); });
  const bloc = page.locator('[data-cal-ecriture="cal-1"]');
  await expect(bloc).toContainText('désactivé');
  await bloc.getByRole('button', { name: 'Activer l’écriture des dates' }).click();
  await page.locator('dialog.ask button', { hasText: 'Activer' }).click();
  await expect.poll(() => page.evaluate(() => window.__DB.artist_calendars[0].ecriture)).toBe(true);
  await page.evaluate(async () => { const { S } = await import('./js/state.js'); const { editProject } = await import('./js/forms.js'); document.querySelector('#modal')?.close?.(); editProject(S.db.projects[0].id); });
  await page.locator('[data-cal-ecriture="cal-1"]').getByRole('button', { name: 'Prévisualiser la première synchronisation' }).click();
  const d = page.locator('dialog.ask'); await expect(d).toContainText('+ Option — Salle Exemple — Villeexemple (13/03/2027)'); await expect(d).toContainText('2 date(s) déjà à jour');
  await d.locator('button', { hasText: 'Valider et écrire' }).click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.fn === 'agenda-ecrire').map(c => c.body.mode))).toEqual(['apercu', 'appliquer']);
  await expect(page.locator('.toast').last()).toContainText('1 créé(s)');
  expectClean(ctx);
});

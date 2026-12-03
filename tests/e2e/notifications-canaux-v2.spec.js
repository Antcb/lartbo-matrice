// Chantier v2, §83 : canal par catégorie (MATRICE, mail, les deux) et fréquence du récapitulatif, propres au compte. FICTIF.
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

test('Canal « mail seulement » : la notification quitte la cloche ; fréquence hebdomadaire enregistrée ; alerte jamais sans canal', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    for (const db of [S.db, window.__DB]) db.notifications.push({ id: 'nt-c', kind: 'contrat_envoi', title: 'Contrat à envoyer — Salle Fictive', created_at: new Date().toISOString(), read_by: [] });
    touch('notifications'); (await import('./js/app.js')).go('settings'); });
  const cloche = () => page.evaluate(async () => (await import('./js/selectors.js')).visibleNotifs().map(n => n.id).sort());
  expect(await cloche()).toContain('nt-c');
  const sel = page.locator('#prefs-perso [data-notif-canal="contrats_envoyer"]');
  await sel.selectOption('mail');
  await expect.poll(() => page.evaluate(() => window.__DB.user_preferences.find(p => p.email === 'testeur@example.com')?.notif_canaux)).toEqual({ contrats_envoyer: 'mail' });
  expect(await cloche()).not.toContain('nt-c');
  // l'alerte indispensable a un choix de canal, sans « aucune »
  const alerte = page.locator('#prefs-perso [data-notif-canal="alertes"] option');
  expect(await alerte.evaluateAll(os => os.map(o => o.value))).toEqual(['les_deux', 'matrice', 'mail']);
  // fréquence hebdomadaire : jour et heure
  await page.locator('#prefs-perso [data-notif-recap="frequence"]').selectOption('hebdo');
  await page.locator('#prefs-perso [data-notif-recap="jour"]').selectOption('5');
  await page.locator('#prefs-perso [data-notif-recap="heure"]').selectOption('9');
  await expect.poll(() => page.evaluate(() => window.__DB.user_preferences.find(p => p.email === 'testeur@example.com')?.notif_recap)).toEqual({ frequence: 'hebdo', heure: 9, jour: 5 });
  // décocher reste « aucune » (v1.82) : aucune tâche ni donnée touchée
  expect(await page.evaluate(() => window.__calls.filter(c => ['tasks', 'notifications'].includes(c.table) && c.op !== 'select').length)).toBe(0);
  expectClean(ctx);
});

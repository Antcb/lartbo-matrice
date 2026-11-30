// v1.78.4 — urgence du 30/11/2026 : la fenêtre du mail de confirmation (depuis une date) ne défilait plus quand le mail dépassait la
// hauteur de l'écran (texte et pièces jointes coupés, « Envoyer » hors d'atteinte). Parcours complet jusqu'à « Envoyer » avec un ENVOI
// SIMULÉ (script Google remplacé), sur ordinateur (écran bas), sur téléphone (clavier ouvert simulé) et dans la messagerie (même
// composant). La liste « Liens à vérifier » reste affichée. Données FICTIVES. Safari / iPhone réels : non testés ici (Chromium).
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const Y = new Date().getFullYear();
const LONG = Array.from({ length: 40 }, (_, i) => `<div>Paragraphe ${i + 1} du mail de confirmation, assez long pour dépasser la hauteur de l’écran. <a href="https://lien${i}.exemple.invalid/x">lien ${i}</a></div>`).join('');
const DATA = {
  structures: [{ id: 'sf-1', name: 'Salle Fictive', city: 'Ville' }],
  contacts: [{ id: 'cf-a', display_name: 'Alice Fictive', email: 'alice@exemple.invalid' }],
  contact_structures: [{ contact_id: 'cf-a', structure_id: 'sf-1' }],
  shows: [{ id: 'df-1', project_id: 'art-a', structure_id: 'sf-1', venue: 'Salle Fictive', city: 'Ville', status: 'Confirmée Salle', contract_type: 'Cession',
    fee_ht: 1000, prod_mode: 'production', date: `${Y + 1}-03-14`, conf_contact_id: 'cf-a' }],
  mail_templates: [{ id: 'mf-conf', project_id: 'art-a', project_ids: ['art-a'], kind: 'confirmation', name: 'Confirmation longue', subject: 'Confirmation', html: LONG,
    attachments: [{ path: 'modeles/fiche.pdf', name: 'fiche.pdf', size: 1200 }, { path: 'modeles/kit.pdf', name: 'kit.pdf', size: 1200 }] }],
  settings: [{ key: 'drive_webhook_url', value: 'https://script.google.com/macros/s/FICTIF/exec' }],
};
async function ouvrirConfirmation(page) {
  await page.evaluate(async t => { const { S, touch } = await import('./js/state.js');
    for (const [table, rows] of Object.entries(t)) { for (const r of rows) { (window.__DB[table] ||= []).push(structuredClone(r)); (S.db[table] ||= []).push(structuredClone(r)); } touch(table); }
    window.__script = []; window.__FN_REPLY = { 'script-google': b => { window.__script.push(b); return { ok: true, sent: true }; } };
    (await import('./js/mail.js')).prepareMail('df-1', 'confirmation'); }, DATA);
  const m = page.locator('#modal');
  await m.locator('#ml-tpl').selectOption('mf-conf');
  await expect(m.locator('#ml-body')).toContainText('Paragraphe 40');
  await m.locator('#ml-to-q').fill('alice@exemple.invalid');
  await page.waitForTimeout(300);
  return m;
}
const etat = page => page.evaluate(() => { const q = s => document.querySelector('#modal ' + s);
  return { cc: q('#ml-cc').value, subj: q('#ml-subj').value, pj: [...document.querySelectorAll('#modal #ml-files [data-att]')].map(c => c.closest('label').textContent.trim() + (c.checked ? ' ✓' : ' ✗')),
    pjBrouillon: q('#ml-files-draft').value }; });
/** l'élément est réellement atteignable : dans l'écran (hauteur h) et pas recouvert (le point central le désigne) */
const atteignable = (loc, h) => loc.evaluate((e, h) => { const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > h + 0.5) return false;
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && (e === hit || e.contains(hit)); }, h);
async function molette(page, loc, fois = 30) { const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + Math.min(b.height / 2, 20)); for (let i = 0; i < fois; i++) await page.mouse.wheel(0, 400); }

test('Confirmation depuis une date, écran bas (1280×600) : tout le mail se lit et se modifie, pièces jointes et « Envoyer » atteignables, envoi simulé', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const ctx = await openApp(page);
  const m = await ouvrirConfirmation(page);
  await m.locator('#ml-subj').fill('Confirmation retouchée');
  const avant = await etat(page);
  // la liste « Liens à vérifier » reste affichée (40 liens) et défile sur place
  await expect(m.locator('.links-panel .links-list li')).toHaveCount(40);
  // 1. lire tout le mail : le texte défile jusqu'au dernier paragraphe
  const corps = m.locator('#ml-body');
  await corps.scrollIntoViewIfNeeded();
  await molette(page, corps);
  expect(await corps.evaluate(e => Math.ceil(e.scrollTop + e.clientHeight) >= e.scrollHeight)).toBe(true);
  const dernier = corps.locator('div', { hasText: 'Paragraphe 40 ' });
  expect(await atteignable(dernier, 600)).toBe(true);
  // 2. le modifier à la fin
  await dernier.click(); await page.keyboard.press('End'); await page.keyboard.type(' AJOUT EN FIN DE MAIL');
  await expect(corps).toContainText('AJOUT EN FIN DE MAIL');
  // 3. la fenêtre défile jusqu'aux pièces jointes (avant la correction : coupées, fenêtre figée)
  const fenetre = m.locator('.modal-body');
  expect(await fenetre.evaluate(e => e.scrollHeight > e.clientHeight && getComputedStyle(e).overflowY)).toBe('auto');
  await molette(page, m.locator('.mail-wrap > .help'), 10);
  await fenetre.evaluate(e => { e.scrollTop = e.scrollHeight; });
  expect(await atteignable(m.locator('#ml-files [data-att="1"]'), 600)).toBe(true);
  expect(await atteignable(m.locator('.mail-wrap > .help'), 600)).toBe(true);
  // brouillon et pièces jointes intacts pendant la navigation
  expect(await etat(page)).toEqual(avant);
  // 4. « Envoyer maintenant » atteignable et envoi simulé
  const envoyer = m.locator('.modal-foot .btn.primary');
  expect(await atteignable(envoyer, 600)).toBe(true);
  await envoyer.click();
  await page.locator('dialog[open] button', { hasText: 'Envoyer le mail' }).click();
  await expect.poll(() => page.evaluate(() => window.__script.length)).toBe(1);
  const envoi = await page.evaluate(() => window.__script[0]);
  expect(envoi.action).toBe('draft');
  expect(envoi.payload).toMatchObject({ to: 'alice@exemple.invalid', subject: 'Confirmation retouchée', send: true });
  expect(envoi.payload.html).toContain('AJOUT EN FIN DE MAIL');
  expect(envoi.payload.attachments.map(a => a.name)).toEqual(['fiche.pdf', 'kit.pdf']);
  expectClean(ctx);
});

test.describe('Téléphone 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('Confirmation sur téléphone, clavier ouvert (simulé) : la fenêtre tient au-dessus du clavier, tout défile, « Envoyer » atteignable', async ({ page }) => {
    // clavier de l'iPhone simulé : la partie visible de l'écran passe à 480 px quand on écrit (visualViewport)
    await page.addInitScript(() => { const vv = new EventTarget(); let kb = false;
      Object.defineProperties(vv, { height: { get: () => kb ? 480 : innerHeight }, width: { get: () => innerWidth }, offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, scale: { get: () => 1 } });
      Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
      window.__clavier = v => { kb = v; vv.dispatchEvent(new Event('resize')); }; });
    const ctx = await openApp(page);
    const m = await ouvrirConfirmation(page);
    const avant = await etat(page);
    const corps = m.locator('#ml-body');
    await corps.scrollIntoViewIfNeeded(); await corps.click();
    await page.evaluate(() => window.__clavier(true));
    await expect.poll(() => m.evaluate(d => Math.round(d.getBoundingClientRect().height))).toBe(480);
    // la fenêtre (avec ses boutons) tient au-dessus du clavier ; « Envoyer » reste à portée
    const envoyer = m.locator('.modal-foot .btn.primary');
    expect(await atteignable(envoyer, 480)).toBe(true);
    // tout le mail défile dans la partie visible jusqu'à la fin et se modifie
    const fenetre = m.locator('.modal-body');
    await fenetre.evaluate(e => { e.scrollTop = e.scrollHeight; });
    const dernier = corps.locator('div', { hasText: 'Paragraphe 40 ' });
    await dernier.scrollIntoViewIfNeeded();
    expect(await atteignable(dernier, 480)).toBe(true);
    await dernier.click(); await page.keyboard.press('End'); await page.keyboard.type(' AJOUT TÉLÉPHONE');
    await fenetre.evaluate(e => { e.scrollTop = e.scrollHeight; });
    expect(await atteignable(m.locator('#ml-files [data-att="1"]'), 480)).toBe(true);
    expect(await etat(page)).toEqual(avant);
    // clavier refermé : plein écran de nouveau
    await page.evaluate(() => { document.activeElement.blur(); window.__clavier(false); });
    await expect.poll(() => m.evaluate(d => Math.round(d.getBoundingClientRect().height))).toBe(844);
    // clavier de nouveau ouvert : « Envoyer » touché sans le refermer
    await page.evaluate(() => window.__clavier(true));
    await expect.poll(() => m.evaluate(d => Math.round(d.getBoundingClientRect().height))).toBe(480);
    expect(await atteignable(envoyer, 480)).toBe(true);
    // « Envoyer » touché : la fenêtre ne bouge pas sous le doigt (seule la taille de l'écran visible compte, pas le champ actif)
    await page.evaluate(() => { window.__haut = []; document.addEventListener('pointerdown', () => window.__haut.push(document.querySelector('#modal .modal-foot .btn.primary').getBoundingClientRect().top), true);
      document.addEventListener('click', () => window.__haut.push(document.querySelector('#modal .modal-foot .btn.primary').getBoundingClientRect().top), true); });
    await envoyer.click();
    await page.locator('dialog[open] button', { hasText: 'Envoyer le mail' }).click();
    await expect.poll(() => page.evaluate(() => window.__script.length)).toBe(1);
    expect(await page.evaluate(() => window.__script[0].payload.html)).toContain('AJOUT TÉLÉPHONE');
    const h = await page.evaluate(() => window.__haut.slice(0, 2)); expect(h[0]).toBe(h[1]);
    expectClean(ctx);
  });
});

test('Messagerie (même composant) : mail long, la fenêtre défile jusqu’aux pièces jointes et « Envoyer » reste atteignable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const ctx = await openApp(page);
  await page.evaluate(async html => { (await import('./js/mailbox.js')).compose('new'); await new Promise(r => setTimeout(r, 300));
    document.querySelector('#modal #mc-body').innerHTML = html; }, LONG);
  const m = page.locator('#modal');
  await expect(m.locator('.links-panel .links-list li')).toHaveCount(40);
  const fenetre = m.locator('.modal-body');
  await fenetre.evaluate(e => { e.scrollTop = e.scrollHeight; });
  expect(await atteignable(m.locator('#mc-up').locator('..'), 600)).toBe(true);
  const corps = m.locator('#mc-body');
  await corps.evaluate(e => { e.scrollIntoView(); e.scrollTop = e.scrollHeight; });
  expect(await atteignable(corps.locator('div', { hasText: 'Paragraphe 40 ' }), 600)).toBe(true);
  expect(await atteignable(m.locator('.modal-foot .btn.primary'), 600)).toBe(true);
  expectClean(ctx);
});

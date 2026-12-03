// Chantier v2 — §9 du cahier des charges du 03/12/2026 : liens dans les éditeurs de mails et de modèles.
// Un clic sur un mot (ou une image) qui porte un lien ouvre une barre : adresse complète, Ouvrir (nouvel onglet, travail préservé),
// Modifier (texte, mise en forme et variables du modèle gardés), Copier l'adresse, Retirer le lien (texte ou image gardés).
// Essais obligatoires : un lien sur un mot dans l'éditeur de modèles (enregistrement, fermeture, réouverture) et dans un mail en cours
// de rédaction. Données FICTIVES, aucun envoi.
import { test, expect } from '@playwright/test';
import { openApp, expectClean as clean } from './helpers.js';

const Y = new Date().getFullYear();
const expectClean = ctx => clean({ ...ctx, errors: ctx.errors.filter(e => !/about:srcdoc|context is sandboxed|violates the following Content Security Policy/.test(e)) });
const IMG = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const HTML = `<div>Bonjour {{contact}},</div><div>Voir <a href="https://fiche.exemple.invalid/f/1"><b>notre fiche</b></a> puis <a href="{{lien_fiche}}">le formulaire</a>.</div>
  <div><a href="https://site.exemple.invalid/"><img src="${IMG}" alt="logo"></a></div>`;
const DATA = {
  structures: [{ id: 'sf-1', name: 'Salle Fictive', city: 'Ville' }],
  contacts: [{ id: 'cf-a', display_name: 'Alice Fictive', email: 'alice@exemple.invalid' }],
  contact_structures: [{ contact_id: 'cf-a', structure_id: 'sf-1' }],
  shows: [{ id: 'df-1', project_id: 'art-a', structure_id: 'sf-1', venue: 'Salle Fictive', city: 'Ville', status: 'Confirmée Salle', contract_type: 'Cession',
    fee_ht: 1000, prod_mode: 'production', date: `${Y + 1}-03-14`, conf_contact_id: 'cf-a' }],
  mail_templates: [{ id: 'mf-1', project_id: 'art-a', project_ids: ['art-a'], kind: 'boucle_tech', name: 'Boucle fictive', subject: 'Objet du modèle', html: HTML, attachments: [] }],
};
async function seed(page) {
  await page.evaluate(async t => { const { S, touch } = await import('./js/state.js');
    for (const [table, rows] of Object.entries(t)) { for (const r of rows) { (window.__DB[table] ||= []).push(structuredClone(r)); (S.db[table] ||= []).push(structuredClone(r)); } touch(table); }
    window.__script = []; window.__FN_REPLY = { 'script-google': b => { window.__script.push(b); return { ok: true }; } };
  }, DATA);
}
const pop = page => page.locator('.rt-linkpop');
const lienDe = (page, sel, texte) => page.locator(`${sel} a`, { hasText: texte });

test('Éditeur de modèles : lien sur un mot — repéré, adresse lue, ouvert, modifié (gras et variables gardés), copié, retiré ; enregistré puis rouvert', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const ctx = await openApp(page);
  await context.route(/exemple\.invalid/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><p>page fictive</p>' }));
  await seed(page);
  await page.evaluate(() => { import('./js/mail.js').then(m => m.editTemplate('mf-1')); });
  const ed = page.locator('#modal #tpl-body');
  await expect(ed).toContainText('notre fiche');
  // repérable : souligné, couleur de la marque
  expect(await lienDe(page, '#tpl-body', 'notre fiche').evaluate(a => getComputedStyle(a).textDecorationLine)).toContain('underline');
  // clic sur le mot : la barre montre l'adresse complète
  await page.locator('#tpl-body b', { hasText: 'notre fiche' }).click();
  await expect(pop(page)).toBeVisible();
  await expect(pop(page).locator('.lp-url')).toHaveText('https://fiche.exemple.invalid/f/1');
  // Ouvrir : nouvel onglet, la fenêtre du modèle reste ouverte
  const [onglet] = await Promise.all([context.waitForEvent('page'), pop(page).getByRole('button', { name: 'Ouvrir ↗' }).click()]);
  await onglet.waitForURL('https://fiche.exemple.invalid/f/1'); await onglet.close();
  await expect(page.locator('#modal #tpl-body')).toBeVisible();
  // Copier
  await pop(page).getByRole('button', { name: 'Copier l’adresse' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://fiche.exemple.invalid/f/1');
  // Modifier : même lien, texte et gras gardés
  await pop(page).getByRole('button', { name: 'Modifier' }).click();
  await pop(page).locator('.lp-edit input').fill('fiche.exemple.invalid/f/2');
  await page.keyboard.press('Enter');
  await expect(pop(page).locator('.lp-url')).toHaveText('https://fiche.exemple.invalid/f/2');
  expect(await ed.evaluate(e => e.querySelector('a b')?.closest('a').outerHTML)).toBe('<a href="https://fiche.exemple.invalid/f/2"><b>notre fiche</b></a>');
  // lien dont l'adresse est une variable du modèle : rien à ouvrir, adresse gardée telle quelle à la modification
  await lienDe(page, '#tpl-body', 'le formulaire').click();
  await expect(pop(page)).toContainText('adresse remplie à l’envoi');
  await pop(page).getByRole('button', { name: 'Modifier' }).click();
  await pop(page).locator('.lp-edit input').fill('{{lien_fiche}}?etape=2');
  await pop(page).getByRole('button', { name: 'OK' }).click();
  expect(await lienDe(page, '#tpl-body', 'le formulaire').getAttribute('href')).toBe('{{lien_fiche}}?etape=2');
  // Retirer le lien de l'image : l'image reste
  await page.locator('#tpl-body img').click();
  await expect(pop(page)).toContainText('Image avec lien');
  await pop(page).getByRole('button', { name: 'Retirer le lien' }).click();
  await expect(pop(page)).toHaveCount(0);
  expect(await ed.evaluate(e => [!!e.querySelector('img[alt=logo]'), !!e.querySelector('img')?.closest('a')])).toEqual([true, false]);
  // Échap ferme la barre ; enregistrement, fermeture et réouverture du modèle
  await page.locator('#tpl-body b', { hasText: 'notre fiche' }).click(); await expect(pop(page)).toBeVisible();
  await page.keyboard.press('Escape'); await expect(pop(page)).toHaveCount(0);
  await page.locator('#modal button[type=submit], #modal button:has-text("Enregistrer")').first().click();
  await expect.poll(() => page.evaluate(() => window.__DB.mail_templates.find(t => t.id === 'mf-1').html)).toContain('href="https://fiche.exemple.invalid/f/2"');
  const html = await page.evaluate(() => window.__DB.mail_templates.find(t => t.id === 'mf-1').html);
  expect(html).toContain('<b>notre fiche</b>'); expect(html).toContain('href="{{lien_fiche}}?etape=2"'); expect(html).toContain('{{contact}}');
  await page.evaluate(() => { import('./js/mail.js').then(m => m.editTemplate('mf-1')); });
  await page.locator('#tpl-body b', { hasText: 'notre fiche' }).click();
  await expect(pop(page).locator('.lp-url')).toHaveText('https://fiche.exemple.invalid/f/2');
  expect(await page.evaluate(() => window.__script.length), 'aucun envoi').toBe(0);
  expectClean(ctx);
});

test('Mail en cours de rédaction : lien modifié et retiré depuis la barre, brouillon intact (objet, texte), aucun envoi', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async () => { (await import('./js/mail.js')).prepareMail('df-1', 'boucle_tech'); });
  const ed = page.locator('#modal #ml-body');
  await expect(ed).toContainText('notre fiche');
  await page.locator('#modal #ml-subj').fill('Objet retouché');
  await page.locator('#ml-body b', { hasText: 'notre fiche' }).click();
  await expect(pop(page).locator('.lp-url')).toHaveText('https://fiche.exemple.invalid/f/1');
  await pop(page).getByRole('button', { name: 'Modifier' }).click();
  await pop(page).locator('.lp-edit input').fill('https://fiche.exemple.invalid/f/9');
  await pop(page).getByRole('button', { name: 'OK' }).click();
  expect(await lienDe(page, '#ml-body', 'notre fiche').getAttribute('href')).toBe('https://fiche.exemple.invalid/f/9');
  await pop(page).getByRole('button', { name: 'Retirer le lien' }).click();
  expect(await ed.evaluate(e => [e.textContent.includes('notre fiche'), !!e.querySelector('b')?.closest('a'), !!e.querySelector('b')])).toEqual([true, false, true]);
  // bouton « Lien » de la barre, curseur dans un lien existant : c'est ce lien qui est modifié (pas un lien dans le lien)
  await page.locator('#ml-body img').click(); await page.keyboard.press('Escape');
  await page.locator('#modal .rt-bar [data-rt=link]').click();
  await expect(page.locator('#modal .rt-link input')).toHaveValue('https://site.exemple.invalid/');
  await page.locator('#modal .rt-link input').fill('https://site.exemple.invalid/accueil'); await page.keyboard.press('Enter');
  expect(await ed.evaluate(e => [e.querySelectorAll('a a').length, e.querySelector('img').closest('a')?.getAttribute('href')])).toEqual([0, 'https://site.exemple.invalid/accueil']);
  await expect(page.locator('#modal #ml-subj')).toHaveValue('Objet retouché');
  expect(await page.evaluate(() => window.__script.length), 'aucun envoi').toBe(0);
  expectClean(ctx);
});

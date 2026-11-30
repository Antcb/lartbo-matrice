// v1.78 — point 09 : vérifier soi-même les liens avant l'envoi. Liens d'un aperçu de mail (texte cliquable, adresse en clair, bouton,
// image, mailto:, tel:) et d'un aperçu de document existant (.eml lu depuis le journal) ouverts dans un NOUVEL onglet ; la fenêtre et
// le brouillon (destinataires, copies, objet, texte, pièces jointes) restent intacts ; aucun envoi. Données FICTIVES.
import { test, expect } from '@playwright/test';
import { openApp, expectClean as clean } from './helpers.js';

const Y = new Date().getFullYear();
const m = page => page.locator('#modal');
// cadre de lecture isolé (sandbox) : blocage de ses ressources signalé, effet voulu (comme lecture-chronologie-v165)
const expectClean = ctx => clean({ ...ctx, errors: ctx.errors.filter(e => !/about:srcdoc|context is sandboxed|violates the following Content Security Policy/.test(e)) });
const IMG = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const HTML = `<div>Bonjour,</div><div>La fiche : <a href="https://fiche.exemple.invalid/f/123">remplir la fiche</a>.</div>
  <div><a href="https://drive.exemple.invalid/dossier" style="background:#283c63;color:#fff;padding:6px 12px">Ouvrir le dossier</a></div>
  <div><a href="https://site.exemple.invalid/"><img src="${IMG}" alt=""></a></div>
  <div>Programme en clair : https://programme.exemple.invalid/2027.</div>
  <div>Écrire : <a href="mailto:prog@exemple.invalid">prog@exemple.invalid</a> · Tél : <a href="tel:+33600000000">06 00 00 00 00</a></div>`;
const DATA = {
  structures: [{ id: 'sf-1', name: 'Salle Fictive', city: 'Ville' }],
  contacts: [{ id: 'cf-a', display_name: 'Alice Fictive', email: 'alice@exemple.invalid' }],
  contact_structures: [{ contact_id: 'cf-a', structure_id: 'sf-1' }],
  shows: [{ id: 'df-1', project_id: 'art-a', structure_id: 'sf-1', venue: 'Salle Fictive', city: 'Ville', status: 'Confirmée Salle', contract_type: 'Cession',
    fee_ht: 1000, prod_mode: 'production', date: `${Y + 1}-03-14`, conf_contact_id: 'cf-a' }],
  mail_templates: [{ id: 'mf-boucle', project_id: 'art-a', project_ids: ['art-a'], kind: 'boucle_tech', name: 'Boucle fictive', subject: 'Objet du modèle', html: HTML,
    attachments: [{ path: 'modeles/fiche-technique.pdf', name: 'fiche-technique.pdf', size: 1200 }, { id: 'DRIVEFICTIF0123456789abcdef', name: 'Plan de scène' },
      { path: 'modeles/rider.docx', name: 'rider.docx', size: 900 }, { path: 'modeles/plan.pdf', name: 'Plan de salle', size: 800 }] }],
};
async function seed(page) {
  await page.evaluate(async t => { const { S, touch } = await import('./js/state.js');
    for (const [table, rows] of Object.entries(t)) { for (const r of rows) { (window.__DB[table] ||= []).push(structuredClone(r)); (S.db[table] ||= []).push(structuredClone(r)); } touch(table); }
    window.__script = []; window.__FN_REPLY = { 'script-google': b => { window.__script.push(b); return { ok: true }; } };
  }, DATA);
}
const ouvrirMail = page => page.evaluate(async () => { (await import('./js/mail.js')).prepareMail('df-1', 'boucle_tech'); });
const etat = page => page.evaluate(() => { const q = s => document.querySelector('#modal ' + s);
  return { to: q('#ml-to').value, cc: q('#ml-cc').value, subj: q('#ml-subj').value, body: q('#ml-body').textContent.includes('PHRASE AJOUTÉE AU BROUILLON'),
    pj: [...document.querySelectorAll('#modal #ml-files [data-att]')].map(c => c.closest('label').textContent.replace(/\s+/g, ' ').trim() + (c.checked ? ' ✓' : ' ✗')) }; });
/** Clic qui doit ouvrir url dans un NOUVEL onglet : la requête part d'une autre page que MATRICE (les services extérieurs sont neutralisés
 *  par les tests : l'onglet reste vide, mais l'adresse demandée est vérifiée) ; l'onglet est refermé ensuite */
async function ouvre(context, page, clic, url){
  // les adresses fictives répondent une page simple (au lieu du 204 général des tests) : l'onglet arrive vraiment sur l'adresse
  if (!context._liensFictifs){ context._liensFictifs = true;
    await context.route(/exemple\.invalid|drive\.google\.com/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><p>page fictive</p>' })); }
  const avant = page.url();
  const [onglet] = await Promise.all([context.waitForEvent('page'), clic()]);
  expect(onglet, 'ouvert dans un nouvel onglet').not.toBe(page);
  await onglet.waitForURL(url);
  expect(page.url(), 'MATRICE reste sur sa page').toBe(avant);
  for (const p of context.pages()) if (p !== page) await p.close();
}
// client_errors : journal de démarrage de l'application (pas une écriture du test)
const aucunEnvoi = page => page.evaluate(() => ({ script: window.__script.length, ecritures: window.__calls.filter(c => c.op && c.op !== 'select' && c.table !== 'client_errors').length }));

test('Aperçu d’un mail : chaque lien s’ouvre dans un nouvel onglet, le brouillon modifié reste intact, aucun envoi', async ({ page, context }) => {
  const ctx = await openApp(page);
  await seed(page);
  await ouvrirMail(page);
  await expect(m(page).locator('#ml-body')).toContainText('remplir la fiche');
  await page.waitForTimeout(300);
  // brouillon modifié : destinataire, copie, objet, texte, pièce jointe décochée
  await m(page).locator('#ml-cc').evaluate(e => { e.value = 'copie@exemple.invalid'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await m(page).locator('#ml-subj').fill('Objet retouché pour le test');
  await m(page).locator('#ml-body').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' PHRASE AJOUTÉE AU BROUILLON');
  await m(page).locator('#ml-files [data-att="1"]').uncheck();
  const avant = await etat(page);
  expect(avant.subj).toBe('Objet retouché pour le test');
  expect(avant.pj).toEqual(['📎 fiche-technique.pdf ✓', '🔗 Plan de scène ✗', '📎 rider.docx ✓', '📎 Plan de salle ✓']);

  // liste des liens : texte cliquable, bouton, image, adresse en clair, mailto:, tel:
  const liste = m(page).locator('.links-panel .links-list li');
  await expect(liste).toHaveCount(6);
  const lignes = await liste.evaluateAll(ls => ls.map(l => l.textContent.replace(/\s+/g, ' ').trim()));
  expect(lignes.join('\n')).toMatch(/texte cliquable · remplir la fiche https:\/\/fiche\.exemple\.invalid\/f\/123/);
  expect(lignes.join('\n')).toMatch(/bouton · Ouvrir le dossier/);
  expect(lignes.join('\n')).toMatch(/image avec lien/);
  expect(lignes.join('\n')).toMatch(/adresse écrite en clair https:\/\/programme\.exemple\.invalid\/2027/);   // point final retiré
  await expect(m(page).locator('.links-list a[href="mailto:prog@exemple.invalid"]')).toHaveText('Écrire ✉');
  await expect(m(page).locator('.links-list a[href="tel:+33600000000"]')).toHaveText('Appeler ☎');

  // ouverture d'un lien web : nouvel onglet ; la fenêtre du mail reste ouverte
  for (const url of ['https://fiche.exemple.invalid/f/123', 'https://drive.exemple.invalid/dossier', 'https://site.exemple.invalid/', 'https://programme.exemple.invalid/2027'])
    await ouvre(context, page, () => liste.filter({ hasText: url }).locator('a[data-link-open]').click(), url);
  // Ctrl + clic sur le lien dans le texte : nouvel onglet aussi
  await ouvre(context, page, () => m(page).locator('#ml-body a', { hasText: 'remplir la fiche' }).click({ modifiers: ['Control'] }), 'https://fiche.exemple.invalid/f/123');
  // lien mailto: cliqué : rien ne change dans MATRICE
  await m(page).locator('.links-list a[href^="mailto:"]').click();
  // pièce jointe ouverte pour vérification : nouvel onglet (lien temporaire du stockage)
  const [o3] = await Promise.all([context.waitForEvent('page'), m(page).locator('#ml-files [data-att-open="0"]').click()]);
  await expect.poll(() => o3.url()).toContain('modeles/fiche-technique.pdf'); await o3.close();
  await ouvre(context, page, () => m(page).locator('#ml-files [data-att-open="1"]').click(), 'https://drive.google.com/file/d/DRIVEFICTIF0123456789abcdef/view');

  // format sans aperçu (.docx) : signalé, téléchargé directement, sans onglet vide (relecture v1.78 B1)
  const docx = m(page).locator('#ml-files .att-chip', { hasText: 'rider.docx' });
  await expect(docx).toContainText('sans aperçu');
  await page.evaluate(() => document.addEventListener('click', e => { const a = e.target.closest?.('a[download]'); if (a){ e.preventDefault(); window.__telecharge = a.getAttribute('href'); } }, true));
  const pages = context.pages().length;
  await docx.locator('[data-att-open]').click();
  await expect.poll(() => page.evaluate(() => window.__telecharge || '')).toContain('modeles/rider.docx');
  expect(context.pages().length, 'aucun onglet vide').toBe(pages);
  await expect(page.locator('.toast').last()).toContainText('format sans aperçu');
  // nom affiché sans extension mais chemin en .pdf : aperçu (ouverture dans un nouvel onglet)
  const plan = m(page).locator('#ml-files .att-chip', { hasText: 'Plan de salle' });
  await expect(plan).not.toContainText('sans aperçu');
  await expect(plan.locator('[data-att-open]')).toHaveText('Ouvrir ↗');
  // retour : la fenêtre est toujours ouverte, le brouillon est intact, rien n'est parti ni enregistré
  await expect(m(page)).toBeVisible();
  expect(await etat(page)).toEqual(avant);
  expect(await aucunEnvoi(page)).toEqual({ script: 0, ecritures: 0 });

  // onglet rechargé (ou téléphone qui a fermé l'application) : la fenêtre rouverte retrouve le brouillon, pièces jointes comprises
  await page.waitForTimeout(400);
  await page.reload(); await expect(page.locator('nav.tabs')).toBeVisible();
  await seed(page);
  await ouvrirMail(page);
  await page.waitForTimeout(2800);
  await expect(m(page).locator('.draft-bar')).toBeVisible();
  const apres = await etat(page);
  expect(apres).toEqual(avant);
  expect(await aucunEnvoi(page)).toEqual({ script: 0, ecritures: 0 });
  expectClean(ctx);
});

test('Aperçu d’un document existant (.eml lu depuis le journal) : ses liens s’ouvrent dans un nouvel onglet, la lecture reste ouverte', async ({ page, context }) => {
  const ctx = await openApp(page);
  const EML = ['From: Prog Fictive <prog@exemple.invalid>', 'To: anthony-fictif@exemple.invalid', 'Subject: Dossier technique', 'Message-ID: <lien@exemple.test>',
    'Date: Tue, 17 Nov 2026 11:16:18 +0100', 'MIME-Version: 1.0', 'Content-Type: text/html; charset=utf-8', '',
    '<p>Voici le <a href="https://dossier.exemple.invalid/tech">dossier technique</a> et le plan : https://plan.exemple.invalid/scene</p>', ''].join('\r\n');
  await page.evaluate(async eml => {
    const { S, touch } = await import('./js/state.js');
    const log = { id: 'le-1', prospect_id: 'pr-1', date: '2026-11-17', kind: 'Mail', author: 'testeur@exemple.invalid', import_key: 'msgid:<lien@exemple.test>', body: 'Reçu — **Dossier technique**\n\nVoici le dossier' };
    const file = { id: 'fe-1', prospect_id: 'pr-1', name: 'Dossier technique.eml', path: 'pr-1/dossier.eml', size: 400, mime: 'message/rfc822', import_key: 'msgid:<lien@exemple.test>', created_at: '2026-11-17T10:20:00Z' };
    for (const db of [S.db, window.__DB]) { db.prospect_logs.push(structuredClone(log)); db.prospect_files.push(structuredClone(file)); }
    touch('prospect_logs'); touch('prospect_files');
    window.__STORED = { 'suivi/pr-1/dossier.eml': eml };
    (await import('./js/mailbox.js')).readLog('le-1');
  }, EML);
  const d = page.locator('dialog.ask.read[open]');
  await expect(d).toContainText('De : Prog Fictive');
  const liste = d.locator('.links-list li');
  await expect(liste).toHaveCount(2);
  await ouvre(context, page, () => liste.nth(0).locator('a[data-link-open]').click(), 'https://dossier.exemple.invalid/tech');
  await ouvre(context, page, () => liste.nth(1).locator('a[data-link-open]').click(), 'https://plan.exemple.invalid/scene');
  // le lien dans le cadre de lecture s'ouvre aussi dans un nouvel onglet (cadre isolé, liens en _blank)
  await ouvre(context, page, () => d.frameLocator('iframe.mail-frame').locator('a', { hasText: 'dossier technique' }).click(), 'https://dossier.exemple.invalid/tech');
  await expect(d).toBeVisible();
  expect(await page.evaluate(() => window.__calls.filter(c => c.op && c.op !== 'select' && c.table !== 'client_errors').map(c => c.table + ':' + c.op))).toEqual([]);
  expectClean(ctx);
});

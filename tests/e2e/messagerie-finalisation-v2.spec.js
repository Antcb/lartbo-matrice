// §7 des consignes du 05/12/2026 — messagerie : parcours exigé et compléments, côté MATRICE (fonctions simulées). Données FICTIVES.
// Protocole réel (Dovecot local, faux SMTP) : tests/outils/messagerie-imap-reel.sh (20 essais).
//  - mail reçu sur la boîte Pyrprod (compte IMAP) → Répondre → expéditeur L'ArtBoristerie → pièce jointe → fil gardé ;
//  - plusieurs rédactions ouvertes en même temps, brouillons indépendants ; brouillon serveur repris depuis la liste « Brouillons » ;
//  - pièce jointe d'un message IMAP ouverte (relue sur le serveur) ; glisser-déposer d'une conversation sur un dossier.
import { test, expect } from '@playwright/test';
import { openApp, expectClean as clean } from './helpers.js';

const expectClean = ctx => clean({ ...ctx, errors: ctx.errors.filter(e => !/about:srcdoc|context is sandboxed|violates the following Content Security Policy/.test(e)) });
const PYR = { id: 'mc-pyr', titulaire: 'testeur@example.com', partage_avec: [], fournisseur: 'imap', adresse: 'contact@pyrprod-fictif.invalid', nom: 'Pyrprod', actif: true,
  identites: [{ adresse: 'contact@pyrprod-fictif.invalid', nom: 'Pyrprod', defaut: true }], imap: { hote: 'ssl0.ovh.net', port: 993 }, smtp: { hote: 'ssl0.ovh.net', port: 465 }, dossiers: { sent: 'Sent', drafts: 'Drafts' } };
const FIL = { id: 'imap-1', mailbox: 'compte:mc-pyr', gmail_thread_id: '<orig-1@festival.invalid>', subject: 'Contrat été 2027', participants: ['orga@festival.invalid'], last_message_at: '2026-12-04T09:00:00Z',
  message_count: 1, unread: false, labels: ['INBOX'], link_status: 'auto', prospect_id: null, imap_messages: [{ dossier: 'INBOX', uid: 41, validite: '7', message_id: '<orig-1@festival.invalid>', date: '2026-12-04T09:00:00Z' }] };
const MSG = { id: '<orig-1@festival.invalid>', message_id: '<orig-1@festival.invalid>', uid: 41, dossier: 'INBOX', date: '2026-12-04T09:00:00Z', subject: 'Contrat été 2027',
  from: { name: 'Orga', email: 'orga@festival.invalid' }, to: [{ email: 'contact@pyrprod-fictif.invalid' }], cc: [], html: '<p>Voici le contrat.</p>',
  attachments: [{ name: 'contrat.pdf', mimeType: 'application/pdf', size: 24, inline: false, index: 0 }], in_reply_to: null, references: null };

async function preparer(page) {
  await page.evaluate(async ([c, fil, msg]) => {
    const { S, touch } = await import('./js/state.js');
    for (const db of [S.db, window.__DB]) {
      db.mail_comptes = [structuredClone(c)]; db.mail_threads = [structuredClone(fil)]; db.mail_brouillons = db.mail_brouillons || [];
      db.mail_sync_state = [{ mailbox: 'anthony', last_run_at: '2026-12-05T10:05:00Z', last_ok_at: '2026-12-05T10:05:00Z', last_error: null }];
      db.settings.push({ key: 'prospect_script_url', value: 'https://script.google.com/macros/s/FICTIF/exec' }, { key: 'prospect_from', value: 'anthony@lartboristerie.com' });
    }
    for (const t of ['mail_comptes', 'mail_threads', 'mail_sync_state', 'settings']) touch(t);
    window.__script = [];
    window.__FN_REPLY = {
      'script-google': b => { window.__script.push(b); const a = b.action, p = b.payload || {};
        if (a === 'labels') return { ok: true, labels: [] };
        if (a === 'compose') return p.send ? { ok: true, sent: true, thread_id: 'g-neuf', message_id: 'm-env', en_reponse: !!p.in_reply_to } : { ok: true, sent: false, draft_id: 'd-1' };
        return { ok: true }; },
      'mail-sync': () => ({ ok: true, threads: 1, journal: 0, remaining: 0 }),
    };
    window.__FN_DATA = { ...(window.__FN_DATA || {}), 'mail-imap': b => ({
      conversation: { ok: true, thread: { id: 'imap-1', messages: [structuredClone(msg)] } },
      piece: { ok: true, name: 'contrat.pdf', mimeType: 'application/pdf', size: 24, data: btoa('%PDF-1.4 contrat fictif') },
      envoyer: { ok: true, message_id: '<n@matrice>', pieces: (b.pieces || []).length },
      brouillon: { ok: true, uid: 7, dossier: 'Drafts' }, deplacer: { ok: true },
      dossiers: { ok: true, dossiers: [{ nom: 'INBOX', special: '' }, { nom: 'Sent', special: '\\Sent' }, { nom: 'Été 2027', special: '' }] },
    })[b.action] || { ok: true } };
    const app = await import('./js/app.js'); app.go('mails'); app.render();
  }, [PYR, FIL, MSG]);
}
const appels = (page, action) => page.evaluate(a => window.__calls.filter(c => c.fn === 'mail-imap' && c.body.action === a).map(c => c.body), action);
const script = (page, action) => page.evaluate(a => window.__script.filter(b => b.action === a).map(b => b.payload), action);
const ouvrir = async page => { await page.locator('.mail-row', { hasText: 'Contrat été 2027' }).click(); await expect(page.locator('.mail-msg').first()).toBeVisible(); };
const confirmer = async (page, txt) => page.locator('dialog.ask[open] button', { hasText: txt }).click();
const ajouterFichier = (page, sel, nom) => page.locator(sel).setInputFiles({ name: nom, mimeType: 'application/pdf', buffer: Buffer.from('PDF fictif devis') });

test('§7 parcours exigé : mail reçu sur Pyrprod (IMAP) → Répondre → expéditeur L’ArtBoristerie (Gmail) → pièce jointe → fil gardé', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page); await ouvrir(page);
  await page.locator('.mail-actions [data-act=mailCompose][data-mode=reply]').first().click();
  const d = page.locator('#modal.dock'); await expect(d).toBeVisible();
  // l'adresse qui a reçu le message est proposée ; on choisit L'ArtBoristerie
  await expect(page.locator('#mc-from option:checked')).toHaveText(/pyrprod/);
  await page.locator('#mc-from').selectOption({ label: 'anthony@lartboristerie.com' });
  await ajouterFichier(page, '#mc-up', 'devis.pdf');
  await expect(d.locator('#mc-files')).toContainText('devis.pdf');
  await d.locator('button[type=submit]').click(); await confirmer(page, 'Envoyer le mail');
  await expect.poll(() => script(page, 'compose')).toHaveLength(1);
  const p = (await script(page, 'compose'))[0];
  // nouveau message Gmail DANS le fil du message reçu sur l'autre compte, avec sa pièce jointe (lien temporaire du stockage)
  expect(p).toMatchObject({ mode: 'new', send: true, in_reply_to: '<orig-1@festival.invalid>', references: '<orig-1@festival.invalid>', subject: 'Re: Contrat été 2027', to: 'orga@festival.invalid' });
  expect(p.attachments).toHaveLength(1); expect(p.attachments[0].name).toBe('devis.pdf');
  expect(await appels(page, 'envoyer')).toHaveLength(0);   // rien par le compte IMAP
  expectClean(ctx);
});

test('§7 : réponse depuis le compte IMAP avec pièce jointe (avant : « pas encore prises en charge », rien ne partait) ; transfert avec pièces d’origine', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page); await ouvrir(page);
  await page.locator('.mail-actions [data-act=mailCompose][data-mode=reply]').first().click();
  await ajouterFichier(page, '#mc-up', 'fiche-technique.pdf');
  await page.locator('#modal button[type=submit]').click(); await confirmer(page, 'Envoyer le mail');
  await expect.poll(() => appels(page, 'envoyer')).toHaveLength(1);
  const e = (await appels(page, 'envoyer'))[0];
  expect(e).toMatchObject({ compte_id: 'mc-pyr', identite: 'contact@pyrprod-fictif.invalid', in_reply_to: '<orig-1@festival.invalid>', originaux: null });
  expect(e.pieces).toEqual([expect.objectContaining({ bucket: 'suivi', name: 'fiche-technique.pdf' })]);
  // transfert : pièces d'origine relues sur le serveur du compte
  await page.locator('[data-act=mailCompose][data-mode=forward]').first().click();
  await page.locator('#mc-to-q').fill('regie@exemple.invalid'); await page.keyboard.press('Enter');
  await expect(page.locator('#mc-keep')).toBeChecked();
  await page.locator('#modal button[type=submit]').click(); await confirmer(page, 'Envoyer le mail');
  await expect.poll(() => appels(page, 'envoyer')).toHaveLength(2);
  expect((await appels(page, 'envoyer'))[1].originaux).toEqual({ thread_id: 'imap-1', message_id: '<orig-1@festival.invalid>' });
  expectClean(ctx);
});

test('§7 : plusieurs rédactions ouvertes en même temps, brouillons indépendants ; navigation pendant la rédaction', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page);
  await page.locator('[data-act=mailCompose][data-mode=new]').first().click();
  await page.locator('#modal #mc-subj').fill('Premier mail'); await page.locator('#modal [data-act=dockReduire]').click();
  await page.locator('[data-act=mailCompose][data-mode=new]').first().click();
  const deux = page.locator('dialog[id^="modal-mail-"]');
  await expect(deux).toHaveCount(1); await expect(page.locator('#modal')).toBeVisible();   // la première reste ouverte (réduite)
  await deux.locator('input[id$="-subj"]').fill('Second mail');
  // brouillons distincts : aucun n'écrase l'autre
  const brouillons = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => /mail:new/.test(k)).map(([, v]) => JSON.parse(v).subject || JSON.parse(v).value?.subject).sort());
  expect(brouillons.join('|')).toMatch(/Premier mail/); expect(brouillons.join('|')).toMatch(/Second mail/);
  // navigation : un autre onglet de MATRICE s'ouvre, les deux rédactions restent
  await page.evaluate(async () => (await import('./js/app.js')).go('todo'));
  await expect(page.locator('#modal')).toBeVisible(); await expect(deux).toBeVisible();
  await deux.locator('[data-act=closeModal]').first().click(); await expect(deux).toHaveCount(0);
  await expect(page.locator('#modal #mc-subj')).toHaveValue('Premier mail');
  expectClean(ctx);
});

test('§7 : brouillon d’un compte IMAP copié sur le serveur ; brouillon repris depuis « Brouillons » (autre appareil)', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page); await ouvrir(page);
  await page.locator('.mail-actions [data-act=mailCompose][data-mode=reply]').first().click();
  await page.locator('#modal #mc-body').fill('Brouillon de réponse');
  await page.locator('#modal [id$="draft"]').click();
  await expect.poll(() => appels(page, 'brouillon')).toHaveLength(1);
  expect((await appels(page, 'brouillon'))[0]).toMatchObject({ compte_id: 'mc-pyr', in_reply_to: '<orig-1@festival.invalid>', brouillon_uid: null });
  // copie serveur MATRICE (table mail_brouillons) : enregistrée après la frappe
  await expect.poll(() => page.evaluate(() => (window.__DB.mail_brouillons || []).filter(b => /^mail:reply:/.test(b.cle)).length), { timeout: 5000 }).toBe(1);
  // (relecture du 05/12) la copie serveur SUIT la frappe : version augmentée à chaque enregistrement (la base refuse sinon)
  await page.locator('#modal #mc-body').fill('Brouillon de réponse, complété');
  await expect.poll(() => page.evaluate(() => { const b = (window.__DB.mail_brouillons || []).find(x => /^mail:reply:/.test(x.cle)); return b && [JSON.stringify(b.contenu).includes('complété'), b.version > 1]; }), { timeout: 6000 }).toEqual([true, true]);
  await page.locator('#modal [data-act=closeModal]').first().click();
  // « autre appareil » : plus de brouillon local ; la liste « Brouillons » le rouvre
  await page.evaluate(() => Object.keys(localStorage).filter(k => /mail:reply/.test(k)).forEach(k => localStorage.removeItem(k)));
  await page.locator('[data-act=mailBrouillons]').click();
  await page.locator('dialog.ask[open] button', { hasText: 'Contrat été 2027' }).click();
  await confirmer(page, 'Reprendre');
  await expect(page.locator('#modal #mc-body')).toContainText('Brouillon de réponse, complété');
  expectClean(ctx);
});

test('§7 : pièce jointe d’un message IMAP ouverte (relue sur le serveur) ; glisser-déposer d’une conversation sur un dossier', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page); await ouvrir(page);
  const [popup] = await Promise.all([page.waitForEvent('popup').catch(() => null), page.locator('[data-act=mailAttPreview]').first().click()]);
  await expect.poll(() => appels(page, 'piece')).toHaveLength(1);
  expect((await appels(page, 'piece'))[0]).toMatchObject({ compte_id: 'mc-pyr', thread_id: 'imap-1', message_id: '<orig-1@festival.invalid>', index: 0 });
  if (popup) await popup.close();
  await page.locator('[data-act=mailBack]').click();
  await page.locator('.mail-barre [data-c="compte:mc-pyr"]').click();
  await page.locator('[data-act=imapDossiers]').click();
  await expect(page.locator('[data-drop-dossier="Été 2027"]')).toBeVisible();
  await page.locator('[data-drag-mail="imap-1"]').dragTo(page.locator('[data-drop-dossier="Été 2027"]'));
  await expect.poll(() => appels(page, 'deplacer')).toHaveLength(1);
  expect((await appels(page, 'deplacer'))[0]).toMatchObject({ dossier: 'INBOX', uids: [41], vers: 'Été 2027' });
  expectClean(ctx);
});

// Chantier v2 — §30 à §39 : messagerie multicomptes (identités, réponse depuis une autre adresse, barre des comptes, rattachements multiples, ordre). Données FICTIVES.
// Rattachement ambigu, conversation non rattachée, interlocuteur jamais arbitraire, documents des projets (vraies pièces jointes, tailles,
// droits, limite encodée), classement (libellé / archive / corbeille), brouillon Gmail, pièce reçue conservée sur action explicite.
import { test, expect } from '@playwright/test';
import { openApp, expectClean as clean } from './helpers.js';

const expectClean = ctx => clean({ ...ctx, errors: ctx.errors.filter(e => !/about:srcdoc|context is sandboxed|violates the following Content Security Policy/.test(e)) });
const Mo = 1048576;
const THREADS = [
  { id: 'mt-a', mailbox: 'anthony', gmail_thread_id: 'aaa111', subject: 'Disponibilités printemps', snippet: 'Bonjour', participants: ['inconnu@example.org'],
    last_message_at: '2026-11-05T10:00:00Z', message_count: 1, unread: false, labels: ['INBOX'], link_status: 'a_rattacher', link_reason: 'Contact inconnu : aucun contact n’a ces adresses' },
  { id: 'mt-b', mailbox: 'anthony', gmail_thread_id: 'bbb222', subject: 'Re: Proposition Artiste Alpha', snippet: 'Merci', participants: ['camille@example.com', 'prog@example.com'],
    last_message_at: '2026-11-04T09:00:00Z', message_count: 2, unread: false, labels: ['INBOX', 'Label_7'], structure_id: 'st-1', project_id: 'art-a', link_status: 'auto', link_reason: 'Contact connu d’une seule structure et d’un seul suivi ouvert' },
  { id: 'mt-c', mailbox: 'anthony', gmail_thread_id: 'ccc333', subject: 'Deux maisons', snippet: 'Question', participants: ['multi@example.net'],
    last_message_at: '2026-11-03T09:00:00Z', message_count: 1, unread: false, labels: ['INBOX'], link_status: 'a_rattacher', link_reason: 'Plusieurs structures possibles pour ces adresses : à choisir' },
  { id: 'mt-d', mailbox: 'anthony', gmail_thread_id: 'ddd444', subject: 'Archivée avec libellé', snippet: 'x', participants: ['camille@example.com'],
    last_message_at: '2026-11-02T09:00:00Z', message_count: 1, unread: false, labels: ['Label_7'], link_status: 'a_rattacher', link_reason: '-' },
  { id: 'mt-e', mailbox: 'anthony', gmail_thread_id: 'eee555', subject: 'À la corbeille', snippet: 'x', participants: ['camille@example.com'],
    last_message_at: '2026-11-01T09:00:00Z', message_count: 1, unread: false, labels: ['TRASH'], link_status: 'a_rattacher', link_reason: '-' },
];
const msg = (id, extra = {}) => ({ id, from: { name: 'Camille Exemple', email: 'camille@example.com' }, reply_to: [], to: [{ email: 'anthony@lartboristerie.com' }], cc: [],
  subject: 'Re: Proposition Artiste Alpha', date: '2026-11-04T09:00:00Z', snippet: 'Merci', direction: 'in', attachments: [], html: '<p>Merci</p>', ...extra });

async function preparer(page, { docs = null, files = {} } = {}) {
  await page.evaluate(async ([threads, msgs, docs, files]) => {
    const { S, touch } = await import('./js/state.js');
    for (const db of [S.db, window.__DB]) {
      db.mail_threads = JSON.parse(JSON.stringify(threads));
      db.mail_sync_state = [{ mailbox: 'anthony', last_run_at: '2026-11-08T10:05:00Z', last_ok_at: '2026-11-08T10:05:00Z', last_error: null }];
      db.settings.push({ key: 'prospect_script_url', value: 'https://script.google.com/macros/s/FICTIF/exec' }, { key: 'prospect_from', value: 'anthony@lartboristerie.com' });
      // contact présent dans deux structures ; contact SANS adresse dans la structure de Camille (jamais choisi d'office)
      db.contacts.push({ id: 'ct-multi', first_name: 'Multi', display_name: 'Multi Maisons', email: 'multi@example.net', roles: [] },
        { id: 'ct-sans', first_name: 'Sans', display_name: 'Aaa Sans Adresse', email: null, roles: [] });
      db.contact_structures.push({ contact_id: 'ct-multi', structure_id: 'st-1' }, { contact_id: 'ct-multi', structure_id: 'st-2' }, { contact_id: 'ct-sans', structure_id: 'st-1' });
      if (docs) { const p = db.projects.find(x => x.id === 'art-a'); p.artist_docs = JSON.parse(JSON.stringify(docs.artist)); db.attachments.push(...JSON.parse(JSON.stringify(docs.attachments))); }
    }
    for (const t of ['mail_threads', 'mail_sync_state', 'settings', 'contacts', 'contact_structures', 'projects', 'attachments']) touch(t);
    window.__STORAGE_LIST = { artiste: [{ name: 'dp.pdf', metadata: { size: 1500000 } }] };
    window.__script = []; window.__composeError = null;
    window.__FN_REPLY = {
      'script-google': b => { window.__script.push(b); const a = b.action, p = b.payload || {};
        if (a === 'labels') return { ok: true, labels: [{ id: 'Label_7', name: 'Booking 2027', type: 'user' }] };
        if (a === 'thread') return { ok: true, thread: { id: p.thread_id, messages: msgs[p.thread_id] || [] } };
        if (a === 'modify') return { ok: true, labels: [] };
        if (a === 'files_info') return { ok: true, files: (p.ids || []).map(id => files[id] ? { id, ok: true, ...files[id] } : { id, ok: false, error: 'Inaccessible depuis ce compte Google' }) };
        if (a === 'attachment') return { ok: true, size: 8, data: 'JVBERi0xLjQ' };
        if (a === 'compose') { if (window.__composeError) return { ok: false, error: window.__composeError };
          return p.send ? { ok: true, sent: true, thread_id: p.thread_id || 'neuf', message_id: 'm-env' } : { ok: true, sent: false, draft_id: p.draft_id || 'd-1' }; }
        return { ok: true }; },
      'mail-sync': () => ({ ok: true, threads: 1, journal: 0, remaining: 0 }),
    };
    const app = await import('./js/app.js'); app.go('mails'); app.render();
  }, [THREADS, {
    aaa111: [msg('a-1', { from: { name: '', email: 'inconnu@example.org' }, subject: 'Disponibilités printemps' })],
    bbb222: [msg('b-1', { reply_to: [{ email: 'prog@example.com', name: '' }], attachments: [{ name: 'contrat-signe.pdf', size: 120000, mime: 'application/pdf', id: 'att-1' }] })],
    ccc333: [msg('c-1', { from: { name: 'Multi', email: 'multi@example.net' }, subject: 'Deux maisons' })],
    eee555: [msg('e-1', { subject: 'À la corbeille' })],
  }, docs, files]);
}
const script = (page, action) => page.evaluate(a => window.__script.filter(b => b.action === a).map(b => b.payload), action);
const rpcs = (page, name) => page.evaluate(n => window.__calls.filter(c => c.rpc === n).map(c => c.args), name);
const ouvrir = async (page, sujet) => { await page.locator('.mail-row', { hasText: sujet }).click(); await expect(page.locator('.mail-msg').first()).toBeVisible(); };
const dlg = page => page.locator('dialog.ask[open]');


const COMPTE = { id: 'mc-ovh', titulaire: 'testeur@example.com', partage_avec: [], fournisseur: 'imap', adresse: 'contact@pyrprod-fictif.invalid', nom: 'Pyrprod', actif: true,
  identites: [{ adresse: 'contact@pyrprod-fictif.invalid', nom: 'Pyrprod', defaut: true, signature_html: '<p>Signature Pyrprod</p>' }], imap: { hote: 'ssl0.ovh.net', port: 993 }, smtp: { hote: 'ssl0.ovh.net', port: 465 } };
const avecCompte = page => page.evaluate(async c => { const { S, touch } = await import('./js/state.js');
  for (const db of [S.db, window.__DB]) db.mail_comptes = [structuredClone(c)]; touch('mail_comptes');
  window.__FN_DATA = { ...(window.__FN_DATA || {}), 'mail-imap': { ok: true, message_id: '<n@matrice>' } }; (await import('./js/app.js')).render(); }, COMPTE);

test('v2 §31–§34 : barre des comptes (boîte unifiée, compte ajouté), colonnes masquables ; ordre des messages réglable (préférence)', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page); await avecCompte(page);
  const barre = page.locator('.mail-barre');
  await expect(barre).toContainText('Toutes les boîtes'); await expect(barre).toContainText('Pyrprod');
  await barre.locator('[data-c="compte:mc-ovh"]').click();
  await expect(page.locator('.mail-row')).toHaveCount(0);                 // aucune conversation de ce compte dans les données d'essai
  await barre.locator('[data-c=""]').click();
  await expect(page.locator('.mail-row').first()).toBeVisible();
  await page.getByRole('button', { name: 'Masquer les comptes' }).click();
  await expect(page.locator('.mail-barre')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(JSON.stringify(window.__DB.user_preferences)).find(p => p.email === 'testeur@example.com')?.messagerie?.barre)).toBe('masquee');
  await ouvrir(page, 'Proposition');
  await page.getByRole('button', { name: 'Plus anciens en haut' }).click();
  await expect(page.getByRole('button', { name: 'Plus récents en haut' })).toBeVisible();
  expectClean(ctx);
});

test('v2 §32 : répondre depuis une autre adresse — identité choisie, envoi par le compte IMAP avec In-Reply-To ; rédaction non bloquante (réduire, rouvrir)', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page); await avecCompte(page);
  await ouvrir(page, 'Proposition');
  await page.locator('.mail-actions [data-act=mailCompose][data-mode=reply]').first().click();
  const dock = page.locator('#modal.dock');
  await expect(dock).toBeVisible();
  await dock.locator('[data-act=dockReduire]').click(); await expect(dock.locator('.modal-body')).toBeHidden();
  await expect(page.locator('.mail-msg').first()).toBeVisible();          // l'historique reste consultable pendant la rédaction
  await dock.locator('[data-act=dockReduire]').click(); await expect(dock.locator('.modal-body')).toBeVisible();
  await page.locator('#mc-from').selectOption({ label: 'Pyrprod <contact@pyrprod-fictif.invalid>' });
  await page.locator('#modal button[type=submit]').click();
  await dlg(page).locator('button', { hasText: 'Envoyer le mail' }).click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.fn === 'mail-imap').map(c => c.body))).toHaveLength(1);
  const b = await page.evaluate(() => window.__calls.find(c => c.fn === 'mail-imap').body);
  expect(b).toMatchObject({ action: 'envoyer', compte_id: 'mc-ovh', identite: 'contact@pyrprod-fictif.invalid' });
  expect(b.subject).toMatch(/^Re: /);
  expect((await script(page, 'compose')).length).toBe(0);                // rien n'est parti par la boîte Gmail
  expectClean(ctx);
});

test('v2 §38 : rattachements multiples — ajout d’un projet en plus du suivi, retrait sans supprimer le mail', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page);
  await ouvrir(page, 'Proposition');
  const box = page.locator('[data-rattachements]');
  await box.getByRole('button', { name: 'Ajouter un rattachement' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=type]').selectOption('project');
  await m.locator('[name=project]').evaluate((el, v) => { el.value = v; }, await page.evaluate(() => window.__DB.projects[0].id));
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__DB.mail_rattachements.length)).toBe(1);
  await expect(page.locator('[data-rattachements]')).toContainText('Projet');
  await page.locator('[data-act=mailRattRetirer]').click(); await dlg(page).locator('button', { hasText: 'Retirer' }).click();
  await expect.poll(() => page.evaluate(() => window.__DB.mail_rattachements.length)).toBe(0);
  await expect(page.locator('.mail-msg').first()).toBeVisible();
  expectClean(ctx);
});

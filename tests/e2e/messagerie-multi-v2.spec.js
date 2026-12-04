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

test('R33 / R36 / R37 / R39 (04/12) : compte IMAP — contenu relu sur le serveur, dossiers (suppression seulement vide), actions groupées, recherche serveur, envoi programmé annulable', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page); await avecCompte(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const fils = [{ id: 'imap-1', mailbox: 'compte:mc-ovh', gmail_thread_id: '<f1@ovh>', subject: 'Fiche technique', participants: ['regie@salle-fictive.invalid'], last_message_at: '2026-11-06T09:00:00Z',
        message_count: 1, unread: true, labels: ['INBOX'], link_status: 'a_rattacher', imap_messages: [{ dossier: 'INBOX', uid: 41, validite: '7', message_id: '<f1@ovh>', date: '2026-11-06T09:00:00Z' }] },
      { id: 'imap-2', mailbox: 'compte:mc-ovh', gmail_thread_id: '<f2@ovh>', subject: 'Devis transport', participants: ['loc@exemple.invalid'], last_message_at: '2026-11-05T09:00:00Z',
        message_count: 1, unread: false, labels: ['INBOX'], link_status: 'a_rattacher', imap_messages: [{ dossier: 'INBOX', uid: 39, validite: '7', message_id: '<f2@ovh>', date: '2026-11-05T09:00:00Z' }] }];
    for (const db of [S.db, window.__DB]) db.mail_threads.push(...structuredClone(fils)); touch('mail_threads');
    window.__FN_DATA['mail-imap'] = b => ({
      conversation: { ok: true, thread: { id: 'imap-1', messages: [{ id: '<f1@ovh>', uid: 41, dossier: 'INBOX', date: '2026-11-06T09:00:00Z', subject: 'Fiche technique', from: { name: 'Régie', email: 'regie@salle-fictive.invalid' }, to: [{ email: 'contact@pyrprod-fictif.invalid' }], cc: [],
        html: '<p>Voici la fiche technique.</p>', attachments: [{ name: 'FT salle.pdf', size: 40000, inline: false }], in_reply_to: null, references: null }] } },
      drapeaux: { ok: true }, deplacer: { ok: true },
      dossiers: { ok: true, dossiers: [{ nom: 'INBOX', special: '' }, { nom: 'Sent', special: '\\Sent' }, { nom: 'Festivals', special: '' }] },
      creer_dossier: { ok: true, dossiers: [{ nom: 'INBOX', special: '' }, { nom: 'Sent', special: '\\Sent' }, { nom: 'Festivals', special: '' }, { nom: 'Tournée 2027', special: '' }] },
      supprimer_dossier: { ok: false, error: 'Dossier non vide (3 message(s)) : déplace d’abord ses messages ; aucun message n’est jamais effacé' },
      rechercher: { ok: true, trouves: 1, fils: ['<f2@ovh>'] },
    })[b.action] || { ok: true }; (await import('./js/app.js')).render(); });
  const barre = page.locator('.mail-barre'), appels = a => page.evaluate(a => window.__calls.filter(c => c.fn === 'mail-imap' && c.body.action === a).map(c => c.body), a);
  await barre.locator('[data-c="compte:mc-ovh"]').click();
  // R39 : contenu complet relu sur le serveur, pièces listées, conversation marquée lue
  await page.locator('.mail-row', { hasText: 'Fiche technique' }).click();
  await expect(page.locator('.mail-msg').first()).toContainText('FT salle.pdf');
  expect(await appels('conversation')).toEqual([{ action: 'conversation', compte_id: 'mc-ovh', thread_id: 'imap-1' }]);
  await expect.poll(() => appels('drapeaux')).toEqual([{ action: 'drapeaux', compte_id: 'mc-ovh', dossier: 'INBOX', uids: [41], lu: true }]);
  await page.getByRole('button', { name: '← Liste' }).click();
  // R33 : dossiers ; création ; suppression refusée si non vide (aucun message effacé)
  await barre.getByRole('button', { name: 'Afficher les dossiers' }).click();
  await expect(barre.locator('[data-dossiers]')).toContainText('Festivals');
  await barre.getByRole('button', { name: 'Nouveau dossier' }).click();
  await dlg(page).locator('#ask-input').fill('Tournée 2027'); await dlg(page).locator('button', { hasText: 'Créer' }).click();
  await expect(barre.locator('[data-dossiers]')).toContainText('Tournée 2027');
  await barre.locator('[data-act=imapDossierSupprimer][data-d="Festivals"]').click(); await dlg(page).locator('button', { hasText: 'Supprimer le dossier vide' }).click();
  await expect(page.locator('.toast').last()).toContainText('Dossier non vide');
  // actions groupées : deux conversations, marquées lues puis déplacées (jamais effacées)
  await page.locator('.mail-coche[data-id="imap-1"]').check(); await page.locator('.mail-coche[data-id="imap-2"]').check();
  await expect(page.locator('[data-groupe]')).toContainText('2 sélectionnées');
  await page.locator('[data-groupe] [data-op=lu]').click();
  await expect.poll(async () => (await appels('drapeaux')).at(-1)).toEqual({ action: 'drapeaux', compte_id: 'mc-ovh', dossier: 'INBOX', uids: [41, 39], lu: true });
  await page.locator('.mail-coche[data-id="imap-2"]').check();
  await page.locator('[data-groupe] [data-op=deplacer]').click();
  await page.locator('#modal [name=dossier]').selectOption('Festivals'); await page.locator('#modal button[type=submit]').click();
  await expect.poll(async () => (await appels('deplacer')).at(-1)).toEqual({ action: 'deplacer', compte_id: 'mc-ovh', dossier: 'INBOX', uids: [39], vers: 'Festivals' });
  // R37 : recherche sur le serveur
  await page.getByRole('button', { name: 'Chercher sur le serveur' }).click();
  await dlg(page).locator('#ask-input').fill('devis'); await dlg(page).locator('button', { hasText: 'Chercher' }).click();
  await page.locator('#modal [name=dossier]').selectOption('INBOX'); await page.locator('#modal button[type=submit]').click();
  await expect.poll(async () => (await appels('rechercher')).at(-1)).toEqual({ action: 'rechercher', compte_id: 'mc-ovh', dossier: 'INBOX', texte: 'devis' });
  await expect(page.locator('.mail-row', { hasText: 'Devis transport' })).toBeVisible();
  // R36 : envoi programmé (heure de Paris), enregistré pour le serveur, rien n'est parti ; annulable
  await page.locator('[data-act=mailCompose][data-mode=new]').first().click();
  await page.locator('#mc-from').selectOption({ label: 'Pyrprod <contact@pyrprod-fictif.invalid>' });
  await page.locator('#mc-to-q').fill('prog@exemple.invalid,'); await page.locator('#mc-subj').fill('Proposition programmée');
  const Y = new Date().getFullYear() + 1;
  await page.locator('#mc-prog-jour').fill(`15/01/${Y}`); await page.locator('#mc-prog-heure').fill('09:30');
  await page.locator('#modal button[type=submit]').click();
  await dlg(page).locator('button', { hasText: /Programmer|Envoyer/ }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(JSON.stringify(window.__DB.mail_brouillons || [])).filter(b => b.envoi_etat === 'programme').map(b => [b.compte_id, b.envoyer_le, b.contenu.subject, b.contenu.to])))
    .toEqual([['mc-ovh', `${Y}-01-15T08:30:00.000Z`, 'Proposition programmée', ['prog@exemple.invalid']]]);   // 09:30 à Paris en hiver = 08:30 UTC
  expect(await appels('envoyer')).toEqual([]);
  expectClean(ctx);
});

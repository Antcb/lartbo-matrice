// v1.82 — Priorité 15 (demande d'Anthony du 02/12/2026) : notifications personnalisables, essais demandés avant le feu vert.
// Deux comptes de l'équipe (fausse base, données FICTIVES) : testeur@example.com (titulaire de la boîte simulée) et collegue@example.com.
// 1. « Réponses aux mails » désactivé sur un seul compte, événement de réponse rejoué : mail toujours visible dans Mails, notification
//    retirée pour ce compte seulement, reçue par l'autre.
// 2. « Contrats à signer » désactivé : « à envoyer » et « à confirmer » toujours reçus ; règle métier (étape en rouge) intacte.
// 3. Persistance : réglage écrit sur le serveur (jamais dans le navigateur), retrouvé après rechargement et sur un autre appareil.
// 4. Alerte indispensable : toujours reçue, sans case, refusée par la base si une préférence la vise.
import { test, expect } from '@playwright/test';
import { openApp, expectClean as clean } from './helpers.js';

const A = 'testeur@example.com', B = 'collegue@example.com';
// cadre de lecture des mails isolé (sandbox) : le navigateur signale qu'il bloque le script du mail fictif — effet voulu
const expectClean = ctx => clean({ ...ctx, errors: ctx.errors.filter(e => !/about:srcdoc|context is sandboxed|violates the following Content Security Policy/.test(e)) });

/** Page ouverte avec un compte donné ; seed = base (serveur) à reprendre telle quelle (autre appareil, rechargement) */
async function ouvrir(browser, email, seed = null){
  const context = await browser.newContext(), page = await context.newPage();
  await page.addInitScript(([e, s]) => { window.__USER_EMAIL = e; if (s) window.__SEED_OVERRIDE = JSON.parse(s); }, [email, seed]);
  const ctx = await openApp(page);
  return { page, ctx, context };
}
/** Événement serveur rejoué dans la base de la page (comme mail_suspend / generate_reminders) puis reçu par l'application */
const evenement = (page, notifs, threads = []) => page.evaluate(async ([ns, ts]) => {
  const { S, touch } = await import('./js/state.js');
  for (const db of [S.db, window.__DB]) { db.notifications.push(...structuredClone(ns)); (db.mail_threads ||= []).push(...structuredClone(ts)); }
  touch('notifications'); touch('mail_threads'); (await import('./js/app.js')).render();
}, [notifs, threads]);
const cloche = page => page.evaluate(async () => (await import('./js/selectors.js')).visibleNotifs().map(n => n.title).sort());
const nonLues = page => page.locator('.bell-n').textContent().catch(() => '0');
const ouvrirPrefs = async page => { await page.locator('[data-act=toggleUser]').click(); await page.getByRole('button', { name: 'Mes préférences' }).click();
  await expect(page.locator('#prefs-perso')).toBeVisible(); };
const caseDe = (page, cat) => page.locator(`#prefs-perso [data-notif-cat="${cat}"]`);
const decocher = async (page, cat) => { await caseDe(page, cat).uncheck(); await expect(page.locator('.toast').last()).toContainText('plus de nouvelles notifications');
  await expect.poll(() => page.evaluate(c => !!window.__DB.user_preferences.find(p => p.email === (window.__USER_EMAIL || 'testeur@example.com'))?.notif_off?.[c], cat)).toBe(true); };
const plusTard = () => new Date(Date.now() + 60_000).toISOString();

const REPONSE = () => ({ id: 'nt-rep', kind: 'suivi', dedupe_key: 'mail-reponse:msg-fictif-1', title: 'Réponse reçue — Salle Fictive',
  body: 'prog@salle-fictive.example : « Re: Proposition Artiste Alpha »', created_at: plusTard(), read_by: [] });
const FIL = { id: 'mt-rep', mailbox: 'anthony', gmail_thread_id: 'rep111', subject: 'Re: Proposition Artiste Alpha (fictif)', snippet: 'Avec plaisir',
  participants: ['prog@salle-fictive.example'], last_message_at: new Date().toISOString(), message_count: 2, unread: true, labels: ['INBOX', 'UNREAD'], link_status: 'auto', link_reason: 'Contact' };

test('1. « Réponses aux mails » coupé sur un seul compte : mail visible, notification retirée pour lui, reçue par l’autre', async ({ browser }) => {
  const a = await ouvrir(browser, A);
  await ouvrirPrefs(a.page);
  // par défaut : tout est coché (comportement d'avant), les catégories pas encore émises et l'alerte indispensable sans case
  for (const c of ['contrats_confirmer', 'contrats_envoyer', 'contrats_signer', 'relances_prospection', 'reponses_mails', 'echeances_fin', 'rappels_production', 'formulaires'])
    await expect(caseDe(a.page, c)).toBeChecked();
  await expect(a.page.locator('#prefs-perso [data-notif-row=alertes]')).toContainText('Toujours reçue');
  await expect(a.page.locator('#prefs-perso [data-notif-row=alertes]')).toContainText('Ne peuvent pas être désactivées');
  await expect(a.page.locator('#prefs-perso [data-notif-row=taches]')).toContainText('Pas encore émise');
  await expect(a.page.locator('#prefs-perso [data-notif-row=alertes] input')).toHaveCount(0);
  const avant = await cloche(a.page);
  await decocher(a.page, 'reponses_mails');
  expect(await cloche(a.page), 'notifications déjà reçues : gardées').toEqual(avant);
  // événement de réponse rejoué (après la désactivation) : la base crée la notification commune et garde le mail
  await evenement(a.page, [REPONSE()], [FIL]);
  expect(await cloche(a.page)).toEqual(avant);
  expect(await a.page.evaluate(() => window.__DB.notifications.some(n => n.id === 'nt-rep')), 'notification gardée en base (commune à l’équipe)').toBe(true);
  await a.page.locator('[data-act=toggleNotifs]').click();
  await expect(a.page.locator('.notif-menu')).not.toContainText('Réponse reçue — Salle Fictive');
  await a.page.locator('[data-act=toggleNotifs]').click();
  // le mail reste visible dans la messagerie du compte concerné
  await a.page.evaluate(async () => (await import('./js/app.js')).go('mails'));
  await expect(a.page.locator('main')).toContainText('Re: Proposition Artiste Alpha (fictif)');
  // l'autre compte : même événement, sans préférence → notification reçue (la ligne de préférences d'Anthony ne le concerne pas)
  const seed = await a.page.evaluate(() => JSON.stringify(window.__DB));
  const b = await ouvrir(browser, B, seed);
  expect(await b.page.evaluate(() => window.__DB.user_preferences.length), 'préférences d’A présentes en base').toBe(1);
  expect(await b.page.evaluate(async () => (await import('./js/state.js')).S.db.user_preferences.length), 'B ne lit pas celles d’A').toBe(0);
  expect(await cloche(b.page)).toContain('Réponse reçue — Salle Fictive');
  await b.page.locator('[data-act=toggleNotifs]').click();
  await expect(b.page.locator('.notif-menu')).toContainText('Réponse reçue — Salle Fictive');
  // B ne peut pas écrire la préférence d'A
  const refus = await b.page.evaluate(async e => { const { sb } = await import('./js/data.js'); return (await sb.from('user_preferences').upsert({ email: e, notif_off: {} }).select().single()).error?.code; }, A);
  expect(refus).toBe('42501');
  expectClean(a.ctx); expectClean(b.ctx);
  await a.context.close(); await b.context.close();
});

test('2. « Contrats à signer » coupé : les deux autres catégories de contrat et la règle métier continuent', async ({ browser }) => {
  const a = await ouvrir(browser, A);
  await ouvrirPrefs(a.page);
  await decocher(a.page, 'contrats_signer');
  await expect(caseDe(a.page, 'contrats_envoyer')).toBeChecked(); await expect(caseDe(a.page, 'contrats_confirmer')).toBeChecked();
  const t = plusTard();
  await evenement(a.page, [
    { id: 'c1', kind: 'contrat_signe', dedupe_key: 'contrat_signe:sh-1:x', title: 'Contrat signé à récupérer — Salle Fictive', created_at: t, read_by: [] },
    { id: 'c2', kind: 'contrat_envoi', dedupe_key: 'contrat_envoi:sh-1:x', title: 'Contrat à envoyer — Salle Fictive', created_at: t, read_by: [] },
    { id: 'c3', kind: 'contrat_cosigne', dedupe_key: 'contrat_cosigne:sh-1:x', title: 'Contrat co-signé à renvoyer — Salle Fictive', created_at: t, read_by: [] },
    { id: 'c4', kind: 'precontrat', dedupe_key: 'precontrat:sh-1:x', title: 'Pré-contrat à compléter — Salle Fictive', created_at: t, read_by: [] }]);
  const vues = await cloche(a.page);
  expect(vues).not.toContain('Contrat signé à récupérer — Salle Fictive');
  for (const x of ['Contrat à envoyer — Salle Fictive', 'Contrat co-signé à renvoyer — Salle Fictive', 'Pré-contrat à compléter — Salle Fictive']) expect(vues).toContain(x);
  // automatisme métier : la règle « Contrat signé à récupérer » reste calculée (étape en rouge de Production, comme le serveur)
  const regle = await a.page.evaluate(async () => { const { remindersOf } = await import('./js/reminders.js');
    const s = { id: 'sh-fictif', status: 'Confirmée Salle', date: '2099-06-01', created_at: '2026-01-01T00:00:00Z', contract_sent: '2026-01-05', conf_kit_sent: '2026-01-01', precontract_done: '2026-01-02' };
    return remindersOf(s, { delais: null }).map(r => r.title); });
  expect(regle).toContain('Contrat signé à récupérer');
  expectClean(a.ctx); await a.context.close();
});

test('3. persistance : réglage sur le serveur (pas dans le navigateur), retrouvé après rechargement et sur un autre appareil', async ({ browser }) => {
  const a = await ouvrir(browser, A);
  await ouvrirPrefs(a.page);
  await decocher(a.page, 'reponses_mails'); await decocher(a.page, 'formulaires');
  const ecrit = await a.page.evaluate(() => window.__calls.filter(c => c.table === 'user_preferences' && c.op === 'upsert').map(c => Object.keys(c.patch.notif_off).sort()));
  expect(ecrit).toEqual([['reponses_mails'], ['formulaires', 'reponses_mails']]);
  const stockage = await a.page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stockage, 'rien dans le navigateur').not.toMatch(/reponses_mails|formulaires|notif_off/);
  const depuis = await a.page.evaluate(() => window.__DB.user_preferences[0].notif_off.reponses_mails);
  // réactiver puis désactiver : nouvel instant ; garder désactivé : instant d'origine conservé
  await caseDe(a.page, 'formulaires').check(); await expect(a.page.locator('.toast').last()).toContainText('réactivées');
  expect(await a.page.evaluate(() => window.__DB.user_preferences[0].notif_off.reponses_mails)).toBe(depuis);
  // « autre appareil » / rechargement / reconnexion : navigateur neuf, même base serveur
  const seed = await a.page.evaluate(() => JSON.stringify(window.__DB));
  const a2 = await ouvrir(browser, A, seed);
  await ouvrirPrefs(a2.page);
  await expect(caseDe(a2.page, 'reponses_mails')).not.toBeChecked();
  await expect(caseDe(a2.page, 'formulaires')).toBeChecked();
  await expect(caseDe(a2.page, 'contrats_signer')).toBeChecked();
  // le collègue, sur le même serveur, garde ses propres choix (tout coché)
  const b = await ouvrir(browser, B, seed);
  await ouvrirPrefs(b.page);
  await expect(caseDe(b.page, 'reponses_mails')).toBeChecked();
  expectClean(a.ctx); expectClean(a2.ctx); expectClean(b.ctx);
  for (const x of [a, a2, b]) await x.context.close();
});

test('4. alerte indispensable : reçue même tout désactivé ; une préférence qui la vise est refusée', async ({ browser }) => {
  const a = await ouvrir(browser, A);
  await ouvrirPrefs(a.page);
  for (const c of ['contrats_confirmer', 'contrats_envoyer', 'contrats_signer', 'relances_prospection', 'reponses_mails', 'echeances_fin', 'rappels_production', 'formulaires']) await decocher(a.page, c);
  const t = plusTard();
  await evenement(a.page, [
    { id: 's1', kind: 'sauvegarde', dedupe_key: 'sauvegarde:echec:1', title: 'Sauvegarde complète : échec', created_at: t, read_by: [] },
    { id: 's2', kind: 'date_archivee_facture', dedupe_key: 'date_archivee_facture:p1', title: 'Facture sur une date archivée — Salle Fictive', created_at: t, read_by: [] },
    { id: 's3', kind: 'nouveau_type_futur', dedupe_key: 'x', title: 'Type pas encore classé', created_at: t, read_by: [] },
    { id: 's4', kind: 'solde_envoi', dedupe_key: 'solde_envoi:x', title: 'Facture de solde à faire — Salle Fictive', created_at: t, read_by: [] }]);
  const vues = await cloche(a.page);
  for (const x of ['Sauvegarde complète : échec', 'Facture sur une date archivée — Salle Fictive', 'Type pas encore classé']) expect(vues).toContain(x);
  expect(vues).not.toContain('Facture de solde à faire — Salle Fictive');
  expect(await nonLues(a.page)).not.toBe('0');
  const refus = await a.page.evaluate(async () => { const { sb } = await import('./js/data.js');
    return (await sb.from('user_preferences').upsert({ email: 'testeur@example.com', notif_off: { alertes: new Date().toISOString() } }).select().single()).error?.message; });
  expect(refus).toMatch(/impossible à désactiver : alertes/);
  // « Tout marquer comme lu » : seulement ce que le compte voit (les notifications masquées gardent leur état pour les autres)
  await a.page.locator('[data-act=toggleNotifs]').click(); await a.page.getByRole('button', { name: 'Tout marquer comme lu' }).click();
  await expect.poll(() => a.page.evaluate(() => window.__DB.notifications.find(n => n.id === 's4').read_by)).toEqual([]);
  expect(await a.page.evaluate(() => window.__DB.notifications.find(n => n.id === 's1').read_by)).toEqual(['testeur@example.com']);
  expectClean(a.ctx); await a.context.close();
});

test('5. téléphone (390 px) : panneau lisible, sans défilement horizontal, cases utilisables ; captures (ESSAIS_DIR)', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await context.newPage();
  const ctx = await openApp(page);
  await ouvrirPrefs(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'pas de défilement horizontal').toBe(true);
  await decocher(page, 'reponses_mails');
  if (process.env.ESSAIS_DIR) await page.locator('#prefs-perso').screenshot({ path: `${process.env.ESSAIS_DIR}/preferences-telephone.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  if (process.env.ESSAIS_DIR) await page.locator('#prefs-perso').screenshot({ path: `${process.env.ESSAIS_DIR}/preferences-ordinateur.png` });
  expectClean(ctx); await context.close();
});

// ── Ajustements du 02/12/2026, 17 h 48 ──
const T0 = Date.now(), iso = m => new Date(T0 + m * 60_000).toISOString();
const horloge = (page, m) => page.evaluate(t => { window.__SERVER_NOW = t; }, iso(m));
const etat = page => page.evaluate(async () => { const { visibleNotifs, unreadNotifs } = await import('./js/selectors.js');
  const u = new Set(unreadNotifs().map(n => n.id));
  return { vues: visibleNotifs().filter(n => n.id.startsWith('t-')).map(n => n.id + (u.has(n.id) ? ':non-lue' : ':lue')).sort(), compteur: u.size }; });

test('6. réactivation sur un seul compte : avant / pendant / après — « pendant » ne revient pas, « avant » garde son état', async ({ browser }) => {
  const a = await ouvrir(browser, A);
  // deux notifications d'AVANT la coupure : une lue, une non lue (« Réponses aux mails »)
  await evenement(a.page, [
    { id: 't-avant-lue', kind: 'suivi', dedupe_key: 'mail-reponse:a1', title: 'Réponse reçue — Avant (lue)', created_at: iso(-10), read_by: [A] },
    { id: 't-avant', kind: 'suivi', dedupe_key: 'mail-reponse:a2', title: 'Réponse reçue — Avant', created_at: iso(-9), read_by: [] }]);
  const base = (await etat(a.page)).compteur;
  await ouvrirPrefs(a.page);
  await horloge(a.page, 0); await decocher(a.page, 'reponses_mails');
  await evenement(a.page, [{ id: 't-pendant', kind: 'suivi', dedupe_key: 'mail-reponse:b', title: 'Réponse reçue — Pendant', created_at: iso(1), read_by: [] }]);
  expect((await etat(a.page)).vues).toEqual(['t-avant-lue:lue', 't-avant:non-lue']);
  await horloge(a.page, 2); await caseDe(a.page, 'reponses_mails').check(); await expect(a.page.locator('.toast').last()).toContainText('réactivées');
  const pref = await a.page.evaluate(() => window.__DB.user_preferences[0]);
  expect(pref.notif_off).toEqual({});
  expect(pref.notif_coupures.reponses_mails).toEqual([[iso(0), iso(2)]]);
  // juste après la réactivation : « pendant » ne revient ni dans la cloche ni dans le compteur
  const r = await etat(a.page);
  expect(r.vues).toEqual(['t-avant-lue:lue', 't-avant:non-lue']);
  expect(r.compteur).toBe(base);
  await evenement(a.page, [{ id: 't-apres', kind: 'suivi', dedupe_key: 'mail-reponse:c', title: 'Réponse reçue — Après', created_at: iso(3), read_by: [] }]);
  const r2 = await etat(a.page);
  expect(r2.vues).toEqual(['t-apres:non-lue', 't-avant-lue:lue', 't-avant:non-lue']);
  expect(r2.compteur).toBe(base + 1);
  await a.page.locator('[data-act=toggleNotifs]').click();
  await expect(a.page.locator('.notif-menu')).toContainText('Réponse reçue — Après');
  await expect(a.page.locator('.notif-menu')).not.toContainText('Réponse reçue — Pendant');
  await a.page.locator('[data-act=toggleNotifs]').click();
  // autre appareil : même résultat (coupure gardée par le serveur)
  const seed = await a.page.evaluate(() => JSON.stringify(window.__DB));
  const a2 = await ouvrir(browser, A, seed);
  expect((await etat(a2.page)).vues).toEqual(['t-apres:non-lue', 't-avant-lue:lue', 't-avant:non-lue']);
  // l'autre compte n'a rien coupé : il voit les trois
  const b = await ouvrir(browser, B, seed);
  expect((await etat(b.page)).vues).toEqual(['t-apres:non-lue', 't-avant-lue:non-lue', 't-avant:non-lue', 't-pendant:non-lue']);
  // une coupure envoyée par le client est ignorée (seul le serveur l'écrit)
  const forge = await a.page.evaluate(async () => { const { sb } = await import('./js/data.js');
    return (await sb.from('user_preferences').upsert({ email: 'testeur@example.com', notif_off: {}, notif_coupures: { reponses_mails: [['2000-01-01T00:00:00Z', '2100-01-01T00:00:00Z']] } }).select().single()).data.notif_coupures; });
  expect(forge.reponses_mails).toEqual([[iso(0), iso(2)]]);
  for (const x of [a, a2, b]) { expectClean(x.ctx); await x.context.close(); }
});

test('7. « Relances à vérifier » coupée par les deux comptes : cloche silencieuse, relance consultable et rétablie depuis Suivi', async ({ browser }) => {
  const a = await ouvrir(browser, A);
  await ouvrirPrefs(a.page); await decocher(a.page, 'relances_prospection');
  let seed = await a.page.evaluate(() => JSON.stringify(window.__DB));
  const b = await ouvrir(browser, B, seed);
  await ouvrirPrefs(b.page); await decocher(b.page, 'relances_prospection');
  // la base du serveur réunit les deux préférences ; l'événement (relances annulées puis mail rattaché ailleurs) arrive ensuite
  const prefsB = await b.page.evaluate(() => window.__DB.user_preferences.find(p => p.email === 'collegue@example.com'));
  const db = JSON.parse(seed); db.user_preferences.push(prefsB);
  db.tasks.push({ id: 'tk-r1', title: 'Relance mail', prospect_id: 'pr-1', auto_kind: 'relance_mail', status: 'Cancelled', deadline: '2099-01-10',
      notes: 'Suspendue automatiquement : réponse reçue le 02/12/2026 (prog@salle-fictive.example).', created_at: iso(-60) },
    { id: 'tk-r2', title: 'Relance téléphone', prospect_id: 'pr-1', auto_kind: 'relance_tel', status: 'Cancelled', deadline: '2099-01-20',
      notes: 'Suspendue automatiquement : réponse reçue le 02/12/2026 (prog@salle-fictive.example).', created_at: iso(-60) });
  db.notifications.push({ id: 'nt-rel', kind: 'suivi', dedupe_key: 'mail-relances:msg-9:pr-1', title: 'Relances à vérifier — Salle Fictive',
    body: 'Relances de « Suivi » annulées par un message désormais rattaché à « aucun suivi » : à vérifier. Ouvrir pour les rétablir.', created_at: plusTard(), read_by: [] });
  seed = JSON.stringify(db);
  for (const x of [a, b]) await x.context.close();
  for (const email of [A, B]) {
    const x = await ouvrir(browser, email, seed);
    // cloche silencieuse pour cette catégorie
    expect(await cloche(x.page)).not.toContain('Relances à vérifier — Salle Fictive');
    await x.page.locator('[data-act=toggleNotifs]').click();
    await expect(x.page.locator('.notif-menu')).not.toContainText('Relances à vérifier');
    await x.page.locator('[data-act=toggleNotifs]').click();
    // Suivi : la relance reste consultable…
    await x.page.evaluate(async () => (await import('./js/app.js')).go('prospects'));
    const bloc = x.page.locator('#relances-a-verifier');
    await expect(bloc).toContainText('Relances à vérifier (1)');
    await expect(bloc).toContainText('annulées par un message désormais rattaché');
    await expect(bloc.locator('[data-relance=nt-rel] td.num')).toHaveText('2');
    if (email === B) {
      // … et récupérable : même fenêtre que depuis la cloche, puis les relances reviennent « À faire »
      await bloc.getByRole('button', { name: 'Rétablir…' }).click();
      await x.page.getByRole('button', { name: 'Rétablir les relances' }).click();
      await expect(x.page.locator('.toast').last()).toContainText('2 relances rétablies');
      expect(await x.page.evaluate(() => window.__calls.filter(c => c.rpc === 'mail_restore_relances').map(c => c.args))).toEqual([{ p_message: 'msg-9', p_prospect: 'pr-1', p_deadline: null }]);
      expect(await x.page.evaluate(() => window.__DB.tasks.filter(t => t.id.startsWith('tk-r')).map(t => t.status))).toEqual(['To Do', 'To Do']);
      await expect(x.page.locator('#relances-a-verifier')).toHaveCount(0);
    }
    expectClean(x.ctx); await x.context.close();
  }
});

// Chantier v2 — §64 à §68 du cahier des charges du 03/12/2026 : espaces individuels. Données FICTIVES ; aucun service réel.
import { test, expect } from '@playwright/test';
import { openApp, preparePage, expectClean } from './helpers.js';

const db = (page, t) => page.evaluate(t => JSON.parse(JSON.stringify(window.__DB[t] || [])), t);

test('Équipe : espace créé (postes, projets), invitation par la fonction serveur, droits par poste réglés, modification sensible validée, facture de prestataire, demande de disponibilité ; indisponibilité signalée dans la tournée', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('espace_modifs', { id: 'md-1', email: 'alex@exemple.invalid', champ: 'iban', valeur: null, sens: 'personne', statut: 'a_valider', created_at: new Date().toISOString() });
    put('prestataire_factures', { id: 'pf-1', email: 'alex@exemple.invalid', numero: 'F-FICTIVE-1', montant_ttc: 300, statut: 'transmise', fichier_path: 'espace:u/f.pdf', created_at: new Date().toISOString() });
    put('espace_dispos', { id: 'dp-1', email: 'alex@exemple.invalid', du: '2027-03-12', au: '2027-03-15', etat: 'indisponible', note: 'congés' });
    put('tournees', { id: 'to-e', project_id: 'art-a', nom: 'Tournée fictive', show_ids: [], debut: '2027-03-13', fin: '2027-03-14', isolee: false, jours: {}, sequences: [], materiel: [] });
    put('tournee_membres', { id: 'mb-e', tournee_id: 'to-e', nom: 'Alex Fictif', mail: 'alex@exemple.invalid', postes: ['musicien'], periodes: [], absences: [], droits: {} });
    ['espace_modifs', 'prestataire_factures', 'espace_dispos', 'tournees', 'tournee_membres'].forEach(touch);
    window.__FN_DATA = { 'espace-inviter': { ok: true, envoye: true } };
    (await import('./js/app.js')).go('espaces'); });
  const m = page.locator('#modal');
  await page.getByRole('button', { name: 'Nouvel espace' }).click();
  await m.locator('[name=nom]').fill('Alex Fictif'); await m.locator('[name=email]').fill('Alex@Exemple.invalid');
  await m.locator('input[name=postes][value=musicien]').check({ force: true }); await m.locator('input[name=projets][value=art-a]').check({ force: true });
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'espace_comptes'))[0]).toMatchObject({ email: 'alex@exemple.invalid', nom: 'Alex Fictif', postes: ['musicien'], projets: ['art-a'], actif: true });
  const ligne = page.locator('[data-compte="alex@exemple.invalid"]');
  await expect(ligne).toContainText('pas encore invité');
  await expect(ligne).toContainText('Feuilles de route');
  await expect(ligne).not.toContainText('Notes de frais');          // défaut prudent
  await ligne.getByRole('button', { name: 'Inviter' }).click(); await page.locator('dialog.ask button', { hasText: 'Envoyer' }).click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.fn === 'espace-inviter').map(c => c.body))).toEqual([{ email: 'alex@exemple.invalid' }]);
  await expect(ligne).toContainText('invité le');
  // droits par poste : notes de frais ouvertes aux musiciens
  await page.getByRole('button', { name: 'Droits par poste' }).click();
  await m.locator('input[name=musicien][value=ndf]').check({ force: true }); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'settings')).find(s => s.key === 'espace_droits')?.value?.musicien?.ndf).toBe(true);
  await expect(ligne).toContainText('Notes de frais');
  // modification sensible (IBAN, valeur masquée) validée ; facture validée puis réglée
  await page.locator('[data-modif="md-1"]').getByRole('button', { name: 'Valider' }).click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.rpc === 'espace_modif_traiter').map(c => c.args))).toEqual([{ p_id: 'md-1', p_valider: true, p_motif: null }]);
  await page.locator('[data-facture="pf-1"]').getByRole('button', { name: 'Valider' }).click();
  await expect.poll(async () => (await db(page, 'prestataire_factures'))[0].statut).toBe('validee');
  await page.locator('[data-facture="pf-1"]').getByRole('button', { name: 'Noter le règlement' }).click();
  await m.locator('[name=reglee_le]').locator('xpath=..').locator('input.dt-txt').fill('20/03/2027'); await m.locator('button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'prestataire_factures'))[0]).toMatchObject({ statut: 'reglee', reglee_le: '2027-03-20' });
  // demande de disponibilité
  await page.getByRole('button', { name: 'Demande de disponibilité' }).click();
  await m.locator('[name=message]').fill('Tournée de printemps'); await m.locator('[name=dates]').fill('2027-03-13, 2027-03-14');
  await m.locator('input[name=destinataires][value="alex@exemple.invalid"]').check({ force: true }); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'dispo_demandes'))[0]).toMatchObject({ dates: ['2027-03-13', '2027-03-14'], destinataires: ['alex@exemple.invalid'], cloturee: false });
  // Tournées › Équipe : indisponibilité signalée, rien de modifié
  await page.evaluate(async () => { const { S } = await import('./js/state.js'); S.tourneePage = 'to-e'; S.tab['tm:to-e'] = 'equipe'; (await import('./js/app.js')).go('tournees'); });
  await expect(page.locator('[data-indispo]')).toContainText('indisponible le 13/03/2027, 14/03/2027 (congés)');
  expectClean(ctx);
});

test('Page personnelle : connexion par code, onglets selon les droits, réponse à une demande, modification sensible envoyée à validation, dépense, invitation', async ({ page }) => {
  const ctx = await preparePage(page);
  await page.addInitScript(() => { window.__USER_EMAIL = 'alex@exemple.invalid';
    window.__ESPACE = { etat: 'ok', compte: { email: 'alex@exemple.invalid', nom: 'Alex Fictif', postes: ['musicien'] },
      droits: { feuilles: true, annonces: true, disponibilites: true, admin: true, ndf: true, invitations: true, confirmees: true, factures: false },
      projets: [{ id: 'art-a', nom: 'Artiste Alpha' }], dates: [{ id: 'sh-x', date: '2027-03-13', lieu: 'Salle Exemple', ville: 'Villeexemple', statut: 'Confirmée Salle', projet: 'art-a', concernee: true }],
      feuilles: [{ tournee_id: 'to-1', tournee: 'Tournée fictive', version: 2, publie_le: '2027-03-01T10:00:00Z', feuille: { tournee: 'Tournée fictive', pour: 'Alex Fictif', jours: [{ date: '2027-03-13', planning: [{ nom: 'Balances', debut: '17:00' }] }] } }],
      annonces: [{ id: 'an-1', titre: 'Départ avancé de 30 minutes', le: '2027-03-01T10:00:00Z', lue: false }],
      invitations: { demandes: [], representations: [{ show_id: 'sh-x', date: '2027-03-13', lieu: 'Salle Exemple', verrouillee: false }] },
      dispos: [], demandes_dispo: [{ id: 'dd-1', message: 'Tournée de printemps', dates: ['2027-03-13'], reponse: null }],
      dossier: { champs: { iban: '__rempli__', city: 'Villeexemple' }, pieces: [], lien_questionnaire: 'jeton-rh-fictif', modifs: [] }, ndf: [], factures: null }; });
  await page.goto('/espace.html');
  await expect(page.locator('nav.subtabs')).toContainText('Feuilles de route');
  await expect(page.locator('nav.subtabs')).not.toContainText('Factures');                 // droit fermé : onglet absent
  await expect(page.locator('[data-onglet="dates"]')).toContainText('Salle Exemple');
  await page.getByRole('tab', { name: 'Feuilles de route' }).click();
  await expect(page.locator('[data-onglet]')).toContainText('Balances');
  await page.getByRole('tab', { name: 'Disponibilités' }).click();
  await page.locator('[data-demande="dd-1"] select').selectOption('confirme'); await page.locator('[data-demande="dd-1"] button').click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.rpc === 'espace_dispo_repondre').map(c => c.args))).toEqual([{ p_demande: 'dd-1', p_reponse: 'confirme', p_note: null }]);
  await page.getByRole('tab', { name: 'Dossier administratif' }).click();
  await expect(page.locator('[data-champ="iban"]')).toContainText('déjà renseigné');
  await page.locator('[data-champ="iban"] button').click(); await page.locator('[data-champ="iban"] input').fill('FR76 FICTIF'); await page.locator('[data-champ="iban"] form button').click();
  await expect(page.locator('[data-msg]')).toContainText('validée par la production');
  await page.getByRole('tab', { name: 'Notes de frais' }).click();
  await page.locator('[name=ttc]').fill('24,50'); await page.locator('[name=taux]').fill('10'); await page.locator('form[data-f="depense"] button.primary').click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.rpc === 'espace_depense').map(c => c.args.p.lignes_tva))).toEqual([[{ ttc: 24.5, taux: 10 }]]);
  await page.getByRole('tab', { name: 'Invitations' }).click();
  await page.locator('[name=nom]').fill('Invité Fictif'); await page.locator('form[data-f="invitation"] button').click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.rpc === 'espace_invitation').map(c => c.args.p_nom))).toEqual(['Invité Fictif']);
  expectClean(ctx);
});

test('Page personnelle sans session : connexion par adresse puis code (aucun mot de passe)', async ({ page }) => {
  const ctx = await preparePage(page, { session: false });
  await page.goto('/espace.html');
  await page.locator('#e-mail').fill('alex@exemple.invalid'); await page.getByRole('button', { name: 'Recevoir un code' }).click();
  await expect(page.locator('#e-code')).toBeVisible();
  expectClean(ctx);
});

test('R68 + §6 C1 : facture de prestataire rattachée ; report du HT sur demande, AJOUTÉ au réel existant (jamais remplacé), une seule fois, retirable', async ({ page }) => {
  const ctx = await openApp(page);
  await page.evaluate(async () => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('prestataire_factures', { id: 'pf-2', email: 'alex@exemple.invalid', project_id: 'art-a', numero: 'F-FICTIVE-2', montant_ht: 250, montant_ttc: 300, statut: 'validee', created_at: new Date().toISOString() });
    put('tournees', { id: 'to-r', project_id: 'art-a', nom: 'Tournée R68', show_ids: ['sh-1'], debut: null, fin: null, isolee: false, jours: {}, sequences: [], materiel: [] });
    put('budget_lines', { id: 'bl-r', show_id: 'sh-1', label: 'Régie fictive', category: 'Technique', forecast: 200, amount: 180 });
    ['prestataire_factures', 'tournees', 'budget_lines'].forEach(touch);
    (await import('./js/app.js')).go('espaces'); });
  const m = page.locator('#modal'), f = page.locator('[data-facture="pf-2"]');
  // rattachement seul : aucun report
  await f.getByRole('button', { name: 'Rattacher' }).click();
  await m.locator('[name=tournee_id]').selectOption('to-r'); await m.locator('[name=budget_line_id]').selectOption('bl-r');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'prestataire_factures'))[0]).toMatchObject({ tournee_id: 'to-r', budget_line_id: 'bl-r', show_id: 'sh-1' });
  expect((await db(page, 'budget_lines')).find(l => l.id === 'bl-r').amount).toBe(180);
  await expect(f).toContainText('tournée : Tournée R68');
  // report demandé : réel déjà saisi → confirmation
  await f.getByRole('button', { name: 'Rattacher' }).click();
  await m.locator('input[name=reporter]').check({ force: true }); await m.locator('button[type=submit]').click();
  await expect(page.locator('dialog.ask')).toContainText('180,00 € + facture 250,00 € = 430,00 € HT');
  await page.locator('dialog.ask button', { hasText: 'Ajouter' }).click();
  // avant v2_19 : 250 € (la pièce de 180 € était perdue) ; après : 180 + 250 = 430 €
  await expect.poll(async () => (await db(page, 'budget_lines')).find(l => l.id === 'bl-r').amount).toBe(430);
  await expect(f).toContainText('250,00 € HT ajoutés au réel');
  // une seule fois : la case n'est plus proposée ; retrait : 430 − 250 = 180 €
  await f.getByRole('button', { name: 'Rattacher' }).click(); await expect(m.locator('input[name=reporter]')).toHaveCount(0); await page.keyboard.press('Escape'); await expect(m).not.toBeVisible();
  await f.getByRole('button', { name: 'Retirer le report' }).click(); await page.locator('dialog.ask button', { hasText: 'Retirer' }).click();
  await expect.poll(async () => (await db(page, 'budget_lines')).find(l => l.id === 'bl-r').amount).toBe(180);
  expectClean(ctx);
});

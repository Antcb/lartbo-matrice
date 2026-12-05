// Chantier v2 — §48 à §63 du cahier des charges du 03/12/2026 : Tour Management. Données FICTIVES ; aucun service réel.
import { test, expect } from '@playwright/test';
import { openApp, preparePage, expectClean } from './helpers.js';

test.use({ serviceWorkers: 'block' });   // le service de mise en cache de route.html échapperait au routage des essais

const Y = new Date().getFullYear() + 1;
const SHOWS = [
  { id: 'tm-s1', project_id: 'art-a', structure_id: 'st-1', venue: 'Salle Exemple', city: 'Villeexemple', date: `${Y}-03-13`, status: 'Confirmée Salle', contract_type: 'Production', fee_ht: 3000, prod_mode: 'production', lat: 48.85, lng: 2.35, production: { invitations: 10 } },
  { id: 'tm-s2', project_id: 'art-a', structure_id: 'st-2', venue: 'Festival Fictif', city: 'Bourg-Test', date: `${Y}-03-14`, status: 'Confirmée Festival', contract_type: 'Cession', fee_ht: 2500, prod_mode: 'production', lat: 47.45, lng: -0.55 },
];
async function seed(page) {
  await page.route(/router\.project-osrm\.org/, r => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ routes: [{ distance: 300000, duration: 10800, geometry: { type: 'LineString', coordinates: [] } }] }) }));
  await page.evaluate(async shows => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    for (const s of shows) put('shows', s);
    put('project_members', { id: 'pm-1', project_id: 'art-a', first_name: 'Alex', last_name: 'Fictif', role: 'musicien', phone: '0600000001', sort: 0 });
    put('project_members', { id: 'pm-2', project_id: 'art-a', first_name: 'Bo', last_name: 'Exemple', role: 'technicien', sort: 1 });
    put('settings', { key: 'tm_gestionnaires', value: ['testeur@example.com'] });   // compte des essais : gestionnaire de tournée
    ['shows', 'project_members', 'settings'].forEach(touch); window.__calls.length = 0; }, SHOWS);
}
const db = (page, t) => page.evaluate(t => structuredClone(window.__DB[t] || []), t);
const go = page => page.evaluate(async () => (await import('./js/app.js')).go('tournees'));
const tab = (page, nom) => page.locator('nav.subtabs button', { hasText: nom }).click();

test('Tournée créée depuis les dates de Booking, équipe du projet reprise ; planning relatif, après minuit, conflit ; décalage groupé', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async () => (await import('./js/state.js')).setProjects(['art-a']));   // projet choisi : valeur par défaut de la nouvelle tournée
  await go(page);
  await page.getByRole('button', { name: 'Nouvelle tournée' }).click();
  const m = page.locator('#modal');
  await m.locator('[name=nom]').fill('Tournée de printemps');
  await m.locator('input[name=dates][value="tm-s1"]').check({ force: true });
  await m.locator('input[name=dates][value="tm-s2"]').check({ force: true });
  await m.locator('button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'tournees'))[0]).toMatchObject({ nom: 'Tournée de printemps', show_ids: ['tm-s1', 'tm-s2'], debut: `${Y}-03-13`, fin: `${Y}-03-14`, isolee: false });
  await expect.poll(async () => (await db(page, 'tournee_membres')).map(x => [x.nom, x.postes]).sort()).toEqual([['Alex Fictif', ['musicien']], ['Bo Exemple', ['technicien']]]);
  // planning : concert 21:00–22:30, balances 4 h avant (relatives), démontage jusqu'à 01:30
  const jour = page.locator(`[data-jour="${Y}-03-13"]`);
  const evt = async (vals, rel) => { await jour.getByRole('button', { name: 'Événement' }).click();
    for (const [k, v] of Object.entries(vals)) await (k === 'type' || k === 'ref' || k === 'bord' ? m.locator(`[name=${k}]`).selectOption(v) : m.locator(`[name=${k}]`).fill(v));
    if (rel) for (const id of rel) await m.locator(`input[name=participants][value="${id}"]`).check({ force: true });
    await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible(); };
  await evt({ type: 'concert', debut: '21:00', fin: '22:30' });
  const concert = (await db(page, 'tournee_evenements'))[0];
  await evt({ type: 'balances', debut: '00:00', fin: '01:00', ref: concert.id, bord: 'debut', ecart: '-240' });
  await evt({ type: 'demontage', debut: '23:00', fin: '01:30' });
  const membres = await db(page, 'tournee_membres'), alex = membres.find(x => x.nom === 'Alex Fictif');
  await evt({ type: 'interview', debut: '17:30', fin: '18:00' }, [alex.id]);
  await expect(jour.locator('[data-planning] tbody tr').first()).toContainText('17:00');
  await expect(jour).toContainText('01:30 (+1)');
  await expect(page.locator('[data-conflits]')).toContainText('Alex Fictif');
  // décalage groupé de +30 min du concert : les balances (relatives) suivent
  await jour.getByRole('button', { name: 'Décaler' }).click();
  for (const c of await m.locator('input[name=ids]').all()) await c.uncheck({ force: true });
  await m.locator(`input[name=ids][value="${concert.id}"]`).check({ force: true });
  await m.locator('[name=minutes]').fill('30'); await m.locator('button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'tournee_evenements')).find(e => e.id === concert.id)).toMatchObject({ debut: 1290, fin: 1380 });
  await expect(jour.locator('[data-planning] tbody tr').first()).toContainText('17:30');
  expectClean(ctx);
});

test('Hébergement et chambres (surcapacité signalée), repas reportés au budget sans double compte, invitations avec quota, publication, lien privé, page de consultation hors connexion', async ({ page, context }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('tournees', { id: 'to-1', project_id: 'art-a', nom: 'Tournée fictive', show_ids: ['tm-s1', 'tm-s2'], debut: `${y}-03-13`, fin: `${y}-03-14`, isolee: false, jours: {}, sequences: [], materiel: [] });
    put('tournee_membres', { id: 'mb-1', tournee_id: 'to-1', nom: 'Alex Fictif', postes: ['musicien'], periodes: [], absences: [], droits: {} });
    put('tournee_membres', { id: 'mb-2', tournee_id: 'to-1', nom: 'Bo Exemple', postes: ['technicien'], periodes: [], absences: [], droits: {} });
    put('tournee_evenements', { id: 'ev-1', tournee_id: 'to-1', date: `${y}-03-13`, type: 'concert', debut: 1260, fin: 1350, tz: 'Europe/Paris', participants: [], visibilite: {} });
    ['tournees', 'tournee_membres', 'tournee_evenements'].forEach(touch);
    S.tourneePage = 'to-1'; (await import('./js/app.js')).go('tournees'); }, Y);
  const m = page.locator('#modal');
  // hébergement, chambre single pour deux : alerte
  await tab(page, 'Hébergements');
  await page.getByRole('button', { name: 'Ajouter un hébergement' }).click();
  await m.locator('[name=nom]').fill('Hôtel Fictif');
  await m.locator('[name=arrivee]').locator('xpath=..').locator('input.dt-txt').fill(`13/03/${Y}`);
  await m.locator('[name=depart]').locator('xpath=..').locator('input.dt-txt').fill(`14/03/${Y}`);
  await m.locator('[name=prise_en_charge]').selectOption('production'); await m.locator('[name=cout_prevu]').fill('180');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  // §6 C4 (05/12/2026) : le coût PRÉVU reste au prévu (avant : 180 € recopiés en réel) ; le réel reste inconnu tant qu'il n'est pas saisi
  await expect.poll(async () => (await db(page, 'budget_lines')).filter(l => l.tournee_id === 'to-1').map(l => [l.show_id, l.forecast, l.amount ?? null, l.category])).toEqual([['tm-s1', 180, null, 'Accueil']]);
  await page.getByRole('button', { name: 'Ajouter une chambre' }).click();
  await m.locator('[name=type]').selectOption('single');
  await m.locator('input[name=occupants][value="mb-1"]').check({ force: true }); await m.locator('input[name=occupants][value="mb-2"]').check({ force: true });
  await m.locator('button[type=submit]').click();
  await page.locator('dialog.ask button', { hasText: 'Enregistrer' }).click();
  await expect(page.locator('.tm-body')).toContainText('2 personnes pour une chambre single (1)');
  // repas : production 25 € pour les deux ; reportés deux fois → une seule ligne, montant recalculé
  await tab(page, 'Repas');
  await page.getByRole('button', { name: 'Saisir des repas' }).click();
  await m.locator('[name=montant]').fill('25'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await page.getByRole('button', { name: 'Reporter dans les budgets' }).click();
  await page.getByRole('button', { name: 'Reporter dans les budgets' }).click();
  await expect.poll(async () => (await db(page, 'budget_lines')).filter(l => l.tournee_cle === 'production').map(l => [l.show_id, l.amount])).toEqual([['tm-s1', 50]]);
  // invitations : quota 3, demande de 2 puis de 2 → la seconde ne peut pas être validée ; reprise dans Ticketing (remplace, n'additionne pas)
  await tab(page, 'Invitations');
  const g1 = page.locator('[data-guest="tm-s1"]');
  await g1.getByRole('button', { name: 'Quotas et date limite' }).click();
  await m.locator('[name=quota]').fill('3'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  for (const nom of ['Invité Un', 'Invité Deux']){ await g1.getByRole('button', { name: 'Demander une invitation' }).click();
    await m.locator('[name=invite_nom]').fill(nom); await m.locator('[name=nombre]').fill('2'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible(); }
  await g1.locator('[data-demande]').first().getByRole('button', { name: 'Valider' }).click();
  await expect.poll(async () => (await db(page, 'guest_demandes')).filter(d => d.statut === 'validee').length).toBe(1);
  await page.locator('[data-guest="tm-s1"] [data-demande]').nth(1).getByRole('button', { name: 'Valider' }).click();
  await expect(page.locator('.toast.err').last()).toContainText('Quota de la représentation dépassé (reste 1)');
  await page.locator('[data-guest="tm-s1"]').getByRole('button', { name: /Reprendre dans Ticketing/ }).click();
  await page.locator('dialog.ask button', { hasText: 'Reprendre' }).click();
  await expect.poll(async () => (await db(page, 'shows')).find(s => s.id === 'tm-s1').production.invitations).toBe(2);
  // annonce ciblée, publication, lien privé
  await tab(page, 'Annonces');
  await page.getByRole('button', { name: 'Nouvelle annonce' }).click();
  await m.locator('[name=cible]').selectOption('hebergement'); await m.locator('[name=hebergement]').selectOption({ index: 1 });
  await m.locator('[name=titre]').fill('Départ avancé de 30 minutes'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'tournee_annonces'))[0]?.destinataires?.sort()).toEqual(['mb-1', 'mb-2']);
  await page.getByRole('button', { name: 'Publier' }).click();
  await page.locator('dialog.ask button', { hasText: 'Publier' }).click();
  await expect.poll(async () => (await db(page, 'tournee_publications')).length).toBe(1);
  const pub = (await db(page, 'tournee_publications'))[0];
  expect(Object.keys(pub.contenus.membres).sort()).toEqual(['mb-1', 'mb-2']);
  expect(pub.contenus.membres['mb-1'].jours[0].finances).toBeUndefined();          // aucune donnée financière sans droit
  expect(pub.contenus.general.jours[0].finances).toEqual({ cachet_ht: 3000, contrat: 'Production' });
  await tab(page, 'Feuilles de route');
  await page.getByRole('button', { name: 'Lien privé' }).click();
  await m.locator('[name=membre]').selectOption('mb-1'); await m.locator('button[type=submit]').click();
  await expect.poll(async () => (await db(page, 'tournee_liens')).length).toBe(1);
  const lien = (await db(page, 'tournee_liens'))[0], state = await page.evaluate(() => JSON.parse(JSON.stringify(window.__DB)));
  expectClean(ctx);
  // page de consultation : base simulée reprise de l'application ; feuille de m1 ; annonce et confirmation de lecture ; hors connexion
  const p2 = await context.newPage(); const c2 = await preparePage(p2);
  await p2.addInitScript(s => { window.__SEED_OVERRIDE = s; }, state);
  await p2.goto('/route.html?t=' + lien.token);
  await expect(p2.locator('[data-etat]')).toContainText('Version publiée n° 1');
  await expect(p2.locator('#route')).toContainText('Alex Fictif');
  await expect(p2.locator('#route')).not.toContainText('Cachet');
  await expect(p2.locator('[data-annonce]')).toContainText('Départ avancé de 30 minutes');
  await p2.getByRole('button', { name: 'J’ai lu' }).click();
  await expect(p2.locator('[data-annonce]')).toContainText('lue');
  await p2.addInitScript(() => { window.__RPC_ERROR = { route_get: { message: 'Failed to fetch' } }; });
  await p2.reload();
  await expect(p2.locator('[data-etat]')).toContainText('Hors connexion');
  await expect(p2.locator('#route')).toContainText('Salle Exemple');
  expectClean(c2);
});

test('Matériel affecté et liste de chargement, carnet ATA préparatoire (manques signalés), transports contrôlés, carte et feuilles : chaque onglet s’affiche sans erreur', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('settings', { key: 'vehicles', value: [{ id: 've-1', nom: 'Utilitaire fictif', carburant: 'gazole', conso: 9.5, places: 2 }] });
    put('tournees', { id: 'to-2', project_id: 'art-a', nom: 'Tournée matériel', show_ids: ['tm-s1', 'tm-s2'], debut: `${y}-03-13`, fin: `${y}-03-14`, isolee: false, jours: {}, sequences: [], materiel: [] });
    for (const [id, nom] of [['mc-1', 'Alex Fictif'], ['mc-2', 'Bo Exemple'], ['mc-3', 'Cam Témoin']]) put('tournee_membres', { id, tournee_id: 'to-2', nom, postes: ['musicien'], periodes: [], absences: [], droits: {} });
    put('tournee_evenements', { id: 'ev-9', tournee_id: 'to-2', date: `${y}-03-14`, type: 'balances', debut: 960, fin: 1020, tz: 'Europe/Paris', participants: [], visibilite: {} });
    put('tournee_transports', { id: 'tr-1', tournee_id: 'to-2', type: 'vehicule', date: `${y}-03-14`, depart: 600, arrivee: 1000, tz: 'Europe/Paris', vehicule: 'Utilitaire fictif', chauffeur: 'mc-3', passagers: ['mc-1', 'mc-2'], visibilite: {} });
    ['settings', 'tournees', 'tournee_membres', 'tournee_evenements', 'tournee_transports'].forEach(touch);
    S.tourneePage = 'to-2'; (await import('./js/app.js')).go('tournees'); }, Y);
  const m = page.locator('#modal');
  await tab(page, 'Transports');
  await expect(page.locator('[data-transport="tr-1"]')).toContainText('3 personnes pour 2 places');
  await expect(page.locator('[data-transport="tr-1"]')).toContainText('arrivée après le début de « Balances »');
  await tab(page, 'Matériel');
  await page.getByRole('button', { name: 'Inventaire du projet' }).click();
  await page.locator('[data-inventaire] button', { hasText: 'Ajouter' }).click();
  await m.locator('[name=designation]').fill('Ampli guitare'); await m.locator('[name=numero_serie]').fill('SN-FICTIF-1');
  await m.locator('[name=valeur]').fill('900'); await m.locator('[name=poids]').fill('22');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'materiel'))[0]).toMatchObject({ project_id: 'art-a', designation: 'Ampli guitare', valeur: 900, poids: 22, provenance: 'equipe' });
  await page.locator('[data-tournee="to-2"] button').click();
  await tab(page, 'Matériel');
  await page.getByRole('button', { name: 'Affecter du matériel' }).click();
  await m.locator('input[name=materiel]').first().check({ force: true }); await m.locator('[name=vehicule]').selectOption('Utilitaire fictif');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect(page.locator('[data-chargement="Utilitaire fictif"]')).toContainText('1 pièce(s) · 22 kg');
  await tab(page, 'Carnets ATA');
  await page.getByRole('button', { name: 'Préparer un carnet' }).click();
  await m.locator('[name=titulaire]').fill('L’ArtBoristerie (fictif)'); await m.locator('[name=pays]').fill('CH, GB');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  const ata = page.locator('[data-ata]');
  await expect(ata).toContainText('1 ligne(s) · 1 pièce(s) · 22 kg');
  await expect(ata).toContainText('1 ligne(s) incomplète(s)');   // pays d'origine absent : jamais inventé
  await expect(ata).toContainText('date de validité à indiquer');
  for (const nom of ['Planning', 'Équipe', 'Hébergements', 'Repas', 'Carte', 'Invitations', 'Feuilles de route', 'Annonces']) { await tab(page, nom); await expect(page.locator('.tm-body')).toBeVisible(); }
  await tab(page, 'Feuilles de route');
  await expect(page.locator('[data-feuille]')).toContainText('Vision générale');
  await expect(page.locator('[data-feuille]')).toContainText('Salle Exemple');
  expectClean(ctx);
});

// R51–R57 (04/12/2026) : documents (stockage privé de l'équipe), étapes d'un transport, contacts d'un événement
test('Documents d’un hébergement (ajout puis retrait de la liste), étapes d’un transport, contacts d’un événement', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('tournees', { id: 'to-1', project_id: 'art-a', nom: 'Tournée fictive', show_ids: ['tm-s1', 'tm-s2'], debut: `${y}-03-13`, fin: `${y}-03-14`, isolee: false, jours: {}, sequences: [], materiel: [] });
    put('tournee_membres', { id: 'mb-1', tournee_id: 'to-1', nom: 'Alex Fictif', postes: ['musicien'], periodes: [], absences: [], droits: {} });
    put('tournee_evenements', { id: 'ev-1', tournee_id: 'to-1', date: `${y}-03-13`, type: 'concert', debut: 1260, fin: 1350, tz: 'Europe/Paris', participants: [], visibilite: {} });
    ['tournees', 'tournee_membres', 'tournee_evenements'].forEach(touch);
    S.tourneePage = 'to-1'; (await import('./js/app.js')).go('tournees'); }, Y);
  const m = page.locator('#modal');
  await tab(page, 'Hébergements');
  await page.getByRole('button', { name: 'Ajouter un hébergement' }).click();
  await m.locator('[name=nom]').fill('Hôtel Fictif');
  await m.locator('input[name=docs_ajout]').setInputFiles({ name: 'Réservation hôtel.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 fictif') });
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'tournee_hebergements'))[0]?.documents?.map(d => [d.name, d.path.startsWith('tournees/to-1/hebergements/')])).toEqual([['Réservation hôtel.pdf', true]]);
  await page.locator('[data-act="tmHeb"][data-id]').first().click();
  await expect(m.locator('[data-act="tmDocOuvrir"]')).toHaveText('Réservation hôtel.pdf');
  await m.locator('input[name=docs_retrait]').first().check({ force: true });
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'tournee_hebergements'))[0]?.documents).toEqual([]);
  expect(await page.evaluate(() => window.__calls.filter(c => c.storageRemove).length), 'retrait de la liste : aucun fichier effacé').toBe(0);
  await tab(page, 'Transports');
  await page.getByRole('button', { name: /Nouveau déplacement|Ajouter un déplacement/ }).first().click();
  await m.locator('[name=libelle]').fill('Camion'); await m.locator('[name=depart]').fill('09:00');
  await m.locator('[name=etapes]').fill('Aire Fictive ; 11:00\nRelais Test');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'tournee_transports'))[0]?.etapes).toEqual([{ lieu: 'Aire Fictive', heure: '11:00' }, { lieu: 'Relais Test', heure: null }]);
  await tab(page, 'Planning');
  await page.locator('[data-act="tmEvt"][data-id="ev-1"]').click();
  await m.locator('[name=contacts]').fill('Régie Fictive ; régie ; 0600000000');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'tournee_evenements')).find(e => e.id === 'ev-1')?.contacts).toEqual([{ nom: 'Régie Fictive', fonction: 'régie', telephone: '0600000000' }]);
  expectClean(ctx);
});

test('R14 : coût d’un déplacement payé par L’ArtBo reporté au budget de la date desservie (recalculé, jamais additionné) ; remboursé par note de frais ou relié à un trajet → non reporté', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('tournees', { id: 'to-1', project_id: 'art-a', nom: 'Tournée fictive', show_ids: ['tm-s1', 'tm-s2'], debut: `${y}-03-13`, fin: `${y}-03-14`, isolee: false, jours: {}, sequences: [], materiel: [] });
    put('trajets', { id: 'tj-1', project_id: 'art-a', label: 'Trajet estimé', show_ids: ['tm-s2'], vehicules: [], frais: [] });
    ['tournees', 'trajets'].forEach(touch);
    S.tourneePage = 'to-1'; S.tab['tm:to-1'] = 'transports'; (await import('./js/app.js')).go('tournees'); }, Y);
  const m = page.locator('#modal'), lignes = async () => (await db(page, 'budget_lines')).filter(l => l.tournee_cle?.startsWith('transport:'));
  await page.getByRole('button', { name: 'Ajouter un déplacement' }).click();
  await m.locator('[name=date]').selectOption(`${Y}-03-14`); await m.locator('[name=libelle]').fill('Train'); await m.locator('[name=cout]').fill('120');
  await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await lignes()).map(l => [l.show_id, l.amount, l.category])).toEqual([['tm-s2', 120, 'VHR']]);
  // coût modifié : la même ligne est recalculée
  await page.locator('[data-transport] [data-act="tmTransport"]').click();
  await m.locator('[name=cout]').fill('150'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await lignes()).map(l => l.amount)).toEqual([150]);
  // (relecture du 04/12 ; §6 C2 du 05/12) payé par un membre et remboursé par note de frais : seule la note VALIDÉE porte le coût ; aucune
  // encore → réel inconnu (null, jamais 0 € ni 150 € en double)
  await page.locator('[data-transport] [data-act="tmTransport"]').click();
  await m.locator('[name=payeur]').selectOption('note_de_frais'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await lignes()).map(l => l.amount ?? null)).toEqual([null]);
  await page.locator('[data-transport] [data-act="tmTransport"]').click();
  await m.locator('[name=payeur]').selectOption('artbo'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await lignes()).map(l => l.amount)).toEqual([150]);
  // relié au trajet estimé : le trajet porte le coût, la ligne revient à zéro (jamais supprimée)
  await page.locator('[data-transport] [data-act="tmTransport"]').click();
  await m.locator('[name=trajet_id]').selectOption('tj-1'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await lignes()).map(l => l.amount)).toEqual([0]);
  expectClean(ctx);
});

test('§9 (v2_20) : régisseur sans accès financier — logistique consultable et modifiable, aucun montant affiché ni écrit, publication possible, versions lues sans finances', async ({ page }) => {
  const ctx = await preparePage(page);
  await page.addInitScript(() => { window.__DROITS = { modules: { tournees: ['consultation', 'creation', 'modification'] }, financier: false, administratif: false, projets: null, profil: 'Tour management' }; });
  await page.goto('/index.html');
  await expect(page.locator('nav.tabs')).toBeVisible();
  await seed(page);
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t] = window.__DB[t] || []; S.db[t] = S.db[t] || []; window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('tournees', { id: 'to-9', project_id: 'art-a', nom: 'Tournée régie', show_ids: ['tm-s1'], debut: `${y}-03-13`, fin: `${y}-03-13`, isolee: false, jours: {}, sequences: [], materiel: [] });
    put('tournee_transports', { id: 'tr-9', tournee_id: 'to-9', type: 'train', libelle: 'Train fictif', date: `${y}-03-13`, depart: 540, arrivee: 720, tz: 'Europe/Paris', lieu_depart: 'Gare A', lieu_arrivee: 'Gare B', passagers: [], etapes: [], billets: [], payeur: 'artbo' });
    put('tournee_publications', { id: 'pub-9', tournee_id: 'to-9', version: 1, publie_le: `${y}-01-01T10:00:00Z`, publie_par: 'compta@example.com', note: null,
      contenus: { general: { jours: [{ finances: { cachet_ht: 3000 }, lieu: { nom: 'Salle Exemple' } }] }, membres: {} } });
    ['tournees', 'tournee_transports', 'tournee_publications'].forEach(touch);
    S.tourneePage = 'to-9'; S.tab['tm:to-9'] = 'transports'; (await import('./js/app.js')).go('tournees'); }, Y);
  const t = page.locator('[data-transports]');
  await expect(t).toContainText('Gare A');
  await expect(t.locator('th', { hasText: 'Coût' })).toHaveCount(0);
  // modification de la logistique : aucun champ de montant, rien d'écrit dans les coûts ni dans les budgets
  const m = page.locator('#modal');
  await page.locator('[data-transport] [data-act="tmTransport"]').click();
  await expect(m.locator('[name=cout]')).toHaveCount(0);
  await m.locator('[name=lieu_arrivee]').fill('Gare C'); await m.locator('button[type=submit]').click(); await expect(m).not.toBeVisible();
  await expect.poll(async () => (await db(page, 'tournee_transports')).find(x => x.id === 'tr-9')?.lieu_arrivee).toBe('Gare C');
  const tr = (await db(page, 'tournee_transports')).find(x => x.id === 'tr-9');
  expect('cout' in tr && tr.cout != null).toBe(false);
  expect(tr.payeur).toBe('artbo');   // payeur existant gardé (champ réservé à l'accès financier)
  expect((await db(page, 'tournee_couts'))).toEqual([]);
  expect((await db(page, 'budget_lines')).filter(l => l.tournee_id === 'to-9')).toEqual([]);
  // versions publiées : lues par la fonction du serveur, sans rubriques financières
  await page.evaluate(async () => { const { S } = await import('./js/state.js'); S.tab['tm:to-9'] = 'feuilles'; (await import('./js/app.js')).render(); });
  await expect.poll(() => page.evaluate(() => window.__calls.some(c => c.rpc === 'tournee_publications_logistique'))).toBe(true);
  await expect(page.locator('.group', { hasText: 'Versions publiées' })).toContainText('n° 1');
  // lien « vision générale » (finances) : non proposé
  await page.getByRole('button', { name: 'Lien privé' }).click();
  await expect(m.locator('[name=membre] option', { hasText: 'Vision générale' })).toHaveCount(0);
  await m.locator('button', { hasText: /Annuler|Fermer/ }).first().click().catch(() => {});
  expectClean(ctx);
});

test('§10 (A18) : annonce aussi par mail — fenêtre de rédaction préremplie (copie cachée), jamais envoyée seule ; rappel proposé aux non-lecteurs', async ({ page }) => {
  const ctx = await openApp(page);
  await seed(page);
  await page.evaluate(async y => { const { S, touch } = await import('./js/state.js');
    const put = (t, r) => { window.__DB[t] = window.__DB[t] || []; S.db[t] = S.db[t] || []; window.__DB[t].push(structuredClone(r)); S.db[t].push(structuredClone(r)); };
    put('tournees', { id: 'to-an', project_id: 'art-a', nom: 'Tournée annonce', show_ids: ['tm-s1'], debut: `${y}-03-13`, fin: `${y}-03-13`, isolee: false, jours: {}, sequences: [], materiel: [] });
    put('tournee_membres', { id: 'm-a', tournee_id: 'to-an', nom: 'Alex Fictif', poste: 'musicien', mail: 'alex@example.com', sort: 0 });
    put('tournee_membres', { id: 'm-b', tournee_id: 'to-an', nom: 'Bo Exemple', poste: 'technicien', mail: 'bo@example.com', sort: 1 });
    ['tournees', 'tournee_membres'].forEach(touch);
    S.tourneePage = 'to-an'; S.tab['tm:to-an'] = 'annonces'; (await import('./js/app.js')).go('tournees'); }, Y);
  const m = page.locator('#modal');
  await page.getByRole('button', { name: 'Nouvelle annonce' }).click();
  await m.locator('[name=titre]').fill('Départ avancé de 30 minutes');
  await m.locator('[name=par_mail]').check();
  await m.locator('button[type=submit]').click();
  const f = page.locator('#modal');   // la fenêtre de rédaction prend la place de la fenêtre de l'annonce (fermée)
  await expect(f.locator('#mc-subj')).toHaveValue(/Tournée annonce : Départ avancé/);
  await expect(f).toContainText('alex@example.com'); await expect(f).toContainText('bo@example.com');
  expect(await page.evaluate(() => window.__calls.filter(c => /envoyer|send/.test(JSON.stringify(c.body || c.args || ''))).length)).toBe(0);
  await expect(page.locator('[data-act="tmAnnonceRelancer"]')).toHaveCount(1);   // aucun n'a confirmé la lecture : rappel proposé
  expectClean(ctx);
});

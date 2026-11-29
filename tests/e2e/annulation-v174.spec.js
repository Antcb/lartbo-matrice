// (repris de annulation-v172.spec.js et annulation-v173.spec.js) v1.72 — L3 du point 02 « Annuler la date » (décisions d'Anthony du 28/11/2026, 12 h 08). Données FICTIVES (« Lune Ardente ») ;
// écritures par les fonctions serveur simulées (même calcul que le SQL, essayé sur une vraie base :
// supabase/repetitions/2026-11-28_v1.72_annulation_essai.sql).
import { test, expect } from '@playwright/test';
import { openApp, expectClean } from './helpers.js';

const Y = new Date().getFullYear() + 1;
const iso = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

async function preparer(page, { shows, payments, budget = [] }){
  await page.evaluate(async ([shows, payments, budget, Y]) => {
    const { S, touch } = await import('./js/state.js'); const app = await import('./js/app.js');
    for (const db of [S.db, window.__DB]){
      db.shows.push(...structuredClone(shows)); db.show_payments.push(...structuredClone(payments)); db.budget_lines.push(...structuredClone(budget));
      db.annulations ||= []; db.annulations_journal ||= []; db.reglements ||= []; db.pennylane_avoirs ||= [];
    }
    for (const t of ['shows', 'show_payments', 'budget_lines', 'annulations']) touch(t);
    S.year = Y; app.go('production'); S.openProd = new Set(shows.map(s => s.id)); app.render();
  }, [shows, payments, budget, Y]);
}
// Lune Ardente · Le Hangar Bleu, Nantes : cession 4 000 € HT (TVA 5,5 %), contrat signé ; acompte 30 % facturé et encaissé ; solde calculé
const date = (id, extra = {}) => ({ id, project_id: 'art-a', venue: 'Le Hangar Bleu ' + id.slice(-1), city: 'Nantes', date: `${Y}-03-1${id.slice(-1)}`, status: 'Confirmée Salle',
  contract_type: 'Cession', fee_ht: 4000, vat_rate: 5.5, artbo_pct: 15, prod_mode: 'production', contract_sent: iso(-45), contract_signed: iso(-40), ...extra });
const lignes = (sid, { soldeEmis = false } = {}) => [
  { id: sid + '-a', show_id: sid, kind: 'acompte', label: 'Acompte', pct: 30, amount: 1200, sort: 1, invoice_number: 'F-TEST-' + sid + '-A', sent_at: iso(-60), paid_at: iso(-50), payee: 'compte' },
  { id: sid + '-s', show_id: sid, kind: 'solde', label: 'Solde', pct: 70, amount: soldeEmis ? 2800 : null, sort: 2, ...(soldeEmis ? { invoice_number: 'F-TEST-' + sid + '-S', sent_at: iso(-20) } : {}) },
  { id: sid + '-c', show_id: sid, kind: 'artbo', label: 'Commission L’ArtBo', pct: null, amount: null, sort: 3 },
];
const etat = (page, sid) => page.evaluate(async sid => {
  const calc = await import('./js/calc.js'); const rem = await import('./js/reminders.js'); const { S } = await import('./js/state.js');
  const s = S.db.shows.find(x => x.id === sid);
  return { status: s.status, lignes: S.db.show_payments.filter(p => p.show_id === sid).map(p => ({ id: p.id, amount: p.amount ?? null, annulation: p.annulation ?? null, invoice_number: p.invoice_number ?? null, paid_at: p.paid_at ?? null })),
    relances: rem.remindersOf(s).map(r => r.key), etat: (({ du, factureNet, resteAFacturer, depassement, encaisse, relanceGardee }) => ({ du, factureNet, resteAFacturer, depassement, encaisse, relanceGardee }))(calc.etatAnnulation(s) || {}),
    reste: calc.financeOf([s]).resteProd, fiches: (S.db.annulations || []).filter(a => a.show_id === sid).length };
}, sid);
const ecritures = page => page.evaluate(() => window.__calls.filter(c => (c.table && c.op !== 'select') || c.rpc).map(c => c.rpc || `${c.table}.${c.op}`));
async function annuler(page, sid, { montant, motif = 'L’organisateur annule (essai fictif)', statut = 'Annulée', origine = 'organisateur', commission } = {}){
  await page.locator(`#prod-${sid} select.st-sel`).selectOption(statut);
  await expect(page.locator('#modal h2')).toHaveText('Annuler la date');
  if (origine) await page.locator('#modal [name=origine]').selectOption(origine);
  if (commission) await page.locator('#modal [name=commission]').selectOption(commission);
  if (montant != null) await page.locator('#modal [name=montant]').fill(String(montant));
  await page.locator('#modal [name=motif]').fill(motif);
  await page.locator('#modal [name=justificatif]').fill('Mail fictif du 20/02');
}
const confirmer = async page => { await page.locator('#modal button[type=submit]').click(); await page.locator('dialog.ask button', { hasText: 'Annuler la date' }).click(); };


const poser = (page, table, rows) => page.evaluate(async ([table, rows]) => {
  const { S, touch } = await import('./js/state.js'); const app = await import('./js/app.js');
  for (const db of [S.db, window.__DB]) (db[table] ||= []).push(...structuredClone(rows));
  touch(table); app.render();
}, [table, rows]);
const suivi = (page, sid) => page.evaluate(async sid => {
  const calc = await import('./js/calc.js'); const rem = await import('./js/reminders.js'); const { S } = await import('./js/state.js');
  const s = S.db.shows.find(x => x.id === sid), e = calc.etatAnnulation(s);
  return { dossier: e.dossier, codes: e.suivi.blocages.map(b => b.code).sort(), sv: e.suivi, relances: rem.remindersOf(s).map(r => [r.key, r.title, r.due]) };
}, sid);

// v1.74 — suite du point 02 (L5 à L9). Données FICTIVES ; écritures par les fonctions serveur simulées (mêmes contrôles et même effet
// que le SQL, essayé sur une vraie base : supabase/repetitions/2026-11-29_v1.74_point02_suite_essai.sql).
const reglage = (page, key, value) => page.evaluate(async ([key, value]) => {
  const { S, touch } = await import('./js/state.js');
  for (const db of [S.db, window.__DB]){ db.settings ||= []; const r = db.settings.find(x => x.key === key); if (r) r.value = value; else db.settings.push({ key, value }); }
  touch('settings');
}, [key, value]);
const modifier = (page, table, id, patch) => page.evaluate(async ([table, id, patch]) => {
  const { S, touch } = await import('./js/state.js'); const app = await import('./js/app.js');
  for (const db of [S.db, window.__DB]) Object.assign(db[table].find(x => x.id === id), patch);
  touch(table); app.render();
}, [table, id, patch]);
const fiche = (page, sid) => page.locator(`#prod-${sid} [data-fiche-annulation]`);
const valider = async page => { await page.locator('#modal button[type=submit]').click(); await expect(page.locator('#modal')).toBeHidden(); };

test('v1.74 — L5 commission maintenue (production) puis non due ; L6 indemnité sur sa propre ligne, TVA choisie, retirée', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page, { shows: [date('an-f1'), date('an-f2'), date('an-f3')], payments: [...lignes('an-f1'), ...lignes('an-f2'), ...lignes('an-f3')] });
  await page.evaluate(async () => { const { S } = await import('./js/state.js');
    for (const db of [S.db, window.__DB]){ (db.commission_transfers ||= []).push({ id: 'tr-f3', payment_id: 'an-f3-c', amount: 180, transferred_at: new Date().toISOString().slice(0, 10) }); db.commission_restitutions ||= []; } });
  // L5 : commission maintenue dès l'annulation (300 € HT) → la ligne non versée prend 300 €, le suivi attend le versement
  await annuler(page, 'an-f1', { montant: 2000, commission: 'maintenue' });
  await page.locator('#modal [name=commission_retenue]').fill('300');
  await confirmer(page);
  let s = await suivi(page, 'an-f1');
  expect(s.codes).toContain('commission');
  expect(s.sv.commission).toMatchObject({ cible: 300, verse: 0 });
  await expect(fiche(page, 'an-f1').locator('[data-ligne-annulation="an-f1-c"]')).toContainText('Commission retenue : 300,00 € HT');
  await expect(fiche(page, 'an-f1').locator('[data-suivi=commission]')).toContainText('à verser à L’ArtBo : 300,00');
  await expect(fiche(page, 'an-f1').locator('[data-commission=maintenue]')).toContainText('300,00');
  // « Commission… » : non due → la ligne ne doit plus être émise, la commission ne bloque plus
  await fiche(page, 'an-f1').locator('[data-commission] [data-act=annulationCommission]').click();
  await page.locator('#modal [name=commission]').selectOption('non_due');
  await page.locator('#modal [name=commission_retenue]').fill('');
  await page.locator('#modal [name=motif]').fill('Accord final : pas de commission');
  await valider(page);
  s = await suivi(page, 'an-f1');
  expect(s.codes).not.toContain('commission');
  await expect(fiche(page, 'an-f1').locator('[data-ligne-annulation="an-f1-c"]')).toContainText('Non due — ne doit plus être émise');
  await expect(fiche(page, 'an-f1').locator('details')).toContainText('Commission');
  // L6 : indemnité 500 € HT (comprise dans 2 000 € dus), TVA choisie 0 % → ligne distincte, solde 300 €, deux « Facture à faire »
  await annuler(page, 'an-f2', { montant: 2000 });
  await page.locator('#modal [name=indemnite]').fill('500');
  await expect(page.locator('#modal [data-apercu-ligne=indemnite]')).toContainText('500,00');
  await page.locator('#modal [name=indemnite_tva]').selectOption('0');
  await confirmer(page);
  let e = await etat(page, 'an-f2');
  const ind = e.lignes.find(l => !['an-f2-a', 'an-f2-s', 'an-f2-c'].includes(l.id));
  expect(ind).toMatchObject({ amount: 500, annulation: 'recalculee' });
  expect(e.lignes.find(l => l.id === 'an-f2-s').amount).toBe(300);
  expect(e.relances.filter(k => k === 'annulation_facture').length).toBe(2);
  await expect(fiche(page, 'an-f2').locator('[data-indemnite]')).toContainText('500,00');
  // retirer l'indemnité : la ligne disparaît, le solde reprend 800 €
  await fiche(page, 'an-f2').locator('[data-act=annulationIndemnite]').click();
  await page.locator('#modal [name=indemnite]').fill('');
  await page.locator('#modal [name=indemnite_tva]').selectOption('');
  await page.locator('#modal [name=motif]').fill('Pas d’indemnité finalement');
  await valider(page);
  e = await etat(page, 'an-f2');
  expect(e.lignes.length).toBe(3);
  expect(e.lignes.find(l => l.id === 'an-f2-s').amount).toBe(800);
  await expect(fiche(page, 'an-f2').locator('[data-indemnite]')).toContainText('aucune');
  // L5 : 180 € déjà versés, commission non due → « Enregistrer une restitution » (partielle, puis le reste) ; le versement d'origine reste
  await annuler(page, 'an-f3', { montant: 2000, commission: 'non_due' });
  await confirmer(page);
  await expect(fiche(page, 'an-f3').locator('[data-suivi=commission]')).toContainText('versé en trop, à restituer au compte de l’artiste : 180,00');
  await fiche(page, 'an-f3').locator('[data-act=annulationRestitution]').click();
  await expect(page.locator('#modal [name=montant]')).toHaveValue('180');
  await page.locator('#modal [name=montant]').fill('80');
  await page.locator('#modal [name=reference]').fill('VIR-TEST-1');
  await valider(page);
  s = await suivi(page, 'an-f3');
  expect(s.sv.commission).toMatchObject({ verse: 100, restitue: 80 });
  expect(s.codes).toContain('commission');
  await fiche(page, 'an-f3').locator('[data-act=annulationRestitution]').click();
  await page.locator('#modal [name=reference]').fill('VIR-TEST-2');
  await valider(page);
  s = await suivi(page, 'an-f3');
  expect(s.codes).not.toContain('commission');
  expect(await page.evaluate(async () => (await import('./js/state.js')).S.db.commission_transfers.filter(x => x.payment_id === 'an-f3-c').map(x => x.amount))).toEqual([180]);
  await expect(fiche(page, 'an-f3').locator('[data-restitution]')).toHaveCount(2);
  // restitution enregistrée : « Rétablir la date » refusé, la date reste annulée (relecture B1)
  await fiche(page, 'an-f3').locator('[data-act=annulationRetablir]').click();
  await page.locator('dialog.ask input, dialog.ask textarea').first().fill('Essai de rétablissement');
  await page.locator('dialog.ask button', { hasText: 'Rétablir la date' }).click();
  await expect(page.locator('.toast').last()).toContainText('restitution de commission est enregistrée');
  expect(await page.evaluate(async () => (await import('./js/state.js')).S.db.shows.find(x => x.id === 'an-f3').status)).toBe('Annulée');
  expectClean(ctx);
});

test('v1.74 — L5 booking clôturé sur la seule commission ; L8 coproduction : montant dû d’après l’origine, ni solde ni reversement', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page, { shows: [date('an-g1', { prod_mode: 'booking' }), date('an-g2', { contract_type: 'Co-Production' })],
    payments: [{ id: 'an-g1-c', show_id: 'an-g1', kind: 'artbo', label: 'Facture commission (artiste)', amount: 600, sort: 1 }, ...lignes('an-g2').filter(p => p.kind !== 'artbo')] });
  await annuler(page, 'an-g1', { motif: 'Festival annulé (essai)' });
  await confirmer(page);
  await expect(fiche(page, 'an-g1').locator('[data-suivi-regularisation]')).toContainText('la seule commission');
  await expect(fiche(page, 'an-g1').locator('[data-blocage=commission]')).toHaveCount(1);
  await expect(fiche(page, 'an-g1').locator('[data-blocage=avenant]')).toHaveCount(0);
  await fiche(page, 'an-g1').locator('[data-suivi-regularisation] [data-act=annulationCommission]').click();
  await page.locator('#modal [name=commission]').selectOption('maintenue');
  await page.locator('#modal [name=commission_retenue]').fill('400');
  await page.locator('#modal [name=motif]').fill('Indemnité perçue par l’artiste');
  await valider(page);
  expect((await etat(page, 'an-g1')).lignes[0]).toMatchObject({ amount: 400, annulation: 'recalculee' });
  await expect(fiche(page, 'an-g1').locator('[data-suivi=commission]')).toContainText('facture de commission à émettre : 400,00');
  // facture émise puis encaissée (comme la synchronisation Pennylane) → prêt à clôturer, puis régularisé
  await modifier(page, 'show_payments', 'an-g1-c', { invoice_number: 'F-TEST-B1', paid_at: iso(0) });
  await fiche(page, 'an-g1').locator('[data-act=annulationCloturer]').click();
  await page.locator('dialog.ask button', { hasText: 'Clôturer' }).click();
  await expect(fiche(page, 'an-g1').locator('[data-dossier=regularise]')).toHaveCount(1);
  // coproduction, nous annulons : montant dû 0 calculé (acompte encaissé à rembourser) ; une saisie différente est refusée
  await annuler(page, 'an-g2', { motif: 'Nous annulons (essai)', origine: 'artiste' });
  await expect(page.locator('#modal [data-du-auto]')).toContainText('0,00');
  await expect(page.locator('#modal [name=commission]')).toHaveCount(0);
  await page.locator('#modal [name=montant]').fill('500');
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('.toast').last()).toContainText('laisse le champ vide');
  await page.locator('#modal [name=montant]').fill('');
  await confirmer(page);
  const g2 = await suivi(page, 'an-g2');
  expect(g2.sv.du).toBe(0);
  expect(g2.codes).toEqual(['avenant', 'avoir', 'remboursement']);   // ni solde, ni résultat, ni reversement
  expect((await etat(page, 'an-g2')).lignes.find(l => l.id === 'an-g2-s').annulation).toBe('abandonnee');
  expectClean(ctx);
});

test('v1.74 — L7 « Reporter la date » depuis la fenêtre de la date et Production ; L9 avenant généré', async ({ page }) => {
  const ctx = await openApp(page);
  await preparer(page, { shows: [date('an-h1', { drive_folder_id: 'dossier-fictif-h1', date_end: `${Y}-03-13` }), date('an-h2', { drive_folder_id: 'dossier-fictif-h2' })], payments: [...lignes('an-h1'), ...lignes('an-h2')] });
  // date confirmée engagée : changer le jour dans la fenêtre → les autres champs s'enregistrent, puis « Reporter la date » s'ouvre
  const avant = (await page.evaluate(async () => (await import('./js/state.js')).S.db.shows.find(x => x.id === 'an-h1').date));
  await page.evaluate(async () => { (await import('./js/forms.js')).editShow('an-h1'); });
  await page.locator('#modal [name=date]').fill(`${Y}-05-20`);
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('#modal h2')).toHaveText('Reporter la date');
  await expect(page.locator('#modal [name=date]')).toHaveValue(`${Y}-05-20`);
  expect(await page.evaluate(async () => (await import('./js/state.js')).S.db.shows.find(x => x.id === 'an-h1').date)).toBe(avant);
  await page.locator('#modal [name=motif]').fill('Salle en travaux (essai)');
  await valider(page);
  const r = await page.evaluate(async () => { const { S } = await import('./js/state.js'); return { date: S.db.shows.find(x => x.id === 'an-h1').date, reports: (S.db.show_reports || []).filter(x => x.show_id === 'an-h1') }; });
  expect(r.date).toBe(`${Y}-05-20`);
  expect(await page.evaluate(async () => (await import('./js/state.js')).S.db.shows.find(x => x.id === 'an-h1').date_end)).toBe(`${Y}-05-22`);   // durée gardée
  expect(r.reports).toMatchObject([{ date_avant: avant, date_apres: `${Y}-05-20`, motif: 'Salle en travaux (essai)', avenant_lien: null }]);
  const e = await etat(page, 'an-h1');
  expect(e.lignes.find(l => l.id === 'an-h1-a')).toMatchObject({ amount: 1200, invoice_number: 'F-TEST-an-h1-A' });   // acompte inchangé
  await expect(page.locator('#prod-an-h1 [data-reports]')).toContainText('avenant de report à joindre');
  await page.locator('#prod-an-h1 [data-act=reportAvenant]').click();
  await page.locator('dialog.ask input').fill('https://exemple.test/avenant-report-h1');
  await page.locator('dialog.ask button', { hasText: 'Joindre' }).click();
  await expect(page.locator('#prod-an-h1 [data-reports] a')).toHaveText('avenant de report ↗');
  // L9 : avenant d'annulation généré depuis le modèle de Réglages › Contrats (même script Google que les contrats)
  await reglage(page, 'contract_template_avenant', 'https://docs.google.com/document/d/1ModeleAvenantFictif0000000000/edit');
  await reglage(page, 'drive_webhook_url', 'https://script.google.com/macros/s/fictif/exec');
  await page.evaluate(() => { window.__FN_REPLY = { 'script-google': () => ({ ok: true, doc_id: '1AvenantGenereFictif000000000' }) }; });
  await annuler(page, 'an-h2', { montant: 2000 });
  await confirmer(page);
  await fiche(page, 'an-h2').locator('[data-act=annulationAvenantGenerer]').click();
  // infos manquantes (laissées visibles dans l'avenant) : confirmation, si elle est demandée
  const encore = page.locator('dialog.ask button', { hasText: 'Générer quand même' });
  await Promise.race([encore.waitFor({ timeout: 8000 }).then(() => encore.click()), fiche(page, 'an-h2').locator('[data-avenant-doc]').waitFor({ timeout: 8000 })]);
  await expect(fiche(page, 'an-h2').locator('[data-avenant-doc]')).toHaveAttribute('href', /1AvenantGenereFictif000000000/);
  const appel = await page.evaluate(() => window.__calls.find(c => c.fn === 'script-google' && c.body?.action === 'contract'));
  expect(appel.body.payload).toMatchObject({ template_id: '1ModeleAvenantFictif0000000000', folder_id: 'dossier-fictif-h2' });
  expect(appel.body.payload.tags['Montant total dû HT']).toBe('2 000,00');   // espace ordinaire (espace fine convertie, comme les contrats)
  expect(appel.body.payload.name).toMatch(/^Avenant annulation • /);
  expect((await suivi(page, 'an-h2')).codes).toContain('avenant');   // généré ≠ signé
  expectClean(ctx);
});

// Règles de la synchronisation Pennylane (lot C1) sur de FAUSSES données : aucun appel à Pennylane ni à la base.
// Lancé par « npm test » (node --experimental-strip-types). Module testé : supabase/functions/pennylane/regles.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as regles from '../../supabase/functions/pennylane/regles.ts';
import { acomptesDeLaDate, baseCommission, codeLieu, describe, emise, factureIsolee, figerMontant, rangeeDansLeDrive, montantAttendu, payable, pctCommission, relieAuDevis, soldeDouteux, texteCommission, delaiDocument } from '../../supabase/functions/pennylane/regles.ts';

const cas = [];
const t = (nom, f) => cas.push([nom, f]);

t('solde douteux (Monestier) : facture du montant d’un acompte noté à la main → jamais reliée au solde', () => {
  const ac = { kind: 'acompte', pct: 50, invoice_number: 'SAISI-A-LA-MAIN' };
  assert.equal(soldeDouteux({ kind: 'solde' }, 3750, [ac], 7500), true);
  assert.equal(soldeDouteux({ kind: 'solde' }, 3750, [{ ...ac, pennylane_id: '1' }], 7500), false);   // acompte déjà relié à Pennylane : pas de doute
  assert.equal(soldeDouteux({ kind: 'solde' }, 3750, [{ kind: 'acompte', pct: 50 }], 7500), false);   // acompte pas encore facturé
  assert.equal(soldeDouteux({ kind: 'solde' }, 6000, [{ kind: 'acompte', pct: 20, sent_at: '2026-11-01' }], 7500), false);   // montants différents
  assert.equal(soldeDouteux({ kind: 'acompte' }, 3750, [ac], 7500), false);
});
t('booking : seule la commission se reprend (payée / numéro) ; jamais les factures de l’artiste', () => {
  assert.equal(payable({ kind: 'artbo' }, 'booking'), true);
  for (const k of ['acompte', 'solde', 'autre', 'partner']) assert.equal(payable({ kind: k }, 'booking'), false, k);
});
t('production : acompte, solde, autre ligne repris ; jamais la commission (pas une facture)', () => {
  for (const k of ['acompte', 'solde', 'autre']) assert.equal(payable({ kind: k }, 'production'), true, k);
  assert.equal(payable({ kind: 'artbo' }, 'production'), false);
  assert.equal(payable({ kind: 'artbo' }, null), false);   // mode vide = production
});
t('rapprochement avec le devis : acompte / solde de production seulement', () => {
  assert.equal(relieAuDevis({ kind: 'solde' }, 'production'), true);
  assert.equal(relieAuDevis({ kind: 'acompte' }, 'booking'), false);
  assert.equal(relieAuDevis({ kind: 'solde' }, 'booking'), false);
  assert.equal(relieAuDevis({ kind: 'artbo' }, 'production'), false);
});
t('facture isolée : commission en booking, autre ligne en production ; jamais la commission de production', () => {
  assert.equal(factureIsolee({ kind: 'artbo' }, 'booking'), true);
  assert.equal(factureIsolee({ kind: 'artbo' }, 'production'), false);
  assert.equal(factureIsolee({ kind: 'autre' }, 'production'), true);
  assert.equal(factureIsolee({ kind: 'autre' }, 'booking'), false);
});
t('v1.61.1 solde attendu = cession − TOUS les acomptes de la date, prévus et facturés (décision du 10/11/2026)', () => {
  const prevu = { kind: 'acompte', pct: 30 }, facture = { kind: 'acompte', pct: 30, invoice_number: 'F-AB-1' };
  assert.equal(acomptesDeLaDate([prevu], 10000), 3000);
  assert.equal(montantAttendu({ kind: 'solde', pct: 70 }, 10000, acomptesDeLaDate([prevu], 10000)), 7000);   // acompte prévu : déjà déduit
  assert.equal(montantAttendu({ kind: 'solde', pct: 70 }, 10000, acomptesDeLaDate([facture], 10000)), 7000);
  // capture d'Anthony : cachet 9 000, acompte 50 % prévu non facturé → solde 4 500 (et non 9 000)
  assert.equal(montantAttendu({ kind: 'solde', pct: 50 }, 9000, acomptesDeLaDate([{ kind: 'acompte', pct: 50 }, { kind: 'solde', pct: 50 }], 9000)), 4500);
  // acompte passé à 30 % → 6 300 ; retiré (0 %) → 9 000 ; facturé à 4 500 (montant figé) → 4 500 ; montant saisi de l'acompte : il fait foi
  assert.equal(montantAttendu({ kind: 'solde' }, 9000, acomptesDeLaDate([{ kind: 'acompte', pct: 30 }], 9000)), 6300);
  assert.equal(montantAttendu({ kind: 'solde' }, 9000, acomptesDeLaDate([{ kind: 'acompte', pct: 0 }], 9000)), 9000);
  assert.equal(montantAttendu({ kind: 'solde' }, 9000, acomptesDeLaDate([{ kind: 'acompte', pct: 50, amount: 4500, invoice_number: 'F-1' }], 9000)), 4500);
  assert.equal(montantAttendu({ kind: 'solde' }, 9000, acomptesDeLaDate([{ kind: 'acompte', pct: 50, amount: 4000 }], 9000)), 5000);
  // deux acomptes (un facturé, un prévu)
  assert.equal(montantAttendu({ kind: 'solde' }, 10000, acomptesDeLaDate([facture, { kind: 'acompte', pct: 20 }], 10000)), 5000);
  assert.equal(montantAttendu({ kind: 'solde', amount: 3600 }, 4500, 900), 3600);   // montant saisi : il fait foi
  assert.equal(montantAttendu({ kind: 'acompte', pct: 20 }, 4500, 0), 900);
  assert.equal(montantAttendu({ kind: 'solde' }, 1000, 1500), 0);                   // jamais négatif
});
t('facture émise : même définition que l’application', () => {
  assert.equal(emise({ kind: 'acompte' }), false);
  assert.equal(emise({ kind: 'acompte', invoice_number: '  ' }), false);
  for (const f of ['sent_at', 'paid_at', 'invoice_number', 'pennylane_id']) assert.equal(emise({ kind: 'acompte', [f]: 'x' }), true, f);
});
t('v1.61.1 plus d’acompte « caduc » : la règle n’existe plus (un acompte non facturé reste dû et se relie)', () => {
  assert.equal('caduc' in regles, false);
  assert.equal('acomptesFactures' in regles, false);
  // l'acompte prévu d'une date dont le solde est émis reste une ligne reliable depuis le devis
  assert.equal(relieAuDevis({ kind: 'acompte', pct: 30 }, 'production'), true);
  assert.equal(figerMontant({ kind: 'acompte', pct: 30 }), true);
});
t('rangement Drive : inchangé pour acompte / solde / autre ; jamais pour la commission booking', () => {
  for (const k of ['acompte', 'solde', 'autre']) assert.equal(rangeeDansLeDrive({ kind: k }), true, k);
  assert.equal(rangeeDansLeDrive({ kind: 'artbo' }), false);
});
t('solde relié depuis le devis : montant figé seulement s’il n’est pas déjà émis (relecture C1, B1)', () => {
  assert.equal(figerMontant({ kind: 'solde' }), true);
  for (const f of ['sent_at', 'paid_at']) assert.equal(figerMontant({ kind: 'solde', [f]: '2026-10-20' }), false, f);
  assert.equal(figerMontant({ kind: 'solde', amount: 3600 }), false);   // montant saisi : il fait foi
  assert.equal(figerMontant({ kind: 'artbo' }), false);
});
t('acompte relié depuis le devis : figé sur le montant réel de la facture Pennylane (lot D1), jamais s’il est déjà émis ou saisi', () => {
  assert.equal(figerMontant({ kind: 'acompte' }), true);
  for (const f of ['sent_at', 'paid_at', 'invoice_number', 'pennylane_id']) assert.equal(figerMontant({ kind: 'acompte', [f]: 'x' }), false, f);
  assert.equal(figerMontant({ kind: 'acompte', amount: 1750 }), false);
});

t('commission de PRODUCTION (lot D1, versements) : jamais facturée, jamais reliée, jamais reprise de Pennylane', () => {
  for (const mode of ['production', null, undefined]) {
    assert.equal(factureIsolee({ kind: 'artbo' }, mode), false, 'pas de facture isolée ' + mode);
    assert.equal(payable({ kind: 'artbo' }, mode), false, 'paiement jamais repris de Pennylane ' + mode);
    assert.equal(relieAuDevis({ kind: 'artbo' }, mode), false, 'jamais reliée au devis ' + mode);
  }
  assert.equal(factureIsolee({ kind: 'artbo' }, 'booking'), true, 'booking : la commission reste une facture');
});
t('coproduction (v1.44) : une ligne hors calcul n’est jamais reliée, synchronisée ni facturée (requêtes de la fonction)', () => {
  const src = readFileSync(new URL('../../supabase/functions/pennylane/index.ts', import.meta.url), 'utf8');
  assert.match(src, /\.is\('pennylane_id', null\)\.is\('hors_calcul', null\)/, 'rapprochement avec le devis');
  assert.match(src, /\.in\('kind', \['acompte', 'solde'\]\)\.is\('hors_calcul', null\)\.in\('show_id', ids\)/, 'acomptes déjà facturés');
  assert.match(src, /\['acompte', 'solde', 'autre', 'artbo'\]\)\.is\('hors_calcul', null\)/, 'paiements repris');
  assert.match(src, /if \(p\.hors_calcul\) return json\(/, 'création de facture refusée');
});
t('v1.45.2 : une facture déjà émise (numéro, envoi, paiement) ne reçoit jamais de second brouillon Pennylane (fonction serveur)', () => {
  const src = readFileSync(new URL('../../supabase/functions/pennylane/index.ts', import.meta.url), 'utf8');
  const action = src.slice(src.indexOf("body.action === 'invoice'"));
  assert.ok(action.indexOf('if (emise(p)) return json(') > 0 && action.indexOf('if (emise(p)) return json(') < action.indexOf("create('customer_invoices'"), 'refus avant toute création');
  for (const f of ['sent_at', 'paid_at', 'invoice_number', 'pennylane_id']) assert.equal(emise({ kind: 'artbo', [f]: 'x' }), true, 'commission booking émise par ' + f);
  assert.equal(emise({ kind: 'artbo', invoice_number: '   ' }), false, 'un numéro fait d’espaces ne compte pas (comme l’application)');
});

t('v1.46 : commission — % de la ligne > % de la date > défaut (artiste / Réglages, fonction SQL) ; jamais 15 ni 0 en dur', () => {
  assert.equal(pctCommission(12, 8, 20), 12);
  assert.equal(pctCommission(null, 8, 20), 8);
  assert.equal(pctCommission('', '', 20), 20);
  assert.equal(pctCommission(null, null, '17.5'), 17.5);
  assert.equal(pctCommission(0, 8, 20), 0, 'un 0 saisi sur la ligne reste 0');
  assert.equal(pctCommission(null, null, null), null, 'rien de connu : pas de valeur inventée');
  const src = readFileSync(new URL('../../supabase/functions/pennylane/index.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /artbo_pct \?\? 15/, 'plus de 15 en dur');
  assert.match(src, /admin\.rpc\('default_commission_pct'/, 'défaut lu dans la base');
  assert.match(src, /invoiced_on: x\.date/, 'date de la facture Pennylane reprise à la liaison (rappel « Facture à envoyer »)');
});

t('v1.51 : commission en coréalisation sur MG + part du résultat validée ; autres contrats : le cachet seul', () => {
  assert.equal(baseCommission({ fee_ht: 1000, contract_type: 'Co-Réalisation', corea_share: 500 }), 1500);
  assert.equal(baseCommission({ fee_ht: 1000, contract_type: 'Co-Réalisation', corea_share: null }), 1000, 'part pas encore validée : MG seul');
  assert.equal(baseCommission({ fee_ht: 1000, contract_type: 'Cession', corea_share: 500 }), 1000, 'hors coréalisation : jamais de part');
  assert.equal(Math.round(baseCommission({ fee_ht: 1000, contract_type: 'Co-Réalisation', corea_share: 500 }) * pctCommission(null, null, 15)) / 100, 225);
  const src = readFileSync(new URL('../../supabase/functions/pennylane/index.ts', import.meta.url), 'utf8');
  assert.match(src, /amount = Math\.round\(baseCommission\(s\) \* pct\) \/ 100/, 'facture de commission sur la base');
});

t('v1.60.2 : nouvelle facture de commission avec le lieu réel et le code du lieu, au format des devis (describe)', () => {
  const s = { date: '2027-03-12', city: 'Villefictive', department: '30', venue: 'Salle Fictive' };
  assert.equal(describe(s), '12/03/2027 • Villefictive (30) • Salle Fictive');
  const t1 = texteCommission(s, 'Artiste Fictif');
  assert.equal(t1.description, 'Commission booking • 12/03/2027 • Villefictive (30) • Salle Fictive');
  assert.equal(t1.ligne, 'Commission booking pour Artiste Fictif • Concert le 12/03/2027 • Villefictive (30) • Salle Fictive');
  // avant : « Commission booking • 12/03/2027 • Villefictive » (ni lieu ni code)
  assert.equal(texteCommission({ ...s, city: null, department: null }, 'A').description, 'Commission booking • 12/03/2027 • Salle Fictive');
  assert.equal(texteCommission({ ...s, department: null, postal_code: null }, 'A').ligne, 'Commission booking pour A • Concert le 12/03/2027 • Villefictive • Salle Fictive');
  // code du lieu : département de la date (2 chiffres, règle {{cp}}) ; sinon tiré du code postal ; jamais inventé
  assert.equal(codeLieu({ department: '7' }), '07');
  assert.equal(codeLieu({ department: 'ch' }), 'CH');
  assert.equal(codeLieu({ postal_code: '30200' }), '30');
  assert.equal(codeLieu({ postal_code: '20090' }), '2A');
  assert.equal(codeLieu({ postal_code: '20200' }), '2B');
  assert.equal(codeLieu({ postal_code: '97110' }), '971');
  assert.equal(codeLieu({ postal_code: '1204' }), '', 'code postal étranger : pas de département inventé');
  assert.equal(codeLieu({ department: '13', postal_code: '30200' }), '13', 'le département de la date prime');
  const src = readFileSync(new URL('../../supabase/functions/pennylane/index.ts', import.meta.url), 'utf8');
  assert.match(src, /const txt = texteCommission\(s, artist\)/, 'facture de commission : textes communs');
  assert.doesNotMatch(src, /s\.city \|\| s\.venue/, 'plus de « ville ou lieu » seul');
  assert.doesNotMatch(src, /function describe\(/, 'une seule fonction describe (regles.ts)');
});

t('v1.64 délais des nouveaux documents : réglage lisible appliqué, sinon 14 j (facture) / 30 j (devis) comme avant', () => {
  assert.equal(delaiDocument('pennylane_payment_days', undefined), 14);
  assert.equal(delaiDocument('pennylane_payment_days', null), 14);
  assert.equal(delaiDocument('pennylane_quote_days', undefined), 30);
  assert.equal(delaiDocument('pennylane_payment_days', 30), 30);
  assert.equal(delaiDocument('pennylane_payment_days', 0), 0, 'paiement à réception');
  assert.equal(delaiDocument('pennylane_payment_days', JSON.parse('5.0')), 5, '5.0 = 5 (comme le contrôle de la base)');
  for (const v of [5.5, -1, 366, '20', true, {}]) assert.equal(delaiDocument('pennylane_payment_days', v), 14, String(v));
  assert.equal(delaiDocument('pennylane_quote_days', 0), 30, 'devis : 1 jour au moins');
  const src = readFileSync(new URL('../../supabase/functions/pennylane/index.ts', import.meta.url), 'utf8');
  assert.match(src, /deadline: plusDays\(await delai\('pennylane_quote_days'\)\)/, 'devis : validité réglée');
  assert.match(src, /deadline: plusDays\(await delai\('pennylane_payment_days'\)\), draft: true/, 'facture : échéance réglée');
  assert.doesNotMatch(src, /plusDays\((14|30)\)/, 'plus de 14 / 30 en dur');
});

t('chantier v2 §10 : montants réellement facturés relevés (référence du TTC) ; brouillon, annulée ou illisible : rien', () => {
  assert.deepEqual(regles.montantsFactures({ currency_amount_before_tax: '570.00', currency_amount: '570.00', status: 'paid', customer: { id: 42 } }), { ht: 570, ttc: 570, client: '42' });
  assert.deepEqual(regles.montantsFactures({ currency_amount_before_tax: 570, currency_amount: 684, status: 'upcoming' }), { ht: 570, ttc: 684, client: null });
  assert.equal(regles.montantsFactures({ currency_amount_before_tax: 570, currency_amount: 570, draft: true }), null);
  assert.equal(regles.montantsFactures({ currency_amount_before_tax: 570, currency_amount: 570, status: 'cancelled' }), null);
  assert.equal(regles.montantsFactures({ currency_amount_before_tax: '', currency_amount: 570 }), null);
  assert.equal(regles.montantsFactures({ currency_amount_before_tax: 'abc', currency_amount: 570 }), null);
});

let ko = 0;
for (const [nom, f] of cas) { try { f(); } catch (e) { ko++; console.error('✗ ' + nom + '\n  ' + e.message); } }
console.log(`Règles Pennylane (fausses données) : ${cas.length - ko}/${cas.length} réussies.`);
if (ko) process.exit(1);

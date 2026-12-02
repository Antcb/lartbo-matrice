// v1.82 — Priorité 15 (demande d'Anthony du 02/12/2026) : notifications personnalisables par compte.
// 1. Les trois copies de la règle sont identiques : js/notif-categories.js, apps-script/Code.gs (NOTIF_CATS_), migration v1.82.
// 2. Chaque type réellement émis par MATRICE (relevé en production, lecture seule, le 02/12/2026) a sa catégorie.
// 3. Masquage : seulement le compte qui a désactivé, seulement les notifications créées après, jamais une alerte indispensable.
// 4. Récapitulatif quotidien (vrai Code.gs, services Google simulés) : un mail par compte selon SES préférences ; brouillons de
//    boucles toujours préparés ; toutes les notifications marquées envoyées ; table absente = tout envoyé (comme avant).
// Données FICTIVES, sans réseau ni base.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const lire = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const C = await import('data:text/javascript;base64,' + Buffer.from(lire('js/notif-categories.js')).toString('base64'));
const gs = lire('apps-script/Code.gs'), sql = lire('supabase/migrations/2026-12-02_v1.82_notifications_preferences.sql');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; }; const ok = (c, m) => { assert.ok(c, m); n++; };

// ── 1. trois copies identiques ──
const ctx = { Logger: { log() {} } }; vm.createContext(ctx); vm.runInContext(gs, ctx);
const cats = vm.runInContext('NOTIF_CATS_', ctx);
const jsOpt = Object.fromEntries(C.NOTIF_CATEGORIES.filter(c => c.optionnelle).map(c => [c.id, c.types]));
eq(JSON.parse(JSON.stringify(cats)), jsOpt, 'Code.gs NOTIF_CATS_ = catégories désactivables de js/notif-categories.js (mêmes types)');
const sqlIds = eval(/array\[([^\]]*)\]::text\[\]/.exec(sql)[0].replace(/::text\[\]$/, '').replace(/^array/, ''));
eq(sqlIds, C.DESACTIVABLES, 'migration notif_categories_desactivables() = DESACTIVABLES');
ok(!C.DESACTIVABLES.includes('alertes'), 'alertes indispensables : jamais désactivables');
for (const id of ['contrats_confirmer', 'contrats_envoyer', 'contrats_signer', 'reponses_mails']) ok(C.DESACTIVABLES.includes(id), `${id} : interrupteur propre`);

// ── 2. inventaire : types émis (production) et types prévus par le code serveur ──
const att = {
  precontrat: 'contrats_confirmer', contrat_envoi: 'contrats_envoyer', contrat_cosigne: 'contrats_envoyer', contrat_signe: 'contrats_signer',
  facture_acompte: 'echeances_fin', solde_envoi: 'echeances_fin', facture_envoi: 'echeances_fin', booking_commission: 'echeances_fin',
  acompte_paye: 'echeances_fin', solde_paye: 'echeances_fin', autre_payee: 'echeances_fin', booking_commission_payee: 'echeances_fin',
  commission: 'echeances_fin', commission_partenaire: 'echeances_fin', annulation_facture: 'echeances_fin', annulation_avoir: 'echeances_fin',
  annulation_remboursement: 'echeances_fin', boucle_accueil: 'rappels_production', boucle_com: 'rappels_production',
  fiche: 'formulaires', artiste: 'formulaires', rh: 'formulaires', sauvegarde: 'alertes', date_archivee_facture: 'alertes', inconnu_futur: 'autres',
};
for (const [kind, cat] of Object.entries(att)) eq(C.categorieDe({ kind, dedupe_key: kind + ':x' }), cat, `type ${kind}`);
eq(C.categorieDe({ kind: 'suivi', dedupe_key: 'mail-reponse:m1' }), 'reponses_mails', 'Réponse reçue');
eq(C.categorieDe({ kind: 'suivi', dedupe_key: 'mail-auto:m1' }), 'reponses_mails', 'Réponse automatique');
eq(C.categorieDe({ kind: 'suivi', dedupe_key: 'mail-relances:m1:p1' }), 'relances_prospection', 'Relances à vérifier');
eq(C.categorieDe({ kind: 'suivi', dedupe_key: 'autre-chose' }), 'autres', 'suivi d’un genre inconnu : toujours affiché');
eq(C.categorieDe({ kind: 'precontrat', dedupe_key: 'mail-reponse:x' }), 'contrats_confirmer', 'la clé ne compte que pour le type « suivi »');
for (const [kind, k] of [['suivi', 'mail-reponse:m1'], ['suivi', 'mail-relances:m'], ['precontrat', ''], ['sauvegarde', ''], ['zzz', '']])
  eq(vm.runInContext(`notifCategorie_(${JSON.stringify({ kind, dedupe_key: k })})`, ctx) || 'indispensable_ou_autre',
    C.DESACTIVABLES.includes(C.categorieDe({ kind, dedupe_key: k })) ? C.categorieDe({ kind, dedupe_key: k }) : 'indispensable_ou_autre', `Code.gs = JS pour ${kind} ${k}`);

// ── 3. masquage ──
const T = '2026-12-02T10:00:00.000Z', avant = '2026-12-02T09:59:59.000Z', apres = '2026-12-02T10:00:01.000Z';
const rep = d => ({ kind: 'suivi', dedupe_key: 'mail-reponse:' + d, created_at: d });
const offA = { reponses_mails: T };
ok(C.estMasquee(rep(apres), offA), 'réponse créée après la désactivation : masquée');
ok(!C.estMasquee(rep(avant), offA), 'réponse déjà reçue avant la désactivation : gardée');
ok(!C.estMasquee(rep(apres), {}), 'autre compte sans préférence : reçue');
ok(!C.estMasquee(rep(apres), null), 'aucune ligne de préférences : reçue (comportement d’avant)');
const offC = { contrats_signer: T };
ok(C.estMasquee({ kind: 'contrat_signe', created_at: apres }, offC), 'Contrats à signer désactivé : masqué');
ok(!C.estMasquee({ kind: 'contrat_envoi', created_at: apres }, offC), 'Contrats à envoyer : toujours reçu');
ok(!C.estMasquee({ kind: 'contrat_cosigne', created_at: apres }, offC), 'Co-signé à renvoyer (à envoyer) : toujours reçu');
ok(!C.estMasquee({ kind: 'precontrat', created_at: apres }, offC), 'Contrats à confirmer : toujours reçu');
ok(!C.estMasquee({ kind: 'sauvegarde', created_at: apres }, { alertes: T, sauvegarde: T }), 'alerte de sauvegarde : jamais masquée, même avec une préférence forgée');
ok(!C.estMasquee({ kind: 'date_archivee_facture', created_at: apres }, { alertes: T }), 'facture sur date archivée : jamais masquée');
ok(!C.estMasquee(rep(apres), { reponses_mails: 'pas une date' }), 'instant illisible : ignoré (reçue)');
ok(!C.estMasquee(rep(apres), ['reponses_mails']), 'préférence d’une autre forme : ignorée (reçue)');

// ── 4. récapitulatif quotidien par compte (vrai Code.gs) ──
const A = 'anthony@lartboristerie.com', P = 'production@lartboristerie.com';
const NOTIFS = [
  { id: 'n1', kind: 'suivi', dedupe_key: 'mail-reponse:m1', title: 'Réponse reçue — Salle Fictive', created_at: apres },
  { id: 'n2', kind: 'suivi', dedupe_key: 'mail-reponse:m0', title: 'Réponse reçue — Salle Ancienne', created_at: avant },
  { id: 'n3', kind: 'contrat_signe', title: 'Contrat signé à récupérer — Salle Fictive', created_at: apres },
  { id: 'n4', kind: 'contrat_envoi', title: 'Contrat à envoyer — Salle Fictive', created_at: apres },
  { id: 'n5', kind: 'sauvegarde', title: 'Sauvegarde complète : échec', created_at: apres },
  { id: 'n6', kind: 'boucle_accueil', show_id: 'sh1', title: 'Boucle accueil & technique à envoyer — Salle Fictive', created_at: apres },
];
function recap(prefs){
  const sent = [], drafts = [], patches = [], c = { Logger: { log() {} }, GmailApp: { sendEmail: (to, subj, body, o) => sent.push({ to, subj, html: o.htmlBody }) },
    Utilities: { formatDate: () => '02/12' } };
  vm.createContext(c); vm.runInContext(gs, c);
  Object.assign(c, { rhFileDocs_() {}, artistFileDocs_() {}, setting_: () => '', pickTemplate_: () => ({ subject: 's', html: 'h' }), fill_: t => t,
    createDraft_: () => { drafts.push(1); return { url: 'https://mail.example/brouillon' }; } });
  c.sb_ = (m, path, body) => {
    if (m === 'GET' && path.startsWith('notifications')) return structuredClone(NOTIFS);
    if (m === 'GET' && path.startsWith('user_preferences')) { if (prefs instanceof Error) throw prefs; return structuredClone(prefs); }
    if (m === 'GET' && path.startsWith('shows')) return [{ id: 'sh1', mail_log: null, conf_contact_id: null }];
    if (m === 'POST' && path === 'rpc/mail_vars') return { contact_email: 'orga@example.com' };
    if (m === 'PATCH') { patches.push([path, body]); return null; }
    return null; };
  c.dailyJob();
  const de = to => { const s = sent.find(x => x.to === to); return s ? NOTIFS.filter(x => s.html.includes(x.title.replace(/&/g, '&amp;'))).map(x => x.id) : null; };
  return { A: de(A), P: de(P), nb: sent.length, drafts: drafts.length, brouillonA: !!sent.find(x => x.to === A)?.html.includes('brouillon prêt'),
    marque: patches.find(p => p[0].startsWith('notifications'))?.[0] };
}
const r1 = recap([{ email: A, notif_off: { reponses_mails: T } }]);
eq(r1.A, ['n2', 'n3', 'n4', 'n5', 'n6'], 'Anthony (Réponses aux mails désactivé) : nouvelle réponse retirée, ancienne gardée, contrats et alerte reçus');
eq(r1.P, ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'], 'Production (aucune préférence) : tout reçu, réponse comprise');
eq(r1.drafts, 1, 'brouillon de la boucle préparé une fois (automatisme métier inchangé)');
eq(r1.marque, 'notifications?id=in.(n1,n2,n3,n4,n5,n6)', 'toutes les notifications marquées envoyées (aucune renvoyée demain)');
const r2 = recap([{ email: P, notif_off: { contrats_signer: T, rappels_production: T } }]);
eq(r2.P, ['n1', 'n2', 'n4', 'n5'], 'Production : « à signer » et rappels de production retirés ; « à envoyer » et l’alerte gardés');
ok(r2.brouillonA && r2.drafts === 1, 'brouillon toujours préparé, annoncé au compte qui reçoit les rappels de production');
const r3 = recap([{ email: A, notif_off: { reponses_mails: T, contrats_signer: T, contrats_envoyer: T, rappels_production: T } }]);
eq(r3.A, ['n2', 'n5'], 'Anthony : seule l’alerte indispensable et la réponse déjà reçue restent');
const r4 = recap(new Error('Supabase 404 : {"code":"PGRST205","message":"Could not find the table \'public.user_preferences\'"}'));
eq([r4.A, r4.P, r4.nb], [NOTIFS.map(x => x.id), NOTIFS.map(x => x.id), 2], 'table absente (migration pas appliquée) : tout envoyé aux deux comptes');
const r5 = recap([{ email: A, notif_off: Object.fromEntries(C.DESACTIVABLES.map(k => [k, avant])) }, { email: P, notif_off: Object.fromEntries(C.DESACTIVABLES.map(k => [k, avant])) }]);
eq([r5.A, r5.P], [['n5'], ['n5']], 'tout désactivé : l’alerte indispensable part quand même aux deux comptes');

console.log(`Notifications personnalisables (v1.82) : ${n}/${n} cas vérifiés.`);

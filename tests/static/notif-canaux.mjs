// Chantier v2, §82–§83 : canaux et fréquences par compte. 1. js/notif-canaux.js et apps-script/Code.gs donnent les mêmes résultats ;
// 2. récapitulatif horaire (vrai Code.gs, services simulés) : dû selon la fréquence, chaque compte sa date, rien en double ;
// 3. récapitulatif du matin : canal « MATRICE seulement » retiré du mail ; comptes configurés (app_users), jamais d'inconnu. FICTIF.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const lire = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const J = await import('data:text/javascript;base64,' + Buffer.from(lire('js/notif-canaux.js')).toString('base64'));
const C = await import('data:text/javascript;base64,' + Buffer.from(lire('js/notif-categories.js')).toString('base64'));
const gs = lire('apps-script/Code.gs');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const ctx = { Logger: { log() {} } }; vm.createContext(ctx); vm.runInContext(gs, ctx);
// 1. parité
for (const canaux of [{}, {reponses_mails: 'mail'}, {reponses_mails: 'matrice'}, {reponses_mails: 'bidon'}]) for (const m of [true, false])
  eq(ctx.parMail_('reponses_mails', canaux, m), J.parMail('reponses_mails', canaux, m), `parMail identique (${JSON.stringify(canaux)}, masquée ${m})`);
const instants = [{iso: '2026-12-04T08:00:00.000Z', heure: 9, jour: 5}, {iso: '2026-12-04T06:00:00.000Z', heure: 7, jour: 5}, {iso: '2026-12-07T06:00:00.000Z', heure: 7, jour: 1}];
for (const r of [null, {frequence: 'immediat'}, {frequence: 'quotidien', heure: 9}, {frequence: 'hebdo', heure: 9, jour: 5}, {frequence: 'hebdo', heure: '7', jour: '1'}, {frequence: 'x'}])
  for (const m of instants) for (const d of [null, '2026-12-03T08:00:00.000Z', '2026-12-04T07:30:00.000Z'])
    eq(ctx.recapDu_(r, m, d), J.recapDu(r, m, d), `recapDu identique (${JSON.stringify(r)}, ${m.iso}, ${d})`);
eq(J.recapDu({frequence: 'quotidien', heure: 9}, instants[0], '2026-12-04T07:30:00.000Z'), false, 'quotidien : jamais deux fois dans la journée');
eq(J.recapDu({frequence: 'hebdo', heure: 9, jour: 5}, instants[0], '2026-12-03T08:00:00.000Z'), false, 'hebdomadaire : pas avant 6 jours');
eq(J.recapDu({frequence: 'hebdo', heure: 9, jour: 5}, instants[0], null), true, 'hebdomadaire : premier envoi au jour et à l’heure choisis');
eq(J.dansCloche('reponses_mails', {reponses_mails: 'mail'}, false), false, 'canal mail seulement : hors de la cloche');
eq(J.dansCloche('reponses_mails', {}, true), false, 'catégorie désactivée (v1.82) : jamais affichée');
// 2. récapitulatif horaire
const A = 'anthony@lartboristerie.com', P = 'production@lartboristerie.com';
const NOTIFS = [
  {id: 'a', kind: 'suivi', dedupe_key: 'mail-reponse:x', title: 'Réponse reçue — Salle A', created_at: '2026-12-04T07:00:00.000Z'},
  {id: 'b', kind: 'contrat_envoi', title: 'Contrat à envoyer — Salle B', created_at: '2026-12-04T07:10:00.000Z'},
  {id: 'c', kind: 'sauvegarde', title: 'Sauvegarde complète : échec', created_at: '2026-12-04T07:20:00.000Z'},
  {id: 'v', kind: 'fiche', title: 'Fiche reçue — ancienne', created_at: '2026-12-01T07:20:00.000Z', emailed_at: '2026-12-02T06:00:00.000Z'}];
function passe(prefs, {jobs = ['recapJob'], heure = '9', jour = '5', equipe = [A, P, 'inconnu@example.com']} = {}){
  const sent = [], patches = [], c = { Logger: { log() {} }, GmailApp: { sendEmail: (to, s, b, o) => sent.push({to, html: o.htmlBody}) },
    Utilities: { formatDate: (d, tz, f) => f === 'H' ? heure : f === 'u' ? jour : '04/12' } };
  vm.createContext(c); vm.runInContext(gs, c);
  Object.assign(c, { rhFileDocs_() {}, artistFileDocs_() {}, setting_: () => '' });
  c.sb_ = (m, path, body) => {
    if (m === 'GET' && path.startsWith('notifications')) return structuredClone(NOTIFS.filter(x => path.includes('emailed_at=is.null') ? !x.emailed_at : true));
    if (m === 'GET' && path.startsWith('user_preferences')) return structuredClone(prefs);
    if (m === 'GET' && path.startsWith('app_users')) return equipe.map(email => ({email}));
    if (m === 'PATCH') { patches.push([path, body]); return null; }
    return []; };
  jobs.forEach(j => j === 'recapJob' ? c.recapJob('2026-12-04T08:00:00.000Z') : c[j]());
  const de = to => sent.filter(x => x.to === to).map(s => NOTIFS.filter(x => s.html.includes(x.title)).map(x => x.id));
  return {A: de(A), P: de(P), tous: sent.map(s => s.to), patches};
}
const pA = {email: A, notif_off: {}, notif_canaux: {contrats_envoyer: 'matrice'}, notif_recap: {frequence: 'quotidien', heure: 9}, notif_dernier_recap: '2026-12-03T08:00:00.000Z'};
const r1 = passe([pA]);
eq(r1.A, [['a', 'c']], 'quotidien 9 h : depuis le dernier récapitulatif, sans le canal « MATRICE seulement »');
eq(r1.patches.map(p => p[0]), ['user_preferences?email=eq.' + encodeURIComponent(A)], 'date du dernier récapitulatif de ce compte seulement ; emailed_at non touché');
eq(passe([pA], {heure: '10'}).A, [], 'quotidien : rien à une autre heure');
eq(passe([{...pA, notif_dernier_recap: '2026-12-04T07:15:00.000Z', notif_recap: {frequence: 'immediat'}}]).A, [['c']], 'immédiat : seulement ce qui est arrivé depuis');
eq(passe([{...pA, notif_dernier_recap: null, notif_recap: {frequence: 'immediat'}}]).A, [['a', 'c']], 'premier récapitulatif : pas les notifications déjà envoyées');
eq(passe([pA]).P, [], 'production@ sans fréquence choisie : rien au passage horaire (récapitulatif du matin)');
// 3. récapitulatif du matin
const r3 = passe([pA, {email: P, notif_off: {}, notif_canaux: {reponses_mails: 'matrice'}}], {jobs: ['dailyJob']});
eq(r3.A, [], 'Anthony a choisi sa fréquence : pas de récapitulatif du matin en plus (aucun doublon)');
eq(r3.P, [['b', 'c']], 'Production : récapitulatif du matin sans le canal « MATRICE seulement »');
eq(r3.tous.includes('inconnu@example.com'), false, 'compte de l’équipe sans réglage : jamais ajouté d’office');
eq(passe([{email: 'nouveau@example.com', notif_off: {}, notif_recap: {frequence: 'immediat'}}], {equipe: [A, P, 'nouveau@example.com']}).tous, ['nouveau@example.com'], 'compte configuré qui a choisi un récapitulatif : reçu');
eq(passe([{email: 'intrus@example.com', notif_off: {}, notif_recap: {frequence: 'immediat'}}]).tous, [], 'adresse hors de l’équipe : jamais destinataire');
// catégories : alertes et autres reconnues côté script
eq(ctx.notifCategorieTous_({kind: 'sauvegarde'}), 'alertes', 'alerte indispensable : catégorie « alertes » (canal choisi, jamais aucun)');
eq(C.categorieDe({kind: 'sauvegarde'}), 'alertes', 'même catégorie côté application');
console.log(`notif-canaux : ${n}/${n} essais passés`);

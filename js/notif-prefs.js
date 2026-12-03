/**
 * Préférences personnelles › Notifications (v1.82, Priorité 15, demande d'Anthony du 02/12/2026).
 * Réglage PROPRE au compte connecté (table user_preferences, ligne du compte seulement : RLS), gardé sur le serveur : il suit le compte
 * après déconnexion, rechargement et sur un autre appareil. Par défaut (aucune ligne) : tout est reçu, comme avant la v1.82.
 * Désactiver une catégorie masque, pour ce compte seulement, les notifications créées après la désactivation (cloche et récapitulatif
 * quotidien par mail) ; rappels, tâches, relances, brouillons de boucles, étapes en rouge et messagerie ne changent pas.
 * Règle des catégories : js/notif-categories.js (même liste dans apps-script/Code.gs et dans la migration v1.82).
 */
import { sb } from './data.js';
import { myPrefs } from './selectors.js';
import { S, touch } from './state.js';
import { esc, toast } from './utils.js';
import { NOTIF_CATEGORIES, desactivees } from './notif-categories.js';
import { CANAUX, FREQUENCES, JOURS, canalDe, recapDe } from './notif-canaux.js';   // chantier v2, §83

/** Panneau « Préférences personnelles › Notifications » (Réglages, en tête ; menu du compte › Mes préférences) */
export function notifPrefsPanel(){
  const off = desactivees(myPrefs()?.notif_off), canaux = myPrefs()?.notif_canaux || {}, rc = recapDe(myPrefs()?.notif_recap);
  const canal = c => c.emise && !off[c.id] ? `<select data-notif-canal="${c.id}" aria-label="${esc(c.label)} : canal">${CANAUX.map(([v, l]) => `<option value="${v}" ${canalDe(canaux, c.id) === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>` : '<span class="muted">—</span>';
  const ligne = c => {
    const etat = !c.emise ? '<span class="muted">Pas encore émise</span>'
      : !c.optionnelle ? '<span class="badge">Toujours reçue</span>'
      : `<input type="checkbox" data-notif-cat="${c.id}" ${off[c.id] ? '' : 'checked'} aria-label="${esc(c.label)} : reçue">`;
    return `<tr data-notif-row="${c.id}"><td><b>${esc(c.label)}</b><span class="sub">${esc(c.detail)}</span>${c.pourquoi ? `<span class="sub warn-txt">${esc(c.pourquoi)}</span>` : ''}</td><td>${etat}</td><td>${canal(c)}</td></tr>`;
  };
  return `<div class="panel pad panel-full" id="prefs-perso"><h3 class="panel-title">Mes préférences · Notifications</h3>
    <p class="help mb">Réglage propre à ton compte (${esc(S.user?.email || '')}), gardé sur le serveur : il te suit sur tous tes appareils. Les autres comptes gardent leurs propres choix.
      Une catégorie décochée ne t’affiche plus ses <b>nouvelles</b> notifications, ni dans la cloche ni dans le récapitulatif quotidien par mail.
      Les rappels, tâches, relances, brouillons de boucles, étapes en rouge et mails de la messagerie continuent comme avant.</p>
    <div class="tbl-wrap"><table><thead><tr><th>Catégorie</th><th>Reçue</th><th>Canal</th></tr></thead><tbody>${NOTIF_CATEGORIES.map(ligne).join('')}</tbody></table></div>
    <h4 class="mt">Récapitulatif par mail</h4>
    <div class="steps kv-grid"><label for="np-freq">Fréquence</label><select id="np-freq" data-notif-recap="frequence">${FREQUENCES.map(([v, l]) => `<option value="${v}" ${rc.frequence === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <label for="np-heure">Heure</label><select id="np-heure" data-notif-recap="heure" ${rc.frequence === 'immediat' ? 'disabled' : ''}>${Array.from({length: 24}, (_, h) => `<option value="${h}" ${rc.heure === h ? 'selected' : ''}>${h} h</option>`).join('')}</select>
      <label for="np-jour">Jour (hebdomadaire)</label><select id="np-jour" data-notif-recap="jour" ${rc.frequence !== 'hebdo' ? 'disabled' : ''}>${JOURS.map(([v, l]) => `<option value="${v}" ${String(rc.jour) === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    <p class="help">${rc.explicite ? 'Fréquence choisie : envoyée par le passage horaire du script Google (à installer, voir le compte rendu).' : 'Par défaut : récapitulatif du matin, comme avant.'} Canal « MATRICE seulement » : absent du mail ; « Mail seulement » : absent de la cloche. Une catégorie décochée ne t’envoie plus rien ; tâches, échéances et automatismes ne changent jamais.</p></div>`;
}

/** Case cochée / décochée : enregistrée tout de suite pour le compte connecté ; refus ou erreur : affichage remis à l'état enregistré */
export async function setNotifCategorie(cat, recue){
  const me = String(S.user?.email || '').toLowerCase(); if (!me) return;
  const off = {...desactivees(myPrefs()?.notif_off)};
  if (recue) delete off[cat]; else off[cat] = off[cat] || new Date().toISOString();   // instant posé par le serveur (déclencheur)
  const {data, error} = await sb.from('user_preferences').upsert({email: me, notif_off: off}, {onConflict: 'email'}).select().single();
  if (error){
    toast(/does not exist|schema cache|42P01/.test(error.message || '') ? 'Préférences indisponibles : mise à jour de la base pas encore faite' : `Préférence non enregistrée : ${error.message}`, true);
    const {render} = await import('./app.js'); render(); return;
  }
  const rows = (S.db.user_preferences ||= []), i = rows.findIndex(p => String(p.email || '').toLowerCase() === me), row = data || {email: me, notif_off: off};
  if (i >= 0) rows[i] = row; else rows.push(row);
  touch('user_preferences');
  const nom = NOTIF_CATEGORIES.find(c => c.id === cat)?.label || cat;
  toast(recue ? `« ${nom} » : notifications réactivées pour ton compte` : `« ${nom} » : plus de nouvelles notifications pour ton compte`);
  const {render} = await import('./app.js'); render();
}

/** (chantier v2, §83) Canal d'une catégorie ou réglage du récapitulatif, enregistré tout de suite pour le compte connecté */
export async function setNotifCanal(patch){
  const me = String(S.user?.email || '').toLowerCase(); if (!me) return;
  const cur = myPrefs() || {}, row = {email: me, notif_off: desactivees(cur.notif_off)};
  if (patch.canal) row.notif_canaux = {...(cur.notif_canaux || {}), [patch.canal[0]]: patch.canal[1]};
  if (patch.recap) row.notif_recap = {...recapDe(cur.notif_recap), ...patch.recap}; if (row.notif_recap) delete row.notif_recap.explicite;
  const {data, error} = await sb.from('user_preferences').upsert(row, {onConflict: 'email'}).select().single();
  if (error) toast(/notif_canaux|notif_recap|schema cache|42703/.test(error.message || '') ? 'Canaux et fréquences indisponibles : mise à jour de la base pas encore faite' : `Préférence non enregistrée : ${error.message}`, true);
  else { const rows = (S.db.user_preferences ||= []), i = rows.findIndex(p => String(p.email || '').toLowerCase() === me); if (i >= 0) rows[i] = data; else rows.push(data); touch('user_preferences'); toast('Préférence enregistrée pour ton compte'); }
  const {render} = await import('./app.js'); render();
}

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

/** Panneau « Préférences personnelles › Notifications » (Réglages, en tête ; menu du compte › Mes préférences) */
export function notifPrefsPanel(){
  const off = desactivees(myPrefs()?.notif_off);
  const ligne = c => {
    const etat = !c.emise ? '<span class="muted">Pas encore émise</span>'
      : !c.optionnelle ? '<span class="badge">Toujours reçue</span>'
      : `<input type="checkbox" data-notif-cat="${c.id}" ${off[c.id] ? '' : 'checked'} aria-label="${esc(c.label)} : reçue">`;
    return `<tr data-notif-row="${c.id}"><td><b>${esc(c.label)}</b><span class="sub">${esc(c.detail)}</span>${c.pourquoi ? `<span class="sub warn-txt">${esc(c.pourquoi)}</span>` : ''}</td><td>${etat}</td></tr>`;
  };
  return `<div class="panel pad panel-full" id="prefs-perso"><h3 class="panel-title">Mes préférences · Notifications</h3>
    <p class="help mb">Réglage propre à ton compte (${esc(S.user?.email || '')}), gardé sur le serveur : il te suit sur tous tes appareils. Les autres comptes gardent leurs propres choix.
      Une catégorie décochée ne t’affiche plus ses <b>nouvelles</b> notifications, ni dans la cloche ni dans le récapitulatif quotidien par mail.
      Les rappels, tâches, relances, brouillons de boucles, étapes en rouge et mails de la messagerie continuent comme avant.</p>
    <div class="tbl-wrap"><table><thead><tr><th>Catégorie</th><th>Reçue</th></tr></thead><tbody>${NOTIF_CATEGORIES.map(ligne).join('')}</tbody></table></div>
    <p class="help">Canal (MATRICE ou mail), fréquence et contenu du récapitulatif : réglages communs pour l’instant (cloche + récapitulatif quotidien du matin).</p></div>`;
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

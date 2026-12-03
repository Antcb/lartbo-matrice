/**
 * Écran de connexion.
 */
import { render } from '../app.js';
import { CFG, ENV } from '../config.js';
import { loadAll, sb } from '../data.js';
import { startRealtime } from '../realtime.js';
import { bootTrace } from '../diag.js';
import { S } from '../state.js';
import { $ } from '../utils.js';
import { TEST_APP_NOTICE } from '../ui/testbanner.js';
import { codeNecessaire, verifierCode } from '../securite.js';

export function loginHTML(){
  return `<div class="panel login"><img src="assets/logo.png" alt="L'ArtBoristerie Productions" width="220" height="83"><p>Booking et production</p>${ENV === 'test' ? `<p class="test-note">${TEST_APP_NOTICE} <a href="?prod">Revenir à la vraie Matrice</a></p>` : ''}
    <form id="login-form">
      <input type="email" id="login-email" placeholder="prenom@lartboristerie.com" required autocomplete="email">
      <input type="password" id="login-pw" placeholder="Mot de passe" required autocomplete="current-password">
      <button class="btn primary" style="width:100%">Se connecter</button></form>
    <p id="login-msg" class="muted mt"></p></div>`;
}

document.addEventListener('submit', async e => {
  if (e.target.id!=='login-form') return; e.preventDefault();
  const email = $('#login-email').value.trim().toLowerCase();
  if (CFG.TEAM && !CFG.TEAM.includes(email)){ $('#login-msg').textContent = "Cette adresse n'a pas accès à la matrice."; return; }
  $('#login-msg').textContent = 'Connexion…';
  const {data, error} = await sb.auth.signInWithPassword({email, password: $('#login-pw').value});
  if (error){ $('#login-msg').textContent = 'Connexion impossible : mail ou mot de passe incorrect.'; return; }
  // double authentification (chantier v2, §16) : compte avec code activé → code de l'application d'authentification avant d'entrer
  if (await codeNecessaire()) return afficherCode(data.user);
  entrer(data.user);
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'mfa-form') return; e.preventDefault();
  const pb = await verifierCode($('#mfa-code').value); if (pb){ $('#login-msg').textContent = 'Connexion impossible : ' + pb + '.'; return; }
  entrer(S.mfaUser);
});
/** Formulaire du code (après le mot de passe, ou à l'ouverture d'une session pas encore vérifiée par code) */
export function afficherCode(user){
  S.mfaUser = user; const f = $('#login-form'); if (!f) return;
  f.outerHTML = `<form id="mfa-form"><input id="mfa-code" inputmode="numeric" autocomplete="one-time-code" placeholder="Code à 6 chiffres" required aria-label="Code de connexion"><button class="btn primary">Valider le code</button></form>`;
  $('#login-msg').textContent = 'Code de ton application d’authentification'; $('#mfa-code').focus();
}
async function entrer(user){
  S.user = user; $('#app').innerHTML = '<div class="loading"><img src="assets/picto.png" alt="" width="54" height="64"><span>Chargement…</span></div>'; await loadAll(); render(); startRealtime(render); bootTrace();
}

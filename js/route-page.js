/**
 * 📱 Page de consultation route.html?t=<jeton> (Tour Management, chantier v2 §61 à §63) : la DERNIÈRE version publiée de la feuille
 * de route autorisée pour la personne du lien (fonction serveur route_get), ses annonces avec confirmation de lecture.
 * Hors connexion : la dernière feuille synchronisée est gardée sur l'appareil (stockage séparé par environnement, js/storage.js)
 * et affichée avec sa date ; lien révoqué ou personne retirée : la copie est effacée. Page installable (route.webmanifest) ;
 * le service de mise en cache (route-sw.js) garde la page elle-même pour l'ouvrir sans réseau.
 */
import { CFG } from './config.js';
import { localDel, localGet, localSet } from './storage.js';
import { feuilleHTML } from './feuille-rendu.js';
import { esc, fmtDate } from './utils.js';
import './ui/testbanner.js';

const root = document.getElementById('route');
const token = new URLSearchParams(location.search).get('t') || '';
const CLE = 'route-' + token.slice(0, 16);   // jamais le jeton entier dans le stockage
const heure = iso => new Date(iso).toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris'});

function dessiner(d, {horsLigne = false, synchro = null} = {}){
  const ann = (d.annonces || []).map(a => `<div class="route-annonce${a.importante ? ' importante' : ''}" data-annonce="${esc(a.id)}"><b>${esc(a.titre)}</b>${a.texte ? `<br>${esc(a.texte)}` : ''}
    <br><span class="route-etat">${heure(a.le)}${a.lue ? ' · lue' : ''}</span>${a.lue || horsLigne ? '' : ` <button class="btn sm" data-lu="${esc(a.id)}">J’ai lu</button>`}</div>`).join('');
  root.innerHTML = `<p class="route-etat" data-etat>${horsLigne ? '<b>Hors connexion</b> · ' : ''}Version publiée n° ${esc(d.version)} du ${fmtDate(d.publie_le)} · synchronisée ${synchro ? heure(synchro) : 'à l’instant'}</p>
    ${ann}<div class="tm-feuille">${feuilleHTML(d.feuille || {})}</div>`;
}
function message(txt){ root.innerHTML = `<div class="panel pad fiche-msg">${esc(txt)}</div>`; }

async function charger(){
  if (!token) return message('Ce lien est incomplet.');
  const copie = (() => { try { return JSON.parse(localGet(CLE, {page: true}) || 'null'); } catch { return null; } })();
  let data = null;
  try {
    const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {auth: {persistSession: false}});
    const r = await sb.rpc('route_get', {p_token: token}); if (r.error) throw r.error; data = r.data;
    root.onLu = async id => { await sb.rpc('route_lu', {p_token: token, p_annonce: id}); charger(); };
  } catch {
    if (copie) return dessiner(copie.d, {horsLigne: true, synchro: copie.at});
    return message('Pas de connexion et aucune feuille de route gardée sur cet appareil.');
  }
  if (data?.etat === 'ok'){ localSet(CLE, JSON.stringify({d: data, at: new Date().toISOString()}), {page: true}); return dessiner(data); }
  if (data?.etat === 'revoque' || data?.etat === 'inconnu'){ localDel(CLE, {page: true}); return message('Ce lien n’est plus valide. Demande un nouveau lien à la production.'); }
  if (data?.etat === 'non_publie') return message(`La feuille de route « ${data.tournee || ''} » n’est pas encore publiée.`);
  if (data?.etat === 'non_concerne'){ localDel(CLE, {page: true}); return message('Cette feuille de route ne te concerne plus. Demande des précisions à la production.'); }
  message('La feuille de route ne peut pas être chargée pour le moment.');
}
root.addEventListener('click', e => { const b = e.target.closest('[data-lu]'); if (b && root.onLu){ b.disabled = true; root.onLu(b.dataset.lu); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('route-sw.js', {scope: './route'}).catch(() => {});
charger();

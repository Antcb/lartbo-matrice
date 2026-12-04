/**
 * 🔐 Sécurité — chantier v2, §15 à §18 (règles : js/droits-regles.js ; migration v2_10 ; bilan : chantier-v2/R15_securite.md).
 * Réglages › Sécurité : double authentification de son compte (code à 6 chiffres d'une application d'authentification, Supabase
 * Auth), obligation par entreprise ou par compte, profils et droits (appliqués par la base), attribution aux comptes avec
 * ajustements, historique des modifications et corbeille (restauration, suppression définitive : administrateurs).
 * Connexion : après le mot de passe, le code est demandé quand le compte a une double authentification (js/views/auth.js).
 */
import { S, touch } from './state.js';
import { CFG } from './config.js';
import { TEAM_NAMES } from './constants.js';
import { sb } from './data.js';
import { setting } from './selectors.js';
import { ACTIONS, MODULES, PROFILS_TYPES, changements, droitsEffectifs, peut, vueVisible } from './droits-regles.js';
import { openModal } from './ui/modal.js';
import { askText, confirmAsk } from './ui/dialog.js';
import { esc, fmtDate, toast } from './utils.js';
import { render } from './app.js';

/** Droits du compte connecté (null = tous) : lus au chargement ; servent à l'affichage, la base applique les mêmes */
export async function chargerDroits(){
  try { const {data, error} = await sb.rpc('mes_droits'); S.droits = error ? null : data ? {tout: false, ...data} : null; } catch { S.droits = null; }
}
export const droitsCourants = () => S.droits ? {...S.droits, tout: false} : droitsEffectifs(null);
export const vueAutorisee = vue => vueVisible(droitsCourants(), vue);
export const peutFaire = (module, action) => peut(droitsCourants(), module, action);
export const estAdmin = () => peutFaire('historique', 'suppression');
/** Accès aux informations financières (A31, A33) */
export const accesFinancier = () => { const d = droitsCourants(); return !!(d.tout || d.financier); };

/** Connexion : un code est-il nécessaire (compte avec double authentification) ? */
export async function codeNecessaire(){
  const r = await sb.auth.mfa?.getAuthenticatorAssuranceLevel?.(); const d = r?.data;
  return !!d && d.nextLevel === 'aal2' && d.currentLevel !== 'aal2';
}
export async function verifierCode(code){
  const {data: f} = await sb.auth.mfa.listFactors(); const totp = (f?.totp || []).find(x => x.status === 'verified'); if (!totp) return 'aucune application d’authentification';
  const {error} = await sb.auth.mfa.challengeAndVerify({factorId: totp.id, code: String(code || '').trim()}); return error ? 'code refusé ou expiré' : '';
}

export function securitePanel(){
  const cfg = setting('securite_2fa') || {}, profils = S.db.profils || [], ups = S.db.utilisateur_profils || [], admin = estAdmin();
  const comptes = [...new Set([...(CFG.TEAM || []), ...ups.map(u => u.email)])];
  return `<div class="panel pad" id="securite-panel"><h3 class="panel-title">Sécurité</h3>
    <p class="m0"><b>Double authentification</b> · ${cfg.obligatoire ? 'obligatoire pour tous' : (cfg.comptes || []).length ? 'obligatoire pour ' + cfg.comptes.map(esc).join(', ') : 'au choix de chacun'}
      <button class="btn sm" data-act="secMfa">Mon code de connexion</button>${admin ? '<button class="btn sm ghost" data-act="secMfaRegle">Obligation</button>' : ''}</p>
    <p class="m0 mt-sm"><b>Profils</b> · ${profils.map(p => `<button class="btn sm ghost" data-act="secProfil" data-id="${p.id}">${esc(p.nom)}</button>`).join(' ') || '<span class="muted">aucun profil : un compte sans profil n’a aucun droit</span>'}
      ${admin ? '<button class="btn sm" data-act="secProfil">Nouveau profil</button>' : ''}</p>
    <div class="tbl-wrap mt-sm"><table data-comptes-droits><thead><tr><th>Compte</th><th>Profil</th><th></th></tr></thead><tbody>${comptes.map(e => { const u = ups.find(x => x.email === e);
      return `<tr data-compte-droits="${esc(e)}"><td>${esc(TEAM_NAMES[e] || e)}</td><td>${u?.profil_id ? esc(profils.find(p => p.id === u.profil_id)?.nom || '?') : '<b>aucun droit</b> (sans profil)'}${Object.keys(u?.ajustements || {}).length ? ' <span class="small">+ ajustements</span>' : ''}</td>
        <td>${admin ? `<button class="btn sm ghost" data-act="secAttribuer" data-id="${esc(e)}">Modifier</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
    ${admin ? '<p class="m0 mt-sm"><button class="btn sm" data-act="secJournal">Historique des modifications</button> <button class="btn sm" data-act="secCorbeille">Corbeille</button> <button class="btn sm ghost" data-act="secSauvegarde">Lancer une sauvegarde</button></p>' : ''}
    ${S.secVue === 'journal' ? journalHTML() : S.secVue === 'corbeille' ? corbeilleHTML() : ''}
    <p class="help">Les droits retirés sont refusés par la base elle-même (pas seulement cachés). Un compte de l’équipe sans profil n’a <b>aucun</b> droit : attribue-lui un profil. Les comptes existants ont reçu le profil Administrateur (accès inchangé). « Booking › Valider » = confirmer une date ; « Paramètres opérationnels » = prix du carburant, véhicules et départ des trajets, sans les autres réglages.</p></div>`;
}
function journalHTML(){
  return `<div class="tbl-wrap mt-sm"><table data-journal><thead><tr><th>Quand</th><th>Qui</th><th>Élément</th><th>Nature</th><th>Changements</th></tr></thead><tbody>${(S.secLignes || []).map(j => `<tr>
    <td class="nowrap small">${esc(new Date(j.at).toLocaleString('fr-FR', {timeZone: 'Europe/Paris'}))}</td><td class="small">${esc(j.auteur || '')}</td><td class="small">${esc(j.table_name)} ${esc(String(j.ligne_id || '').slice(0, 8))}</td><td>${esc(j.op)}</td>
    <td class="small">${(j.changements || []).slice(0, 6).map(c => `${esc(c.champ)} : ${esc(JSON.stringify(c.avant))} → ${esc(JSON.stringify(c.apres))}`).join('<br>')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Aucune modification enregistrée.</td></tr>'}</tbody></table></div>`;
}
function corbeilleHTML(){
  return `<div class="tbl-wrap mt-sm"><table data-corbeille><thead><tr><th>Supprimé le</th><th>Par</th><th>Élément</th><th></th></tr></thead><tbody>${(S.secLignes || []).map(c => `<tr data-corbeille-id="${c.id}">
    <td class="small">${fmtDate(c.supprime_le)}</td><td class="small">${esc(c.supprime_par || '')}</td><td>${esc(c.table_name)} · ${esc(c.libelle || c.ligne_id)}</td>
    <td class="nowrap">${c.restaure_le ? `restauré le ${fmtDate(c.restaure_le)}` : `<button class="btn sm" data-act="secRestaurer" data-id="${c.id}">Restaurer</button><button class="btn sm ghost danger" data-act="secPurger" data-id="${c.id}">Supprimer définitivement</button>`}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Corbeille vide.</td></tr>'}</tbody></table></div>`;
}
async function setSetting(key, value){ const {error} = await sb.from('settings').upsert({key, value}, {onConflict: 'key'}); if (error){ toast(error.message, true); return false; }
  const r = S.db.settings.find(x => x.key === key); if (r) r.value = value; else S.db.settings.push({key, value}); touch('settings'); render(); return true; }
async function upsert(t, row, cle = 'id'){ const {data, error} = await sb.from(t).upsert(row, {onConflict: cle}).select().single(); if (error){ toast(error.message, true); return null; }
  const arr = S.db[t] ||= []; const i = arr.findIndex(x => x[cle] === data[cle]); if (i >= 0) arr[i] = data; else arr.push(data); touch(t); render(); return data; }

export const SEC_ACTIONS = {
  secMfa: async () => {
    if (!sb.auth.mfa) return toast('Double authentification indisponible dans cet environnement', true);
    const {data: f} = await sb.auth.mfa.listFactors(); const actif = (f?.totp || []).find(x => x.status === 'verified');
    if (actif){ if (await confirmAsk('Double authentification active', 'Retirer le code de connexion de ton compte ?', 'Retirer', {danger: true})){ const {error} = await sb.auth.mfa.unenroll({factorId: actif.id}); toast(error ? error.message : 'Code de connexion retiré', !!error); } return; }
    const {data, error} = await sb.auth.mfa.enroll({factorType: 'totp', friendlyName: 'MATRICE'}); if (error) return toast(error.message, true);
    await openModal({title: 'Activer la double authentification', saveLabel: 'Activer', fields: [{k: '_q', type: 'html', full: true, html: `<p class="help m0">Scanne ce code avec une application d’authentification (Authentificateur d’Apple, Google Authenticator, 1Password…), puis saisis le code à 6 chiffres affiché.</p>
        <img class="mfa-qr" src="${esc(data.totp.qr_code)}" alt="Code QR de la double authentification"><p class="small">Clé à saisir à la main : <code>${esc(data.totp.secret)}</code></p>`}, {k: 'code', label: 'Code à 6 chiffres'}],
      onSave: async v => { const {error: e} = await sb.auth.mfa.challengeAndVerify({factorId: data.id, code: String(v.code || '').trim()}); if (e) return toast('Code refusé', true), false; toast('Double authentification activée'); return true; }});
  },
  secMfaRegle: async () => { const cfg = setting('securite_2fa') || {};
    await openModal({title: 'Obligation de double authentification', values: {obligatoire: !!cfg.obligatoire, comptes: cfg.comptes || []},
      fields: [{k: 'obligatoire', label: 'Obligatoire pour toute l’équipe', type: 'checkbox'}, {k: 'comptes', label: 'Ou seulement pour', type: 'checks', full: true, options: (CFG.TEAM || []).map(e => [e, TEAM_NAMES[e] || e])},
        {k: '_i', type: 'html', full: true, html: '<p class="help m0">Une personne concernée sans code activé ne pourra plus accéder aux données : qu’elle active d’abord son code (Mon code de connexion).</p>'}],
      onSave: async v => { const moi = String(S.user?.email || '').toLowerCase(), concerne = v.obligatoire || (v.comptes || []).includes(moi);
        if (concerne){ const {data: f} = await sb.auth.mfa?.listFactors?.() || {}; if (!(f?.totp || []).some(x => x.status === 'verified')) return toast('Active d’abord ton propre code de connexion : sinon ton accès serait coupé', true), false; }
        return setSetting('securite_2fa', {obligatoire: !!v.obligatoire, comptes: v.comptes || []}); }});
  },
  secProfil: async b => { const p = b.dataset.id ? (S.db.profils || []).find(x => x.id === b.dataset.id) : null; if (!estAdmin()) return toast('Réservé aux administrateurs', true);
    const d = p?.droits || {};
    await openModal({title: p ? `Profil « ${p.nom} »` : 'Nouveau profil', wide: true,
      values: {modele: '', nom: p?.nom || '', financier: !!d.financier, administratif: !!d.administratif, sans_projet: !!d.sans_projet, projets: d.projets || [], ...Object.fromEntries(MODULES.map(([k]) => [k, d.modules?.[k] || []]))},
      fields: [...(p ? [] : [{k: 'modele', label: 'Partir du profil type', type: 'select', options: PROFILS_TYPES.map(x => [x.cle, x.nom])}]), {k: 'nom', label: 'Nom du profil'},
        {k: 'financier', label: 'Informations financières', type: 'checkbox'}, {k: 'administratif', label: 'Informations administratives (salariés)', type: 'checkbox'},
        {k: 'projets', label: 'Projets autorisés (aucun coché = tous)', type: 'checks', full: true, options: (S.db.projects || []).map(x => [x.id, x.name])},
        {k: 'sans_projet', label: 'Éléments sans projet (tâches générales, suivis sans artiste…) visibles malgré la limite de projets', type: 'checkbox'},
        {k: '_sp', type: 'html', full: true, html: '<p class="help m0">Sans effet si aucun projet n’est coché. Les informations financières et administratives restent soumises à leur propre accès.</p>'},
        ...MODULES.map(([k, l]) => ({k, label: l, type: 'checks', full: true, options: ACTIONS}))],
      onSave: async v => { const t = PROFILS_TYPES.find(x => x.cle === v.modele);
        const droits = t ? {modules: t.modules, financier: t.financier, administratif: t.administratif, projets: null, sans_projet: !!t.sans_projet}
          : {modules: Object.fromEntries(MODULES.map(([k]) => [k, v[k] || []])), financier: !!v.financier, administratif: !!v.administratif, projets: (v.projets || []).length ? v.projets : null, sans_projet: !!v.sans_projet};
        const nom = v.nom || t?.nom; if (!nom) return toast('Nom du profil', true), false;
        return !!(await upsert('profils', {...(p ? {id: p.id} : {}), cle: t?.cle || p?.cle || null, nom, droits})); }});
  },
  secAttribuer: async b => { const e = b.dataset.id, u = (S.db.utilisateur_profils || []).find(x => x.email === e);
    await openModal({title: `Droits de ${TEAM_NAMES[e] || e}`, wide: true, values: {profil_id: u?.profil_id || '', financier: u?.ajustements?.financier == null ? '' : String(u.ajustements.financier),
        ...Object.fromEntries(MODULES.flatMap(([k]) => [['plus_' + k, u?.ajustements?.ajouts?.[k] || []], ['moins_' + k, u?.ajustements?.retraits?.[k] || []]]))},
      fields: [{k: 'profil_id', label: 'Profil', type: 'select', options: (S.db.profils || []).map(p => [p.id, p.nom])}, {k: 'financier', label: 'Informations financières', type: 'select', options: [['', 'selon le profil'], ['true', 'oui'], ['false', 'non']]},
        ...MODULES.flatMap(([k, l]) => [{k: 'plus_' + k, label: `${l} : ajouter`, type: 'checks', full: true, options: ACTIONS}, {k: 'moins_' + k, label: `${l} : retirer`, type: 'checks', full: true, options: ACTIONS}])],
      onSave: async v => { const pick = pre => Object.fromEntries(MODULES.map(([k]) => [k, v[pre + k] || []]).filter(x => x[1].length));
        return !!(await upsert('utilisateur_profils', {email: e, profil_id: v.profil_id || null, ajustements: {ajouts: pick('plus_'), retraits: pick('moins_'), ...(v.financier ? {financier: v.financier === 'true'} : {})}}, 'email')); }});
  },
  secSauvegarde: async () => { if (!(await confirmAsk('Lancer une sauvegarde', 'Copie complète de la base et des pièces jointes dans le dépôt privé de sauvegarde, maintenant (quelques minutes).', 'Lancer'))) return;
    const {data, error} = await sb.functions.invoke('sauvegarde-lancer', {body: {}});
    toast(error || !data?.ok ? 'Sauvegarde non lancée : ' + (data?.error || error?.message || 'fonction sauvegarde-lancer indisponible (non déployée)') : 'Sauvegarde lancée : résultat dans le dépôt de sauvegarde (onglet Actions)', !!(error || !data?.ok)); },
  secJournal: async () => { const {data, error} = await sb.from('journal_modifs').select('*').order('at', {ascending: false}).limit(200); if (error) return toast(error.message, true);
    S.secLignes = data || []; S.secVue = 'journal'; render(); },
  secCorbeille: async () => { const {data, error} = await sb.from('corbeille').select('id, table_name, ligne_id, libelle, supprime_par, supprime_le, restaure_le').order('supprime_le', {ascending: false}).limit(200);
    if (error) return toast(error.message, true); S.secLignes = data || []; S.secVue = 'corbeille'; render(); },
  secRestaurer: async b => { const {data, error} = await sb.rpc('corbeille_restaurer', {p_id: b.dataset.id}); if (error) return toast(error.message, true);
    toast('Restauré'); const {loadAll} = await import('./data.js'); await loadAll(); await SEC_ACTIONS.secCorbeille(); },
  secPurger: async b => { if (!(await confirmAsk('Suppression définitive', 'Cette fiche ne pourra plus être restaurée. Supprimer définitivement ?', 'Supprimer définitivement', {danger: true}))) return;
    const {error} = await sb.rpc('corbeille_purger', {p_id: b.dataset.id}); if (error) return toast(error.message, true); await SEC_ACTIONS.secCorbeille(); },
};
export { changements, askText };

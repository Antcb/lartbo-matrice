/**
 * 🙋 Page personnelle espace.html (chantier v2, §64 à §68) : connexion par lien ou code reçu par mail (invitation nominative, aucun mot de
 * passe), puis l'espace de la personne : ses dates, ses feuilles de route, ses annonces, ses disponibilités et réponses, ses demandes
 * d'invitation, son dossier administratif (questionnaire RH existant, modifications sensibles validées par l'administration), ses notes
 * de frais et, pour un prestataire, ses factures. Tout vient des fonctions serveur espace_* : chacune vérifie le compte et ses droits
 * (réglés par Anthony par type de poste) ; la page ne lit aucune table directement.
 */
import { CFG } from './config.js';
import { feuilleHTML } from './feuille-rendu.js';
import { CHAMPS_MODIFIABLES, DROITS, REPONSES, STATUTS_FACTURE, sensible } from './espace-regles.js';
import { CATEGORIES, categorieLabel, totauxDepense } from './ndf-regles.js';
import { labelDe } from './tournees-regles.js';
import { RH_FIELDS } from './rh-fields.js';
import { MAIL_RE, esc, eur2, fmtDate, fmtShort, today } from './utils.js';
import './ui/testbanner.js';

const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
const root = document.getElementById('espace');
const champLabel = k => RH_FIELDS.find(f => f.k === k)?.label || k;
let D = null, ONGLET = 'dates', USER = null, MSG = '';

const msg = (t, err) => { MSG = `<p class="${err ? 'warn-txt' : 'route-etat'}" data-msg>${esc(t)}</p>`; };
async function appel(nom, args, ok){ const {error} = await sb.rpc(nom, args); if (error){ msg(error.message, true); dessiner(); return false; } if (ok) msg(ok); await charger(); return true; }
async function depot(f, dossier){ const path = `${USER?.id}/${dossier}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, '_')}`;
  const {error} = await sb.storage.from('espace').upload(path, f, {contentType: f.type || 'application/octet-stream'}); return error ? null : 'espace:' + path; }

function connexion(etape = 'mail', email = ''){
  root.innerHTML = `<div class="panel pad fiche-msg"><h2 class="m0">Mon espace</h2>${MSG}
    ${etape === 'mail' ? `<form data-f="mail"><label for="e-mail">Adresse mail de l’invitation</label><input id="e-mail" name="email" type="email" autocomplete="email" required><button class="btn primary mt-sm">Recevoir un code</button></form>`
      : `<form data-f="code"><p class="small">Un code et un lien de connexion ont été envoyés à ${esc(email)}.</p><label for="e-code">Code reçu</label><input id="e-code" name="code" inputmode="numeric" autocomplete="one-time-code" required><input type="hidden" name="email" value="${esc(email)}"><button class="btn primary mt-sm">Se connecter</button></form>`}</div>`;
}
async function charger(){
  const {data: {session}} = await sb.auth.getSession(); USER = session?.user || null;
  if (!USER) return connexion();
  const {data, error} = await sb.rpc('espace_donnees');
  if (error){ root.innerHTML = '<div class="panel pad fiche-msg">L’espace ne peut pas être chargé pour le moment.</div>'; return; }
  if (data?.etat !== 'ok'){ root.innerHTML = `<div class="panel pad fiche-msg">Aucun espace n’est ouvert pour ${esc(USER.email)}. Demande une invitation à la production. <button class="btn sm" data-a="sortir">Se déconnecter</button></div>`; return; }
  D = data; dessiner();
}
const ONGLETS = () => [['dates', 'Mes dates', true], ['feuilles', 'Feuilles de route', D.droits.feuilles], ['annonces', 'Annonces', D.droits.annonces], ['dispos', 'Disponibilités', D.droits.disponibilites],
  ['invitations', 'Invitations', D.droits.invitations], ['dossier', 'Dossier administratif', D.droits.admin], ['ndf', 'Notes de frais', D.droits.ndf], ['factures', 'Factures', D.droits.factures]].filter(o => o[2]);

function dessiner(){
  const proj = id => D.projets.find(p => p.id === id)?.nom || '';
  const corps = {
    dates: () => D.dates.length ? `<ul class="m0">${D.dates.map(s => `<li data-date="${esc(s.id)}"><b>${esc(fmtShort(s.date))}</b> · ${esc(proj(s.projet))} · ${esc(s.lieu || '')}${s.ville ? ' (' + esc(s.ville) + ')' : ''} · <span class="small">${esc(s.statut)}</span></li>`).join('')}</ul>` : '<p class="muted">Aucune date.</p>',
    feuilles: () => D.feuilles.map(f => `<section class="tm-feuille" data-feuille="${esc(f.tournee_id)}"><p class="route-etat">Version publiée n° ${esc(f.version)} du ${fmtDate(f.publie_le)}</p>${feuilleHTML(f.feuille)}</section>`).join('') || '<p class="muted">Aucune feuille de route publiée.</p>',
    annonces: () => D.annonces.map(a => `<div class="route-annonce${a.importante ? ' importante' : ''}" data-annonce="${esc(a.id)}"><b>${esc(a.titre)}</b> <span class="small">${esc(a.tournee || '')}</span>${a.texte ? '<br>' + esc(a.texte) : ''}<br><span class="route-etat">${fmtDate(a.le)}${a.lue ? ' · lue' : ''}</span>${a.lue ? '' : ` <button class="btn sm" data-a="lu" data-id="${esc(a.id)}">J’ai lu</button>`}</div>`).join('') || '<p class="muted">Aucune annonce.</p>',
    dispos: () => `${D.demandes_dispo.map(q => `<div class="panel pad mb-sm" data-demande="${esc(q.id)}"><b>${esc(q.message || 'Demande de disponibilité')}</b> · ${(q.dates || []).map(fmtDate).join(', ')}
        <br>${q.reponse ? `Ta réponse : <b>${esc(labelDe(REPONSES, q.reponse.reponse))}</b>` : '<span class="warn-txt">À répondre</span>'}
        <form data-f="repondre" data-id="${esc(q.id)}" class="mt-sm"><select name="reponse" aria-label="Réponse">${REPONSES.map(([k, l]) => `<option value="${k}"${q.reponse?.reponse === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <input name="note" placeholder="Précision (facultatif)" aria-label="Précision" value="${esc(q.reponse?.note || '')}"> <button class="btn sm primary">Répondre</button></form></div>`).join('')}
      <h3>Mes indisponibilités</h3><ul class="m0">${D.dispos.map(x => `<li>${fmtDate(x.du)}${x.au && x.au !== x.du ? ' → ' + fmtDate(x.au) : ''} · ${x.etat === 'indisponible' ? 'indisponible' : 'disponible'}${x.note ? ' (' + esc(x.note) + ')' : ''} <button class="btn sm ghost" data-a="dispoSuppr" data-id="${esc(x.id)}">Retirer</button></li>`).join('') || '<li class="muted">Aucune.</li>'}</ul>
      <form data-f="dispo" class="mt-sm"><label>Du <input type="date" name="du" required></label> <label>au <input type="date" name="au"></label> <input name="note" placeholder="Motif (facultatif)" aria-label="Motif"> <button class="btn sm primary">Ajouter une indisponibilité</button></form>
      <p class="help">Tes indisponibilités sont signalées à la production ; elles ne modifient aucune date déjà décidée.</p>`,
    invitations: () => `${(D.invitations?.demandes || []).map(g => `<p class="m0">${esc(g.invite)} · ${g.nombre} place(s) · <b>${g.statut === 'validee' ? 'validée' : g.statut === 'refusee' ? 'refusée' + (g.motif ? ' (' + esc(g.motif) + ')' : '') : 'en attente'}</b></p>`).join('') || '<p class="muted">Aucune demande.</p>'}
      ${(D.invitations?.representations || []).length ? `<form data-f="invitation" class="mt-sm"><select name="show" aria-label="Représentation">${D.invitations.representations.filter(r => !r.verrouillee).map(r => `<option value="${esc(r.show_id)}">${esc(fmtShort(r.date))} · ${esc(r.lieu || '')}${r.date_limite ? ' (jusqu’au ' + fmtDate(r.date_limite) + ')' : ''}</option>`).join('')}</select>
        <input name="nom" placeholder="Nom de l’invité" aria-label="Nom de l’invité" required> <input name="prenom" placeholder="Prénom" aria-label="Prénom"> <input name="nombre" type="number" min="1" value="1" aria-label="Places"> <button class="btn sm primary">Demander</button></form>` : ''}`,
    dossier: () => !D.dossier ? '<p class="muted">Aucun dossier administratif rattaché à ton espace. La production le fera.</p>' : `<div class="tbl-wrap"><table><tbody>${CHAMPS_MODIFIABLES.map(k => { const v = D.dossier.champs[k];
        return `<tr data-champ="${k}"><td>${esc(champLabel(k))}${sensible(k) ? ' <span class="small muted">(validé par la production)</span>' : ''}</td><td>${v === '__rempli__' ? '<span class="muted">déjà renseigné</span>' : esc(v ?? '') || '<span class="warn-txt small">à compléter</span>'}</td>
          <td><button class="btn sm ghost" data-a="modifier" data-k="${k}">Modifier</button></td></tr>`; }).join('')}</tbody></table></div>
      ${D.dossier.modifs.filter(m => m.sens === 'administration' && m.statut === 'a_corriger').map(m => `<p class="warn-txt">Correction demandée : ${esc(champLabel(m.champ))}${m.motif ? ' — ' + esc(m.motif) : ''}</p>`).join('')}
      <h3>Historique</h3>${D.dossier.modifs.filter(m => m.sens === 'personne').map(m => `<p class="small m0">${fmtDate(m.le)} · ${esc(champLabel(m.champ))} · ${m.statut === 'a_valider' ? 'en attente de validation' : m.statut === 'appliquee' ? 'enregistré' : 'refusé' + (m.motif ? ' (' + esc(m.motif) + ')' : '')}</p>`).join('') || '<p class="muted small">Aucune modification.</p>'}
      <h3>Pièces</h3><p class="small">${D.dossier.pieces.map(p => esc(p.label || p.kind)).join(', ') || 'aucune pièce reçue'}</p>
      ${D.dossier.lien_questionnaire ? `<p><a class="btn sm" href="rh.html?t=${encodeURIComponent(D.dossier.lien_questionnaire)}&p=extra" target="_blank" rel="noopener">Déposer des pièces (questionnaire RH)</a></p>` : ''}
      <p class="help">Bulletins de paie et documents sociaux : dans ton espace Movinmotion.</p>`,
    ndf: () => `${(D.ndf || []).map(x => { const t = totauxDepense(x); return `<p class="m0">${fmtDate(x.date)} · ${esc(categorieLabel(x.categorie))}${x.fournisseur ? ' · ' + esc(x.fournisseur) : ''} · <b>${eur2(t.eur ?? t.ttc)}</b> · ${x.statut_ligne === 'refusee' ? 'refusée' + (x.motif_ligne ? ' (' + esc(x.motif_ligne) + ')' : '') : x.note ? 'note ' + esc(x.note) : 'à regrouper'}</p>`; }).join('') || '<p class="muted">Aucune dépense.</p>'}
      <form data-f="depense" class="mt-sm"><label>Date <input type="date" name="date" value="${today()}" required></label> <select name="categorie" aria-label="Nature">${CATEGORIES.filter(c => c[0] !== 'ik').map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>
        <input name="fournisseur" placeholder="Fournisseur" aria-label="Fournisseur"> <input name="ttc" inputmode="decimal" placeholder="Montant TTC" aria-label="Montant TTC" required> <input name="taux" inputmode="decimal" placeholder="Taux de TVA (%)" aria-label="Taux de TVA">
        <label class="btn sm file-btn">Justificatif<input type="file" name="piece" accept="image/*,application/pdf" capture="environment" class="file-input"></label> <button class="btn sm primary">Enregistrer la dépense</button></form>`,
    factures: () => `${(D.factures || []).map(f => `<p class="m0">${esc(f.numero || 'Facture')} · ${eur2(f.montant_ttc)} · <b>${esc(labelDe(STATUTS_FACTURE, f.statut))}</b>${f.reglee_le ? ' le ' + fmtDate(f.reglee_le) : ''}${f.motif ? ' (' + esc(f.motif) + ')' : ''}</p>`).join('') || '<p class="muted">Aucune facture déposée.</p>'}
      <form data-f="facture" class="mt-sm"><input name="numero" placeholder="N° de facture" aria-label="Numéro"> <label>Date <input type="date" name="date_facture"></label> <input name="ttc" inputmode="decimal" placeholder="Montant TTC" aria-label="Montant TTC" required>
        <select name="show" aria-label="Date concernée"><option value="">—</option>${D.dates.map(s => `<option value="${esc(s.id)}">${esc(fmtShort(s.date))} · ${esc(s.lieu || '')}</option>`).join('')}</select>
        <label class="btn sm file-btn">Facture (PDF)<input type="file" name="piece" accept="application/pdf,image/*" class="file-input" required></label> <button class="btn sm primary">Transmettre pour validation</button></form>`,
  };
  const ong = ONGLETS(); if (!ong.some(o => o[0] === ONGLET)) ONGLET = 'dates';
  root.innerHTML = `<div class="espace-tete"><p class="m0"><b>${esc(D.compte.nom)}</b> · ${esc(D.compte.email)} <button class="btn sm ghost" data-a="sortir">Se déconnecter</button></p></div>${MSG}
    <nav class="subtabs" role="tablist">${ong.map(([k, l]) => `<button class="subtab" role="tab" data-a="onglet" data-k="${k}" aria-selected="${k === ONGLET}">${esc(l)}</button>`).join('')}</nav>
    <section class="panel pad" data-onglet="${ONGLET}">${corps[ONGLET]()}</section>`;
  MSG = '';
}
const nombre = v => { const n = Number(String(v || '').replace(',', '.')); return String(v || '').trim() && Number.isFinite(n) ? n : null; };

root.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; e.preventDefault();
  const a = b.dataset.a;
  if (a === 'sortir'){ await sb.auth.signOut(); D = null; return connexion(); }
  if (a === 'onglet'){ ONGLET = b.dataset.k; return dessiner(); }
  if (a === 'lu') return appel('espace_annonce_lue', {p_annonce: b.dataset.id});
  if (a === 'dispoSuppr') return appel('espace_dispo', {p_du: null, p_au: null, p_etat: null, p_note: null, p_supprimer: b.dataset.id});
  if (a === 'modifier'){ const k = b.dataset.k, tr = b.closest('tr'), cell = tr.children[1];
    cell.innerHTML = `<form data-f="champ" data-k="${k}"><input name="v" aria-label="${esc(champLabel(k))}" required> <button class="btn sm primary">Envoyer</button></form>`; cell.querySelector('input').focus(); }
});
root.addEventListener('submit', async e => { e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f));
  switch (f.dataset.f){
    case 'mail': { const email = String(v.email || '').trim().toLowerCase(); if (!MAIL_RE.test(email)) return;
      const {error} = await sb.auth.signInWithOtp({email, options: {shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname}});
      if (error) msg('Connexion impossible : adresse non invitée ou envoi momentanément indisponible.', true); return connexion(error ? 'mail' : 'code', email); }
    case 'code': { const {error} = await sb.auth.verifyOtp({email: v.email, token: String(v.code || '').trim(), type: 'email'}); if (error){ msg('Code refusé ou expiré.', true); return connexion('code', v.email); } return charger(); }
    case 'repondre': return appel('espace_dispo_repondre', {p_demande: f.dataset.id, p_reponse: v.reponse, p_note: v.note || null}, 'Réponse envoyée');
    case 'dispo': return appel('espace_dispo', {p_du: v.du, p_au: v.au || null, p_etat: 'indisponible', p_note: v.note || null, p_supprimer: null}, 'Indisponibilité enregistrée');
    case 'invitation': return appel('espace_invitation', {p_show: v.show, p_nom: v.nom, p_prenom: v.prenom || null, p_nombre: Number(v.nombre) || 1, p_acces: null}, 'Demande envoyée : en attente de validation');
    case 'champ': { const {data, error} = await sb.rpc('espace_modif', {p_champ: f.dataset.k, p_valeur: v.v}); if (error){ msg(error.message, true); return dessiner(); }
      msg(data === 'a_valider' ? 'Modification envoyée : elle sera validée par la production' : 'Modification enregistrée'); return charger(); }
    case 'depense': { const ttc = nombre(v.ttc), taux = nombre(v.taux); if (ttc == null){ msg('Montant TTC à indiquer', true); return dessiner(); }
      const piece = f.elements.piece.files[0], path = piece ? await depot(piece, 'ndf') : null; if (piece && !path){ msg('Justificatif non envoyé', true); return dessiner(); }
      return appel('espace_depense', {p: {date: v.date, categorie: v.categorie, fournisseur: v.fournisseur || null, lignes_tva: [{ttc, taux}], justificatif_path: path, justificatif_nom: piece?.name || null}}, 'Dépense enregistrée'); }
    case 'facture': { const ttc = nombre(v.ttc), piece = f.elements.piece.files[0]; if (ttc == null || !piece){ msg('Montant TTC et facture à joindre', true); return dessiner(); }
      const path = await depot(piece, 'factures'); if (!path){ msg('Facture non envoyée', true); return dessiner(); }
      return appel('espace_facture', {p: {numero: v.numero || null, date_facture: v.date_facture || null, montant_ttc: ttc, show_id: v.show || null, fichier_path: path, fichier_nom: piece.name}}, 'Facture transmise pour validation'); }
  }
});
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' && !D) charger(); });
charger();

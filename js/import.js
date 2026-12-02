/**
 * (v1.81, Partie I priorité 01 — demande d'Anthony du 01/12/2026) Écrans de l'import Excel et de l'export prospection (Structures).
 * Règles : js/import-regles.js et js/export-prospection.js (sans état, testées) ; fichiers Excel : js/import-xlsx.js.
 *
 * Import : réservé aux adresses du réglage import_masse_emails (bouton masqué ailleurs ; la base refuse la création du lot pour
 * toute autre adresse : AUCUNE écriture sans lot). Fichier lu → prévisualisation (créations, compléments, doublons, conflits,
 * mises à jour avec avant / après, lignes à vérifier ou rejetées et leur motif) → confirmation → écritures ligne par ligne, avec les
 * mêmes déclencheurs que la saisie à la main (synchronisation Brevo comprise : désabonnements et protections inchangés) →
 * récapitulatif daté (table import_lots) qui distingue les écritures dans MATRICE et la synchronisation Brevo.
 */
import { insertRow, sb } from './data.js';
import { render } from './app.js';
import { STRUCT_TAGS } from './constants.js';
import { FORMAT_FIELD, exportTable } from './exports.js';
import { COLONNES_PROSPECTION, fonctionsExistantes, lignesProspection } from './export-prospection.js';
import { MODES, STATUTS, etatBrevo, lignesRejetees, planImport, rangeesTransfert, typesNouveaux } from './import-regles.js';
import { lireClasseur, telechargerModele, telechargerRecap, telechargerRejets, telechargerTransfert } from './import-xlsx.js';
import { importAutorise, lienStructure } from './selectors.js';
import { S, touch } from './state.js';
import { fold } from './ui/bits.js';
import { confirmAsk, inform } from './ui/dialog.js';
import { openModal } from './ui/modal.js';
import { esc, fmtDate, fmtTime, mailOk, norm, toast } from './utils.js';
import { structuresFiltrees } from './views/structures.js';

const outils = {mailOk, norm};
const ORDRE_STATUTS = ['creation', 'complement', 'mise_a_jour', 'conflit', 'doublon', 'a_verifier', 'rejet'];
const ONGLETS = ['Structures', 'Contacts', 'Salles / Festivals'];
const typesConnus = () => [...STRUCT_TAGS, ...S.db.structures.flatMap(s => s.tags || [])];
const base = () => ({structures: S.db.structures, contacts: S.db.contacts, contact_structures: S.db.contact_structures, structure_events: S.db.structure_events});
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// ═══════════════ Import ═══════════════
export async function importExcel(){
  if (!importAutorise()) return inform({title: 'Import réservé', text: 'L’import de masse est réservé aux personnes autorisées dans Réglages › Import de masse. Demande à une personne autorisée de t’ajouter.'});
  const st = {nom: '', fichier: null, rangees: [], notes: [], plan: null, mode: 'completer', types: new Set(), etape: 'fichier', lot: null, occupe: false};
  const zone = () => document.querySelector('#modal [data-imp-zone]');
  const bouton = () => document.querySelector('#modal .modal-foot .btn.primary');
  const replan = () => { st.plan = planImport(st.fichier, base(), {mode: st.mode, typesConnus: typesConnus(), typesAcceptes: [...st.types]}, outils); };
  const affiche = () => { const z = zone(); if (!z) return; z.innerHTML = st.etape === 'fichier' ? etapeFichier(st) : st.etape === 'apercu' ? apercu(st) : st.etape === 'ecriture' ? z.innerHTML : recap(st);
    const b = bouton(); if (!b) return;
    b.textContent = st.etape === 'apercu' ? (st.plan.ops.length ? `Importer (${pluriel(st.plan.ops.length, 'écriture')})` : 'Rien à importer') : 'Prévisualiser';
    b.disabled = st.etape === 'apercu' && !st.plan.ops.length;
    b.hidden = st.etape === 'fin';   // fin : le bouton « Fermer » du bas suffit (un seul bouton de fermeture)
  };
  openModal({title: 'Import Excel — structures, contacts, salles / festivals', wide: true, saveLabel: 'Prévisualiser', cancelLabel: 'Fermer',
    fields: [{k: '_imp', type: 'html', full: true, html: `<div data-imp-zone>${etapeFichier(st)}</div>`}],
    onSave: async () => {
      if (st.etape === 'fin') return true;
      if (st.etape === 'fichier'){ toast('Choisis d’abord le fichier Excel (.xlsx)', true); return false; }
      if (st.etape !== 'apercu' || !st.plan.ops.length) return false;
      // la base a pu changer depuis la prévisualisation : plan recalculé, revu si différent
      const avant = JSON.stringify(st.plan.ops); replan();
      if (JSON.stringify(st.plan.ops) !== avant){ affiche(); toast('MATRICE a changé depuis la prévisualisation : vérifie le nouvel aperçu puis importe.', true); return false; }
      const b = st.plan.bilan, compte = s => ONGLETS.reduce((n, o) => n + (b[o]?.[s] || 0), 0);
      const ecartees = compte('a_verifier') + compte('rejet');
      if (!await confirmAsk('Importer ce fichier ?', `${st.plan.ops.length} écriture(s) dans MATRICE : ${compte('creation')} ligne(s) à créer, ${compte('complement')} à compléter${st.mode === 'mettre_a_jour' ? `, ${compte('mise_a_jour')} à mettre à jour` : ''}${compte('conflit') ? `, ${compte('conflit')} avec conflit (valeurs existantes gardées)` : ''}. ${ecartees ? `${ecartees} ligne(s) à vérifier ou rejetée(s) restent hors de l’import. ` : ''}Les contacts créés ou modifiés sont ensuite synchronisés avec Brevo (désabonnements et protections inchangés).`, 'Importer')) return false;
      await executer(st, zone, bouton);
      st.etape = 'fin'; affiche(); return false;
    }});
  const z = zone();
  z.addEventListener('change', async e => {
    const t = e.target;
    if (t.matches('[data-imp-file]')){
      const f = t.files?.[0]; if (!f) return;
      if (!/\.xlsx$/i.test(f.name)){ toast('Choisis un fichier Excel (.xlsx) : pars du modèle à télécharger', true); t.value = ''; return; }
      try { const r = await lireClasseur(f); st.nom = f.name; st.fichier = r.fichier; st.rangees = r.rangees; st.notes = r.notes; st.types = new Set(); st.etape = 'apercu'; replan(); affiche(); }
      catch (err){ toast(err.message || 'Fichier illisible', true); t.value = ''; }
      return;
    }
    if (t.matches('[data-imp-mode]')){ st.mode = t.value; if (st.fichier){ replan(); affiche(); } return; }
    if (t.matches('[data-imp-type]')){ t.checked ? st.types.add(t.value) : st.types.delete(t.value); replan(); affiche(); }
  });
  z.addEventListener('click', async e => {
    const b = e.target.closest('button[data-imp]'); if (!b) return;
    e.preventDefault();
    if (b.dataset.imp === 'modele') return void telechargerModele().catch(err => toast(err.message, true));
    if (b.dataset.imp === 'rejets'){ const ls = st.lot?.lignesRejetees || lignesRejetees(st.plan); if (!await telechargerRejets(ls, st.nom, st.rangees)) toast('Aucune ligne laissée de côté'); return; }
    if (b.dataset.imp === 'recap' && st.lot) return void telechargerRecap(st.lot).catch(err => toast(err.message, true));
    if (b.dataset.imp === 'autre'){ Object.assign(st, {nom: '', fichier: null, rangees: [], notes: [], plan: null, types: new Set(), etape: 'fichier', lot: null}); affiche(); chargerLots(); return; }
    if (b.dataset.imp === 'lot'){ const {data, error} = await sb.from('import_lots').select('*').eq('id', b.dataset.id).single();
      if (error) return toast('Récapitulatif indisponible : ' + error.message, true); return void telechargerRecap(data).catch(err => toast(err.message, true)); }
  });
  chargerLots();
}

function etapeFichier(st){
  return `<div class="panel pad">
    <p class="m0"><b>1. Fichier.</b> Pars du modèle : une ligne par structure, ses contacts (« Contact 1 », « Contact 2 »…) et ses salles ou festivals sur la même ligne ;
      aucun identifiant ni code à saisir (consignes dans les en-têtes). Un fichier exporté « pour transfert » depuis un autre espace MATRICE s’importe tel quel.
      Rien n’est écrit avant la prévisualisation et ta confirmation.</p>
    <div class="vh-actions mt-sm"><button type="button" class="btn" data-imp="modele">Télécharger le modèle (.xlsx)</button>
      <label class="btn primary file-btn">Choisir le fichier à importer…<input type="file" class="file-input" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-imp-file></label></div>
    ${modeChoix(st)}
  </div>
  <div class="mt" data-imp-lots><p class="help m0">Lots précédents : chargement…</p></div>`;
}
const modeChoix = st => `<div class="mt-sm" role="radiogroup" aria-label="Mode d’import"><p class="help m0">Mode d’import</p>
  ${Object.entries(MODES).map(([k, l]) => `<label class="pick-row mt-sm"><input type="radio" name="imp_mode" value="${k}" data-imp-mode ${st.mode === k ? 'checked' : ''}><span><b>${esc(l)}</b>${k === 'completer' ? ' (par défaut) : seules les cases vides sont remplies, les rattachements manquants ajoutés' : ' : la valeur du fichier remplace l’ancienne (avant / après montrés)'}</span></label>`).join('')}
  <p class="help m0">Dans les deux modes, une cellule vide n’efface rien.</p></div>`;

/** Lots précédents (récapitulatifs datés) : les 10 derniers */
async function chargerLots(){
  const el = () => document.querySelector('#modal [data-imp-lots]');
  const {data, error} = await sb.from('import_lots').select('id, created_at, auteur, fichier, mode, statut, bilan').order('created_at', {ascending: false}).limit(10);
  const z = el(); if (!z) return;
  if (error){ z.innerHTML = `<p class="help m0">Lots précédents indisponibles (${esc(error.message)}).</p>`; return; }
  z.innerHTML = data?.length ? fold('imp-lots', 'Lots précédents', `<div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Par</th><th>Fichier</th><th>Mode</th><th>État</th><th>Écritures</th><th></th></tr></thead><tbody>
    ${data.map(l => `<tr><td class="nowrap">${fmtDate(l.created_at)} ${fmtTime(l.created_at)}</td><td>${esc(l.auteur)}</td><td>${esc(l.fichier || '')}</td>
      <td>${esc(MODES[l.mode] || l.mode)}</td><td>${esc(l.statut)}</td><td>${l.bilan?.ecritures ? `${l.bilan.ecritures.ok} réussie(s)${l.bilan.ecritures.echecs ? `, ${l.bilan.ecritures.echecs} échec(s)` : ''}` : ''}</td>
      <td><button type="button" class="btn sm ghost" data-imp="lot" data-id="${l.id}">Récapitulatif (.xlsx)</button></td></tr>`).join('')}</tbody></table></div>`, {count: data.length}) : '<p class="help m0">Aucun lot importé pour l’instant.</p>';
}

/** Tableau d'une catégorie de lignes (au plus 300 affichées ; toutes dans les fichiers téléchargeables) */
function tableLignes(ls, avecMotif){
  const vues = ls.slice(0, 300);
  return `<div class="tbl-wrap"><table><thead><tr><th>Élément</th><th class="num">Ligne</th><th>Nom</th>${avecMotif ? '<th>Motif</th>' : ''}<th>Changements</th></tr></thead><tbody>
    ${vues.map(r => `<tr><td>${esc(r.onglet)}</td><td class="num">${r.ligne}</td><td>${esc(r.nom || '')}</td>${avecMotif ? `<td>${esc(r.motif || '')}</td>` : ''}
      <td>${(r.details || []).map(d => `<div class="small">${esc(d.champ)} : ${d.avant !== '' && d.avant != null ? `<s class="muted">${esc(String(d.avant))}</s> → ` : ''}${esc(String(d.apres))} <span class="muted">(${esc(d.sort)})</span></div>`).join('') || (r.motif && !avecMotif ? `<span class="muted small">${esc(r.motif)}</span>` : '')}${r.ecriture ? `<div class="small ${/^échec/.test(r.ecriture) ? 'warn-txt' : 'muted'}">${esc(r.ecriture)}</div>` : ''}</td></tr>`).join('')}
  </tbody></table>${ls.length > 300 ? `<p class="help m0">300 premières lignes affichées sur ${ls.length}.</p>` : ''}</div>`;
}
function bilanTable(lignes){
  const b = {}; for (const r of lignes){ b[r.onglet] ||= {}; b[r.onglet][r.statut] = (b[r.onglet][r.statut] || 0) + 1; }
  const cols = ORDRE_STATUTS.filter(s => lignes.some(r => r.statut === s));
  return `<div class="tbl-wrap"><table><thead><tr><th>Élément</th>${cols.map(s => `<th class="num">${esc(STATUTS[s])}</th>`).join('')}</tr></thead><tbody>
    ${ONGLETS.filter(o => b[o]).map(o => `<tr><td>${esc(o)}</td>${cols.map(s => `<td class="num">${b[o][s] || ''}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length + 1}" class="empty">Aucune ligne lue.</td></tr>`}
  </tbody></table></div>`;
}
function apercu(st){
  const p = st.plan, nouveaux = typesNouveaux(st.fichier, typesConnus(), norm), rej = lignesRejetees(p);
  const parStatut = s => p.lignes.filter(r => r.statut === s);
  return `<div class="panel pad">
    <p class="m0"><b>2. Prévisualisation</b> de « ${esc(st.nom)} » — rien n’est encore écrit. <button type="button" class="btn sm ghost" data-imp="autre">Choisir un autre fichier</button></p>
    ${st.notes.map(n => `<p class="help m0">${esc(n)}</p>`).join('')}
    ${modeChoix(st)}
    ${nouveaux.length ? `<div class="mt-sm"><p class="m0"><b>Types de structure nouveaux dans MATRICE</b> : coche ceux à accepter (après vérification) ; sinon leurs lignes restent « À vérifier ».</p>
      <div class="checks pills">${nouveaux.map(t => `<label><input type="checkbox" value="${esc(t)}" data-imp-type ${st.types.has(t) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div></div>` : ''}
  </div>
  <h3 class="block-title mt">Bilan</h3>${bilanTable(p.lignes)}
  ${rej.length ? `<div class="vh-actions mt-sm"><span class="warn-txt">${pluriel(rej.length, 'ligne')} hors de l’import (à vérifier ou rejetée${rej.length > 1 ? 's' : ''})</span>
    <button type="button" class="btn sm" data-imp="rejets">Télécharger ces lignes avec leur motif (.xlsx)</button></div>` : ''}
  ${ORDRE_STATUTS.map(s => { const ls = parStatut(s); return ls.length ? fold('imp-' + s, STATUTS[s], tableLignes(ls, ['a_verifier', 'rejet', 'doublon'].includes(s)), {count: ls.length, open: ['conflit', 'mise_a_jour', 'a_verifier', 'rejet'].includes(s)}) : ''; }).join('')}`;
}

/** Écritures du plan, dans l'ordre : structures, contacts, rattachements, salles / festivals ; chaque ligne garde son résultat */
async function executer(st, zone, bouton){
  const plan = st.plan, b = bouton(); if (b) b.disabled = true;
  const z = zone(); st.etape = 'ecriture';
  const progres = (n, total, quoi) => { if (z) z.innerHTML = `<div class="panel pad"><p class="m0"><b>Import en cours…</b> ${quoi} — ${n} / ${total}</p><progress max="${total}" value="${n}"></progress><p class="help m0">Garde cette fenêtre ouverte jusqu’au récapitulatif.</p></div>`; };
  // 1. le lot d'abord : la base refuse sa création à une personne non autorisée — alors RIEN n'est écrit
  const {data: lot, error: eLot} = await sb.from('import_lots').insert({fichier: st.nom, mode: plan.mode, statut: 'en cours', bilan: {onglets: plan.bilan}}).select().single();
  if (eLot){ st.lot = null; st.erreur = `Import refusé par la base, rien n’a été écrit : ${eLot.message}`; toast(st.erreur, true); return; }
  const cles = new Map(), resultat = new Map(), contactsTouches = new Set();
  const marque = (o, ok, msg) => (o.src || []).forEach(([onglet, l]) => { const k = onglet + '|' + l; if (!ok) resultat.set(k, 'échec : ' + msg); else if (!resultat.has(k)) resultat.set(k, 'réussie'); });
  const idDe = c => c?.id || cles.get(c?.cle);
  const local = (table, row) => { if (!row) return; const i = S.db[table].findIndex(x => x.id === row.id); if (i >= 0) Object.assign(S.db[table][i], row); else S.db[table].push(row); touch(table); };
  let n = 0, ok = 0, echecs = 0;
  const total = plan.ops.length;
  const LIB = {structures: 'structures', contacts: 'contacts', contact_structures: 'rattachements', structure_events: 'salles / festivals'};
  for (const table of ['structures', 'contacts', 'contact_structures', 'structure_events']){
    for (const o of plan.ops.filter(x => x.table === table)){
      progres(++n, total, LIB[table]);
      let erreur = null;
      try {
        if (table === 'contact_structures'){
          const cid = idDe(o.contact), sid = idDe(o.structure);
          if (!cid || !sid) erreur = !cid ? 'contact non créé' : 'structure non créée';
          else if (o.op === 'insert'){ const {data, error} = await sb.from('contact_structures').insert({contact_id: cid, structure_id: sid, ...o.valeurs}).select().single();
            if (error) erreur = error.message; else { S.db.contact_structures.push(data); touch('contact_structures'); contactsTouches.add(cid); } }
          else { const {data, error} = await sb.from('contact_structures').update(o.patch).eq('contact_id', cid).eq('structure_id', sid).select();
            if (error) erreur = error.message; else { const l = S.db.contact_structures.find(x => x.contact_id === cid && x.structure_id === sid); if (l && data?.[0]) Object.assign(l, data[0]); touch('contact_structures'); contactsTouches.add(cid); } }
        } else if (o.op === 'insert'){
          const valeurs = table === 'structure_events' ? {...o.valeurs, structure_id: idDe(o.structure)} : o.valeurs;
          if (table === 'structure_events' && !valeurs.structure_id) erreur = 'structure non créée';
          else { const {data, error} = await insertRow(table, valeurs); if (error) erreur = error.message; else { cles.set(o.cle, data.id); if (table === 'contacts') contactsTouches.add(data.id); } }
        } else {
          const {data, error} = await sb.from(table).update(o.patch).eq('id', o.id).select().single();
          if (error) erreur = error.message; else { local(table, data); if (table === 'contacts') contactsTouches.add(o.id); }
        }
      } catch (e){ erreur = String(e?.message || e); }
      if (erreur){ echecs++; marque(o, false, erreur); } else { ok++; marque(o, true); }
    }
  }
  const lignes = plan.lignes.map(r => ({onglet: r.onglet, ligne: r.ligne, nom: r.nom, statut: r.statut, motif: r.motif, details: r.details,
    ecriture: resultat.get(r.onglet + '|' + r.ligne) || (['a_verifier', 'rejet'].includes(r.statut) ? 'non importée' : r.statut === 'doublon' ? 'rien à écrire' : '')}));
  const bilan = {onglets: plan.bilan, ecritures: {ok, echecs}};
  const fin = {statut: echecs ? 'interrompu' : 'terminé', updated_at: new Date().toISOString(), bilan, lignes};
  await sb.from('import_lots').update(fin).eq('id', lot.id);
  st.lot = {...lot, ...fin, brevo: [], lignesRejetees: plan.lignes.filter(r => ['a_verifier', 'rejet'].includes(r.statut))};
  render();
  // 2. synchronisation Brevo : faite par le mécanisme existant (déclencheurs de la base → brevo-sync) ; ici on lit seulement son résultat
  const ids = [...contactsTouches];
  if (z) z.innerHTML = `<div class="panel pad"><p class="m0"><b>Écritures dans MATRICE terminées</b> (${ok} réussie(s)${echecs ? `, ${echecs} échec(s)` : ''}). Synchronisation Brevo de ${pluriel(ids.length, 'contact')} : attente des réponses (une minute au plus)…</p></div>`;
  st.lot.brevo = await suiviBrevo(ids, lot.created_at);
  await sb.from('import_lots').update({brevo: st.lot.brevo, updated_at: new Date().toISOString()}).eq('id', lot.id);
}

/** État de la synchronisation Brevo des contacts écrits (lu sur la fiche : brevo_at, brevo_error, posés par brevo-sync) */
async function suiviBrevo(ids, depuis){
  if (!ids.length) return [];
  const lire = async () => { const out = []; for (let i = 0; i < ids.length; i += 100){ const {data} = await sb.from('contacts').select('id, display_name, email, email_2, brevo_at, brevo_error').in('id', ids.slice(i, i + 100)); out.push(...(data || [])); } return out; };
  const etat = c => etatBrevo(c, depuis);
  let rows = [];
  for (let t = 0; t < 20; t++){
    rows = await lire();
    if (rows.every(c => etat(c) !== 'en attente')) break;
    await new Promise(ok => setTimeout(ok, 3000));
  }
  return rows.map(c => ({id: c.id, nom: c.display_name, email: c.email || c.email_2 || '', etat: etat(c), erreur: etat(c) === 'échec' ? c.brevo_error : ''}));
}

function recap(st){
  if (!st.lot) return `<div class="panel pad"><p class="warn-txt m0">${esc(st.erreur || 'Import non réalisé.')}</p>
    <div class="vh-actions mt-sm"><button type="button" class="btn" data-imp="autre">Recommencer</button></div></div>`;
  const l = st.lot, e = l.bilan.ecritures, br = (l.brevo || []).reduce((m, x) => (m[x.etat] = (m[x.etat] || 0) + 1, m), {});
  return `<div class="panel pad">
    <p class="m0"><b>3. Récapitulatif</b> du lot du ${fmtDate(l.created_at)} à ${fmtTime(l.created_at)} — « ${esc(l.fichier || '')} », ${esc(MODES[l.mode])}.</p>
    <p class="m0 mt-sm"><b>Dans MATRICE :</b> ${e.ok} écriture${e.ok > 1 ? 's' : ''} réussie${e.ok > 1 ? 's' : ''}${e.echecs ? ` · <span class="warn-txt">${pluriel(e.echecs, 'échec')}</span> (lignes signalées ci-dessous)` : ''}.</p>
    <p class="m0"><b>Synchronisation Brevo</b> (distincte de MATRICE) : ${Object.entries(br).map(([k, n]) => `${esc(k)} : ${n}`).join(' · ') || 'aucun contact concerné'}.
      ${br['en attente'] ? '<span class="help">« En attente » : Brevo n’a pas encore répondu dans la minute d’attente ; la synchronisation continue d’elle-même (rien à relancer). Elle reste en attente si Brevo n’est pas branché (clé absente) ou en mode essai pour une adresse hors de la liste d’essai.</span>' : ''}</p>
    <div class="vh-actions mt-sm"><button type="button" class="btn primary" data-imp="recap">Télécharger le récapitulatif (.xlsx)</button>
      ${l.lignesRejetees?.length ? `<button type="button" class="btn" data-imp="rejets">Lignes non importées (${l.lignesRejetees.length})</button>` : ''}
      <button type="button" class="btn ghost" data-imp="autre">Importer un autre fichier</button></div>
  </div>
  <h3 class="block-title mt">Bilan</h3>${bilanTable(l.lignes)}
  ${(l.brevo || []).some(x => x.etat === 'échec') ? fold('imp-brevo', 'Échecs de synchronisation Brevo', `<div class="tbl-wrap"><table><thead><tr><th>Contact</th><th>E-mail</th><th>Détail</th></tr></thead><tbody>
    ${l.brevo.filter(x => x.etat === 'échec').map(x => `<tr><td>${esc(x.nom)}</td><td>${esc(x.email)}</td><td>${esc(x.erreur || '')}</td></tr>`).join('')}</tbody></table></div>`, {open: true, count: br['échec']}) : ''}
  ${l.lignes.some(x => /^échec/.test(x.ecriture)) ? fold('imp-echecs', 'Échecs d’écriture dans MATRICE', tableLignes(l.lignes.filter(x => /^échec/.test(x.ecriture)), true), {open: true}) : ''}`;
}

// ═══════════════ Export prospection ═══════════════
export async function exportProspection(){
  // ordre de la liste ; sélection : dans l'ordre de la liste, puis les structures cochées hors des résultats actuels (par nom)
  const liste = structuresFiltrees().rows, sel = S.selStructs.size, dansListe = new Set(liste.map(s => s.id));
  const structures = !sel ? liste : [...liste.filter(s => S.selStructs.has(s.id)),
    ...S.db.structures.filter(s => S.selStructs.has(s.id) && !dansListe.has(s.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'))];
  if (sel && structures.length < sel) toast(`${sel - structures.length} structure(s) sélectionnée(s) introuvable(s) (supprimée(s)) : ignorée(s)`);
  if (!structures.length) return toast('Aucune structure à exporter : la liste filtrée est vide', true);
  const fonctions = fonctionsExistantes(base(), norm);
  await openModal({title: 'Exporter pour la prospection', saveLabel: 'Exporter', values: {fonctions: [], format: 'xlsx'},
    extraTop: `<p class="help">${sel ? `<b>${structures.length} structure${structures.length > 1 ? 's' : ''} sélectionnée${structures.length > 1 ? 's' : ''}</b>` : `<b>${pluriel(structures.length, 'structure')}</b> : tous les résultats de la liste filtrée, toutes pages confondues`}.
      Une ligne par contact dont la fonction dans la structure est cochée (une seule fois par structure) ; sinon une ligne avec la première adresse des contacts de la fiche, à défaut l’e-mail générique (la structure reste même sans e-mail). Les contacts exclus de la prospection dans MATRICE ne sont jamais exportés (ni leur adresse) ; les adresses désabonnées dans Brevo sont gardées ; Brevo n’est ni lu ni modifié.</p>
      <p class="help"><b>Format recommandé : .xlsx</b> — les codes postaux (01000) et les téléphones (+33…) s’ouvrent dans Excel tels quels. En CSV, Excel peut retirer le zéro initial d’un code postal ou transformer un numéro ; les valeurs qui commencent par =, +, - ou @ y sont précédées d’une apostrophe pour qu’Excel ne les lise jamais comme des formules.</p>`,
    fields: [{k: 'fonctions', label: 'Fonctions à exporter', type: 'checks', full: true, options: fonctions.map(f => [f, f])}, FORMAT_FIELD],
    onSave: async v => {
      const rows = lignesProspection(structures, base(), {fonctions: v.fonctions || [], lien: lienStructure}, outils);
      await exportTable({name: 'Export prospection structures', title: 'Prospection — structures et contacts',
        subtitle: `${pluriel(structures.length, 'structure')} · ${v.fonctions?.length ? `fonctions : ${v.fonctions.join(', ')}` : 'aucune fonction cochée (une ligne par structure)'}`,
        columns: COLONNES_PROSPECTION.map(([key, header, width, type]) => ({key, header, width, type: type || 'text'})), rows, format: v.format || 'xlsx'});
      toast(`Export prêt : ${pluriel(rows.length, 'ligne')} pour ${pluriel(structures.length, 'structure')}`);
    }});
}

// ═══════════════ Export pour transfert (format d'import) ═══════════════
/**
 * (02/12/2026) Transfert vers un autre espace MATRICE : la sélection, sinon toute la liste filtrée, avec TOUS les contacts et TOUTES
 * les salles / festivals de chaque structure (autant de blocs que nécessaire), au format du modèle d'import ; contacts sans
 * structure en option. Réimporté tel quel dans l'autre espace (« Importer (.xlsx) »), sans doublon s'il est rejoué.
 */
export async function exportTransfert(){
  const liste = structuresFiltrees().rows, sel = S.selStructs.size, dansListe = new Set(liste.map(s => s.id));
  const structures = !sel ? liste : [...liste.filter(s => S.selStructs.has(s.id)), ...S.db.structures.filter(s => S.selStructs.has(s.id) && !dansListe.has(s.id))];
  const lies = new Set(S.db.contact_structures.map(l => l.contact_id)), sans = S.db.contacts.filter(c => !lies.has(c.id)).length;
  await openModal({title: 'Exporter pour transfert (format d’import)', saveLabel: 'Exporter (.xlsx)', values: {sans_structure: !sel && structures.length === S.db.structures.length},
    extraTop: `<p class="help"><b>${pluriel(structures.length, 'structure')}</b> ${sel ? 'sélectionnée(s)' : ': tous les résultats de la liste filtrée'}, avec tous leurs contacts et toutes leurs salles / festivals (autant de blocs « Contact N » que nécessaire).
      Le fichier s’importe tel quel dans un autre espace MATRICE (« Importer (.xlsx) ») : rattachements et fonctions conservés, sans doublon s’il est réimporté.
      Ce n’est pas l’export prospection (une ligne par contact, pour un envoi).</p>`,
    fields: [{k: 'sans_structure', label: `Ajouter les contacts sans structure (${sans})`, type: 'checkbox', full: true}],
    onSave: async v => {
      if (!structures.length && !v.sans_structure){ toast('Rien à exporter : la liste filtrée est vide', true); return false; }
      const rangees = rangeesTransfert(structures, base(), {sansStructure: !!v.sans_structure});
      await telechargerTransfert(rangees, 'Transfert MATRICE (structures, contacts, salles et festivals)');
      const nc = new Set(rangees.flatMap(r => r.c.map(c => c.tref))).size, nl = rangees.reduce((n, r) => n + r.l.length, 0);
      toast(`Export prêt : ${pluriel(structures.length, 'structure')}, ${pluriel(nc, 'contact')}, ${nl} salle${nl > 1 ? 's' : ''} / festival${nl > 1 ? 's' : ''}`);
    }});
}

export const IMPORT_ACTIONS = {
  exportTransfert: () => exportTransfert(),
  importExcel: () => importExcel(),
  exportProspection: () => exportProspection(),
  selStruct: t => { t.checked ? S.selStructs.add(t.dataset.id) : S.selStructs.delete(t.dataset.id); render(); },
  selStructAll: t => { const {rows} = structuresFiltrees(); rows.forEach(s => t.checked ? S.selStructs.add(s.id) : S.selStructs.delete(s.id)); render(); },
  selStructNone: () => { S.selStructs.clear(); render(); },
};

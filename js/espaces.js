/**
 * 🙋 Espaces individuels — gestion par l'équipe (chantier v2, §64 à §68 ; règles : js/espace-regles.js ; migration v2_09).
 * Onglet « Espaces » : comptes invités (postes, projets, ajustements), invitation nominative (fonction serveur espace-inviter),
 * droits par type de poste (Réglages, configurés par Anthony), demandes de disponibilité et réponses, indisponibilités,
 * modifications du dossier administratif à valider et demandes de correction, factures des prestataires (validation, règlement).
 * La personne, elle, ne lit rien directement : tout passe par les fonctions espace_* (page espace.html).
 */
import { S, touch } from './state.js';
import { insert, openStored, save, sb } from './data.js';
import { byId, projName, setting, showLabel } from './selectors.js';
import { DROITS, DROITS_ESPACE_DEFAUT, POSTES_ESPACE, REPONSES, STATUTS_FACTURE, conflitsDispo, droitsCompte, reportAjoute, transitionFacture } from './espace-regles.js';
import { CHAMPS_MODIFIABLES } from './espace-regles.js';
import { RH_FIELDS } from './rh-fields.js';
import { labelDe } from './tournees-regles.js';
import { openModal } from './ui/modal.js';
import { askText, confirmAsk } from './ui/dialog.js';
import { viewHead } from './ui/bits.js';
import { MAIL_RE, esc, eur2, fmtDate, toast, today } from './utils.js';
import { render } from './app.js';

const tbl = t => S.db[t] || [];
const cfgDroits = () => { const v = setting('espace_droits'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const champLabel = k => RH_FIELDS.find(f => f.k === k)?.label || k;
const nomCompte = e => tbl('espace_comptes').find(c => c.email === e)?.nom || e;

/** Indisponibilités en conflit avec la présence d'un membre de tournée (adresse = compte de l'espace) — signalées seulement */
export function conflitsMembre(mail, dates){
  const ind = tbl('espace_dispos').filter(d => d.email === String(mail || '').toLowerCase());
  return conflitsDispo(ind, (dates || []).map(d => ({date: d})));
}

export function viewEspaces(){
  const cs = [...tbl('espace_comptes')].sort((a, b) => String(a.nom).localeCompare(String(b.nom))), cfg = cfgDroits();
  const modifs = tbl('espace_modifs').filter(m => m.statut === 'a_valider' || m.statut === 'a_corriger');
  const factures = [...tbl('prestataire_factures')].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const demandes = [...tbl('dispo_demandes')].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return viewHead('Espaces individuels', {sub: 'Artistes, musiciens, techniciens, régisseurs, managers, collaborateurs et prestataires : accès sur invitation, droits réglés par poste',
      actions: `<button class="btn primary" data-act="espCompte">Nouvel espace</button> <button class="btn" data-act="espDispoDemande">Demande de disponibilité</button> <button class="btn ghost" data-act="espDroits">Droits par poste</button>`})
    + `<section class="group"><div class="group-head"><h2>Comptes</h2><span class="count">${cs.length}</span></div>${cs.length ? `<div class="tbl-wrap"><table data-espaces><thead><tr><th>Personne</th><th>Postes</th><th>Projets</th><th>Accès</th><th>Indisponibilités</th><th></th></tr></thead><tbody>${cs.map(c => { const d = droitsCompte(c, cfg);
      const ind = tbl('espace_dispos').filter(x => x.email === c.email && x.etat === 'indisponible');
      return `<tr data-compte="${esc(c.email)}"><td><b>${esc(c.nom)}</b><br><span class="small">${esc(c.email)}</span></td><td class="small">${(c.postes || []).map(p => esc(labelDe(POSTES_ESPACE, p))).join(', ')}</td>
        <td class="small">${(c.projets || []).map(projName).map(esc).join(', ') || '—'}</td>
        <td class="small">${c.actif ? '' : '<span class="warn-badge">désactivé</span> '}${DROITS.filter(([k]) => d[k]).map(([, l]) => esc(l)).join(', ')}<br>${c.invite_le ? 'invité le ' + fmtDate(c.invite_le) : '<span class="warn-txt">pas encore invité</span>'}${c.derniere_connexion ? ' · connecté le ' + fmtDate(c.derniere_connexion) : ''}</td>
        <td class="small">${ind.map(x => `${fmtDate(x.du)}${x.au && x.au !== x.du ? ' → ' + fmtDate(x.au) : ''}${x.note ? ' (' + esc(x.note) + ')' : ''}`).join(', ') || '—'}</td>
        <td class="nowrap"><button class="btn sm" data-act="espCompte" data-id="${esc(c.email)}">Modifier</button>${c.actif ? `<button class="btn sm" data-act="espInviter" data-id="${esc(c.email)}">${c.invite_le ? 'Renvoyer l’invitation' : 'Inviter'}</button>` : ''}
          <button class="btn sm ghost" data-act="espCorrection" data-id="${esc(c.email)}">Demander une correction</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Aucun espace ouvert.</p>'}</section>`
    + `<section class="group"><div class="group-head"><h2>Dossiers administratifs</h2><span class="count">${modifs.length}</span></div>${modifs.map(m => `<p class="m0" data-modif="${m.id}">${esc(nomCompte(m.email))} · <b>${esc(champLabel(m.champ))}</b>
        ${m.sens === 'administration' ? ` · correction demandée${m.motif ? ' : « ' + esc(m.motif) + ' »' : ''} <span class="badge">en attente de la personne</span>` : ` · nouvelle valeur ${m.valeur == null ? '<span class="muted">(masquée)</span>' : '« ' + esc(m.valeur) + ' »'} · ${fmtDate(m.created_at)}
        <button class="btn sm primary" data-act="espModif" data-id="${m.id}" data-ok="1">Valider</button><button class="btn sm ghost" data-act="espModif" data-id="${m.id}">Refuser</button>`}</p>`).join('') || '<p class="muted">Aucune modification en attente.</p>'}
      <p class="help">Modifications sensibles (identité, sécurité sociale, coordonnées bancaires, pièces) appliquées au dossier seulement après validation ; historique gardé. Bulletins de paie et documents sociaux : Movinmotion.</p></section>`
    + `<section class="group"><div class="group-head"><h2>Factures des prestataires</h2><span class="count">${factures.filter(f => f.statut === 'transmise').length}</span></div>${factures.length ? `<div class="tbl-wrap"><table data-factures-presta><thead><tr><th>Prestataire</th><th>Facture</th><th>Date concernée</th><th class="num">TTC</th><th>Statut</th><th></th></tr></thead><tbody>${factures.map(f => `<tr data-facture="${f.id}">
        <td>${esc(nomCompte(f.email))}</td><td>${esc(f.numero || '—')}${f.date_facture ? ' · ' + fmtDate(f.date_facture) : ''} ${f.fichier_path ? `<button class="btn sm ghost" data-act="espFichier" data-id="${f.id}">Voir</button>` : ''}</td>
        <td class="small">${f.show_id ? esc(showLabel(byId('shows', f.show_id))) : esc(projName(f.project_id) || '—')}</td><td class="num">${eur2(f.montant_ttc)}</td>
        <td>${esc(labelDe(STATUTS_FACTURE, f.statut))}${f.reglee_le ? ' le ' + fmtDate(f.reglee_le) : ''}${f.motif ? ` <span class="small">« ${esc(f.motif)} »</span>` : ''}</td>
        <td class="nowrap">${transitionFacture(f.statut, 'validee') ? `<button class="btn sm primary" data-act="espFacture" data-id="${f.id}" data-statut="validee">Valider</button><button class="btn sm ghost" data-act="espFacture" data-id="${f.id}" data-statut="refusee">Refuser</button>` : ''}
          ${transitionFacture(f.statut, 'reglee') ? `<button class="btn sm" data-act="espFacture" data-id="${f.id}" data-statut="reglee">Noter le règlement</button>` : ''}
          <button class="btn sm ghost" data-act="espRattacher" data-id="${f.id}">Rattacher</button>${f.reporte_ligne ? ` <button class="btn sm ghost" data-act="espReportRetirer" data-id="${f.id}">Retirer le report</button><div class="small muted" data-reporte>${eur2(f.reporte_ht)} HT ajoutés au réel</div>` : ''}${f.tournee_id || f.budget_line_id ? `<div class="small muted">${[f.tournee_id ? 'tournée : ' + esc(byId('tournees', f.tournee_id)?.nom || '?') : '', f.budget_line_id ? 'ligne : ' + esc(byId('budget_lines', f.budget_line_id)?.label || '?') : ''].filter(Boolean).join(' · ')}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucune facture déposée.</p>'}
      <p class="help">« Rattacher » : tournée et ligne de budget de la facture (R68). Le montant HT d’une facture validée peut être reporté en réel sur la ligne, à ta demande seulement : il S’AJOUTE au réel déjà saisi (autres pièces gardées), une seule fois ; « Retirer le report » le soustrait.</p></section>`
    + `<section class="group"><div class="group-head"><h2>Demandes de disponibilité</h2><span class="count">${demandes.filter(d => !d.cloturee).length}</span></div>${demandes.map(d => { const rs = tbl('dispo_reponses').filter(r => r.demande_id === d.id);
      return `<section class="panel pad mb-sm" data-dispo-demande="${d.id}"><p class="m0"><b>${esc(d.message || 'Demande')}</b> · ${esc(projName(d.project_id) || '')} · ${[...(d.dates || []), ...(d.show_ids || []).map(id => byId('shows', id)?.date).filter(Boolean)].map(fmtDate).join(', ')}${d.cloturee ? ' · <span class="badge">close</span>' : ''}</p>
        <p class="small m0">${(d.destinataires || []).map(e => { const r = rs.find(x => x.email === e); return `${esc(nomCompte(e))} : <b>${r ? esc(labelDe(REPONSES, r.reponse)) : 'pas de réponse'}</b>${r?.note ? ' (' + esc(r.note) + ')' : ''}`; }).join(' · ')}</p>
        ${d.cloturee ? '' : `<button class="btn sm ghost" data-act="espDispoClore" data-id="${d.id}">Clore</button>`}</section>`; }).join('') || '<p class="muted">Aucune demande.</p>'}
      <p class="help">Réponses et indisponibilités : signalées dans Tournées (équipe) en cas de conflit ; aucune décision de booking n’est modifiée.</p></section>`;
}

export const ESP_ACTIONS = {
  espCompte: async b => { const c = b.dataset.id ? tbl('espace_comptes').find(x => x.email === b.dataset.id) : null;
    await openModal({title: c ? 'Modifier l’espace' : 'Nouvel espace individuel', wide: true,
      values: {nom: c?.nom || '', email: c?.email || '', postes: c?.postes || [], projets: c?.projets || [], employee_id: c?.employee_id || '', ajouts: c?.droits?.ajouts || [], retraits: c?.droits?.retraits || [], actif: c ? !!c.actif : true},
      fields: [{k: 'nom', label: 'Nom et prénom'}, {k: 'email', label: 'Adresse mail (identifiant de connexion)', type: 'email'},
        {k: 'postes', label: 'Types de poste', type: 'checks', full: true, options: POSTES_ESPACE}, {k: 'projets', label: 'Projets accessibles', type: 'checks', full: true, options: (S.db.projects || []).filter(p => p.active !== false).map(p => [p.id, p.name])},
        {k: 'employee_id', label: 'Dossier salarié (questionnaire RH)', type: 'select', options: (S.db.employees || []).map(e => [e.id, `${e.first_name || ''} ${e.last_name || ''}`.trim() || e.email || 'Salarié'])},
        {k: 'ajouts', label: 'Accès ajoutés pour cette personne', type: 'checks', full: true, options: DROITS}, {k: 'retraits', label: 'Accès retirés pour cette personne', type: 'checks', full: true, options: DROITS},
        {k: 'actif', label: 'Accès actif', type: 'checkbox'}],
      onSave: async v => { const email = String(v.email || '').trim().toLowerCase();
        if (!v.nom || !MAIL_RE.test(email)) return toast('Nom et adresse mail valides obligatoires', true), false;
        if (!c && tbl('espace_comptes').some(x => x.email === email)) return toast('Un espace existe déjà pour cette adresse', true), false;
        if (c && email !== c.email) return toast('L’adresse d’un espace ne se modifie pas : désactive-le et ouvre un nouvel espace', true), false;
        const row = {nom: v.nom, postes: v.postes || [], projets: v.projets || [], employee_id: v.employee_id || null, droits: {ajouts: v.ajouts || [], retraits: v.retraits || []}, actif: !!v.actif};
        if (c){ const {error} = await sb.from('espace_comptes').update(row).eq('email', c.email); if (error) return toast(error.message, true), false; Object.assign(c, row); touch('espace_comptes'); render(); return true; }
        return !!(await insert('espace_comptes', {email, ...row, invite_par: S.user?.email || null})); }});
  },
  espInviter: async b => { const c = tbl('espace_comptes').find(x => x.email === b.dataset.id); if (!c) return;
    if (!(await confirmAsk('Inviter', `Envoyer à ${c.email} un lien de connexion à son espace ?`, 'Envoyer'))) return;
    const {data, error} = await sb.functions.invoke('espace-inviter', {body: {email: c.email}});
    if (error || !data?.ok) return toast('Invitation non envoyée : ' + (data?.error || error?.message || 'fonction espace-inviter indisponible (non déployée)'), true);
    c.invite_le = new Date().toISOString(); touch('espace_comptes'); toast('Invitation envoyée'); render();
  },
  espDroits: async () => { const cfg = cfgDroits();
    await openModal({title: 'Droits par type de poste', wide: true, values: Object.fromEntries(POSTES_ESPACE.map(([p]) => [p, DROITS.map(([k]) => k).filter(k => (cfg[p] || DROITS_ESPACE_DEFAUT[p] || {})[k])])),
      fields: [{k: '_i', type: 'html', full: true, html: '<p class="help m0">Ce que chaque type de poste voit dans son espace. Indépendant de la synchronisation des agendas Google (limitée aux statuts Option et Confirmé). Des ajustements par personne restent possibles.</p>'},
        ...POSTES_ESPACE.map(([p, l]) => ({k: p, label: l, type: 'checks', full: true, options: DROITS}))],
      onSave: async v => { const value = Object.fromEntries(POSTES_ESPACE.map(([p]) => [p, Object.fromEntries((v[p] || []).map(k => [k, true]))]));
        const {error} = await sb.from('settings').upsert({key: 'espace_droits', value}, {onConflict: 'key'}); if (error) return toast(error.message, true), false;
        const r = S.db.settings.find(x => x.key === 'espace_droits'); if (r) r.value = value; else S.db.settings.push({key: 'espace_droits', value}); touch('settings'); render(); return true; }});
  },
  espModif: async b => { const ok = !!b.dataset.ok; let motif = null;
    if (!ok){ motif = await askText({title: 'Refuser la modification', label: 'Motif (communiqué à la personne)'}); if (!motif) return; }
    const {error} = await sb.rpc('espace_modif_traiter', {p_id: b.dataset.id, p_valider: ok, p_motif: motif}); if (error) return toast(error.message, true);
    const m = byId('espace_modifs', b.dataset.id); if (m){ m.statut = ok ? 'appliquee' : 'refusee'; m.motif = motif; touch('espace_modifs'); }
    toast(ok ? 'Modification appliquée au dossier' : 'Modification refusée'); render();
  },
  espCorrection: async b => { const c = tbl('espace_comptes').find(x => x.email === b.dataset.id); if (!c) return;
    await openModal({title: `Demander une correction · ${c.nom}`, fields: [{k: 'champ', label: 'Information à corriger', type: 'select', blank: false, options: CHAMPS_MODIFIABLES.map(k => [k, champLabel(k)])},
      {k: 'motif', label: 'Précision pour la personne', type: 'textarea', rows: 2, full: true}],
      onSave: async v => !!(await insert('espace_modifs', {email: c.email, employee_id: c.employee_id || null, champ: v.champ, sens: 'administration', statut: 'a_corriger', motif: v.motif || null, created_by: S.user?.email || null}))});
  },
  espFichier: b => { const f = byId('prestataire_factures', b.dataset.id); if (f?.fichier_path) openStored(f.fichier_path); },
  /** R68 (04/12/2026) : rattacher une facture de prestataire à une tournée et à une ligne de budget ; report du HT en réel sur demande */
  espRattacher: async b => { const f = byId('prestataire_factures', b.dataset.id); if (!f) return;
    const tournees = tbl('tournees').filter(t => !f.project_id || t.project_id === f.project_id);
    const shows = (S.db.shows || []).filter(s => !f.project_id || s.project_id === f.project_id), ids = new Set(shows.map(s => s.id));
    const lignes = (S.db.budget_lines || []).filter(l => !l.auto && (ids.has(l.show_id) || (!l.show_id && f.project_id && l.project_id === f.project_id))).map(l => [l.id, `${l.show_id ? showLabel(byId('shows', l.show_id)) : 'Hors date'} · ${l.label || l.category || 'ligne'}`]);
    await openModal({title: `Rattacher la facture ${f.numero || ''}`.trim(), wide: true, values: {tournee_id: f.tournee_id || '', budget_line_id: f.budget_line_id || '', reporter: false},
      fields: [{k: 'tournee_id', label: 'Tournée', type: 'select', options: tournees.map(t => [t.id, t.nom])}, {k: 'budget_line_id', label: 'Ligne de budget', type: 'select', full: true, options: lignes},
        ...((f.statut === 'validee' || f.statut === 'reglee') && !f.reporte_ligne ? [{k: 'reporter', label: `Ajouter le montant HT (${f.montant_ht == null ? 'non indiqué' : eur2(f.montant_ht)}) au réel de la ligne`, type: 'checkbox'}] : [])],
      onSave: async v => { const l = v.budget_line_id ? byId('budget_lines', v.budget_line_id) : null;
        if (f.reporte_ligne && (v.budget_line_id || null) !== (f.budget_line_id || null)) return toast('Facture reportée au budget : retire d’abord le report (« Retirer le report »)', true), false;
        if (!(await save('prestataire_factures', f.id, {tournee_id: v.tournee_id || null, budget_line_id: v.budget_line_id || null, ...(l?.show_id ? {show_id: l.show_id} : {})}, {rerender: false}))) return false;
        if (v.reporter && l){
          if (f.montant_ht == null) return toast('Montant HT de la facture non indiqué : rien n’est reporté', true), false;
          if (f.reporte_ligne) return toast('Facture déjà reportée sur une ligne : jamais deux fois', true), false;
          // §6 (05/12/2026) : la facture S'AJOUTE au réel de la ligne (autres pièces gardées), jamais en remplacement
          const avant = l.amount == null || l.amount === '' ? null : Number(l.amount), apres = reportAjoute(avant, f.montant_ht);
          if (avant != null && !(await confirmAsk('Ajouter au réel', `Réel de la ligne : ${eur2(avant)} + facture ${eur2(f.montant_ht)} = ${eur2(apres)} HT.`, 'Ajouter'))) return false;
          const {data, error} = await sb.rpc('prestataire_facture_reporter', {p_id: f.id, p_ligne: l.id, p_ajouter: true});
          if (error) return toast(error.message, true), false;
          l.amount = data; Object.assign(f, {reporte_ht: f.montant_ht, reporte_ligne: l.id, reporte_sur_vide: avant == null}); touch('budget_lines'); touch('prestataire_factures');
        }
        render(); return true; }});
  },
  /** Retirer le report d'une facture de prestataire : son HT est soustrait de la même ligne (les autres pièces restent) */
  espReportRetirer: async b => { const f = byId('prestataire_factures', b.dataset.id); if (!f?.reporte_ligne) return;
    const l = byId('budget_lines', f.reporte_ligne);
    if (!(await confirmAsk('Retirer le report', `Retirer ${eur2(f.reporte_ht)} HT du réel de la ligne « ${esc(l?.label || 'ligne')} » ?`, 'Retirer'))) return;
    const {data, error} = await sb.rpc('prestataire_facture_reporter', {p_id: f.id, p_ligne: null, p_ajouter: false}); if (error) return toast(error.message, true);
    if (l){ l.amount = f.reporte_sur_vide && data != null && Math.abs(data) < 0.005 ? null : data; touch('budget_lines'); }
    Object.assign(f, {reporte_ht: null, reporte_ligne: null, reporte_le: null, reporte_par: null, reporte_sur_vide: null}); touch('prestataire_factures'); render();
  },
  espFacture: async b => { const f = byId('prestataire_factures', b.dataset.id); if (!f) return; const st = b.dataset.statut;
    if (st === 'refusee'){ const motif = await askText({title: 'Refuser la facture', label: 'Motif (communiqué au prestataire)'}); if (!motif) return; return save('prestataire_factures', f.id, {statut: st, motif}); }
    if (st === 'reglee') return openModal({title: 'Règlement de la facture', values: {reglee_le: ''}, fields: [{k: 'reglee_le', label: 'Réglée le', type: 'date'}, {k: 'reference_reglement', label: 'Référence du virement'}],
      onSave: async v => v.reglee_le ? save('prestataire_factures', f.id, {statut: 'reglee', reglee_le: v.reglee_le, reference_reglement: v.reference_reglement || null}) : (toast('Indique la date du règlement', true), false)});
    await save('prestataire_factures', f.id, {statut: st});
  },
  espDispoDemande: async () => { const cs = tbl('espace_comptes').filter(c => c.actif);
    const shows = (S.db.shows || []).filter(s => s.date && !s.archived_at && !/Annul|Sans Suite/.test(s.status || '') && s.date >= today().slice(0, 4)).sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 80);
    await openModal({title: 'Demande de disponibilité', wide: true, values: {destinataires: []},
      fields: [{k: 'message', label: 'Objet', placeholder: 'Disponibilités pour la tournée d’automne'}, {k: 'project_id', label: 'Projet', type: 'project'},
        {k: 'show_ids', label: 'Dates (Booking)', type: 'checks', full: true, options: shows.map(s => [s.id, `${projName(s.project_id)} · ${showLabel(s)}`])},
        {k: 'dates', label: 'Autres jours (AAAA-MM-JJ, séparés par des virgules)', full: true}, {k: 'destinataires', label: 'Personnes', type: 'checks', full: true, options: cs.map(c => [c.email, c.nom])}],
      onSave: async v => { const dates = String(v.dates || '').split(/[,\s]+/).filter(Boolean); if (dates.some(d => !/^\d{4}-\d\d-\d\d$/.test(d))) return toast('Jours au format AAAA-MM-JJ', true), false;
        if (!(v.destinataires || []).length || !((v.show_ids || []).length || dates.length)) return toast('Choisis au moins une date et une personne', true), false;
        return !!(await insert('dispo_demandes', {message: v.message || null, project_id: v.project_id || null, show_ids: v.show_ids || [], dates, destinataires: v.destinataires, created_by: S.user?.email || null, cloturee: false})); }});
  },
  espDispoClore: async b => save('dispo_demandes', b.dataset.id, {cloturee: true}),
};

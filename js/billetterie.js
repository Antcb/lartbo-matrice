/**
 * 🎟️ Billetterie d'une date — chantier v2, §23 à §29 (règles : js/ticketing-regles.js ; table ticket_releves, migration v2_05).
 *  - relevés des ventes (cumul à une date, par tarif si connu, invitations), évolution, rythme, courbe, dernière actualisation ;
 *  - correction tracée par le serveur, annulation avec motif (jamais d'effacement) ;
 *  - indicateurs : vendus, invitations, places restantes, remplissage commercial et occupation, recette brute / estimée, frais, net,
 *    encaissé et reste à recevoir, billets restant pour le break ;
 *  - reprise dans le budget : le dernier relevé VENTILÉ d'une date produite (Production / Co-Production) est reporté dans ses billets
 *    vendus par tarif (production.tickets[].real_qty) et ses invitations réelles ; shows.tickets_sold = total du dernier relevé ;
 *  - frais (fixe, %, forfait ; public ou organisateur), remboursements, encaissements réels (un billet vendu n'est pas un encaissement) ;
 *  - import CSV / Excel des relevés avec aperçu et doublons repérés.
 */
import { S } from './state.js';
import { insert, save } from './data.js';
import { byId } from './selectors.js';
import { isProductionShow, prodOf, productionBudget } from './production-budget.js';
import { allocate, breakRetenu } from './break.js';
import { missingCostLines } from './budget.js';
import { evolution, indicateurs, num, planImport, prixMoyenPrevu, recetteReleve } from './ticketing-regles.js';
import { openModal } from './ui/modal.js';
import { askText, confirmAsk } from './ui/dialog.js';
import { daysUntil, esc, eur2, fmtDate, parseCSV, pct, today, toast } from './utils.js';
const virgule = n => String(n).replace('.', ',');
import { render } from './app.js';

export const relevesDe = showId => (S.db.ticket_releves || []).filter(r => r.show_id === showId);
/** Tarifs d'une date : ceux du budget de production (clé = rang), sinon aucun (relevés globaux) */
const cfgDe = s => s?.billetterie && typeof s.billetterie === 'object' ? s.billetterie : {};
/** Tarifs d'une date : budget de production pour une date produite ; sinon (R24, 04/12/2026) catégories saisies dans la billetterie
 *  de la date (information seulement : en cession, aucune recette n'entre dans les comptes de L'ArtBo) */
export const tarifsDe = s => isProductionShow(s) ? prodOf(s).tickets.map((t, i) => ({...t, key: String(i)}))
  : (Array.isArray(cfgDe(s).tarifs) ? cfgDe(s).tarifs : []).map((t, i) => ({...t, key: t.key || 'c' + i}));   // clé stable (relevés ventilés)
/** « libellé ; prix TTC ; quantité ; TVA % ; frais par billet » (une catégorie par ligne) → [{label, price, qty, vat, frais}] ou {erreur} */
export function lireCategories(texte){
  const out = [];
  for (const [i, ligne] of String(texte || '').split('\n').map(x => x.trim()).filter(Boolean).entries()){
    const [label, ...nums] = ligne.split(';').map(x => x.trim()), v = nums.map(x => x === '' ? null : num(x.replace(',', '.').replace(/\s|€|%/g, '')));
    if (!label) return {erreur: `Ligne ${i + 1} : libellé manquant`};
    if (v.some((x, j) => nums[j] !== '' && (x == null || Number.isNaN(x) || x < 0))) return {erreur: `Ligne ${i + 1} : nombres positifs attendus (prix ; quantité ; TVA ; frais)`};
    if (v[1] != null && !Number.isInteger(v[1])) return {erreur: `Ligne ${i + 1} : quantité entière attendue`};
    if (v[2] != null && v[2] > 100) return {erreur: `Ligne ${i + 1} : TVA entre 0 et 100 %`};
    out.push({label, price: v[0] ?? 0, qty: v[1] ?? null, vat: v[2] ?? null, frais: v[3] ?? null});
  }
  return out;
}
export const indicateursDe = s => { const p = isProductionShow(s) ? prodOf(s) : null;
  return indicateurs({capacity: s.capacity, tarifs: tarifsDe(s), invitationsPrevues: p ? num(p.invitations) ?? 0 : 0, releves: relevesDe(s.id), cfg: cfgDe(s), breakBillets: breakRetenu(s)?.n ?? null}); };

/** R26 (04/12/2026) : résultats de la date dans l'écran Ticketing (date produite seulement), SANS nouveau calcul — même budget que
 *  Production › Budget, lecture « résultat partagé » en coproduction (ou part de L'ArtBo < 100 %), « résultat de la date » sinon :
 *   - prévisionnel : budget prévu ;
 *   - actualisé : budget prévu dont les billets prévus sont remplacés par les billets VENDUS (dernier relevé : par tarif s'il est
 *     ventilé, sinon total réparti selon les quotas prévus) — les coûts restent ceux du prévu ;
 *   - réel : budget réel, seulement quand il est complet (billets vendus de chaque tarif et aucun coût seulement prévu).
 *  Budget prévu incomplet (coûts inconnus) : signalé, jamais présenté comme fiable. */
export function resultatsBilletterie(s){
  if (!isProductionShow(s)) return null;
  const p = prodOf(s), coprod = s.contract_type === 'Co-Production' || (num(p.artbo_share) ?? 100) < 100;
  const lire = b => coprod ? b.shared : b.resultDl;
  const prev = lire(productionBudget(s)), incomplet = missingCostLines(s.id).length > 0;
  const k = indicateursDe(s), dernier = k.dernier, ventile = p.tickets.some(t => num(t.real_qty) != null);
  let actualise = null;
  if (ventile || dernier){
    const q = ventile ? p.tickets.map(t => num(t.real_qty) ?? 0)
      : allocate(p.tickets.map(t => ({q: Math.max(0, Math.floor(num(t.qty) || 0)), w: 0, unit: num(t.price) || 0})), Math.floor(num(dernier.total_vendus) || 0), 'mix');
    actualise = lire(productionBudget({...s, production: {...(s.production || {}), artbo_share: p.artbo_share, tickets: p.tickets.map((t, i) => ({...t, qty: q[i]}))}}));
  }
  const reelComplet = p.tickets.length && p.tickets.every(t => num(t.real_qty) != null)
    && !(S.db.budget_lines || []).some(l => l.show_id === s.id && !l.auto && (l.amount == null || l.amount === '') && num(l.forecast) != null);
  return {coprod, incomplet, previsionnel: prev, actualise, actualiseEstime: !ventile && !!dernier, reel: reelComplet ? lire(productionBudget(s, true)) : null};
}

function resultatsHTML(s){
  const r = resultatsBilletterie(s); if (!r) return '';
  const v = x => x == null ? '—' : eur2(x), t = (lab, val, sub) => `<div class="bil-tuile"><span class="small muted">${lab}</span><b>${val}</b><span class="small muted">${sub}</span></div>`;
  return `<div class="bil-tuiles" data-resultats>
      ${t('Résultat prévisionnel', v(r.previsionnel), 'budget prévu')}
      ${t('Résultat actualisé', v(r.actualise), r.actualise == null ? 'aucun relevé' : r.actualiseEstime ? 'billets vendus répartis selon les quotas' : 'billets vendus, coûts prévus')}
      ${t('Résultat réel', v(r.reel), r.reel == null ? 'budget réel incomplet' : 'budget réel')}
    </div>
    <p class="small muted">${r.coprod ? 'Résultat partagé de la coproduction' : 'Résultat de la date'}, calculé comme dans Production › Budget.${r.incomplet ? ' <span class="warn-txt">Budget incomplet : des coûts ne sont pas renseignés (comptés 0 €).</span>' : ''}</p>`;
}

/** Courbe des ventes (SVG, couleurs par classes) */
function courbe(ev){
  if (ev.length < 2) return '';
  const W = 320, H = 70, xs = ev.map(r => new Date(r.releve_le).getTime()), ys = ev.map(r => num(r.total_vendus) ?? 0);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1, y1 = Math.max(...ys, 1);
  const pts = ev.map((r, i) => `${Math.round((xs[i] - x0) / ((x1 - x0) || 1) * (W - 8) + 4)},${Math.round(H - 4 - ys[i] / y1 * (H - 8))}`).join(' ');
  return `<svg class="bil-courbe" viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution des ventes : ${ys[0]} à ${ys[ys.length - 1]} billets"><polyline points="${pts}"/></svg>`;
}

export function billetterieHTML(s){
  const ev = evolution(relevesDe(s.id)), k = indicateursDe(s), tarifs = tarifsDe(s), cfg = cfgDe(s), last = k.dernier;
  const age = last ? -daysUntil(last.releve_le) : null;
  const tuile = (lab, val, sub = '') => `<div class="bil-tuile"><span class="small muted">${lab}</span><b>${val}</b>${sub ? `<span class="small muted">${sub}</span>` : ''}</div>`;
  return `<div class="bil" data-billetterie="${s.id}">
    <p class="small ${age != null && age > 7 ? 'warn-txt' : 'muted'}">${last ? `Dernière actualisation : ${fmtDate(last.releve_le)} (${age === 0 ? 'aujourd’hui' : `il y a ${age} j`})` : 'Aucun relevé'}</p>
    <div class="bil-tuiles">
      ${tuile('Billets vendus', k.vendus, k.rythme != null ? `${virgule(k.rythme)} / jour sur 7 j` : '')}
      ${tuile('Invitations', k.invitations)}
      ${tuile('Places restantes', k.restantes ?? '—', k.jaugeTotale != null ? `jauge ${k.jaugeTotale}${k.jaugeCommerciale !== k.jaugeTotale ? ` · commercialisable ${k.jaugeCommerciale}` : ''}` : 'jauge à renseigner')}
      ${tuile('Remplissage commercial', k.remplissage == null ? '—' : pct(k.remplissage), k.occupation == null ? '' : `occupation avec invitations ${pct(k.occupation)}`)}
      ${tuile(k.estimee ? 'Recette brute estimée' : 'Recette brute', k.brut == null ? '—' : eur2(k.brut), k.estimee ? 'au prix moyen prévisionnel' : 'TTC')}
      ${tuile('Recette nette', k.net == null ? '—' : eur2(k.net), `frais ${eur2(k.frais)}${k.fraisPublic ? ' (payés par le public)' : ''}`)}
      ${tuile('Encaissé', eur2(k.encaisse), k.aRecevoir == null ? '' : `reste à recevoir ${eur2(k.aRecevoir)}`)}
      ${tuile('Reste pour le break', k.resteBreak == null ? '—' : k.resteBreak === 0 ? 'Atteint' : k.resteBreak, k.breakBillets != null ? `break ${k.breakBillets} billets${s.break_even == null ? ' (calculé)' : ''}` : 'break à renseigner')}
    </div>
    ${resultatsHTML(s)}
    ${k.estimee ? '<p class="small warn-txt">Recette ESTIMÉE (relevé global sans détail par tarif) : remplace-la par une ventilation réelle dès qu’elle est connue.</p>' : ''}
    ${k.ecartVentilation ? `<p class="small warn-txt">Le détail par tarif ne correspond pas au total (${k.ecartVentilation > 0 ? '+' : ''}${k.ecartVentilation}).</p>` : ''}
    ${courbe(ev)}
    ${ev.length ? `<div class="tbl-wrap"><table data-releves><thead><tr><th>Relevé du</th><th class="num">Vendus (cumul)</th><th class="num">Évolution</th><th class="num">Par jour</th><th class="num">Invitations</th><th>Détail</th><th></th></tr></thead><tbody>
      ${[...ev].reverse().map(r => { const rec = recetteReleve(r, tarifs, prixMoyenPrevu(tarifs));
        return `<tr data-releve="${r.id}"><td>${fmtDate(r.releve_le)}${r.source !== 'saisie' ? ` <span class="badge">${esc(r.source)}</span>` : ''}${(r.corrections || []).length ? ` <span class="badge" title="${esc((r.corrections || []).map(c => `${fmtDate(String(c.at).slice(0, 10))}${c.par ? ' · ' + c.par : ''} : ${c.avant?.total_vendus} → ${c.apres?.total_vendus}`).join('\n'))}">corrigé</span>` : ''}</td>
        <td class="num">${r.total_vendus}</td><td class="num ${r.baisse ? 'warn-txt' : ''}">${r.delta > 0 ? '+' : ''}${r.delta}</td><td class="num">${r.parJour == null ? '—' : virgule(r.parJour)}</td>
        <td class="num">${r.invitations ?? '—'}</td><td class="small">${rec.estimee ? 'global (recette estimée)' : tarifs.map(t => `${esc(t.label || 'Tarif')} ${r.par_tarif?.[t.key] ?? 0}`).join(' · ')}</td>
        <td class="nowrap"><button class="btn sm" data-act="releveEdit" data-show="${s.id}" data-id="${r.id}">Corriger</button> <button class="btn sm ghost danger" data-act="releveAnnuler" data-id="${r.id}">Annuler</button></td></tr>`; }).join('')}
      </tbody></table></div>` : ''}
    <div class="vh-actions mt-sm"><button class="btn sm primary" data-act="releveEdit" data-show="${s.id}">Nouveau relevé</button>
      <button class="btn sm" data-act="billetterieFrais" data-show="${s.id}">Frais et encaissements</button>${isProductionShow(s) ? '' : `<button class="btn sm" data-act="billetterieCategories" data-show="${s.id}">Catégories tarifaires</button>`}</div>
    ${!isProductionShow(s) && tarifs.length ? `<p class="small" data-categories>Catégories : ${tarifs.map(t => `${esc(t.label)} ${eur2(t.price)} TTC${t.qty != null ? ` × ${t.qty}` : ''}`).join(' · ')} <span class="muted">— information : date non produite, aucune recette dans les comptes de L’ArtBoristerie.</span></p>` : ''}
    ${(cfg.encaissements || []).length ? `<p class="small">Encaissements : ${(cfg.encaissements || []).map(e => `${fmtDate(e.date)} ${eur2(e.montant)}${e.origine ? ' (' + esc(e.origine) + ')' : ''}`).join(' · ')}</p>` : ''}
  </div>`;
}

/** Reprise dans le budget (date produite) : dernier relevé ventilé → billets vendus par tarif et invitations réelles ; total → tickets_sold */
export async function reporter(s){
  const ev = evolution(relevesDe(s.id)), last = ev[ev.length - 1];
  const patch = {tickets_sold: last ? num(last.total_vendus) : null};
  if (isProductionShow(s) && last){
    const tarifs = tarifsDe(s), ventile = !recetteReleve(last, tarifs, null).estimee;
    if (ventile){ const p = {...(s.production || {})}; p.tickets = prodOf(s).tickets.map((t, i) => ({...t, real_qty: num(last.par_tarif?.[String(i)]) ?? 0}));
      if (last.invitations != null) p.real_invitations = num(last.invitations); patch.production = p; }
  }
  return save('shows', s.id, patch, {rerender: false});
}

export const BILLETTERIE_ACTIONS = {
  releveEdit: async t => {
    const s = byId('shows', t.dataset.show); if (!s) return;
    const cur = t.dataset.id ? byId('ticket_releves', t.dataset.id) : null, tarifs = tarifsDe(s);
    const values = {releve_le: cur?.releve_le || today(), total_vendus: cur?.total_vendus ?? '', invitations: cur?.invitations ?? ''};
    tarifs.forEach(x => { values['t_' + x.key] = cur?.par_tarif?.[x.key] ?? ''; });
    await openModal({title: cur ? 'Corriger le relevé' : 'Nouveau relevé des ventes', saveLabel: cur ? 'Enregistrer la correction' : 'Enregistrer le relevé', values,
      fields: [{k: 'releve_le', label: 'Relevé du', type: 'date'}, {k: 'total_vendus', label: 'Billets vendus au total à cette date (cumul)', type: 'number'},
        {k: 'invitations', label: 'Invitations (sans recette)', type: 'number'},
        ...(tarifs.length ? [{k: '_h', type: 'html', full: true, html: '<p class="help m0">Détail par tarif (cumul), facultatif : sans détail, la recette est estimée au prix moyen prévisionnel.</p>'}] : []),
        ...tarifs.map(x => ({k: 't_' + x.key, label: `${x.label || 'Tarif'} (${eur2(x.price)} TTC)`, type: 'number'}))],
      onSave: async v => {
        const total = num(v.total_vendus);
        if (!v.releve_le || total == null || total < 0 || !Number.isInteger(total)){ toast('Indique la date du relevé et le nombre total de billets vendus', true); return false; }
        const par = {}; tarifs.forEach(x => { const q = num(v['t_' + x.key]); if (q != null) par[x.key] = q; });
        if (Object.values(par).some(q => q < 0 || !Number.isInteger(q))){ toast('Quantités par tarif : nombres entiers, 0 ou plus', true); return false; }
        const row = {releve_le: v.releve_le, total_vendus: total, invitations: num(v.invitations), par_tarif: Object.keys(par).length ? par : null};
        const somme = Object.values(par).reduce((a, b) => a + b, 0);
        if (Object.keys(par).length && somme !== total && !(await confirmAsk('Détail différent du total', `Le détail par tarif fait ${somme} billets, le total ${total}. Enregistrer quand même ?`, 'Enregistrer'))) return false;
        if (relevesDe(s.id).some(r => !r.annule_at && r.releve_le === row.releve_le && r.id !== cur?.id)){ toast('Un relevé existe déjà ce jour-là : corrige-le plutôt', true); return false; }
        const ok = cur ? await save('ticket_releves', cur.id, row, {rerender: false}) : await insert('ticket_releves', {...row, show_id: s.id, source: 'saisie'});
        if (!ok) return false;
        await reporter(byId('shows', s.id)); render(); return true;
      }});
  },
  releveAnnuler: async t => {
    const r = byId('ticket_releves', t.dataset.id); if (!r) return;
    const motif = await askText({title: 'Annuler ce relevé ?', text: `Relevé du ${fmtDate(r.releve_le)} (${r.total_vendus} billets). Il reste dans l’historique, marqué annulé.`, label: 'Motif', ok: 'Annuler le relevé'});
    if (!motif) return;
    if (await save('ticket_releves', r.id, {annule_at: new Date().toISOString(), annule_motif: motif}, {rerender: false})){ await reporter(byId('shows', r.show_id)); render(); }
  },
  billetterieFrais: async t => {
    const s = byId('shows', t.dataset.show); if (!s) return; const c = cfgDe(s);
    await openModal({title: 'Frais et encaissements de billetterie', saveLabel: 'Enregistrer', values: {...c, enc_date: today()},
      fields: [{k: 'frais_fixe', label: 'Frais fixes par billet (€)', type: 'number'}, {k: 'frais_pct', label: 'Frais en % des ventes', type: 'number'},
        {k: 'frais_forfait', label: 'Montant forfaitaire (€)', type: 'number'},
        {k: 'frais_a_charge', label: 'Frais supportés par', type: 'select', blank: false, options: [['organisateur', 'L’organisateur / la production (déduits de la recette)'], ['public', 'Le public (ajoutés au prix, hors recette)']]},
        {k: 'remboursements', label: 'Remboursements de billets (€ TTC)', type: 'number'},
        {k: '_h', type: 'html', full: true, html: '<p class="help m0">Encaissement réel (reversement de la plateforme ou de l’organisateur) : un billet vendu n’est pas un encaissement.</p>'},
        {k: 'enc_montant', label: 'Nouvel encaissement (€)', type: 'number'}, {k: 'enc_date', label: 'Reçu le', type: 'date'}, {k: 'enc_origine', label: 'Origine (plateforme, organisateur…)'}],
      onSave: async v => {
        for (const k of ['frais_fixe', 'frais_pct', 'frais_forfait', 'remboursements', 'enc_montant']) if (v[k] != null && !(Number(v[k]) >= 0)){ toast('Montants : 0 ou plus', true); return false; }
        if (v.frais_pct != null && v.frais_pct > 100){ toast('Pourcentage entre 0 et 100', true); return false; }
        const enc = [...(c.encaissements || [])]; if (v.enc_montant) enc.push({date: v.enc_date || today(), montant: v.enc_montant, origine: v.enc_origine || null, par: S.user?.email || null});
        return save('shows', s.id, {billetterie: {...c, frais_fixe: v.frais_fixe, frais_pct: v.frais_pct, frais_forfait: v.frais_forfait, frais_a_charge: v.frais_a_charge, remboursements: v.remboursements, encaissements: enc}});
      }});
  },
  billetterieCategories: async t => {
    const s = byId('shows', t.dataset.show); if (!s || isProductionShow(s)) return; const c = cfgDe(s);
    const texte = (c.tarifs || []).map(x => [x.label, x.price ?? '', x.qty ?? '', x.vat ?? '', x.frais ?? ''].join(' ; ')).join('\n');
    await openModal({title: 'Catégories tarifaires de la date', saveLabel: 'Enregistrer', values: {categories: texte},
      fields: [{k: 'categories', label: 'Une catégorie par ligne : libellé ; prix TTC ; quantité prévue ; TVA % ; frais par billet', type: 'textarea', rows: 6, full: true,
        placeholder: 'Plein tarif ; 25 ; 200 ; 5,5 ; 1\nTarif réduit ; 18 ; 80\nPrévente ; 22\nSur place ; 28\nInvitations ; 0 ; 20'},
        {k: '_h', type: 'html', full: true, html: '<p class="help m0">Date non produite (cession…) : les catégories servent à ventiler les relevés et à estimer la recette de l’organisateur. Rien n’entre dans les comptes de L’ArtBoristerie. Une catégorie garde son identifiant tant que son libellé ne change pas ; renommée ou retirée, le détail des anciens relevés pour elle n’est plus affiché (les relevés eux-mêmes restent).</p>'}],
      onSave: async v => { const r = lireCategories(v.categories); if (!Array.isArray(r)) return toast(r.erreur, true), false;
        const avant = c.tarifs || [], pris = new Set(avant.map(x => x.key).filter(Boolean));
        for (const x of r){ const old = avant.find(y => y.key && y.label === x.label); x.key = old ? old.key : (() => { let k, n = avant.length; do k = 'c' + n++; while (pris.has(k)); pris.add(k); return k; })(); }
        return save('shows', s.id, {billetterie: {...c, tarifs: r}}); }});
  },
  relevesImport: async () => {
    const inp = Object.assign(document.createElement('input'), {type: 'file', accept: '.csv,.txt,.xlsx'});
    inp.addEventListener('change', async () => {
      const f = inp.files?.[0]; if (!f) return;
      let rows;
      try {
        if (/\.xlsx$/i.test(f.name)){ const {loadExcel} = await import('./exports.js'); const ExcelJS = await loadExcel(); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
          rows = []; wb.worksheets[0].eachRow(r => rows.push(r.values.slice(1).map(x => x instanceof Date ? x.toISOString().slice(0, 10) : x?.text ?? x?.result ?? (x == null ? '' : String(x))))); }
        else rows = parseCSV(await f.text());
      } catch { toast('Fichier illisible (CSV ou Excel .xlsx attendu)', true); return; }
      await apercuImport(rows, f.name);
    });
    inp.click();
  },
};

const iso = v => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(v || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(v || '').trim().slice(0, 10); };
const COLS = {date: /^date( du concert| de la repr[ée]sentation)?$/, lieu: /^(lieu|salle|[ée]v[ée]nement)$/, releve_le: /^(relev[ée]( le| du)?|date du relev[ée]|jour)$/, total_vendus: /^(vendus|billets vendus|total( vendu)?s?)$/, invitations: /^invitations?$/};
async function apercuImport(rows, nom){
  if (!rows?.length){ toast('Fichier vide', true); return; }
  const norm = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const head = rows[0].map(norm), idx = Object.fromEntries(Object.entries(COLS).map(([k, re]) => [k, head.findIndex(h => re.test(h))]));
  const manque = ['date', 'releve_le', 'total_vendus'].filter(k => idx[k] < 0);
  if (manque.length){ toast(`Colonnes introuvables : ${manque.map(k => ({date: 'Date', releve_le: 'Relevé le', total_vendus: 'Vendus'})[k]).join(', ')}`, true); return; }
  const lignes = rows.slice(1).map(r => ({date: iso(r[idx.date]), lieu: idx.lieu >= 0 ? r[idx.lieu] : '', releve_le: iso(r[idx.releve_le]), total_vendus: r[idx.total_vendus], invitations: idx.invitations >= 0 ? r[idx.invitations] : null}));
  const suivies = S.db.shows.filter(s => s.ticketing_enabled && !s.archived_at);
  const trouver = l => { const c = suivies.filter(s => s.date === l.date); return c.length === 1 ? c[0] : c.find(s => l.lieu && norm(s.venue).includes(norm(l.lieu))) || null; };
  const plan = planImport(lignes, S.db.ticket_releves || [], trouver);
  const n = a => plan.filter(p => p.action === a).length;
  const lab = {creation: 'Nouveau relevé', mise_a_jour: 'Remplace le relevé du même jour', identique: 'Déjà présent (ignoré)', refus: 'Refusé'};
  await openModal({title: 'Importer des relevés de billetterie', saveLabel: `Importer ${n('creation') + n('mise_a_jour')} relevé(s)`, wide: true, values: {},
    fields: [{k: '_h', type: 'html', full: true, html: `<p class="help">${esc(nom)} : ${n('creation')} nouveau(x), ${n('mise_a_jour')} mise(s) à jour, ${n('identique')} déjà présent(s), ${n('refus')} refusé(s). Colonnes reconnues : Date, Lieu, Relevé le, Vendus, Invitations.</p>
      <div class="tbl-wrap"><table data-import-releves><thead><tr><th>Ligne</th><th>Date</th><th>Relevé du</th><th class="num">Vendus</th><th>Résultat</th></tr></thead><tbody>
      ${plan.map(p => `<tr><td>${p.ligne}</td><td>${p.show ? esc(fmtDate(p.show.date) + ' · ' + p.show.venue) : '—'}</td><td>${esc(p.releve_le)}</td><td class="num">${p.total_vendus ?? '—'}</td><td class="${p.action === 'refus' ? 'warn-txt' : ''}">${esc(lab[p.action])}${p.motif ? ' : ' + esc(p.motif) : ''}${p.action === 'mise_a_jour' ? ` (${p.existant.total_vendus} → ${p.total_vendus})` : ''}</td></tr>`).join('')}
      </tbody></table></div>`}],
    onSave: async () => {
      const faire = plan.filter(p => ['creation', 'mise_a_jour'].includes(p.action)); if (!faire.length){ toast('Rien à importer', true); return false; }
      for (const p of faire){
        if (p.action === 'creation') await insert('ticket_releves', {show_id: p.show.id, releve_le: p.releve_le, total_vendus: p.total_vendus, invitations: p.invitations, source: 'import'});
        else await save('ticket_releves', p.existant.id, {total_vendus: p.total_vendus, invitations: p.invitations}, {rerender: false});
      }
      for (const id of [...new Set(faire.map(p => p.show.id))]) await reporter(byId('shows', id));
      toast(`${faire.length} relevé(s) importé(s)`); render(); return true;
    }});
}

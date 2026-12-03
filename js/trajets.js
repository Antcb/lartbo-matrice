/**
 * 🚐 Véhicules, carburant, trajets et affectation aux budgets — chantier v2, §11 à §14 (règles : js/trajets-regles.js).
 *  - Réglages › Véhicules et carburant : véhicules, prix de référence par carburant (historique gardé), lieu habituel de départ ;
 *  - Production › budget d'une date › Trajets : trajets qui concernent la date, création / modification, autres frais ;
 *  - affectation : une ligne « Trajet : … » (catégorie VHR) par date en production, prévu = part estimée ; le réel se saisit sur la
 *    même ligne (aucune double comptabilisation) ; une ligne qui a un réel n'est jamais supprimée (détachée seulement).
 * Itinéraire : OSRM (gratuit, déjà utilisé par Booking) ; péages : saisis (aucune source gratuite fiable) ; toujours modifiable à la main.
 */
import { S, touch } from './state.js';
import { insert, remove, save, sb } from './data.js';
import { byId, setting, showCoords, showLabel } from './selectors.js';
import { isBookingShow } from './calc.js';
import { geocode, route } from './geo.js';
import { CARBURANTS, CLASSES_PEAGE, DEPARTS, FRAIS_TYPES, VEHICULE_TYPES, carburantLabel, coutVehicule, fraisLigne, kmTrajet, num, pointsTrajet, repartir, totalTrajet, uniteCarburant, vehiculeValide } from './trajets-regles.js';
import { openModal } from './ui/modal.js';
import { confirmAsk } from './ui/dialog.js';
import { esc, eur2, fmtDate, pct, toast } from './utils.js';
import { render } from './app.js';

const MAX_HISTO = 200;
export const vehicules = () => { const v = setting('vehicles'); return Array.isArray(v) ? v : []; };
const prixBrut = () => { const v = setting('fuel_prices'); return v && typeof v === 'object' ? {prix: v.prix || {}, historique: v.historique || []} : {prix: {}, historique: []}; };
export const prixCarburant = c => num(prixBrut().prix[c]?.prix);
export const trajetsDe = showId => (S.db.trajets || []).filter(t => (t.show_ids || []).includes(showId)).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

async function setSetting(key, value){
  const {error} = await sb.from('settings').upsert({key, value}, {onConflict: 'key'});
  if (error){ toast(error.message, true); return false; }
  const r = S.db.settings.find(x => x.key === key); if (r) r.value = value; else S.db.settings.push({key, value}); touch('settings');
  render(); return true;
}
const nouvelId = () => (crypto.randomUUID ? crypto.randomUUID() : 'v' + Date.now() + Math.random().toString(16).slice(2));

// ── Réglages ─────────────────────────────────────────────────────────────────────────────────────
export function vehiculesPanel(){
  const vs = vehicules(), {prix} = prixBrut(), dep = setting('trajet_depart');
  return `<div class="panel pad panel-full" id="vehicules-panel"><h3 class="panel-title">Véhicules et carburant</h3>
    <p class="help mb">Servent au calcul des trajets : carburant = distance × consommation aux 100 km ÷ 100 × prix. Le prix et la consommation sont
      recopiés sur chaque trajet calculé : les changer ici ne modifie pas les trajets déjà calculés.</p>
    ${vs.length ? `<div class="tbl-wrap"><table data-vehicules><thead><tr><th>Véhicule</th><th>Type</th><th>Carburant</th><th class="num">Conso. /100 km</th><th>Péage</th><th class="num">Places</th><th class="num">€ / km en plus</th><th></th></tr></thead><tbody>
      ${vs.map((v, i) => `<tr><td>${esc(v.nom)}</td><td>${esc((VEHICULE_TYPES.find(t => t[0] === v.type) || [0, '—'])[1])}</td><td>${esc(carburantLabel(v.carburant))}</td>
        <td class="num">${esc(String(v.conso).replace('.', ','))} ${uniteCarburant(v.carburant)}</td><td>${v.classe_peage ? 'classe ' + esc(v.classe_peage) : '—'}</td><td class="num">${esc(v.places ?? '—')}</td>
        <td class="num">${v.cout_km ? eur2(v.cout_km) : '—'}</td><td class="nowrap"><button class="btn sm" data-act="vehiculeEdit" data-i="${i}">Modifier</button> <button class="btn sm ghost danger" data-act="vehiculeRemove" data-i="${i}">Retirer</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Aucun véhicule.</p>'}
    <button class="btn sm mt" data-act="vehiculeEdit">Ajouter un véhicule</button>
    <h4 class="mt">Prix de référence du carburant (TTC à la pompe)</h4>
    <div class="steps kv-grid">${CARBURANTS.map(([k, lab, u]) => `<label for="fuel-${k}">${esc(lab)} (€ / ${u})</label>
      <span><input id="fuel-${k}" type="number" step="any" inputmode="decimal" class="narrow" data-fuel="${k}" data-change="fuelPrice" value="${esc(prix[k]?.prix ?? '')}">
      ${prix[k]?.maj_le ? `<span class="small muted">mis à jour le ${fmtDate(String(prix[k].maj_le).slice(0, 10))}${prix[k].par ? ' par ' + esc(prix[k].par) : ''}</span>` : ''}</span>`).join('')}</div>
    <p class="help">Actualisation automatique : non activée (source publique gratuite à valider, voir le compte rendu). Un prix se modifie aussi pour un trajet.</p>
    <h4 class="mt">Lieu habituel de départ</h4>
    <p>${dep?.label ? `<b>${esc(dep.label)}</b>${Number.isFinite(Number(dep.lat)) ? '' : ' <span class="warn-txt small">non localisé</span>'}` : '<span class="muted">Non renseigné</span>'}
      <button class="btn sm" data-act="trajetDepartEdit">${dep?.label ? 'Modifier' : 'Indiquer'}</button></p>
  </div>`;
}

// ── Budget d'une date ────────────────────────────────────────────────────────────────────────────
export function trajetsHTML(s){
  const ts = trajetsDe(s.id);
  return `<div class="trajets-bloc mt" data-trajets="${s.id}"><h4 class="block-title">Trajets</h4>
    ${ts.length ? ts.map(t => carte(t, s)).join('') : '<p class="muted small">Aucun trajet pour cette date.</p>'}
    <button class="btn sm" data-act="trajetEdit" data-show="${s.id}">Nouveau trajet</button></div>`;
}
function carte(t, s){
  const tot = totalTrajet(t), parts = repartir(tot.total, t.show_ids, t.parts), part = Array.isArray(parts) ? parts.find(p => p.show_id === s.id) : null;
  const km = kmTrajet(t);
  return `<div class="panel pad mb-sm trajet" data-trajet="${t.id}"><p class="m0"><b>${esc(t.label)}</b>${t.date ? ' · ' + fmtDate(t.date) : ''} · ${km == null ? '<span class="warn-txt">distance à saisir</span>' : `${km} km${num(t.km_saisi) != null ? ' (saisis)' : ' (calculés)'}`}${t.retour ? ' · aller-retour' : ''}</p>
    <ul class="small m0">${(t.vehicules || []).map(v => { const c = coutVehicule(t, v);
      return `<li>${esc(v.nom)} : ${c.total == null ? `<span class="warn-txt">à compléter (${esc(c.manque.join(', '))})</span>` : `carburant ${eur2(c.carburant)} (${esc(String(v.conso).replace('.', ','))} ${uniteCarburant(v.carburant)}/100 km à ${eur2(v.prix_carburant)})${c.peage ? ` + péage ${eur2(c.peage)}` : ''}${c.km_cout ? ` + ${eur2(c.km_cout)} au km` : ''}`}</li>`; }).join('')}
      ${(t.frais || []).map((f, i) => { const x = fraisLigne(f); return `<li>${esc((FRAIS_TYPES.find(y => y[0] === f.type) || [0, 'Frais'])[1])}${f.label ? ' — ' + esc(f.label) : ''} : ${eur2(x.ht)} HT${x.tva ? ` + TVA ${eur2(x.tva)}` : ''} = ${eur2(x.ttc)} TTC${f.paye_le ? ` · payé le ${fmtDate(f.paye_le)}` : ''}
        <button class="btn sm ghost" data-act="trajetFraisRemove" data-id="${t.id}" data-i="${i}" aria-label="Retirer ce frais">✕</button></li>`; }).join('')}</ul>
    <p class="m0">Total estimé ${eur2(tot.total)}${(t.show_ids || []).length > 1 ? ` · part de cette date ${part ? `<b>${eur2(part.montant)}</b> (${pct(part.part)})` : `<span class="warn-txt">${esc(parts.erreur || '')}</span>`} sur ${(t.show_ids || []).length} dates` : ''}</p>
    ${prevuReel(t)}
    <div class="vh-actions mt-sm"><button class="btn sm" data-act="trajetEdit" data-id="${t.id}" data-show="${s.id}">Modifier</button>
      <button class="btn sm" data-act="trajetFrais" data-id="${t.id}">Ajouter un frais</button>
      <button class="btn sm ghost danger" data-act="trajetRemove" data-id="${t.id}">Supprimer</button></div></div>`;
}

/** Prévu et réel distincts (cahier §14) : par date, la part estimée (prévu de la ligne VHR) et le montant réel saisi sur la même ligne */
function prevuReel(t){
  const ls = (S.db.budget_lines || []).filter(l => l.trajet_id === t.id).sort((a, b) => String(byId('shows', a.show_id)?.date || '').localeCompare(String(byId('shows', b.show_id)?.date || '')));
  if (!ls.length) return '<p class="small muted m0">Hors budget (date en booking ou sans budget).</p>';
  const reel = ls.filter(l => l.amount != null && l.amount !== ''), som = k => ls.reduce((a, l) => a + (Number(l[k]) || 0), 0);
  return `<table class="small mt-sm" data-trajet-budget="${t.id}"><thead><tr><th>Date</th><th class="num">Prévu</th><th class="num">Réel</th><th>Payé</th></tr></thead><tbody>
    ${ls.map(l => `<tr><td>${esc(showLabel(byId('shows', l.show_id)))}</td><td class="num">${eur2(l.forecast)}</td><td class="num">${l.amount != null && l.amount !== '' ? eur2(l.amount) : '<span class="muted">à saisir</span>'}</td><td>${l.paid_at ? fmtDate(l.paid_at) : '—'}</td></tr>`).join('')}
    <tr><td><b>Total</b></td><td class="num"><b>${eur2(som('forecast'))}</b></td><td class="num"><b>${reel.length ? eur2(som('amount')) : '—'}</b></td><td>${reel.length < ls.length ? `<span class="small muted">${ls.length - reel.length} part(s) sans réel</span>` : ''}</td></tr></tbody></table>`;
}

/** Affectation aux budgets : une ligne VHR par date en production ; prévu = part ; réel jamais touché ; ligne avec réel jamais supprimée */
export async function affecter(t){
  const tot = totalTrajet(t), parts = repartir(tot.total, t.show_ids, t.parts);
  if (!Array.isArray(parts)){ toast(parts.erreur, true); return false; }
  const lignes = (S.db.budget_lines || []).filter(l => l.trajet_id === t.id), garde = [];
  for (const p of parts){
    const s = byId('shows', p.show_id); if (!s || isBookingShow(s)) continue;   // budget des dates en production seulement
    const l = lignes.find(x => x.show_id === p.show_id), label = 'Trajet : ' + t.label;
    if (l){ garde.push(l.id); if (Number(l.forecast) !== p.montant || l.label !== label) await save('budget_lines', l.id, {forecast: p.montant, label}, {rerender: false}); }
    else { const row = await insert('budget_lines', {project_id: s.project_id, show_id: s.id, category: 'VHR', label, forecast: p.montant, payer: 'compte', trajet_id: t.id}); if (row) garde.push(row.id); }
  }
  const detachees = [];
  for (const l of lignes.filter(x => !garde.includes(x.id))){
    if (l.amount != null && l.amount !== '') { await save('budget_lines', l.id, {trajet_id: null}, {rerender: false}); detachees.push(l); }
    else await remove('budget_lines', l.id);
  }
  if (detachees.length) toast(`${detachees.length} ligne(s) de budget avec un montant réel gardée(s), détachée(s) du trajet`);
  return true;
}

async function departDe(kind, adresse, showIds){
  if (kind === 'habituel'){ const d = setting('trajet_depart'); return d?.label ? {kind, label: d.label, lat: d.lat, lng: d.lng} : null; }
  if (kind === 'precedent'){
    const first = showIds.map(id => byId('shows', id)).filter(Boolean).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
    const prev = first && S.db.shows.filter(x => x.project_id === first.project_id && x.date && x.date < first.date && !x.archived_at && /^Confirm/.test(x.status || ''))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    if (!prev) return null; const c = showCoords(prev); return {kind, label: showLabel(prev), lat: c?.[0], lng: c?.[1], show_id: prev.id};
  }
  if (!adresse) return null;
  const g = await geocode(adresse); return {kind: 'adresse', label: adresse, lat: g?.lat, lng: g?.lng};
}
async function calculerKm(t){
  const {points, sansCoordonnees} = pointsTrajet(t);
  if (points.length < 2 || sansCoordonnees.length) return null;
  let km = 0;
  for (let i = 1; i < points.length; i++){ const r = await route([Number(points[i - 1].lat), Number(points[i - 1].lng)], [Number(points[i].lat), Number(points[i].lng)]); if (r.km == null) return null; km += r.km; }
  return km;
}

export const TRAJETS_ACTIONS = {
  vehiculeEdit: async t => {
    const all = vehicules(), i = t.dataset.i == null ? null : Number(t.dataset.i), cur = i == null ? {} : all[i];
    await openModal({title: i == null ? 'Nouveau véhicule' : 'Modifier le véhicule', saveLabel: 'Enregistrer le véhicule', values: {...cur},
      fields: [{k: 'nom', label: 'Nom'}, {k: 'type', label: 'Type', type: 'select', options: VEHICULE_TYPES}, {k: 'carburant', label: 'Carburant', type: 'select', options: CARBURANTS.map(c => [c[0], c[1]])},
        {k: 'conso', label: 'Consommation moyenne aux 100 km (L, ou kWh si électrique)', type: 'number'}, {k: 'classe_peage', label: 'Catégorie de péage', type: 'select', options: CLASSES_PEAGE},
        {k: 'places', label: 'Nombre de places', type: 'number'}, {k: 'cout_km', label: 'Coût kilométrique en plus (€ / km, facultatif : usure, entretien)', type: 'number'}],
      onSave: async v => { const pb = vehiculeValide(v); if (pb){ toast(pb[0].toUpperCase() + pb.slice(1), true); return false; }
        const fiche = {id: cur.id || nouvelId(), nom: v.nom, type: v.type || null, carburant: v.carburant, conso: num(v.conso), classe_peage: v.classe_peage || null, places: num(v.places), cout_km: num(v.cout_km)};
        return setSetting('vehicles', i == null ? [...all, fiche] : all.map((x, j) => j === i ? fiche : x)); }});
  },
  vehiculeRemove: async t => {
    const all = vehicules(), v = all[Number(t.dataset.i)]; if (!v) return;
    if (!(await confirmAsk('Retirer ce véhicule ?', `« ${v.nom} » ne sera plus proposé. Les trajets déjà calculés gardent ses valeurs.`, 'Retirer', {danger: true}))) return;
    await setSetting('vehicles', all.filter(x => x !== v));
  },
  trajetDepartEdit: async () => {
    const cur = setting('trajet_depart') || {};
    await openModal({title: 'Lieu habituel de départ', saveLabel: 'Enregistrer', values: {adresse: cur.label || ''}, fields: [{k: 'adresse', label: 'Adresse', type: 'fulladdr', full: true}],
      onSave: async v => { if (!v.adresse) return setSetting('trajet_depart', null);
        const g = await geocode(v.adresse); if (!g) toast('Adresse non localisée : les distances depuis ce lieu seront à saisir', true);
        return setSetting('trajet_depart', {label: v.adresse, lat: g?.lat ?? null, lng: g?.lng ?? null}); }});
  },
  trajetEdit: async t => {
    const s = byId('shows', t.dataset.show), cur = t.dataset.id ? byId('trajets', t.dataset.id) : null; if (!s && !cur) return;
    const projet = (cur?.project_id) || s?.project_id, vs = vehicules();
    if (!vs.length){ toast('Ajoute d’abord un véhicule (Réglages › Véhicules et carburant)', true); return; }
    const autour = S.db.shows.filter(x => x.project_id === projet && x.date && !x.archived_at && Math.abs(new Date(x.date) - new Date(s?.date || cur?.date || x.date)) <= 45 * 864e5)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const parDefaut = byId('projects', projet)?.default_vehicle_ids?.length ? byId('projects', projet).default_vehicle_ids : vs.length === 1 ? [vs[0].id] : [];
    const curV = id => (cur?.vehicules || []).find(v => v.vehicle_id === id);
    const values = {label: cur?.label || (s ? `Trajet ${s.city || s.venue || ''}`.trim() : ''), date: cur?.date || s?.date || '', depart: cur?.depart?.kind || 'precedent',
      adresse: cur?.depart?.kind === 'adresse' ? cur.depart.label : '', dates: cur?.show_ids || (s ? [s.id] : []), retour: !!cur?.retour,
      vehicules: cur ? cur.vehicules.map(v => v.vehicle_id) : parDefaut, km_saisi: cur?.km_saisi ?? '', parts: cur?.parts ? (cur.show_ids || []).map(id => cur.parts[id] ?? '').join(' ; ') : '', notes: cur?.notes || ''};
    vs.forEach(v => { values['prix_' + v.id] = curV(v.id)?.prix_carburant ?? ''; values['peage_' + v.id] = curV(v.id)?.peage ?? ''; });
    await openModal({title: cur ? 'Modifier le trajet' : 'Nouveau trajet', saveLabel: 'Calculer et enregistrer', wide: true, values,
      fields: [{k: 'label', label: 'Libellé', full: true}, {k: 'date', label: 'Date du trajet', type: 'date'},
        {k: 'depart', label: 'Départ', type: 'select', blank: false, options: DEPARTS}, {k: 'adresse', label: 'Adresse de départ (si « Autre adresse »)', type: 'fulladdr'},
        {k: 'dates', label: 'Dates desservies (étapes, dans l’ordre des dates)', type: 'checks', full: true, options: autour.map(x => [x.id, showLabel(x)])},
        {k: 'retour', label: 'Retour au point de départ', type: 'checkbox'},
        {k: 'vehicules', label: 'Véhicules', type: 'checks', full: true, options: vs.map(v => [v.id, `${v.nom} (${carburantLabel(v.carburant)}, ${String(v.conso).replace('.', ',')} /100 km)`])},
        {k: 'km_saisi', label: 'Kilométrage saisi (vide = calculé par l’itinéraire)', type: 'number', help: cur?.km_calcule != null ? `Dernier calcul : ${cur.km_calcule} km.` : 'Itinéraire routier calculé à l’enregistrement (service gratuit OSRM).'},
        ...vs.flatMap(v => [{k: 'prix_' + v.id, label: `Prix du carburant — ${v.nom} (vide = Réglages : ${prixCarburant(v.carburant) == null ? 'non renseigné' : eur2(prixCarburant(v.carburant))})`, type: 'number'},
          {k: 'peage_' + v.id, label: `Péages — ${v.nom} (€ TTC, saisis)`, type: 'number'}]),
        {k: 'parts', label: 'Parts par date en % dans l’ordre des dates, séparées par « ; » (vide = parts égales)', full: true},
        {k: 'notes', label: 'Notes', type: 'textarea', full: true, rows: 2}],
      onSave: async v => {
        if (!v.label){ toast('Indique un libellé', true); return false; }
        const ids = (v.dates || []).map(id => byId('shows', id)).filter(Boolean).sort((a, b) => String(a.date).localeCompare(String(b.date))).map(x => x.id);
        if (!ids.length){ toast('Coche au moins une date', true); return false; }
        if (!(v.vehicules || []).length && !(cur?.frais || []).length){ toast('Coche au moins un véhicule', true); return false; }
        let parts = null;
        if (v.parts){ const xs = String(v.parts).split(';').map(x => num(x.trim())); if (xs.length !== ids.length || xs.some(x => x == null)){ toast(`Indique ${ids.length} part(s), une par date cochée`, true); return false; }
          parts = Object.fromEntries(ids.map((id, i) => [id, xs[i]])); const r = repartir(100, ids, parts); if (!Array.isArray(r)){ toast(r.erreur, true); return false; } }
        const depart = await departDe(v.depart, v.adresse, ids);
        if (!depart) toast(v.depart === 'habituel' ? 'Lieu habituel non renseigné (Réglages) : saisis le kilométrage' : v.depart === 'precedent' ? 'Aucun concert confirmé avant : saisis le kilométrage ou une adresse' : 'Adresse de départ à indiquer', true);
        const etapes = ids.map(id => { const x = byId('shows', id), c = showCoords(x); return {label: showLabel(x), lat: c?.[0] ?? null, lng: c?.[1] ?? null, show_id: id}; });
        const row = {label: v.label, date: v.date || null, depart, etapes, retour: !!v.retour, show_ids: ids, parts, notes: v.notes || null, project_id: projet,
          km_saisi: num(v.km_saisi), frais: cur?.frais || [],
          vehicules: (v.vehicules || []).map(id => { const f = vs.find(x => x.id === id); const prix = num(v['prix_' + id]) ?? prixCarburant(f.carburant);
            return {vehicle_id: id, nom: f.nom, carburant: f.carburant, conso: f.conso, cout_km: f.cout_km ?? null, prix_carburant: prix,
              prix_source: num(v['prix_' + id]) != null ? 'saisi pour ce trajet' : 'Réglages', peage: num(v['peage_' + id])}; })};
        row.km_calcule = await calculerKm(row);
        if (row.km_calcule == null && row.km_saisi == null) toast('Distance non calculée (lieu non localisé ou service indisponible) : saisis le kilométrage', true);
        let saved;
        if (cur){ const ok = await save('trajets', cur.id, row, {rerender: false}); if (!ok) return false; saved = byId('trajets', cur.id); }
        else { saved = await insert('trajets', {...row, created_by: S.user?.email || null}); if (!saved) return false; }
        await affecter(saved); render(); return true;
      }});
  },
  trajetFrais: async t => {
    const tr = byId('trajets', t.dataset.id); if (!tr) return;
    await openModal({title: 'Autre frais de déplacement', saveLabel: 'Ajouter', values: {type: 'stationnement'},
      fields: [{k: 'type', label: 'Type', type: 'select', blank: false, options: FRAIS_TYPES}, {k: 'label', label: 'Libellé', full: true},
        {k: 'ht', label: 'Montant HT (€)', type: 'number'}, {k: 'tva', label: 'TVA (€)', type: 'number'}, {k: 'ttc', label: 'Montant TTC (€)', type: 'number'}, {k: 'paye_le', label: 'Payé le', type: 'date'}],
      onSave: async v => { const x = fraisLigne(v); if (x.ht == null){ toast('Indique le montant HT ou TTC', true); return false; }
        const frais = [...(tr.frais || []), {type: v.type, label: v.label || null, ht: x.ht, tva: x.tva, ttc: x.ttc, paye_le: v.paye_le || null}];
        if (!(await save('trajets', tr.id, {frais}, {rerender: false}))) return false; await affecter(byId('trajets', tr.id)); render(); return true; }});
  },
  trajetFraisRemove: async t => {
    const tr = byId('trajets', t.dataset.id); if (!tr) return; const i = Number(t.dataset.i);
    if (!(await confirmAsk('Retirer ce frais ?', 'Le total du trajet et les parts des dates sont recalculés (les montants réels saisis restent).', 'Retirer'))) return;
    if (await save('trajets', tr.id, {frais: (tr.frais || []).filter((_, j) => j !== i)}, {rerender: false})){ await affecter(byId('trajets', tr.id)); render(); }
  },
  trajetRemove: async t => {
    const tr = byId('trajets', t.dataset.id); if (!tr) return;
    const reels = (S.db.budget_lines || []).filter(l => l.trajet_id === tr.id && l.amount != null && l.amount !== '').length;
    if (!(await confirmAsk('Supprimer ce trajet ?', `« ${tr.label} » et ses parts prévues dans les budgets sont retirés.${reels ? ` ${reels} ligne(s) avec un montant réel restent dans les budgets.` : ''}`, 'Supprimer', {danger: true}))) return;
    await affecter({...tr, show_ids: []});
    await remove('trajets', tr.id); render();
  },
};

/** Changement d'un prix de référence (Réglages) : date et auteur gardés, historique conservé */
export async function majPrixCarburant(k, valeur){
  const b = prixBrut(), prix = num(valeur), at = new Date().toISOString(), par = S.user?.email || '';
  if (valeur !== '' && valeur != null && (prix == null || prix < 0 || prix > 50)){ toast('Prix illisible : entre 0 et 50 €', true); render(); return; }
  const value = {prix: {...b.prix, [k]: prix == null ? null : {prix, maj_le: at, par}}, historique: [...b.historique, {carburant: k, prix, at, par, avant: b.prix[k]?.prix ?? null}].slice(-MAX_HISTO)};
  await setSetting('fuel_prices', value);
}

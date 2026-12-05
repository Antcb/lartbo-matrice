/**
 * 🧾 Réglages › TVA et autoliquidation (chantier v2, §10) : règles par parties, et contrôle des factures émises dont la TVA est
 * présumée ou diffère de la règle. Règles : js/tva-regles.js ; calcul : js/calc.js (vatInfo). Même règle côté base : payment_vat.
 * Rien n'est corrigé ici : une facture émise se qualifie par « Déverrouiller pour corriger » (motif, journal), après accord d'Anthony.
 */
import { S, touch } from './state.js';
import { sb } from './data.js';
import { byId, setting, showLabel } from './selectors.js';
import { isInvoiced, payAmount, factureTtc, vatInfo, counted, tracked } from './calc.js';
import { VAT_NATURES, VAT_REGIMES, normaliserRegles, regimeLabel, tvaTexte } from './tva-regles.js';
import { openModal } from './ui/modal.js';
import { confirmAsk } from './ui/dialog.js';
import { esc, eur2, pct, toast } from './utils.js';
import { render } from './app.js';

const MAX_HISTO = 100;
const brut = () => { const v = setting('vat_rules'); return Array.isArray(v) ? {regles: v, historique: []} : {regles: v?.regles || [], historique: v?.historique || []}; };
const emetteurTexte = e => e === '*' ? 'Tout émetteur' : e === 'artbo' ? 'L’ArtBoristerie' : e.startsWith('partner:') ? (byId('partners', e.slice(8))?.name || 'Partenaire inconnu') : e;
const destinataireTexte = d => d === '*' ? 'tout destinataire' : d === 'artbo' ? 'L’ArtBoristerie' : byId('structures', d)?.name || 'structure inconnue';
const natureTexte = n => (VAT_NATURES.find(([k]) => k === n) || [null, n])[1];
export const regleTexte = r => `${emetteurTexte(r.emetteur)} → ${destinataireTexte(r.destinataire)} · ${natureTexte(r.nature).toLowerCase()} : `
  + (r.regime === 'taux' ? `TVA ${pct(r.taux)}` : regimeLabel(r.regime).toLowerCase());

/** Factures émises à qualifier : TVA présumée (non renseignée), ou traitement différent de la règle applicable. Lecture seule. */
export function vatAQualifier(){
  return S.db.show_payments.filter(p => counted(p) && tracked(p) && isInvoiced(p) && ['artbo', 'partner', 'acompte', 'solde', 'autre'].includes(p.kind))
    .map(p => ({p, v: vatInfo(p)})).filter(({v}) => v.regime !== 'interne' && (v.source === 'defaut' || v.suggestion))
    .map(({p, v}) => { const s = byId('shows', p.show_id), ht = payAmount(p) || 0, sug = v.suggestion;
      const apres = sug ? Math.round(ht * (1 + (sug.regime === 'taux' ? sug.taux : 0) / 100) * 100) / 100 : null;
      return {p, s, ht, avant: factureTtc(p), apres, vat: v, motif: sug ? `règle : ${regleTexte(sug)}` : 'TVA non renseignée (présumée)'}; })
    .sort((a, b) => String(a.s?.date || '').localeCompare(String(b.s?.date || '')));
}

export function tvaPanel(){
  const {regles, rejets} = normaliserRegles(brut().regles), aq = vatAQualifier();
  return `<div class="panel pad panel-full" id="tva-panel"><h3 class="panel-title">TVA et autoliquidation</h3>
    <p class="help mb">La TVA d’une facture dépend de qui facture, de qui la reçoit et de sa nature (commission ou cachet), jamais du seul nom de l’artiste.
      Une règle s’applique aux factures <b>pas encore émises</b> ; une facture déjà émise garde le montant réellement facturé.
      Sans règle ni TVA notée : 20 % (commissions) ou 5,5 % (cachets) sont <b>présumés</b> et signalés.</p>
    ${regles.length ? `<table><tbody>${regles.map((r, i) => `<tr><td>${esc(regleTexte(r))}${r.note ? `<div class="small muted">${esc(r.note)}</div>` : ''}</td>
      <td class="nowrap"><button class="btn sm" data-act="vatRuleEdit" data-i="${i}">Modifier</button> <button class="btn sm ghost danger" data-act="vatRuleRemove" data-i="${i}">Retirer</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">Aucune règle : taux de la ligne, de la date, sinon taux présumés.</p>'}
    ${rejets.length ? `<p class="warn-txt small">${rejets.length} règle(s) illisible(s) ignorée(s) : ${esc(rejets.map(r => r.motif).join(', '))}.</p>` : ''}
    <button class="btn sm mt" data-act="vatRuleEdit">Ajouter une règle</button>
    <h4 class="mt">Factures émises à qualifier <span class="badge">${aq.length}</span></h4>
    <p class="help">TVA non renseignée ou différente de la règle. Lecture seule : rien n’est corrigé automatiquement. Une correction (motif obligatoire) se fait
      par « Déverrouiller pour corriger » sur la ligne, après accord ; le document Pennylane n’est jamais modifié.</p>
    ${aq.length ? `<div class="tbl-wrap"><table data-tva-aq><thead><tr><th>Date</th><th>Facture</th><th class="num">HT</th><th class="num">TTC suivi</th><th class="num">TTC selon la règle</th><th>Motif</th></tr></thead>
      <tbody>${aq.slice(0, 50).map(x => `<tr><td>${esc(showLabel(x.s))}</td><td>${esc(x.p.invoice_number || '—')}</td><td class="num">${eur2(x.ht)}</td><td class="num">${eur2(x.avant)}</td>
        <td class="num">${x.apres == null ? '—' : eur2(x.apres)}</td><td class="small">${esc(x.motif)}</td></tr>`).join('')}</tbody></table></div>
      ${aq.length > 50 ? `<p class="small muted">50 premières sur ${aq.length}.</p>` : ''}` : ''}
  </div>`;
}

async function enregistrer(regles, action, regle){
  const b = brut(), at = new Date().toISOString(), by = S.user?.email || '';
  const value = {regles, historique: [...b.historique, {at, by, action, regle}].slice(-MAX_HISTO)};
  const {error} = await sb.from('settings').upsert({key: 'vat_rules', value}, {onConflict: 'key'});
  if (error){ toast(error.message, true); return false; }
  const r = S.db.settings.find(x => x.key === 'vat_rules'); if (r) r.value = value; else S.db.settings.push({key: 'vat_rules', value}); touch('settings');
  render(); return true;
}

export const TVA_ACTIONS = {
  vatRuleEdit: async t => {
    const all = brut().regles, i = t.dataset.i == null ? null : Number(t.dataset.i), cur = i == null ? null : all[i];
    const emetteurs = [['artbo', 'L’ArtBoristerie'], ...S.db.partners.map(p => ['partner:' + p.id, 'Partenaire : ' + p.name]), ['*', 'Tout émetteur']];
    await openModal({title: cur ? 'Modifier la règle de TVA' : 'Nouvelle règle de TVA', saveLabel: 'Enregistrer la règle',
      values: {emetteur: cur?.emetteur || 'artbo', destinataire: cur && cur.destinataire !== '*' ? cur.destinataire : '', nature: cur?.nature || '*',
        regime: cur?.regime || 'autoliquidation', taux: cur?.regime === 'taux' ? cur.taux : '', note: cur?.note || ''},
      fields: [
        {k: 'emetteur', label: 'Qui facture', type: 'select', options: emetteurs, blank: false},
        {k: 'destinataire', label: 'Qui reçoit la facture (vide : tout destinataire)', type: 'ac', kind: 'structures',
          help: 'Commission L’ArtBo : la structure administrative de l’artiste. Cachet : l’organisateur de la date. Part du partenaire : destinataire non connu, seule une règle « tout destinataire » s’applique.'},
        {k: 'nature', label: 'Factures concernées', type: 'select', options: VAT_NATURES, blank: false},
        {k: 'regime', label: 'Traitement', type: 'select', options: VAT_REGIMES, blank: false},
        {k: 'taux', label: 'Taux de TVA (%) — seulement pour « Taux de TVA »', type: 'number'},
        {k: 'note', label: 'Note (ex. mention légale, origine de la règle)', type: 'textarea', full: true, rows: 2, max: 300}],
      onSave: async v => {
        const regle = {emetteur: v.emetteur, destinataire: v.destinataire || '*', nature: v.nature || '*', regime: v.regime,
          ...(v.regime === 'taux' ? {taux: v.taux} : {}), ...(v.note ? {note: v.note} : {})};
        const {rejets} = normaliserRegles([regle]);
        if (rejets.length){ toast(rejets[0].motif[0].toUpperCase() + rejets[0].motif.slice(1), true); return false; }
        const next = cur ? all.map((r, j) => j === i ? regle : r) : [...all, regle];
        return enregistrer(next, cur ? 'modification' : 'ajout', regle);
      }});
  },
  vatRuleRemove: async t => {
    const all = brut().regles, i = Number(t.dataset.i), r = all[i]; if (!r) return;
    const lisible = normaliserRegles([r]).regles[0];
    if (!(await confirmAsk('Retirer cette règle ?', `${lisible ? regleTexte(lisible) : 'Règle illisible'}. Les factures déjà émises ne changent pas ; les prochaines reprendront la TVA notée ou présumée.`, 'Retirer la règle', {danger: true}))) return;
    if (await enregistrer(all.filter((_, j) => j !== i), 'retrait', r)) toast('Règle retirée');
  },
};

/** Badge de TVA d'une ligne (tableau des factures) : autoliquidation, non soumise, TVA présumée, suggestion de la règle */
export function vatBadge(p){
  const v = vatInfo(p);
  if (v.regime === 'interne') return '';
  const titre = esc(tvaTexte(v) + (v.suggestion ? ` — la règle « ${regleTexte(v.suggestion)} » dit autre chose : à qualifier (correction soumise à accord)` : ''));
  if (v.regime === 'autoliquidation') return ` <span class="badge" data-tva="autoliquidation" title="${titre}">autoliquidation</span>`;
  if (v.regime === 'non_soumise') return ` <span class="badge" data-tva="non_soumise" title="${titre}">non soumise</span>`;
  if (v.suggestion) return ` <span class="warn-badge" data-tva="suggestion" title="${titre}">TVA à qualifier</span>`;
  if (v.source === 'defaut' && isInvoiced(p)) return ` <span class="warn-badge" data-tva="presumee" title="${titre}">TVA présumée</span>`;
  return '';
}

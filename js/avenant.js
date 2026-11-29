/**
 * (v1.74, L9 du point 02) Avenant d'annulation généré depuis le modèle Google Doc de Réglages › Contrats (« Avenant d'annulation »),
 * par le MÊME mécanisme que les contrats : le script Google copie le modèle dans le dossier de la date (sous-dossier 01_Legal s'il
 * existe), remplit les balises <<…>> et surligne ce qui manque — aucun changement du script. Rien n'est supprimé ni écrasé dans le
 * Drive : une nouvelle génération crée un nouveau document, l'ancien reste. Le document généré est gardé sur la fiche d'annulation
 * (annulation_avenant_doc) ; « Avenant signé » se coche ensuite avec le lien du document signé (règle L4, décision 2).
 * Balises : celles du contrat (parties, lieu, date — contractVars) et les conditions retenues ci-dessous (AVENANT_BALISES).
 */
import { contractVars, enLettres } from './contract.js';
import { ORIGINE_LABEL, REGIME_LABEL } from './annulation-regles.js';
import { etatAnnulation, showVat } from './calc.js';
import { sb } from './data.js';
import { callScript } from './mail.js';
import { byId, setting } from './selectors.js';
import { confirmAsk } from './ui/dialog.js';
import { S } from './state.js';
import { pct, toast } from './utils.js';

const num = n => n == null || n === '' ? '' : Number(n).toLocaleString('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2}).replace(/\u202f/g, ' ');   // espace fine insécable → espace (comme js/contract.js)
const longDate = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'}).replace(/^1 /, '1er ') : '';

/** Balises propres à l'avenant (en plus de celles du contrat) — liste montrée dans Réglages › Contrats */
export const AVENANT_BALISES = ['Date initiale du concert', 'Date de la décision', "Origine de l'annulation", "Motif de l'annulation", 'Régime',
  'Montant total dû HT', 'Montant total dû HT en lettres', 'Montant total dû TTC', "Indemnité d'annulation HT", "TVA de l'indemnité",
  'Déjà facturé HT', 'Reste à facturer HT', 'Avoir à émettre HT', 'Déjà encaissé TTC', 'Remboursement TTC', "Date de l'avenant"];

/** Identifiant du modèle d'avenant (Réglages › Contrats) */
export const avenantTemplateId = () => (String(setting('contract_template_avenant') || '').match(/[-\w]{25,}/) || [''])[0];

/** Balises de l'avenant : parties et date (contrat) + conditions retenues de la fiche d'annulation (montants du suivi L4) */
export function avenantVars(s, a){
  const c = contractVars(s), e = etatAnnulation(s), sv = e?.suivi, tva = showVat(s), du = a.montant_du_ht;
  const ttc = v => v == null ? '' : num(Math.round(Number(v) * (1 + tva / 100) * 100) / 100);
  const tags = {...c.tags,
    'Date initiale du concert': longDate(a.initial?.show?.date || s.date),
    'Date de la décision': longDate(a.decide_le),
    "Origine de l'annulation": `${ORIGINE_LABEL[a.origine] || ''}${a.origine_precision ? ` (${a.origine_precision})` : ''}`,
    "Motif de l'annulation": a.motif || '',
    'Régime': REGIME_LABEL[a.regime] || '',
    'Montant total dû HT': du == null ? '' : num(du),
    'Montant total dû HT en lettres': du == null ? '' : enLettres(Number(du)),
    'Montant total dû TTC': du == null || sv?.tvaUniforme === false ? '' : ttc(du),
    "Indemnité d'annulation HT": a.indemnite_ht == null ? '' : num(a.indemnite_ht),
    "TVA de l'indemnité": a.indemnite_tva == null ? '' : pct(a.indemnite_tva),
    'Déjà facturé HT': sv?.facturation ? num(sv.facturation.fait) : '',
    'Reste à facturer HT': sv?.facturation ? num(sv.facturation.reste) : '',
    'Avoir à émettre HT': sv?.avoir ? num(sv.avoir.reste) : '',
    'Déjà encaissé TTC': sv?.encaissement?.faitTtc == null ? '' : num(sv.encaissement.faitTtc),
    'Remboursement TTC': sv?.remboursement?.resteTtc == null ? '' : num(sv.remboursement.resteTtc),
    "Date de l'avenant": longDate(new Date().toISOString())};
  const name = `Avenant annulation • ${c.name}`;
  return {tags, name, missing: Object.entries(tags).filter(([k, v]) => v === '' && AVENANT_BALISES.includes(k) && !/Indemnité|TVA de l'indemnité/.test(k)).map(([k]) => k)};
}

/** Génère l'avenant (nouveau Google Doc dans le dossier de la date) et le garde sur la fiche ; renvoie true si c'est fait */
export async function genererAvenant(annulId){
  const a = (S.db.annulations || []).find(x => x.id === annulId && !x.retablie_at), s = a && byId('shows', a.show_id);
  if (!s) return false;
  const tpl = avenantTemplateId();
  if (!tpl){ toast('Ajoute le modèle d’avenant d’annulation dans Réglages › Contrats', true); return false; }
  if (!s.drive_folder_id){ toast('Crée ou lie d’abord le dossier Drive de la date', true); return false; }
  const v = avenantVars(s, a);
  if (v.missing.length && !(await confirmAsk('Infos manquantes', `Infos manquantes (laissées visibles dans l’avenant) :\n${v.missing.map(x => '• ' + x).join('\n')}`, 'Générer quand même l’avenant'))) return false;
  if (a.avenant_doc_id && !(await confirmAsk('Générer un nouvel avenant ?', 'Un avenant a déjà été généré pour cette date. L’ancien reste dans le Drive, rien n’est supprimé ni écrasé.', 'Générer un nouvel avenant'))) return false;
  toast('Préparation de l’avenant…');
  try {
    const out = await callScript('contract', {template_id: tpl, folder_id: s.drive_folder_id, name: v.name, tags: v.tags, seq: []});
    const {error} = await sb.rpc('annulation_avenant_doc', {p_id: a.id, p_doc_id: out.doc_id});
    if (error){ toast(`Avenant créé dans le Drive, mais pas enregistré sur la fiche : ${error.message}`, true); return false; }
    toast('Avenant prêt : relis-le dans Google Docs, puis coche « signé » avec le lien du document signé', false,
      {label: 'Ouvrir', fn: () => window.open(`https://docs.google.com/document/d/${out.doc_id}/edit`, '_blank')});
    return true;
  } catch (err){ toast(err.message, true); return false; }
}

/**
 * 💶 Embauches et paie (Movinmotion) — chantier v2, §76 à §81 (module pur : tests/static/paie-regles.mjs).
 * Movinmotion garde les contrats, déclarations, bulletins et documents ; aucune API publique n'a été trouvée (étude :
 * chantier-v2/R77_movinmotion.md) : MATRICE prépare, contrôle et suit, puis exporte et réimporte.
 *  - récapitulatif des embauches : une ligne par salarié et par date (lignes « Staff » au cachet des budgets) ; lignes sur facture
 *    (prestataires) à part, sans bulletin ni embauche ;
 *  - informations administratives manquantes : champs obligatoires du questionnaire RH existant ;
 *  - brut = nombre × montant unitaire, selon le type de rémunération ; AUCUN barème social ni taux de charges inventé :
 *    le coût employeur prévisionnel est celui du budget, le définitif est saisi ou importé ;
 *  - frais d'émission des bulletins : règle v1.67 inchangée (dépense distincte, par salarié et par date, réglage) ;
 *  - suivi : à embaucher → embauche faite → contrat envoyé → contrat signé → paie validée → payée (aucun paiement automatique).
 */
export const TYPES = [['cachet', 'Cachet'], ['horaire', 'Heures'], ['journaliere', 'Jours'], ['mensuelle', 'Mois'], ['prime', 'Prime'], ['heures_sup', 'Heures supplémentaires'],
  ['indemnite', 'Indemnité'], ['repetition', 'Répétition'], ['voyage', 'Journée de voyage'], ['autre', 'Autre élément variable']];
export const STATUTS = [['a_embaucher', 'À embaucher'], ['embauche', 'Embauche faite'], ['contrat_envoye', 'Contrat envoyé'], ['contrat_signe', 'Contrat signé'], ['paie_validee', 'Paie validée'], ['payee', 'Payée']];
const num = v => v == null || v === '' ? null : Number(String(v).replace(',', '.'));
const c2 = n => Math.round(n * 100) / 100;

/** Brut d'une ligne : nombre × montant unitaire (null si l'un manque — jamais d'estimation) */
export const brut = (unites, taux) => { const u = num(unites), t = num(taux); return u == null || t == null || !Number.isFinite(u * t) ? null : c2(u * t); };
/** Champs obligatoires manquants du dossier (liste {k, label} des champs req du questionnaire RH ; secrets « __rempli__ » = renseignés) */
export function manquants(emp, champs){
  const v = {...(emp?.info || {}), first_name: emp?.first_name, last_name: emp?.last_name, email: emp?.email, phone: emp?.phone};
  return (champs || []).filter(f => f.req && !(f.if && v[f.if[0]] !== f.if[1])).filter(f => v[f.k] == null || String(v[f.k]).trim() === '').map(f => f.label);
}
/** Récapitulatif : lignes Staff des dates produites → {cle, show, employe, poste, type, unites, taux, brut, prev, def, statut, manque, facture} */
export function recapitulatif({shows, lignes, employes, champs}){
  const parShow = new Map((shows || []).map(s => [s.id, s])), parEmp = new Map((employes || []).map(e => [e.id, e])), out = [];
  for (const l of lignes || []){
    if (l.category !== 'Staff' || !parShow.has(l.show_id)) continue;
    const s = parShow.get(l.show_id), e = l.employee_id ? parEmp.get(l.employee_id) : null, facture = l.pay_mode === 'facture';
    const manque = facture ? [] : [...(e ? manquants(e, champs) : ['salarié à choisir']), ...(l.paie_type ? [] : ['type de rémunération']), ...(brut(l.paie_unites, l.paie_taux) == null && l.remuneration_brute == null ? ['rémunération'] : [])];
    out.push({cle: 'MATRICE-' + l.id, ligne_id: l.id, show: s, employe: e, poste: l.label || '', type: l.paie_type || (facture ? null : 'cachet'), unites: num(l.paie_unites), taux: num(l.paie_taux),
      brut: num(l.remuneration_brute) ?? brut(l.paie_unites, l.paie_taux), prev: num(l.forecast), def: num(l.amount), statut: facture ? null : l.paie_statut || 'a_embaucher', manque, facture});
  }
  return out.sort((a, b) => String(a.show.date).localeCompare(String(b.show.date)) || String(a.employe?.last_name || '').localeCompare(String(b.employe?.last_name || '')));
}
/** Export (une ligne par recrutement) : colonnes explicites, référence unique MATRICE-<ligne> pour le réimport des coûts.
 *  ⚠ La matrice d'import officielle de Movinmotion est fournie sur demande (option Premium) : colonnes à aligner à sa réception (A28). */
export const COLONNES_EXPORT = ['Référence', 'Projet', 'Nom', 'Prénom', 'Mail', 'Poste', 'Date de début', 'Date de fin', 'Lieu', 'Ville', 'Type de rémunération', 'Nombre', 'Montant unitaire (brut)', 'Brut total', 'Manquant'];
export function lignesExport(recap, projName = x => x){
  return recap.filter(r => !r.facture).map(r => [r.cle, projName(r.show.project_id), r.employe?.last_name || '', r.employe?.first_name || '', r.employe?.email || '', r.poste,
    r.show.date, r.show.date_end || r.show.date, r.show.venue || '', r.show.city || '', (TYPES.find(t => t[0] === r.type) || [, ''])[1], r.unites ?? '', r.taux ?? '', r.brut ?? '', r.manque.join(', ')]);
}
/** Import des coûts employeurs définitifs : lignes {reference, cout} → mises à jour {ligne_id, amount} ; refus expliqués ; jamais deux fois */
export function importCouts(rows, recap){
  const parCle = new Map(recap.map(r => [r.cle, r])), maj = [], refus = [], vus = new Set();
  rows.forEach((x, i) => { const ref = String(x.reference || '').trim(), cout = num(x.cout);
    if (!parCle.has(ref)) return refus.push({ligne: i + 2, motif: 'référence inconnue'});
    if (vus.has(ref)) return refus.push({ligne: i + 2, motif: 'référence en double dans le fichier'});
    if (cout == null || !Number.isFinite(cout) || cout < 0) return refus.push({ligne: i + 2, motif: 'coût illisible'});
    vus.add(ref); const r = parCle.get(ref); if (r.def === c2(cout)) return; maj.push({ligne_id: r.ligne_id, amount: c2(cout), avant: r.def}); });
  return {maj, refus};
}

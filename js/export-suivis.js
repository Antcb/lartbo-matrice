/**
 * (v1.75, point 06 — demande d'Anthony du 29/11/2026) Export Excel des suivis de prospection : règles sans état ni réseau,
 * testées par tests/static/export-suivis.mjs (données fictives). La fenêtre et la lecture des mails sont dans js/forms.js (exportSuivis).
 *  - Sélection automatique : artistes, statuts, période du dernier échange ; aucun aperçu, aucune sélection à la main.
 *  - Une ligne par personne de la structure réellement destinataire (« À ») ou en copie (« Cc ») d'un mail lié au suivi, une seule
 *    fois par suivi même si elle figure dans plusieurs mails ; deux suivis distincts restent distincts. L'expéditeur ne compte pas.
 *  - Aucune personne de la structure parmi les destinataires ou les copies : une seule ligne, adresse cherchée dans cet ordre strict
 *    (arrêt dès qu'une priorité donne une adresse) : 1. contact étoilé (★) ; 2. programmation ; 3. direction ; 4. première adresse de
 *    la fiche structure. Aucune adresse : une ligne, champs de contact vides.
 */

/** Adresses d'un champ « À » / « Cc » (nom <adresse>, virgules, points-virgules), en minuscules */
export const addrsIn = v => (String(v || '').match(/[^\s<>,;"]+@[^\s<>,;"]+/g) || []).map(m => m.toLowerCase());

/** Parties « À » et « Cc » d'une entrée « Mail » du journal importée d'un .eml (« **De :** … · **À :** … · **Cc :** … ») ; jamais « De » */
export function destinatairesEntree(body){
  const ligne = String(body || '').split('\n').find(l => /\*\*(À|Cc) :\*\*/.test(l)) || '';
  return ligne.split(' · ').filter(s => /^\*\*(À|Cc) :\*\*/.test(s.trim())).flatMap(s => addrsIn(s.replace(/^\s*\*\*(À|Cc) :\*\*/, '')));
}

const PROGRAMMATION = /programm/i;
const DIRECTION = /\bdirect(eur|rice|ion)s?\b/i;

/**
 * contacts : personnes de la structure, dans l'ordre de la fiche — {id, nom, mails: [adresse, adresse 2], tels, fonction, etoile}
 * destinataires : adresses « À » et « Cc » de tous les mails liés au suivi
 * → personnes destinataires ou en copie, une fois chacune (ordre de la fiche), avec les adresses réellement utilisées
 */
export function personnesDestinataires(contacts, destinataires){
  const vus = new Set((destinataires || []).map(a => String(a).toLowerCase()));
  return (contacts || []).map(c => ({c, utilisees: mailsDe(c).filter(m => vus.has(m.toLowerCase()))}))
    .filter(x => x.utilisees.length).map(x => ({...x.c, mail: x.utilisees.join(', ')}));
}
const mailsDe = c => [...new Set((c?.mails || []).map(m => String(m || '').trim()).filter(Boolean))];

/** Repli sans destinataire reconnu : {contact, priorite} (1 étoilé, 2 programmation, 3 direction, 4 première adresse) ou null */
export function contactRepli(contacts){
  const avecMail = (contacts || []).filter(c => mailsDe(c).length);
  const regles = [c => !!c.etoile, c => PROGRAMMATION.test(c.fonction || ''), c => DIRECTION.test(c.fonction || ''), () => true];
  for (let i = 0; i < regles.length; i++){
    const c = avecMail.find(regles[i]);
    if (c) return {contact: {...c, mail: mailsDe(c)[0]}, priorite: i + 1};
  }
  return null;
}

/** Lignes d'un suivi : base = colonnes de la structure et du suivi ; une ligne par personne, sinon une seule ligne (repli) */
export function lignesSuivi(base, contacts, destinataires){
  const perso = c => ({...base, personne: c?.nom || '', mail: c?.mail || '', telephone: (c?.tels || []).filter(Boolean).join(', ')});
  const dest = personnesDestinataires(contacts, destinataires);
  if (dest.length) return dest.map(perso);
  return [perso(contactRepli(contacts)?.contact || null)];
}

/** Suivis retenus : un des artistes choisis, un des statuts cochés, dernier échange dans la période (bornes comprises) */
export function suivisRetenus(suivis, {artistes, statuts, du, au}, dernierEchange){
  return (suivis || []).filter(p => {
    if (!(p.artistes || []).some(a => artistes.includes(a)) || !statuts.includes(p.status)) return false;
    if (!du && !au) return true;
    const d = dernierEchange(p);
    return !!d && (!du || d >= du) && (!au || d <= au);
  });
}

export const COLONNES_SUIVIS = [
  {header: 'Nom de la structure', key: 'structure', width: 28}, {header: 'Nom du festival ou de la salle', key: 'lieu', width: 28},
  {header: 'Ville', key: 'ville', width: 16}, {header: 'Département', key: 'departement', width: 12}, {header: 'Pays', key: 'pays', width: 12},
  {header: 'Statut', key: 'statut', width: 13}, {header: 'Personne concernée', key: 'personne', width: 22},
  {header: 'Mail de la personne concernée', key: 'mail', width: 30}, {header: 'Téléphone de la personne concernée', key: 'telephone', width: 18},
  {header: 'Artiste concerné', key: 'artiste', width: 20}];

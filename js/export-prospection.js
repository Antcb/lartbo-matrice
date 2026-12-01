/**
 * (v1.81, Partie I priorité 01 — demande d'Anthony du 01/12/2026) Export prospection depuis Structures : règles SANS état ni réseau
 * (aucun import : testées par tests/static/export-prospection.mjs, données fictives). La fenêtre est dans js/import.js (exportProspection).
 *  - Structures exportées : la sélection si elle existe, sinon tous les résultats de la liste filtrée (toutes pages confondues).
 *  - Une ligne par contact de la structure dont la fonction DANS CETTE STRUCTURE correspond à l'un des postes cochés (une seule fois
 *    même s'il correspond à plusieurs postes). Fonction dans la structure : la fonction propre au rattachement (« Fonction ici ») si
 *    elle existe, sinon les fonctions du contact (★ = contact principal, pas une fonction).
 *  - Aucun contact ne correspond : UNE ligne avec la première adresse e-mail des contacts de la fiche (ordre de la fiche), à défaut
 *    l'e-mail générique de la structure ; sans aucun e-mail : la structure reste, e-mail vide. Téléphone : celui de la personne de la
 *    ligne (sans adresse nulle part : le premier contact qui a un numéro), à défaut le téléphone générique ; jamais le numéro d'une
 *    autre personne sur la ligne d'un contact.
 *  - Une même adresse dans deux structures : les deux lignes restent. Désabonnement Brevo : aucune exclusion, aucun remplacement
 *    (l'export ne lit ni n'écrit rien dans Brevo).
 *  - (demande d'Anthony du 01/12/2026) Contact EXCLU de la prospection à la main dans MATRICE (contacts.prospection_exclue_at) :
 *    jamais exporté, ni comme contact du poste coché, ni comme contact de repli (ni son nom, ni son numéro). Son adresse non plus,
 *    même portée par un autre contact ou en e-mail générique (l'exclusion suit l'adresse, décision du 09/11/2026). Repli : premier
 *    contact ÉLIGIBLE qui a une adresse, sinon l'e-mail générique, sinon la structure avec l'e-mail vide.
 */
export const COLONNES_PROSPECTION = [
  ['structure', 'Nom de la structure', 34], ['type', 'Type', 22], ['ville', 'Ville', 18], ['cp', 'Code postal', 12, 'code'],
  ['departement', 'Département', 14], ['pays', 'Pays', 12], ['prenom', 'Prénom', 16], ['nom', 'Nom', 18], ['fonction', 'Fonction', 22],
  ['email', 'E-mail', 32], ['telephone', 'Téléphone', 18, 'code'], ['lien', 'Lien MATRICE', 40],
];

const txt = v => { const s = String(v ?? '').trim(); return s || ''; };
/** Fonctions d'un contact dans une structure : fonction propre au rattachement, sinon fonctions du contact (sans ★) */
export const fonctionsDans = (contact, lien) => {
  const propre = txt(lien?.role);
  return propre ? propre.split(/\s*[,;/]\s*/).map(txt).filter(Boolean) : (contact?.roles || []).filter(r => r && r !== '★').map(txt).filter(Boolean);
};
/** Fonctions existantes dans MATRICE (cases à cocher) : fonctions des contacts et fonctions propres aux rattachements, sans doublon */
export function fonctionsExistantes(base, norm){
  const vus = new Map();
  const ajoute = f => { const k = norm(f).replace(/\s+/g, ' ').trim(); if (k && !vus.has(k)) vus.set(k, f); };
  for (const c of base.contacts) for (const f of (c.roles || [])) if (f !== '★') ajoute(txt(f));
  for (const l of base.contact_structures) for (const f of fonctionsDans(null, l)) ajoute(f);
  return [...vus.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}

/**
 * structures : fiches à exporter (dans l'ordre de la liste) ; base : {contacts, contact_structures}
 * options : {fonctions: string[] cochées, lien: id → adresse de la fiche} ; outils : {norm}
 */
export function lignesProspection(structures, base, options, outils){
  const nk = s => outils.norm(s).replace(/\s+/g, ' ').trim();
  const coches = new Set((options.fonctions || []).map(nk));
  const contactById = new Map(base.contacts.map(c => [c.id, c]));
  const liensDe = new Map(); for (const l of base.contact_structures){ if (!liensDe.has(l.structure_id)) liensDe.set(l.structure_id, []); liensDe.get(l.structure_id).push(l); }
  // exclusion explicite (contacts.prospection_exclue_at) : le contact et ses adresses
  const exclu = c => !!c?.prospection_exclue_at;
  const cle = e => txt(e).toLowerCase();
  const adressesExclues = new Set(base.contacts.filter(exclu).flatMap(c => [cle(c.email), cle(c.email_2)]).filter(Boolean));
  const permise = e => (txt(e) && !adressesExclues.has(cle(e))) ? txt(e) : '';
  const mailDe = c => permise(c?.email) || permise(c?.email_2);
  const telDe = c => txt(c?.phone) || txt(c?.phone_2);
  const out = [];
  for (const s of structures){
    const fiche = {structure: txt(s.name), type: (s.tags || []).join(', '), ville: txt(s.city), cp: txt(s.postal_code),
      departement: txt(s.department_code) || txt(s.department_name), pays: txt(s.country), lien: options.lien ? options.lien(s.id) : ''};
    const liens = (liensDe.get(s.id) || []).map(l => ({l, c: contactById.get(l.contact_id)})).filter(x => x.c && !exclu(x.c));
    const generique = permise(s.generic_email);
    const personne = (c, fonction, email, tel) => ({...fiche, prenom: txt(c?.first_name) || (c && !txt(c.last_name) ? txt(c.display_name) : ''),
      nom: txt(c?.last_name), fonction, email, telephone: tel});
    const retenus = coches.size ? liens.map(x => ({...x, f: fonctionsDans(x.c, x.l).filter(f => coches.has(nk(f)))})).filter(x => x.f.length) : [];
    if (retenus.length){
      for (const x of retenus) out.push(personne(x.c, x.f.join(', '), mailDe(x.c), telDe(x.c) || txt(s.generic_phone)));
      continue;
    }
    // repli : premier contact de la fiche qui a une adresse (sinon le premier qui a un numéro) ; e-mail : le sien, sinon l'e-mail
    // générique ; téléphone : le sien, sinon le téléphone générique ; la structure reste même sans aucun e-mail
    const premier = liens.find(x => mailDe(x.c)) || liens.find(x => telDe(x.c));
    out.push(premier ? personne(premier.c, fonctionsDans(premier.c, premier.l).join(', '), mailDe(premier.c) || generique, telDe(premier.c) || txt(s.generic_phone))
      : {...fiche, prenom: '', nom: '', fonction: '', email: generique, telephone: txt(s.generic_phone)});
  }
  return out;
}

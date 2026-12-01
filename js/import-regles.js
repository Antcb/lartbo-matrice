/**
 * (v1.81, Partie I priorité 01 — demande d'Anthony du 01/12/2026) Import Excel des structures, contacts et salles / festivals :
 * règles SANS état ni réseau (aucun import : testées telles quelles par tests/static/import-regles.mjs, données fictives).
 * L'écran, la lecture du fichier et les écritures sont dans js/import.js ; le modèle (.xlsx) dans js/import-xlsx.js.
 *
 * planImport(fichier, base, options) → {lignes, ops, bilan} : ce que l'import ferait, AVANT toute écriture.
 *  - Rapprochement : structure = identifiant MATRICE s'il est fourni, sinon nom + code postal normalisés ; contact = identifiant
 *    MATRICE, sinon adresse e-mail nominative normalisée ; contact sans e-mail ni identifiant = créé s'il a un nom et un rattachement
 *    (retrouvé ensuite par son nom ET ce rattachement) ; salle / festival = structure + nom normalisé.
 *  - « À vérifier » (hors import automatique) : référence introuvable ou ambiguë, adresse générique (e-mail générique d'une structure)
 *    ou partagée (plusieurs contacts, ou plusieurs noms dans le fichier), homonymie, correspondances multiples, type de structure
 *    nouveau non validé (décision d'Anthony du 01/12 : accepté seulement après vérification).
 *  - « Rejet » : ligne inutilisable telle quelle (nom manquant, e-mail invalide, date ou nombre illisibles, valeur hors liste).
 *  - Mode « completer » (par défaut) : seuls les champs vides sont remplis et les rattachements manquants ajoutés ; une valeur
 *    différente déjà présente est un CONFLIT (gardée, montrée). Mode « mettre_a_jour » : la valeur du fichier remplace l'ancienne
 *    (avant / après montrés). Dans les deux modes, une cellule vide n'efface rien. Les types (tags) s'ajoutent, jamais retirés.
 *  - Réimporter le même fichier : tout est « doublon », aucune écriture.
 * outils : {mailOk, norm} de js/utils.js (passés par l'appelant : même contrôle d'adresse et même normalisation que l'application).
 */

// ─────────────── Colonnes du modèle (en-têtes lus sans tenir compte des majuscules, accents, « * ») ───────────────
export const ONGLETS = {
  structures: {titre: 'Structures', colonnes: [
    ['ref', 'Référence (dans ce fichier)', 'Code libre (ex. S1) repris dans les onglets Contacts et Salles / Festivals pour rattacher à cette structure.'],
    ['id', 'Identifiant MATRICE', 'Facultatif. Identifiant ou lien de la fiche (colonne « Lien MATRICE » de l’export) : la fiche est retrouvée par lui. Sinon : par nom + code postal.'],
    ['name', 'Nom *', 'Obligatoire.'],
    ['tags', 'Type', 'Un ou plusieurs types séparés par « ; » (ex. Salle ; Festival). Un type nouveau dans MATRICE est accepté seulement après validation dans la prévisualisation.'],
    ['address', 'Adresse', ''], ['postal_code', 'Code postal', 'Écrit comme du texte (zéro initial gardé).'], ['city', 'Ville', ''],
    ['department', 'Département', 'Numéro (ex. 23) ou nom.'], ['country', 'Pays', 'Vide = France.'], ['website', 'Site web', ''],
    ['generic_email', 'E-mail générique', 'Adresse générale de la structure (contact@…).'], ['generic_phone', 'Téléphone générique', 'Écrit comme du texte.'],
  ]},
  contacts: {titre: 'Contacts', colonnes: [
    ['id', 'Identifiant MATRICE', 'Facultatif. Sinon le contact est retrouvé par son e-mail nominatif.'],
    ['first_name', 'Prénom', ''], ['last_name', 'Nom', 'Prénom ou nom obligatoire.'],
    ['email', 'E-mail', 'Adresse nominative. Sans e-mail ni identifiant : le contact est créé seulement s’il a un nom et une structure.'],
    ['phone', 'Téléphone', 'Écrit comme du texte.'],
    ['role', 'Fonction dans la structure', 'Fonction propre à la structure de la ligne.'],
    ['star', 'Étoile (contact principal)', 'Oui ou vide.'],
    ['sref', 'Structure (référence, identifiant ou nom)', 'Référence de l’onglet Structures, identifiant MATRICE, ou nom d’une structure (du fichier ou déjà dans MATRICE). Vide = contact sans structure. Une ligne par structure pour un contact rattaché à plusieurs structures.'],
    ['scp', 'Code postal de la structure', 'Facultatif : distingue deux structures du même nom dans MATRICE.'],
  ]},
  lieux: {titre: 'Salles et festivals', colonnes: [   // nom d'onglet : Excel interdit « / » (onglet « Salles / Festivals » demandé)
    ['sref', 'Structure (référence, identifiant ou nom) *', 'Structure à laquelle le lieu est rattaché (comme dans l’onglet Contacts).'],
    ['scp', 'Code postal de la structure', 'Facultatif.'],
    ['kind', 'Type', 'Festival, Salle ou Événement.'], ['name', 'Nom *', 'Obligatoire.'],
    ['date_start', 'Début', 'Date (jj/mm/aaaa).'], ['date_end', 'Fin', 'Date (jj/mm/aaaa).'], ['period', 'Période habituelle', 'ex. 2e week-end de juillet'],
    ['place', 'Lieu (si différent)', ''], ['city', 'Ville', ''], ['capacity', 'Jauge', 'Nombre entier.'],
    ['pricing', 'Payant ou gratuit', 'Payant, Gratuit ou Prix libre.'], ['price_avg', 'Prix moyen du billet (€)', 'Nombre.'], ['notes', 'Notes', ''],
  ]},
};
/** Lignes d'exemple du modèle (fictives) : reconnues et IGNORÉES si elles sont laissées dans le fichier */
export const EXEMPLES = {
  structures: [
    {ref: 'S1', name: 'Salle des Lucioles (exemple)', tags: 'Salle ; Scène de Musiques Actuelles', address: '3 rue des Lucioles', postal_code: '01000', city: 'Bourg-en-Bresse', department: '01', country: 'France', website: 'lucioles.example', generic_email: 'contact@lucioles.example', generic_phone: '04 74 00 00 00'},
    {ref: 'S2', name: 'Festival Vent d’Ouest (exemple)', tags: 'Festival', postal_code: '29200', city: 'Brest', department: '29', country: 'France', generic_email: 'bonjour@ventdouest.example'},
  ],
  contacts: [
    {first_name: 'Léa', last_name: 'Exemple', email: 'lea.exemple@lucioles.example', phone: '06 00 00 00 01', role: 'Programmation', star: 'Oui', sref: 'S1'},
    {first_name: 'Léa', last_name: 'Exemple', email: 'lea.exemple@lucioles.example', role: 'Direction artistique', sref: 'S2'},
    {first_name: 'Tom', last_name: 'Exemple', role: 'Régie générale', sref: 'S2'},
  ],
  lieux: [
    {sref: 'S1', kind: 'Salle', name: 'Salle des Lucioles (exemple)', city: 'Bourg-en-Bresse', capacity: '450', pricing: 'Payant', price_avg: '15'},
    {sref: 'S2', kind: 'Festival', name: 'Vent d’Ouest (exemple)', date_start: '09/07/2027', date_end: '11/07/2027', period: '2e week-end de juillet', city: 'Brest', capacity: '3000', pricing: 'Payant', price_avg: '25'},
  ],
};
/** Ligne identique à une ligne d'exemple du modèle (dates et nombres du tableur comparés en texte) */
export function estExemple(onglet, ligne){
  const t = v => v instanceof Date ? v.toISOString().slice(0, 10).split('-').reverse().join('/') : txt(v) ?? '';
  return (EXEMPLES[onglet] || []).some(ex => ONGLETS[onglet].colonnes.every(([k]) => t(ex[k]) === t(ligne[k])));
}
export const EVENT_KINDS = ['Festival', 'Salle', 'Événement'];   // = js/constants.js (vérifié par le test statique)
export const PRICING = ['Payant', 'Gratuit', 'Prix libre'];

export const MODES = {completer: 'Compléter les champs vides', mettre_a_jour: 'Mettre à jour les champs existants'};
export const STATUTS = {creation: 'Création', complement: 'Complément', doublon: 'Doublon (déjà à jour)', conflit: 'Conflit (valeur gardée)',
  mise_a_jour: 'Mise à jour', a_verifier: 'À vérifier', rejet: 'Rejetée'};

// ─────────────── Normalisation ───────────────
const INVISIBLES = /[​-‏‪-‮⁠﻿]/g;
/** Texte d'une cellule : espaces repliés, vide = null */
export const txt = v => { if (v == null) return null; const s = String(v).replace(INVISIBLES, '').replace(/\s+/g, ' ').trim(); return s || null; };
/** Adresse comparable : comme clean_email de la base (minuscules, espaces et invisibles retirés, point final retiré) */
export const mailKey = v => { const s = String(v ?? '').replace(/[\s​-‏‪-‮⁠﻿]/g, '').toLowerCase().replace(/\(.*\)$/, '').replace(/\.$/, ''); return s || null; };
/** Code postal comparable : sans espaces, en majuscules ; 4 chiffres (zéro perdu par un tableur) → 5 chiffres pour la France */
export const cpKey = (v, pays) => { let s = txt(v); if (!s) return null; s = s.replace(/\s/g, '').toUpperCase();
  if (/^\d{4}$/.test(s) && (!txt(pays) || /^france$/i.test(txt(pays)))) s = '0' + s; return s; };
const telKey = v => { const s = String(v ?? '').replace(/\D/g, ''); return s.replace(/^33(?=\d{9}$)/, '0') || null; };
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
/** Identifiant MATRICE : l'identifiant seul, ou trouvé dans un lien de fiche */
export const idOf = v => (UUID.exec(String(v ?? '')) || [])[0]?.toLowerCase() || null;
const oui = v => /^(oui|o|x|1|vrai|true|yes|y|★|\*)$/i.test(txt(v) || '');

/** Date d'une cellule : objet Date (tableur), jj/mm/aaaa, aaaa-mm-jj ; renvoie 'aaaa-mm-jj', null si vide, undefined si illisible */
export function dateOf(v){
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
  const s = txt(v); if (!s) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (m) return valid(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s); if (m) return valid(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  return undefined;
}
const valid = (y, mo, d) => { const t = new Date(Date.UTC(y, mo - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : undefined; };
/** Nombre d'une cellule (« 1 200,50 » accepté) ; null si vide, undefined si illisible */
export function numOf(v, entier = false){
  if (v == null || v === '') return null;
  if (typeof v === 'number') return entier && !Number.isInteger(v) ? undefined : v;
  const s = txt(v); if (!s) return null;
  const n = Number(s.replace(/[\s€]/g, '').replace(',', '.'));
  return Number.isFinite(n) && (!entier || Number.isInteger(n)) ? n : undefined;
}
/** Valeur d'une liste fermée, sans tenir compte des majuscules ni des accents ; undefined si hors liste */
const dansListe = (v, liste, norm) => { const s = txt(v); if (!s) return null; return liste.find(x => norm(x) === norm(s)); };

// ─────────────── Lecture des onglets (valeurs déjà extraites des cellules) ───────────────
/** En-tête reconnu → clé de colonne ; ignore « * », majuscules, accents, ponctuation finale */
export function colonnesDe(entetes, onglet, norm){
  const n = s => norm(String(s || '').replace(/\*/g, '')).replace(/[^a-z0-9€]+/g, ' ').trim();
  const defs = ONGLETS[onglet].colonnes;
  return entetes.map(h => { const k = n(h); if (!k) return null; const d = defs.find(([, lib]) => n(lib) === k); return d ? d[0] : null; });
}

// ─────────────── Plan d'import ───────────────
/**
 * fichier : {structures: [{ligne, ...valeurs}], contacts: [...], lieux: [...]} (valeurs par clé de colonne, cellules brutes)
 * base : {structures, contacts, contact_structures, structure_events} (tableaux de l'application)
 * options : {mode: 'completer'|'mettre_a_jour', typesConnus: string[], typesAcceptes: string[]}
 */
export function planImport(fichier, base, options, outils){
  const {mailOk, norm} = outils;
  const mode = options.mode === 'mettre_a_jour' ? 'mettre_a_jour' : 'completer';
  const nk = s => norm(txt(s) || '').replace(/\s+/g, ' ').trim();
  const typesConnus = new Set((options.typesConnus || []).map(nk)), typesAcceptes = new Set((options.typesAcceptes || []).map(nk));
  const lignes = [], ops = [];
  const R = (onglet, l, statut, nom, motif = '', details = []) => { const r = {onglet, ligne: l.ligne, statut, nom, motif, details, brut: l}; lignes.push(r); return r; };

  // ── index de la base ──
  const stById = new Map(base.structures.map(s => [String(s.id).toLowerCase(), s]));
  const stByName = new Map(); for (const s of base.structures){ const k = nk(s.name); if (!stByName.has(k)) stByName.set(k, []); stByName.get(k).push(s); }
  const ctById = new Map(base.contacts.map(c => [String(c.id).toLowerCase(), c]));
  const ctByMail = new Map(); for (const c of base.contacts) for (const m of new Set([mailKey(c.email), mailKey(c.email_2)].filter(Boolean))){ if (!ctByMail.has(m)) ctByMail.set(m, []); ctByMail.get(m).push(c); }
  const nomContact = c => nk([c.first_name, c.last_name].filter(Boolean).join(' ') || c.display_name);
  const ctByName = new Map(); for (const c of base.contacts){ for (const k of new Set([nomContact(c), nk(c.display_name)])){ if (!k) continue; if (!ctByName.has(k)) ctByName.set(k, []); ctByName.get(k).push(c); } }
  const genericMails = new Map(); for (const s of base.structures){ const m = mailKey(s.generic_email); if (m) genericMails.set(m, s.name); }
  const liens = new Map(base.contact_structures.map(l => [l.contact_id + '|' + l.structure_id, l]));
  const evByStruct = new Map(); for (const e of base.structure_events){ if (!evByStruct.has(e.structure_id)) evByStruct.set(e.structure_id, []); evByStruct.get(e.structure_id).push(e); }

  /** compare un champ : renvoie le détail et alimente le patch selon le mode */
  const champ = (patch, details, cle, libelle, avant, apres, egal = (a, b) => String(a ?? '') === String(b ?? '')) => {
    if (apres == null || apres === '') return 'rien';
    if (avant == null || avant === '' || (Array.isArray(avant) && !avant.length)){ patch[cle] = apres; details.push({champ: libelle, avant: '', apres, sort: 'ajouté'}); return 'ajout'; }
    if (egal(avant, apres)) return 'rien';
    if (mode === 'mettre_a_jour'){ patch[cle] = apres; details.push({champ: libelle, avant, apres, sort: 'mis à jour'}); return 'maj'; }
    details.push({champ: libelle, avant, apres, sort: 'gardé (conflit)'}); return 'conflit';
  };
  const statutDe = (sorts, cree) => cree ? 'creation' : sorts.includes('maj') ? 'mise_a_jour' : sorts.includes('conflit') ? 'conflit' : sorts.includes('ajout') ? 'complement' : 'doublon';

  // ══ 1. Structures ══
  const refs = new Map();   // référence du fichier (minuscules) → {cible: {id}|{cle}|null, ligne}
  const parNomFichier = new Map();   // nom normalisé → [{cible, nom, cp, ligne, motif}] (structure du fichier désignée par son nom)
  const notePar = (name, o) => { const k = nk(name); if (!k) return; if (!parNomFichier.has(k)) parNomFichier.set(k, []); parNomFichier.get(k).push(o); };
  const cleFichier = new Map();   // nom+CP → ligne déjà vue (doublon interne)
  const refCount = new Map(); for (const l of fichier.structures || []){ const r = txt(l.ref)?.toLowerCase(); if (r) refCount.set(r, (refCount.get(r) || 0) + 1); }
  let nNew = 0;
  for (const l of fichier.structures || []){
    const ref = txt(l.ref)?.toLowerCase(), name = txt(l.name), pays = txt(l.country);
    const bloque = (statut, motif) => { R('Structures', l, statut, name || '(sans nom)', motif); if (ref) refs.set(ref, {cible: null, ligne: l.ligne, motif});
      notePar(name, {cible: null, ligne: l.ligne, motif, cp: cpKey(l.postal_code, pays)}); };
    if (!name){ bloque('rejet', 'Nom manquant'); continue; }
    if (ref && refCount.get(ref) > 1){ bloque('a_verifier', `Référence « ${txt(l.ref)} » utilisée sur plusieurs lignes du fichier`); continue; }
    const gmail = txt(l.generic_email);
    if (gmail && !mailOk(gmail)){ bloque('rejet', `E-mail générique invalide : « ${gmail} »`); continue; }
    const tags = (txt(l.tags) || '').split(/[;,]/).map(txt).filter(Boolean);
    const nouveaux = tags.filter(t => !typesConnus.has(nk(t)) && !typesAcceptes.has(nk(t)));
    if (nouveaux.length){ bloque('a_verifier', `Type nouveau à valider : ${nouveaux.map(t => `« ${t} »`).join(', ')}`); continue; }
    const cp = cpKey(l.postal_code, pays);
    // rapprochement
    let st = null;
    const id = idOf(l.id);
    if (txt(l.id)){
      if (!id || !stById.has(id)){ bloque('a_verifier', `Identifiant MATRICE introuvable : « ${txt(l.id)} »`); continue; }
      // même fiche visée par deux lignes (relecture B2) : jamais deux écritures contradictoires
      if (cleFichier.has('id:' + id)){ bloque('a_verifier', `Même identifiant MATRICE que la ligne ${cleFichier.get('id:' + id)} du fichier`); continue; }
      cleFichier.set('id:' + id, l.ligne);
      st = stById.get(id);
    } else {
      const meme = stByName.get(nk(name)) || [];
      const cands = meme.filter(s => (cpKey(s.postal_code, s.country) || '') === (cp || ''));
      if (cands.length > 1){ bloque('a_verifier', `Correspondances multiples dans MATRICE (${cands.length} structures « ${name} »${cp ? ` ${cp}` : ''})`); continue; }
      if (!cands.length && meme.some(s => !cpKey(s.postal_code, s.country) || !cp)){
        bloque('a_verifier', `Homonymie : « ${name} » existe dans MATRICE ${cp ? 'sans code postal' : 'avec un code postal'} — ajoute l’identifiant MATRICE ou le code postal`); continue; }
      st = cands[0] || null;
      const kf = nk(name) + '|' + (cp || '');
      if (cleFichier.has(kf)){ bloque('a_verifier', `Même nom et même code postal que la ligne ${cleFichier.get(kf)} du fichier`); continue; }
      cleFichier.set(kf, l.ligne);
    }
    const dep = txt(l.department), depCode = dep && /^(\d{2,3}|2a|2b)$/i.test(dep) ? dep.toUpperCase() : null;
    const valeurs = {name, address: txt(l.address), postal_code: cp, city: txt(l.city), country: pays,
      department_code: depCode, department_name: dep && !depCode ? dep : null, website: txt(l.website), generic_email: mailKey(gmail), generic_phone: txt(l.generic_phone)};
    if (!st){
      const cle = 'S' + (++nNew), row = {...Object.fromEntries(Object.entries(valeurs).filter(([, v]) => v != null)), tags, country: pays || 'France'};
      ops.push({table: 'structures', op: 'insert', cle, valeurs: row, src: [['Structures', l.ligne]]});
      const r = R('Structures', l, 'creation', name, '', Object.entries(row).filter(([k]) => k !== 'name').map(([k, v]) => ({champ: k, avant: '', apres: Array.isArray(v) ? v.join(' ; ') : v, sort: 'ajouté'})));
      r.cle = cle; if (ref) refs.set(ref, {cible: {cle}, ligne: l.ligne, nom: name});
      notePar(name, {cible: {cle}, nom: name, cp, ligne: l.ligne});
      continue;
    }
    const patch = {}, details = [], sorts = [];
    const L = {name: 'Nom', address: 'Adresse', postal_code: 'Code postal', city: 'Ville', country: 'Pays', department_code: 'Département', department_name: 'Département',
      website: 'Site web', generic_email: 'E-mail générique', generic_phone: 'Téléphone générique'};
    for (const [k, v] of Object.entries(valeurs)){
      if (k === 'name' && !id) continue;   // retrouvée par son nom : rien à comparer
      const eq = k === 'postal_code' ? (a, b) => cpKey(a, st.country) === cpKey(b, pays) : k === 'generic_email' ? (a, b) => mailKey(a) === mailKey(b)
        : k === 'generic_phone' ? (a, b) => telKey(a) === telKey(b) : (a, b) => nk(a) === nk(b);
      sorts.push(champ(patch, details, k, L[k], st[k], v, eq));
    }
    const ajout = tags.filter(t => !(st.tags || []).some(x => nk(x) === nk(t)));
    if (ajout.length){ patch.tags = [...(st.tags || []), ...ajout]; details.push({champ: 'Type', avant: (st.tags || []).join(' ; '), apres: patch.tags.join(' ; '), sort: 'ajouté'}); sorts.push('ajout'); }
    const statut = statutDe(sorts, false);
    if (Object.keys(patch).length) ops.push({table: 'structures', op: 'update', id: st.id, patch, src: [['Structures', l.ligne]]});
    R('Structures', l, statut, st.name, '', details).id = st.id;
    if (ref) refs.set(ref, {cible: {id: st.id}, ligne: l.ligne, nom: st.name});
    notePar(name, {cible: {id: st.id}, nom: st.name, cp: cpKey(st.postal_code, st.country), ligne: l.ligne});
  }

  /** Structure visée par une ligne Contacts / Salles : {cible} ou {motif} */
  const structureVisee = (sref, scp) => {
    const s = txt(sref); if (!s) return {cible: null};
    const r = refs.get(s.toLowerCase());
    if (r) return r.cible ? {cible: r.cible, nom: r.nom} : {motif: `Structure de la ligne ${r.ligne} (onglet Structures) non importée${r.motif ? ` : ${r.motif}` : ''}`};
    const id = idOf(s);
    if (id) return stById.has(id) ? {cible: {id}, nom: stById.get(id).name} : {motif: `Structure introuvable (identifiant « ${s} »)`};
    let c = stByName.get(nk(s)) || [];
    const cp = cpKey(scp);
    if (cp) c = c.filter(x => cpKey(x.postal_code, x.country) === cp);
    // structures de l'onglet Structures désignées par leur NOM (sans la référence) : cibles ajoutées, sans doublon
    const cibles = new Map(c.map(x => [cibleCle({id: x.id}), {cible: {id: x.id}, nom: x.name}]));
    let bloquee = null;
    for (const f of parNomFichier.get(nk(s)) || []) if (!cp || f.cp === cp){ if (f.cible) cibles.set(cibleCle(f.cible), {cible: f.cible, nom: f.nom}); else bloquee ||= f; }
    if (bloquee && cibles.size <= 1) return {motif: `Structure « ${s} » de la ligne ${bloquee.ligne} (onglet Structures) non importée${bloquee.motif ? ` : ${bloquee.motif}` : ''}`};
    if (cibles.size === 1) return [...cibles.values()][0];
    if (cibles.size > 1) return {motif: `Structure ambiguë : ${cibles.size} structures « ${s} » (fichier et MATRICE) — précise le code postal ou utilise la référence`};
    return {motif: `Structure introuvable : « ${s} » (ni référence de l’onglet Structures, ni structure de MATRICE)`};
  };
  const cibleCle = c => c ? (c.id ? 'id:' + c.id : 'cle:' + c.cle) : null;

  // ══ 2. Contacts (plusieurs lignes = une seule fiche, un rattachement par ligne) ══
  const groupes = new Map();
  for (const l of fichier.contacts || []){
    const prenom = txt(l.first_name), nom = txt(l.last_name), mail = txt(l.email);
    const nomAff = [prenom, nom].filter(Boolean).join(' ');
    if (!nomAff && !txt(l.id)){ R('Contacts', l, 'rejet', mail || '(sans nom)', 'Prénom ou nom manquant'); continue; }
    if (mail && !mailOk(mail)){ R('Contacts', l, 'rejet', nomAff, `E-mail invalide : « ${mail} »`); continue; }
    const k = txt(l.id) ? 'id:' + (idOf(l.id) || txt(l.id)) : mail ? 'm:' + mailKey(mail) : 'n:' + nk(nomAff);
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push({l, prenom, nom, nomAff, mail: mailKey(mail)});
  }
  const fichierMails = new Map(); for (const l of fichier.structures || []){ const m = mailKey(txt(l.generic_email)); if (m) fichierMails.set(m, txt(l.name)); }
  let nNewC = 0;
  for (const [k, rows] of groupes){
    const premier = rows[0], ref = rows.find(r => r.nomAff) || premier;
    const bloqueTout = (statut, motif) => rows.forEach(r => R('Contacts', r.l, statut, r.nomAff || r.mail || '', motif));
    // structures visées, ligne par ligne
    const visees = rows.map(r => ({...r, ...structureVisee(r.l.sref, r.l.scp)}));
    const valides = visees.filter(v => !v.motif);
    // identité
    let ct = null;
    if (k.startsWith('id:')){
      const id = idOf(premier.l.id);
      if (!id || !ctById.has(id)){ bloqueTout('a_verifier', `Identifiant MATRICE introuvable : « ${txt(premier.l.id)} »`); continue; }
      ct = ctById.get(id);
    } else if (k.startsWith('m:')){
      const m = premier.mail;
      const noms = new Set(rows.map(r => nk(r.nomAff)).filter(Boolean));
      if (noms.size > 1){ bloqueTout('a_verifier', `Adresse partagée : « ${m} » est donnée pour des noms différents dans le fichier`); continue; }
      if (genericMails.has(m) || fichierMails.has(m)){ bloqueTout('a_verifier', `Adresse générique de la structure « ${genericMails.get(m) || fichierMails.get(m)} » : pas une adresse nominative`); continue; }
      const cs = ctByMail.get(m) || [];
      if (cs.length > 1){ bloqueTout('a_verifier', `Adresse partagée par ${cs.length} contacts dans MATRICE`); continue; }
      ct = cs[0] || null;
      if (!ct && ref.nomAff){
        const homo = (ctByName.get(nk(ref.nomAff)) || []);
        if (homo.length){ bloqueTout('a_verifier', `Homonymie : « ${ref.nomAff} » existe déjà dans MATRICE avec une autre adresse${homo.length > 1 ? ` (${homo.length} contacts)` : ''}`); continue; }
      }
    } else {
      // sans e-mail ni identifiant : un nom et au moins un rattachement
      if (!valides.some(v => v.cible)){
        rows.forEach((r, i) => R('Contacts', r.l, visees[i].motif ? 'a_verifier' : 'rejet', r.nomAff, visees[i].motif || 'Contact sans e-mail ni identifiant : un nom et une structure sont obligatoires'));
        continue; }
      // même nom qu'un contact du fichier qui a un e-mail ou un identifiant (relecture B1) : jamais deux fiches pour une personne
      const autre = [...groupes].find(([k2, rs]) => k2 !== k && !k2.startsWith('n:') && rs.some(r => nk(r.nomAff) === nk(ref.nomAff)));
      if (autre){ bloqueTout('a_verifier', `Même nom que la ligne ${autre[1].find(r => nk(r.nomAff) === nk(ref.nomAff)).l.ligne} du fichier (avec ${autre[0].startsWith('id:') ? 'identifiant' : 'e-mail'}) : répète son e-mail ou son identifiant sur cette ligne`); continue; }
      if (new Set(valides.filter(v => v.cible).map(v => cibleCle(v.cible))).size > 1){
        bloqueTout('a_verifier', `Homonymie possible dans le fichier : « ${ref.nomAff} » sans e-mail sur plusieurs structures — ajoute son e-mail ou son identifiant`); continue; }
      const homo = ctByName.get(nk(ref.nomAff)) || [];
      const lies = homo.filter(c => valides.some(v => v.cible?.id && liens.has(c.id + '|' + v.cible.id)));
      if (lies.length === 1 && homo.length === 1) ct = lies[0];
      else if (homo.length){ bloqueTout('a_verifier', `Homonymie : « ${ref.nomAff} » existe déjà dans MATRICE${lies.length ? '' : ' (autre structure)'} — ajoute son e-mail ou son identifiant`); continue; }
    }
    // valeurs de la fiche (premières valeurs non vides du groupe)
    const val = key => rows.map(r => txt(r.l[key])).find(Boolean) || null;
    const prenom = val('first_name'), nom = val('last_name'), tel = val('phone'), etoile = rows.some(r => oui(r.l.star));
    const mail = rows.map(r => r.mail).find(Boolean) || null;
    let cleC = null, details = [], sorts = [], cree = false;
    if (!ct){
      if (!valides.length && visees.length){ visees.forEach(v => R('Contacts', v.l, 'a_verifier', v.nomAff, v.motif)); continue; }
      cleC = 'C' + (++nNewC); cree = true;
      const valeurs = {first_name: prenom, last_name: nom, display_name: [prenom, nom].filter(Boolean).join(' '), email: mail, phone: tel, roles: etoile ? ['★'] : []};
      ops.push({table: 'contacts', op: 'insert', cle: cleC, valeurs: Object.fromEntries(Object.entries(valeurs).filter(([, v]) => v != null)), src: valides.map(v => ['Contacts', v.l.ligne])});
      details = [['Prénom', prenom], ['Nom', nom], ['E-mail', mail], ['Téléphone', tel], ['Étoile', etoile ? '★' : null]].filter(([, v]) => v).map(([c, v]) => ({champ: c, avant: '', apres: v, sort: 'ajouté'}));
    } else {
      const patch = {};
      sorts.push(champ(patch, details, 'first_name', 'Prénom', ct.first_name, prenom, (a, b) => nk(a) === nk(b)));
      sorts.push(champ(patch, details, 'last_name', 'Nom', ct.last_name, nom, (a, b) => nk(a) === nk(b)));
      const ailleurs = k.startsWith('id:') && mail ? (ctByMail.get(mail) || []).filter(c => c.id !== ct.id) : [];
      if (ailleurs.length || (mail && genericMails.has(mail))){
        bloqueTout('a_verifier', ailleurs.length ? `Adresse « ${mail} » déjà portée par ${ailleurs.map(c => `« ${c.display_name} »`).join(', ')} dans MATRICE` : `Adresse générique de la structure « ${genericMails.get(mail)} » : pas une adresse nominative`); continue; }
      if (k.startsWith('id:') && mail && mail !== mailKey(ct.email) && mail !== mailKey(ct.email_2))
        sorts.push(champ(patch, details, 'email', 'E-mail', ct.email, mail, (a, b) => mailKey(a) === mailKey(b)));
      if (tel && telKey(tel) !== telKey(ct.phone) && telKey(tel) !== telKey(ct.phone_2)) sorts.push(champ(patch, details, 'phone', 'Téléphone', ct.phone, tel, (a, b) => telKey(a) === telKey(b)));
      if (etoile && !(ct.roles || []).includes('★')){ patch.roles = [...(ct.roles || []), '★']; details.push({champ: 'Étoile', avant: '', apres: '★', sort: 'ajouté'}); sorts.push('ajout'); }
      if (patch.first_name !== undefined || patch.last_name !== undefined){
        const dn = [patch.first_name ?? ct.first_name, patch.last_name ?? ct.last_name].filter(Boolean).join(' ');
        if (dn && dn !== ct.display_name && (mode === 'mettre_a_jour' || !txt(ct.display_name))) patch.display_name = dn;
      }
      if (Object.keys(patch).length) ops.push({table: 'contacts', op: 'update', id: ct.id, patch, src: valides.map(v => ['Contacts', v.l.ligne])});
    }
    const cibleContact = ct ? {id: ct.id} : {cle: cleC};
    // rattachements : une ligne = une structure (fonction propre à chacune)
    const vus = new Map();
    visees.forEach((v, i) => {
      const nomL = ct ? ct.display_name : v.nomAff;
      if (v.motif){ R('Contacts', v.l, 'a_verifier', nomL, v.motif); return; }
      const d = i === 0 ? [...details] : [], s = i === 0 ? [...sorts] : [];
      const role = txt(v.l.role);
      if (v.cible){
        const kc = cibleCle(v.cible);
        if (vus.has(kc)){
          const autre = vus.get(kc);
          if (role && autre.role && nk(role) !== nk(autre.role)){ R('Contacts', v.l, 'a_verifier', nomL, `Même structure que la ligne ${autre.ligne} avec une autre fonction`); return; }
          R('Contacts', v.l, 'doublon', nomL, `Même rattachement que la ligne ${autre.ligne}`); return;
        }
        vus.set(kc, {ligne: v.l.ligne, role});
        const lien = ct && v.cible.id ? liens.get(ct.id + '|' + v.cible.id) : null;
        if (!lien){
          ops.push({table: 'contact_structures', op: 'insert', contact: cibleContact, structure: v.cible, valeurs: role ? {role} : {}, src: [['Contacts', v.l.ligne]]});
          d.push({champ: 'Rattachement', avant: '', apres: v.nom + (role ? ` (${role})` : ''), sort: 'ajouté'}); s.push('ajout');
        } else if (role){
          const actuel = lien.role || (ct.roles || []).filter(r => r !== '★').join(', ');
          if (!lien.role && nk(actuel) === nk(role)) { /* même fonction que celle du contact : rien */ }
          else { const p = {}; const r = champ(p, d, 'role', `Fonction (${v.nom})`, lien.role, role, (a, b) => nk(a) === nk(b)); s.push(r);
            if (p.role) ops.push({table: 'contact_structures', op: 'update', contact: cibleContact, structure: v.cible, patch: {role: p.role}, src: [['Contacts', v.l.ligne]]}); }
        }
      }
      // contact créé : chaque ligne crée la fiche (1re) ou un nouveau rattachement ; contact existant : selon ce qui change
      const r = R('Contacts', v.l, cree ? 'creation' : statutDe(s, false), nomL, '', d);
      r.contact = cibleContact;
    });
  }

  // ══ 3. Salles / Festivals ══
  const vusEv = new Map(); let nNewE = 0;
  for (const l of fichier.lieux || []){
    const name = txt(l.name);
    if (!name){ R('Salles / Festivals', l, 'rejet', '(sans nom)', 'Nom manquant'); continue; }
    const kind = dansListe(l.kind, EVENT_KINDS, nk), pricing = dansListe(l.pricing, PRICING, nk);
    if (kind === undefined){ R('Salles / Festivals', l, 'rejet', name, `Type inconnu : « ${txt(l.kind)} » (Festival, Salle ou Événement)`); continue; }
    if (pricing === undefined){ R('Salles / Festivals', l, 'rejet', name, `« Payant ou gratuit » inconnu : « ${txt(l.pricing)} »`); continue; }
    const ds = dateOf(l.date_start), de = dateOf(l.date_end), cap = numOf(l.capacity, true), prix = numOf(l.price_avg);
    const bad = [[ds, 'Début', l.date_start], [de, 'Fin', l.date_end], [cap, 'Jauge', l.capacity], [prix, 'Prix moyen', l.price_avg]].find(([v]) => v === undefined);
    if (bad){ R('Salles / Festivals', l, 'rejet', name, `${bad[1]} illisible : « ${txt(bad[2] instanceof Date ? '' : bad[2])} »`); continue; }
    if (ds && de && de < ds){ R('Salles / Festivals', l, 'rejet', name, 'Fin avant le début'); continue; }
    if (!txt(l.sref)){ R('Salles / Festivals', l, 'rejet', name, 'Structure manquante (chaque salle ou festival est rattaché à une structure)'); continue; }
    const v = structureVisee(l.sref, l.scp);
    if (v.motif){ R('Salles / Festivals', l, 'a_verifier', name, v.motif); continue; }
    const kv = cibleCle(v.cible) + '|' + nk(name);
    if (vusEv.has(kv)){ R('Salles / Festivals', l, 'a_verifier', name, `Même structure et même nom que la ligne ${vusEv.get(kv)} du fichier`); continue; }
    vusEv.set(kv, l.ligne);
    const valeurs = {kind, name, date_start: ds, date_end: de, period: txt(l.period), place: txt(l.place), city: txt(l.city), capacity: cap, pricing, price_avg: prix, notes: txt(l.notes)};
    const existants = v.cible.id ? (evByStruct.get(v.cible.id) || []).filter(e => nk(e.name) === nk(name)) : [];
    if (existants.length > 1){ R('Salles / Festivals', l, 'a_verifier', name, `Correspondances multiples : ${existants.length} lieux « ${name} » dans cette structure`); continue; }
    if (!existants.length){
      const row = Object.fromEntries(Object.entries(valeurs).filter(([, x]) => x != null));
      ops.push({table: 'structure_events', op: 'insert', cle: 'E' + (++nNewE), structure: v.cible, valeurs: row, src: [['Salles / Festivals', l.ligne]]});
      R('Salles / Festivals', l, 'creation', name, '', [{champ: 'Structure', avant: '', apres: v.nom, sort: 'ajouté'},
        ...Object.entries(row).filter(([x]) => x !== 'name').map(([x, y]) => ({champ: x, avant: '', apres: y, sort: 'ajouté'}))]);
      continue;
    }
    const e = existants[0], patch = {}, details = [], sorts = [];
    const LIB = {kind: 'Type', date_start: 'Début', date_end: 'Fin', period: 'Période habituelle', place: 'Lieu', city: 'Ville', capacity: 'Jauge', pricing: 'Payant ou gratuit', price_avg: 'Prix moyen', notes: 'Notes'};
    for (const [x, y] of Object.entries(valeurs)){ if (x === 'name') continue;
      const eq = ['capacity', 'price_avg'].includes(x) ? (a, b) => Number(a) === Number(b) : ['date_start', 'date_end'].includes(x) ? (a, b) => String(a).slice(0, 10) === String(b) : (a, b) => nk(a) === nk(b);
      sorts.push(champ(patch, details, x, LIB[x], e[x], y, eq)); }
    if (Object.keys(patch).length) ops.push({table: 'structure_events', op: 'update', id: e.id, patch, src: [['Salles / Festivals', l.ligne]]});
    R('Salles / Festivals', l, statutDe(sorts, false), name, '', details).id = e.id;
  }

  const bilan = {};
  for (const r of lignes){ bilan[r.onglet] ||= {}; bilan[r.onglet][r.statut] = (bilan[r.onglet][r.statut] || 0) + 1; }
  return {lignes, ops, bilan, mode};
}

/** Lignes laissées hors de l'import (rejetées ou à vérifier), avec leur motif — fichier « lignes rejetées » */
export const lignesRejetees = plan => plan.lignes.filter(r => r.statut === 'rejet' || r.statut === 'a_verifier');
/** Types de structure du fichier absents de MATRICE (à valider un par un dans la prévisualisation) */
export function typesNouveaux(fichier, typesConnus, norm){
  const nk = s => norm(txt(s) || '').replace(/\s+/g, ' ').trim(), connus = new Set(typesConnus.map(nk)), out = new Map();
  for (const l of fichier.structures || []) for (const t of (txt(l.tags) || '').split(/[;,]/).map(txt).filter(Boolean)) if (!connus.has(nk(t)) && !out.has(nk(t))) out.set(nk(t), t);
  return [...out.values()];
}

/**
 * (01/12/2026) État de la synchronisation Brevo d'un contact écrit par l'import, lu sur sa fiche (brevo_at, brevo_error posés par
 * brevo-sync, déclenché par la base — aucune action manuelle) : « synchronisé », « en attente » (pas encore de réponse depuis le
 * début du lot), « échec » (message de Brevo) ; sans aucune adresse : non concerné.
 */
export const etatBrevo = (c, depuis) => !c?.email && !c?.email_2 ? 'sans e-mail (non concerné)'
  : c.brevo_at && c.brevo_at >= depuis ? (c.brevo_error ? 'échec' : 'synchronisé') : 'en attente';

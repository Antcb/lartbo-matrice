/**
 * (v1.81, Partie I priorité 01 — demandes d'Anthony du 01/12 et du 02/12/2026) Import Excel des structures, contacts et salles / festivals :
 * règles SANS état ni réseau (aucun import : testées telles quelles par tests/static/import-regles.mjs, données fictives).
 * L'écran, la lecture du fichier et les écritures sont dans js/import.js ; le modèle (.xlsx) dans js/import-xlsx.js.
 *
 * Format du fichier (02/12) : UNE feuille, une ligne par structure avec ses blocs « Contact N » et « Salle ou festival N » (fin de ce
 * module : COLS_STRUCTURE, BLOCS, fichierDeFeuille, rangeesTransfert) ; fichierDeFeuille la traduit en lignes internes
 * {structures, contacts, lieux} reliées par une référence automatique, lues par planImport.
 * planImport(fichier, base, options) → {lignes, ops, bilan} : ce que l'import ferait, AVANT toute écriture.
 *  - Rapprochement : structure = nom + code postal normalisés ; contact = adresse e-mail nominative normalisée (transfert :
 *    réf. transfert + adresse et nom, ou nom et structure) ; contact sans e-mail = créé s'il a un nom et un rattachement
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

export const EVENT_KINDS = ['Festival', 'Salle', 'Événement'];   // = js/constants.js (vérifié par le test statique)
export const PRICING = ['Payant', 'Gratuit', 'Prix libre'];
export const LIEU_CONFIGS = [['interieur', 'Intérieur'], ['plein_air', 'Plein air'], ['mixte', 'Mixte']];   // = js/constants.js (chantier v2, §40 ; vérifié par le test statique)

export const MODES = {completer: 'Compléter les champs vides', mettre_a_jour: 'Mettre à jour les champs existants'};
export const STATUTS = {creation: 'Création', complement: 'Complément', doublon: 'Déjà à jour', conflit: 'Conflit (valeur gardée)',
  mise_a_jour: 'Mise à jour', a_verifier: 'À vérifier', rejet: 'Rejetée'};
/** Éléments du bilan (02/12) : un contact est compté UNE fois (sa fiche), ses rattachements à part */
export const ELEMENTS = ['Structures', 'Contacts (fiches)', 'Rattachements', 'Salles / Festivals'];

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
  const libAdmin = new Map((options.admin || []).map(([k, l]) => [k, l]));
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
  // (02/12) transfert : réf. de la structure d'origine (colonne technique masquée) ; plusieurs réf. pour un même nom + CP =
  // structures DISTINCTES de l'espace d'origine (jamais fusionnées), chacune avec ses contacts et lieux
  const strefsDe = new Map(); for (const l of fichier.structures || []){ const r = txt(l.stref); if (!r || !txt(l.name)) continue;
    const k = nk(l.name) + '|' + (cpKey(l.postal_code, txt(l.country)) || ''); if (!strefsDe.has(k)) strefsDe.set(k, new Set()); strefsDe.get(k).add(r.toLowerCase()); }
  const stByRef = new Map(); for (const s of base.structures){ const r = txt(s.transfert_ref)?.toLowerCase(); if (r){ if (!stByRef.has(r)) stByRef.set(r, []); stByRef.get(r).push(s); } }
  let nNew = 0;
  for (const l of fichier.structures || []){
    const ref = txt(l.ref)?.toLowerCase(), name = txt(l.name), pays = txt(l.country);
    const bloque = (statut, motif) => { R('Structures', l, statut, name || '(sans nom)', motif); if (ref) refs.set(ref, {cible: null, ligne: l.ligne, motif});
      notePar(name, {cible: null, ligne: l.ligne, motif, cp: cpKey(l.postal_code, pays)}); };
    if (!name){ bloque('rejet', 'Nom manquant'); continue; }
    if (ref && refCount.get(ref) > 1){ bloque('a_verifier', `Référence « ${txt(l.ref)} » utilisée sur plusieurs lignes du fichier`); continue; }
    if (Array.isArray(l.stref_incoherent)){ bloque('a_verifier', `Réf. transfert de structure incohérente : même réf. avec des champs différents sur les lignes ${l.stref_incoherent.join(', ')} — chaque structure doit avoir sa propre réf. (ou la retirer)`); continue; }
    const gmail = txt(l.generic_email);
    if (gmail && !mailOk(gmail)){ bloque('rejet', `E-mail générique invalide : « ${gmail} »`); continue; }
    const tags = (txt(l.tags) || '').split(/[;,]/).map(txt).filter(Boolean);
    const stref = txt(l.stref)?.toLowerCase() || null;
    const cap1 = numOf(l.capacity_1, true), cap2 = numOf(l.capacity_2, true), lat = numOf(l.lat), lng = numOf(l.lng);
    const illisible = [[cap1, 'Jauge 1', l.capacity_1], [cap2, 'Jauge 2', l.capacity_2], [lat, 'Latitude', l.lat], [lng, 'Longitude', l.lng]].find(([v]) => v === undefined);
    if (illisible){ bloque('rejet', `${illisible[1]} illisible : « ${txt(illisible[2])} »`); continue; }
    const admin = Object.fromEntries(Object.entries(l).filter(([k, v]) => k.startsWith('adm_') && txt(v)).map(([k, v]) => [k.slice(4), txt(v instanceof Date ? v.toISOString().slice(0, 10) : v)]));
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
    } else if (stref && stByRef.has(stref)){
      // déjà transférée : retrouvée par sa réf. (rejeu sans doublon, même entre structures identiques)
      const parRef = stByRef.get(stref);
      if (parRef.length > 1){ bloque('a_verifier', `Réf. transfert portée par ${parRef.length} structures dans MATRICE`); continue; }
      st = parRef[0];
    } else {
      const meme = stByName.get(nk(name)) || [];
      const cands = meme.filter(s => (cpKey(s.postal_code, s.country) || '') === (cp || ''));
      const kf0 = nk(name) + '|' + (cp || ''), soeurs = stref ? strefsDe.get(kf0)?.size || 0 : 0;
      if (stref && cands.length && (soeurs > 1 || cands.some(c => txt(c.transfert_ref) && txt(c.transfert_ref).toLowerCase() !== stref))){
        bloque('a_verifier', soeurs > 1 ? `Rapprochement ambigu : ${soeurs} structures « ${name} »${cp ? ` ${cp}` : ''} distinctes dans le fichier, ${cands.length} déjà dans MATRICE`
          : `Rapprochement ambigu : la structure « ${name} » de MATRICE vient d’une autre structure transférée`); continue; }
      if (cands.length > 1){ bloque('a_verifier', `Correspondances multiples dans MATRICE (${cands.length} structures « ${name} »${cp ? ` ${cp}` : ''})`); continue; }
      if (!cands.length && meme.some(s => !cpKey(s.postal_code, s.country) || !cp)){
        bloque('a_verifier', `Homonymie : « ${name} » existe dans MATRICE ${cp ? 'sans code postal' : 'avec un code postal'} — ajoute l’identifiant MATRICE ou le code postal`); continue; }
      st = cands[0] || null;
      const kf = nk(name) + '|' + (cp || '') + (stref ? '|' + stref : '');   // réf. différentes = structures distinctes
      if (cleFichier.has(kf)){ bloque('a_verifier', `Même nom et même code postal que la ligne ${cleFichier.get(kf)} du fichier`); continue; }
      cleFichier.set(kf, l.ligne);
    }
    const dep = txt(l.department), depCode = dep && /^(\d{2,3}|2a|2b)$/i.test(dep) ? dep.toUpperCase() : null;
    const valeurs = {name, address: txt(l.address), postal_code: cp, city: txt(l.city), country: pays,
      department_code: depCode, department_name: dep && !depCode ? dep : null, website: txt(l.website), generic_email: mailKey(gmail), generic_phone: txt(l.generic_phone),
      // (02/12) colonnes du transfert (absentes du modèle vierge) : notes, jauges, tarification, région, coordonnées
      notes: txt(l.notes), capacity_1: cap1, capacity_2: cap2, pricing: txt(l.pricing), region: txt(l.region), lat, lng};
    if (!st){
      const cle = 'S' + (++nNew), row = {...Object.fromEntries(Object.entries(valeurs).filter(([, v]) => v != null)), tags, country: pays || 'France',
        ...(Object.keys(admin).length ? {admin} : {}), ...(stref ? {transfert_ref: stref} : {})};
      ops.push({table: 'structures', op: 'insert', cle, valeurs: row, src: [['Structures', l.ligne]]});
      const r = R('Structures', l, 'creation', name, '', Object.entries(row).filter(([k]) => !['name', 'transfert_ref', 'admin'].includes(k)).map(([k, v]) => ({champ: k, avant: '', apres: Array.isArray(v) ? v.join(' ; ') : v, sort: 'ajouté'}))
        .concat(Object.entries(row.admin || {}).map(([k, v]) => ({champ: 'Administratif — ' + (libAdmin.get(k) || k), avant: '', apres: v, sort: 'ajouté'}))));
      r.cle = cle; if (ref) refs.set(ref, {cible: {cle}, ligne: l.ligne, nom: name});
      notePar(name, {cible: {cle}, nom: name, cp, ligne: l.ligne});
      continue;
    }
    const patch = {}, details = [], sorts = [];
    const L = {name: 'Nom', address: 'Adresse', postal_code: 'Code postal', city: 'Ville', country: 'Pays', department_code: 'Département', department_name: 'Département',
      website: 'Site web', generic_email: 'E-mail générique', generic_phone: 'Téléphone générique', notes: 'Notes', capacity_1: 'Jauge 1', capacity_2: 'Jauge 2',
      pricing: 'Tarification', region: 'Région', lat: 'Latitude', lng: 'Longitude'};
    for (const [k, v] of Object.entries(valeurs)){
      if (k === 'name' && !id) continue;   // retrouvée par son nom : rien à comparer
      const eq = k === 'postal_code' ? (a, b) => cpKey(a, st.country) === cpKey(b, pays) : k === 'generic_email' ? (a, b) => mailKey(a) === mailKey(b)
        : k === 'generic_phone' ? (a, b) => telKey(a) === telKey(b) : ['capacity_1', 'capacity_2', 'lat', 'lng'].includes(k) ? (a, b) => Number(a) === Number(b) : (a, b) => nk(a) === nk(b);
      sorts.push(champ(patch, details, k, L[k], st[k], v, eq));
    }
    // informations administratives (transfert) : complétées clé par clé, comme les autres champs
    if (Object.keys(admin).length){ const a = {...(st.admin || {})}; let change = false;
      for (const [k, v] of Object.entries(admin)){ const p = {}; sorts.push(champ(p, details, k, 'Administratif — ' + (libAdmin.get(k) || k), st.admin?.[k], v, (x, y) => nk(x) === nk(y)));
        if (p[k] !== undefined){ a[k] = p[k]; change = true; } }
      if (change) patch.admin = a; }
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
    if (r) return r.cible ? {cible: r.cible, nom: r.nom} : {motif: `Structure de la ligne ${r.ligne} non importée${r.motif ? ` : ${r.motif}` : ''}`};
    const id = idOf(s);
    if (id) return stById.has(id) ? {cible: {id}, nom: stById.get(id).name} : {motif: `Structure introuvable (identifiant « ${s} »)`};
    let c = stByName.get(nk(s)) || [];
    const cp = cpKey(scp);
    if (cp) c = c.filter(x => cpKey(x.postal_code, x.country) === cp);
    // structures de l'onglet Structures désignées par leur NOM (sans la référence) : cibles ajoutées, sans doublon
    const cibles = new Map(c.map(x => [cibleCle({id: x.id}), {cible: {id: x.id}, nom: x.name}]));
    let bloquee = null;
    for (const f of parNomFichier.get(nk(s)) || []) if (!cp || f.cp === cp){ if (f.cible) cibles.set(cibleCle(f.cible), {cible: f.cible, nom: f.nom}); else bloquee ||= f; }
    if (bloquee && cibles.size <= 1) return {motif: `Structure « ${s} » de la ligne ${bloquee.ligne} non importée${bloquee.motif ? ` : ${bloquee.motif}` : ''}`};
    if (cibles.size === 1) return [...cibles.values()][0];
    if (cibles.size > 1) return {motif: `Structure ambiguë : ${cibles.size} structures « ${s} » (fichier et MATRICE) — précise le code postal ou utilise la référence`};
    return {motif: `Structure introuvable : « ${s} » (ni référence de l’onglet Structures, ni structure de MATRICE)`};
  };
  const cibleCle = c => c ? (c.id ? 'id:' + c.id : 'cle:' + c.cle) : null;

  // ══ 2. Contacts (plusieurs lignes = une seule fiche, un rattachement par ligne) ══
  // bilan (02/12) : fiche comptée une fois par personne ; un rattachement par ligne qui vise une structure
  const compteur = {fiches: {}, liens: {}}, F = st => { compteur.fiches[st] = (compteur.fiches[st] || 0) + 1; }, LK = st => { compteur.liens[st] = (compteur.liens[st] || 0) + 1; };
  const groupes = new Map();
  for (const l of fichier.contacts || []){
    const prenom = txt(l.first_name), nom = txt(l.last_name), mail = txt(l.email);
    const nomAff = [prenom, nom].filter(Boolean).join(' ');
    const rejet = motif => { R('Contacts', l, 'rejet', nomAff || mail || '(sans nom)', motif); F('rejet'); if (txt(l.sref)) LK('rejet'); };
    if (!nomAff && !txt(l.id)){ rejet('Prénom ou nom manquant'); continue; }
    if (mail && !mailOk(mail)){ rejet(`E-mail invalide : « ${mail} »`); continue; }
    if (txt(l.email_2) && !mailOk(txt(l.email_2))){ rejet(`E-mail 2 invalide : « ${txt(l.email_2)} »`); continue; }
    // (02/12) réf. transfert (colonne technique écrite par l'export de transfert) : une personne de l'espace d'origine = un groupe,
    // même sans e-mail ou avec une adresse partagée par plusieurs personnes ; jamais lue comme un identifiant de cet espace
    const k = txt(l.id) ? 'id:' + (idOf(l.id) || txt(l.id)) : txt(l.tref) ? 't:' + txt(l.tref).toLowerCase() : mail ? 'm:' + mailKey(mail) : 'n:' + nk(nomAff);
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push({l, prenom, nom, nomAff, mail: mailKey(mail)});
  }
  const fichierMails = new Map(); for (const l of fichier.structures || []){ const m = mailKey(txt(l.generic_email)); if (m) fichierMails.set(m, txt(l.name)); }
  let nNewC = 0;
  for (const [k, rows] of groupes){
    const premier = rows[0], ref = rows.find(r => r.nomAff) || premier;
    const bloqueTout = (statut, motif) => { rows.forEach(r => { R('Contacts', r.l, statut, r.nomAff || r.mail || '', motif); if (txt(r.l.sref)) LK(statut); }); F(statut); };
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
    } else if (k.startsWith('t:')){
      // (02/12) transfert : retrouvé par son adresse ET son nom (adresse partagée par plusieurs personnes : chacune garde sa fiche),
      // sinon, sans adresse, par son nom ET l'une de ses structures (ou, sans structure, un seul homonyme sans aucune structure)
      // réf. transfert incohérente (bloc ou ligne copié puis modifié à la main) : jamais deux personnes fondues en une fiche
      const nomsT = new Set(rows.map(r => nk(r.nomAff)).filter(Boolean)), mailsT = new Set(rows.map(r => r.mail).filter(Boolean));
      if (nomsT.size > 1 || mailsT.size > 1){ bloqueTout('a_verifier', `Réf. transfert incohérente : ${nomsT.size > 1 ? 'noms différents' : 'adresses différentes'} sur les lignes ${rows.map(r => r.l.ligne).join(', ')} — chaque personne doit avoir sa propre réf. (ou la retirer)`); continue; }
      const m = rows.map(r => r.mail).find(Boolean) || null;
      if (m && (genericMails.has(m) || fichierMails.has(m))){ bloqueTout('a_verifier', `Adresse générique de la structure « ${genericMails.get(m) || fichierMails.get(m)} » : pas une adresse nominative`); continue; }
      const memeNom = c => nomContact(c) === nk(ref.nomAff) || nk(c.display_name) === nk(ref.nomAff);
      if (m){
        const cs = ctByMail.get(m) || [], meme = cs.filter(memeNom);
        if (meme.length === 1) ct = meme[0];
        else if (meme.length > 1){ bloqueTout('a_verifier', `${meme.length} contacts « ${ref.nomAff} » avec l’adresse « ${m} » dans MATRICE`); continue; }
        else if (cs.length){ bloqueTout('a_verifier', `Adresse « ${m} » déjà portée par ${cs.map(c => `« ${c.display_name} »`).join(', ')} dans MATRICE (autre nom)`); continue; }
        else { const homo = ctByName.get(nk(ref.nomAff)) || [];
          if (homo.length){ bloqueTout('a_verifier', `Homonymie : « ${ref.nomAff} » existe déjà dans MATRICE avec une autre adresse${homo.length > 1 ? ` (${homo.length} contacts)` : ''}`); continue; } }
      } else {
        const homo = ctByName.get(nk(ref.nomAff)) || [];
        const cibles = valides.filter(v => v.cible?.id);
        const lies = homo.filter(c => cibles.some(v => liens.has(c.id + '|' + v.cible.id)));
        const libres = homo.filter(c => !base.contact_structures.some(x => x.contact_id === c.id));
        if (lies.length === 1) ct = lies[0];
        else if (lies.length > 1){ bloqueTout('a_verifier', `Homonymie : ${lies.length} contacts « ${ref.nomAff} » sur cette structure dans MATRICE`); continue; }
        else if (!valides.some(v => v.cible) && libres.length === 1 && homo.length === 1) ct = libres[0];
        else if (homo.length){ bloqueTout('a_verifier', `Homonymie : « ${ref.nomAff} » existe déjà dans MATRICE${valides.some(v => v.cible) ? ' (autre structure)' : ''} — à rapprocher à la main`); continue; }
      }
    } else {
      // sans e-mail ni identifiant : un nom et au moins un rattachement
      if (!valides.some(v => v.cible)){
        rows.forEach((r, i) => { const st = visees[i].motif ? 'a_verifier' : 'rejet'; R('Contacts', r.l, st, r.nomAff, visees[i].motif || 'Contact sans e-mail ni identifiant : un nom et une structure sont obligatoires'); if (txt(r.l.sref)) LK(st); });
        F(visees.some(v => v.motif) ? 'a_verifier' : 'rejet'); continue; }
      // même nom qu'un contact du fichier qui a un e-mail ou un identifiant (relecture B1) : jamais deux fiches pour une personne
      const autre = [...groupes].find(([k2, rs]) => k2 !== k && !k2.startsWith('n:') && rs.some(r => nk(r.nomAff) === nk(ref.nomAff)));
      if (autre){ bloqueTout('a_verifier', `Même nom que la ligne ${autre[1].find(r => nk(r.nomAff) === nk(ref.nomAff)).l.ligne} du fichier (avec ${autre[0].startsWith('id:') ? 'identifiant' : autre[0].startsWith('m:') ? 'e-mail' : 'sa réf. transfert'}) : répète son e-mail sur cette ligne`); continue; }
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
    // (02/12) colonnes du transfert : seconde adresse, second numéro, fonctions de la fiche (« ; »)
    const mail2 = mailKey(val('email_2')), tel2 = val('phone_2');
    const fonctions = [...new Map(rows.flatMap(r => (txt(r.l.roles) || '').split(';').map(txt).filter(x => x && x !== '★')).map(x => [nk(x), x])).values()];
    const mail = rows.map(r => r.mail).find(Boolean) || null;
    let cleC = null, details = [], sorts = [], cree = false;
    if (!ct){
      if (!valides.length && visees.length){ visees.forEach(v => { R('Contacts', v.l, 'a_verifier', v.nomAff, v.motif); if (txt(v.l.sref)) LK('a_verifier'); }); F('a_verifier'); continue; }
      cleC = 'C' + (++nNewC); cree = true;
      const valeurs = {first_name: prenom, last_name: nom, display_name: [prenom, nom].filter(Boolean).join(' '), email: mail, phone: tel,
        email_2: mail2 && mail2 !== mail ? mail2 : null, phone_2: tel2, roles: [...(etoile ? ['★'] : []), ...fonctions]};
      ops.push({table: 'contacts', op: 'insert', cle: cleC, valeurs: Object.fromEntries(Object.entries(valeurs).filter(([, v]) => v != null)), src: valides.map(v => ['Contacts', v.l.ligne])});
      details = [['Prénom', prenom], ['Nom', nom], ['E-mail', mail], ['Téléphone', tel], ['E-mail 2', valeurs.email_2], ['Téléphone 2', tel2], ['Étoile', etoile ? '★' : null], ['Fonctions de la fiche', fonctions.join(' ; ') || null]].filter(([, v]) => v).map(([c, v]) => ({champ: c, avant: '', apres: v, sort: 'ajouté'}));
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
      if (mail2 && mail2 !== mailKey(ct.email) && mail2 !== mailKey(ct.email_2)) sorts.push(champ(patch, details, 'email_2', 'E-mail 2', ct.email_2, mail2, (a, b) => mailKey(a) === mailKey(b)));
      if (tel2 && telKey(tel2) !== telKey(ct.phone) && telKey(tel2) !== telKey(ct.phone_2)) sorts.push(champ(patch, details, 'phone_2', 'Téléphone 2', ct.phone_2, tel2, (a, b) => telKey(a) === telKey(b)));
      if (etoile && !(ct.roles || []).includes('★')){ patch.roles = [...(ct.roles || []), '★']; details.push({champ: 'Étoile', avant: '', apres: '★', sort: 'ajouté'}); sorts.push('ajout'); }
      const manquent = fonctions.filter(f => !(patch.roles || ct.roles || []).some(x => nk(x) === nk(f)));
      if (manquent.length){ const av = (ct.roles || []).filter(x => x !== '★').join(' ; '); patch.roles = [...(patch.roles || ct.roles || []), ...manquent];
        details.push({champ: 'Fonctions de la fiche', avant: av, apres: patch.roles.filter(x => x !== '★').join(' ; '), sort: 'ajouté'}); sorts.push('ajout'); }
      if (patch.first_name !== undefined || patch.last_name !== undefined){
        const dn = [patch.first_name ?? ct.first_name, patch.last_name ?? ct.last_name].filter(Boolean).join(' ');
        if (dn && dn !== ct.display_name && (mode === 'mettre_a_jour' || !txt(ct.display_name))) patch.display_name = dn;
      }
      if (Object.keys(patch).length) ops.push({table: 'contacts', op: 'update', id: ct.id, patch, src: valides.map(v => ['Contacts', v.l.ligne])});
    }
    const cibleContact = ct ? {id: ct.id} : {cle: cleC};
    F(cree ? 'creation' : statutDe(sorts, false));
    // rattachements : une ligne = une structure (fonction propre à chacune)
    const vus = new Map();
    visees.forEach((v, i) => {
      const nomL = ct ? ct.display_name : v.nomAff;
      if (v.motif){ R('Contacts', v.l, 'a_verifier', nomL, v.motif); LK('a_verifier'); return; }
      const d = i === 0 ? [...details] : [], s = i === 0 ? [...sorts] : [], ls = [];
      const role = txt(v.l.role);
      if (v.cible){
        const kc = cibleCle(v.cible);
        if (vus.has(kc)){
          const autre = vus.get(kc);
          if (role && autre.role && nk(role) !== nk(autre.role)){ R('Contacts', v.l, 'a_verifier', nomL, `Même structure que la ligne ${autre.ligne} avec une autre fonction`); LK('a_verifier'); return; }
          R('Contacts', v.l, 'doublon', nomL, `Même rattachement que la ligne ${autre.ligne}`); return;
        }
        vus.set(kc, {ligne: v.l.ligne, role});
        const lien = ct && v.cible.id ? liens.get(ct.id + '|' + v.cible.id) : null;
        if (!lien){
          ops.push({table: 'contact_structures', op: 'insert', contact: cibleContact, structure: v.cible, valeurs: role ? {role} : {}, src: [['Contacts', v.l.ligne]]});
          d.push({champ: 'Rattachement', avant: '', apres: v.nom + (role ? ` (${role})` : ''), sort: 'ajouté'}); s.push('ajout'); ls.push('nouveau');
        } else if (role){
          const actuel = lien.role || (ct.roles || []).filter(r => r !== '★').join(', ');
          if (!lien.role && nk(actuel) === nk(role)) { /* même fonction que celle du contact : rien */ }
          else { const p = {}; const r = champ(p, d, 'role', `Fonction (${v.nom})`, lien.role, role, (a, b) => nk(a) === nk(b)); s.push(r); ls.push(r);
            if (p.role) ops.push({table: 'contact_structures', op: 'update', contact: cibleContact, structure: v.cible, patch: {role: p.role}, src: [['Contacts', v.l.ligne]]}); }
        }
      }
      if (v.cible) LK(ls.includes('nouveau') ? 'creation' : statutDe(ls, false));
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
    const cfgLib = dansListe(l.configuration, LIEU_CONFIGS.map(c => c[1]), nk), configuration = cfgLib ? LIEU_CONFIGS.find(c => c[1] === cfgLib)[0] : cfgLib;
    if (configuration === undefined){ R('Salles / Festivals', l, 'rejet', name, `Configuration inconnue : « ${txt(l.configuration)} » (Intérieur, Plein air ou Mixte)`); continue; }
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
    const valeurs = {kind, name, date_start: ds, date_end: de, period: txt(l.period), place: txt(l.place), postal_code: txt(l.postal_code), city: txt(l.city), configuration, capacity: cap, pricing, price_avg: prix, notes: txt(l.notes)};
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
    const LIB = {kind: 'Type', date_start: 'Début', date_end: 'Fin', period: 'Période habituelle', place: 'Lieu', postal_code: 'Code postal', city: 'Ville', configuration: 'Configuration', capacity: 'Jauge', pricing: 'Payant ou gratuit', price_avg: 'Prix moyen', notes: 'Notes'};
    for (const [x, y] of Object.entries(valeurs)){ if (x === 'name') continue;
      const eq = ['capacity', 'price_avg'].includes(x) ? (a, b) => Number(a) === Number(b) : ['date_start', 'date_end'].includes(x) ? (a, b) => String(a).slice(0, 10) === String(b) : (a, b) => nk(a) === nk(b);
      sorts.push(champ(patch, details, x, LIB[x], e[x], y, eq)); }
    if (Object.keys(patch).length) ops.push({table: 'structure_events', op: 'update', id: e.id, patch, src: [['Salles / Festivals', l.ligne]]});
    R('Salles / Festivals', l, statutDe(sorts, false), name, '', details).id = e.id;
  }

  const bilan = {};
  for (const r of lignes) if (r.onglet !== 'Contacts'){ bilan[r.onglet] ||= {}; bilan[r.onglet][r.statut] = (bilan[r.onglet][r.statut] || 0) + 1; }
  if (Object.keys(compteur.fiches).length) bilan['Contacts (fiches)'] = compteur.fiches;
  if (Object.keys(compteur.liens).length) bilan.Rattachements = compteur.liens;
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

// ═══════════════ (02/12/2026) Format unique : UNE feuille, une ligne par structure ═══════════════
// Demande d'Anthony du 02/12/2026 : le même fichier sert au modèle rempli à la main et au transfert d'un espace MATRICE à un autre.
// Une ligne = les champs d'une structure, puis des blocs « Contact 1 », « Contact 2 »… et « Salle ou festival 1 »… : aucun
// identifiant ni code de rattachement à saisir (le rattachement, c'est la ligne). Ligne sans structure = contacts sans structure.
// Même structure répétée à l'identique sur plusieurs lignes = suite de la même structure (plus de contacts que de blocs).
// Le nombre de blocs est libre (« Contact 7 — … » est reconnu). Colonne technique « Réf. transfert » : écrite et lue par MATRICE
// seulement (export de transfert, masquée) ; le modèle vierge n'en a pas.
export const FEUILLE = 'Structures et contacts';
export const COLS_STRUCTURE = [
  ['name', 'Nom de la structure', 'Obligatoire pour une structure. Laissé vide : les contacts de la ligne sont importés sans structure.'],
  ['tags', 'Type de structure', 'Un ou plusieurs types séparés par « ; » (ex. Salle ; Festival). Un type nouveau dans MATRICE est accepté seulement après validation dans la prévisualisation.'],
  ['address', 'Adresse', ''], ['postal_code', 'Code postal', 'Écrit comme du texte (zéro initial gardé).'], ['city', 'Ville', ''],
  ['department', 'Département', 'Numéro (ex. 23) ou nom.'], ['country', 'Pays', 'Vide = France.'], ['website', 'Site web', ''],
  ['generic_email', 'E-mail générique', 'Adresse générale de la structure (contact@…).'], ['generic_phone', 'Téléphone générique', 'Écrit comme du texte.'],
];
// colonnes de structure du transfert seulement (absentes du modèle vierge, lues si présentes) ; informations administratives :
// une colonne « Administratif — … » par champ de la fiche (liste ADMIN_FIELDS de js/constants.js, passée par l'appelant)
export const COLS_STRUCTURE_TRANSFERT = [['notes', 'Notes de la structure', ''], ['capacity_1', 'Jauge 1', 'Nombre entier.'], ['capacity_2', 'Jauge 2', 'Nombre entier.'],
  ['pricing', 'Tarification', ''], ['region', 'Région', ''], ['lat', 'Latitude', 'Coordonnées sur la carte.'], ['lng', 'Longitude', 'Coordonnées sur la carte.']];
export const ADMIN_PREFIXE = 'Administratif — ';
export const STREF = ['stref', 'Réf. transfert de la structure (ne pas modifier)', 'Colonne écrite par MATRICE (export de transfert) : distingue deux structures identiques de l’espace d’origine. À ne pas remplir ni modifier.'];
const colsStructure = (technique, admin = []) => [...COLS_STRUCTURE, ...(technique ? [...COLS_STRUCTURE_TRANSFERT, ...admin.map(([k, l]) => ['adm_' + k, ADMIN_PREFIXE + l, ''])] : [])];
export const BLOCS = {
  contact: {titre: 'Contact', champs: [
    ['first_name', 'Prénom', ''], ['last_name', 'Nom', 'Prénom ou nom obligatoire.'],
    ['email', 'E-mail', 'Adresse nominative : la même personne sur plusieurs lignes avec le même e-mail = une seule fiche, rattachée à chaque structure.'],
    ['phone', 'Téléphone', 'Écrit comme du texte.'], ['role', 'Fonction dans la structure', 'Fonction propre à la structure de la ligne.'],
    ['star', 'Étoile', 'Oui = contact principal.']],
    // colonnes du transfert seulement (absentes du modèle vierge, lues si présentes) : rien ne se perd d'un espace à l'autre
    transfert: [['email_2', 'E-mail 2', 'Seconde adresse de la fiche (transfert).'], ['phone_2', 'Téléphone 2', 'Second numéro de la fiche (transfert).'],
      ['roles', 'Fonctions de la fiche', 'Fonctions générales de la fiche, séparées par « ; » (transfert).']],
    tech: ['tref', 'Réf. transfert (ne pas modifier)', 'Colonne écrite par MATRICE (export de transfert) : relie une même personne sans e-mail sur plusieurs lignes. À ne pas remplir ni modifier.']},
  lieu: {titre: 'Salle ou festival', champs: [
    ['kind', 'Type', 'Festival, Salle ou Événement.'], ['name', 'Nom', 'Obligatoire pour un lieu (rattaché à la structure de la ligne).'],
    ['date_start', 'Début', 'Date (jj/mm/aaaa).'], ['date_end', 'Fin', 'Date (jj/mm/aaaa).'], ['period', 'Période habituelle', 'ex. 2e week-end de juillet'],
    ['place', 'Lieu (si différent)', ''], ['postal_code', 'Code postal', 'Écrit comme du texte.'], ['city', 'Ville', ''],
    ['configuration', 'Configuration', 'Intérieur, Plein air ou Mixte (vide = non renseigné).'], ['capacity', 'Jauge', 'Nombre entier.'],
    ['pricing', 'Payant ou gratuit', 'Payant, Gratuit ou Prix libre.'], ['price_avg', 'Prix moyen du billet (€)', 'Nombre.'], ['notes', 'Notes', '']]},
};
export const VISIBLES = {contact: 3, lieu: 2};   // blocs du modèle vierge (on peut en ajouter, ou répéter la structure sur une autre ligne)
export const TEXTE_FEUILLE = new Set(['postal_code', 'generic_phone', 'generic_email', 'department', 'phone', 'email', 'phone_2', 'email_2', 'tref', 'stref', 'notes', 'region', 'pricing']);
export const estTexte = cle => TEXTE_FEUILLE.has(cle) || cle.startsWith('adm_');   // informations administratives : toujours du texte (SIRET…)

/** En-têtes de la feuille, dans l'ordre : [{cle, lib, aide, bloc, n, tech}] */
export function entetesFeuille(nC = VISIBLES.contact, nL = VISIBLES.lieu, technique = false, admin = []){
  const out = colsStructure(technique, admin).map(([cle, lib, aide]) => ({cle, lib, aide}));
  if (technique) out.push({cle: STREF[0], lib: STREF[1], aide: STREF[2], tech: true});
  for (const [b, nb] of [['contact', nC], ['lieu', nL]]) for (let n = 1; n <= nb; n++){
    for (const [cle, lib, aide] of [...BLOCS[b].champs, ...(technique ? BLOCS[b].transfert || [] : [])]) out.push({cle, lib: `${BLOCS[b].titre} ${n} — ${lib}`, aide, bloc: b, n});
    if (technique && BLOCS[b].tech) out.push({cle: BLOCS[b].tech[0], lib: `${BLOCS[b].titre} ${n} — ${BLOCS[b].tech[1]}`, aide: BLOCS[b].tech[2], bloc: b, n, tech: true});
  }
  return out;
}
/** En-têtes lus (1re ligne) → {cle, bloc?, n?} par colonne, null = colonne non reconnue ; majuscules, accents, « * », tirets ignorés */
export function colonnesFeuille(entetes, norm, admin = []){
  const n = s => norm(String(s ?? '').replace(/\*/g, '')).replace(/[^a-z0-9€]+/g, ' ').trim();
  const st = new Map([...colsStructure(true, admin), STREF].map(([c, lib]) => [n(lib), c]));
  return entetes.map(h => { const k = n(h); if (!k) return null;
    if (st.has(k)) return {cle: st.get(k)};
    for (const [b, def] of Object.entries(BLOCS)){
      const m = new RegExp(`^${n(def.titre)} (\\d{1,3}) (.+)$`).exec(k); if (!m || +m[1] < 1) continue;   // « Contact 0 » : non reconnue (signalée)
      const f = [...def.champs, ...(def.transfert || []), ...(def.tech ? [def.tech] : [])].find(([, lib]) => n(lib) === m[2]);
      return f ? {cle: f[0], bloc: b, n: +m[1]} : null;
    }
    return null; });
}
const plein = o => Object.entries(o || {}).some(([k, v]) => k !== 'tref' && k !== 'stref' && v != null && String(v instanceof Date ? 'd' : v).trim() !== '');

/** Lignes d'exemple du modèle (fictives) : reconnues et IGNORÉES si elles sont laissées dans le fichier */
export const EXEMPLES_FEUILLE = [
  {s: {name: 'Salle des Lucioles (exemple)', tags: 'Salle ; Scène de Musiques Actuelles', address: '3 rue des Lucioles', postal_code: '01000', city: 'Bourg-en-Bresse', department: '01', country: 'France', website: 'lucioles.example', generic_email: 'contact@lucioles.example', generic_phone: '04 74 00 00 00'},
   c: [{first_name: 'Léa', last_name: 'Exemple', email: 'lea.exemple@lucioles.example', phone: '06 00 00 00 01', role: 'Programmation', star: 'Oui'},
       {first_name: 'Tom', last_name: 'Exemple', role: 'Régie générale'}],
   l: [{kind: 'Salle', name: 'Salle des Lucioles (exemple)', city: 'Bourg-en-Bresse', capacity: '450', pricing: 'Payant', price_avg: '15'}]},
  {s: {name: 'Festival Vent d’Ouest (exemple)', tags: 'Festival', postal_code: '29200', city: 'Brest', department: '29', country: 'France', generic_email: 'bonjour@ventdouest.example'},
   c: [{first_name: 'Léa', last_name: 'Exemple', email: 'lea.exemple@lucioles.example', role: 'Direction artistique'}],
   l: [{kind: 'Festival', name: 'Vent d’Ouest (exemple)', date_start: '09/07/2027', date_end: '11/07/2027', period: '2e week-end de juillet', city: 'Brest', capacity: '3000', pricing: 'Payant', price_avg: '25'}]},
  {s: {}, c: [{first_name: 'Sam', last_name: 'Exemple', email: 'sam.exemple@exemple.example', phone: '06 00 00 00 02'}], l: []},
];
/** Rangée identique à une ligne d'exemple du modèle (dates et nombres du tableur comparés en texte) */
export function estExempleRangee(r){
  const t = v => v instanceof Date ? v.toISOString().slice(0, 10).split('-').reverse().join('/') : txt(v) ?? '';
  const bloc = (a, b, champs) => champs.every(([k]) => t(a?.[k]) === t(b?.[k]));
  const blocs = (as, bs, champs) => { const A = as.filter(plein), B = bs.filter(plein); return A.length === B.length && A.every((a, i) => bloc(a, B[i], champs)); };
  return EXEMPLES_FEUILLE.some(ex => bloc(ex.s, r.s, COLS_STRUCTURE) && blocs(ex.c, r.c, BLOCS.contact.champs) && blocs(ex.l, r.l, BLOCS.lieu.champs));
}

/**
 * Rangées lues → fichier interne de planImport ({structures, contacts, lieux}) : la structure de la ligne reçoit une référence
 * automatique (« L<ligne> ») reprise par ses contacts et ses lieux ; une structure IDENTIQUE à celle d'une ligne précédente
 * (tous ses champs) est la même : ses contacts et lieux s'y rattachent. rangée = {ligne, s: {…}, c: [{…}|undefined], l: [{…}|undefined]}
 */
export function fichierDeFeuille(rangees, norm){
  const nk = v => norm(String(v instanceof Date ? v.toISOString() : txt(v) ?? '')).replace(/\s+/g, ' ').trim();
  const fichier = {structures: [], contacts: [], lieux: []}, vues = new Map(), parStref = new Map();
  // signature de TOUS les champs de structure de la ligne (hors réf.) : même réf. + champs différents = ligne copiée puis modifiée
  const sig = s => Object.keys(s).filter(k => k !== 'stref').sort().map(k => k + '=' + (k === 'postal_code' ? cpKey(s[k], s.country) ?? '' : nk(s[k]))).filter(x => !x.endsWith('=')).join('|');
  for (const r of rangees){
    let ref = null;
    if (plein(r.s)){
      // transfert : la réf. d'origine décide (deux structures identiques restent deux) ; sinon, mêmes champs = même structure
      const stref = txt(r.s.stref)?.toLowerCase();
      const emp = stref ? 'ref:' + stref + '#' + sig(r.s) : COLS_STRUCTURE.map(([c]) => c === 'postal_code' ? cpKey(r.s[c], r.s.country) ?? '' : nk(r.s[c])).join('|');
      if (vues.has(emp)) ref = vues.get(emp);
      else { ref = 'L' + r.ligne; vues.set(emp, ref); const st = {...r.s, ligne: r.ligne, rangee: r.ligne, ref}; fichier.structures.push(st);
        if (stref){ if (!parStref.has(stref)) parStref.set(stref, []); parStref.get(stref).push(st); } }
    }
    (r.c || []).forEach((c, i) => { if (plein(c)) fichier.contacts.push({...c, ligne: `${r.ligne} · Contact ${i + 1}`, rangee: r.ligne, sref: ref}); });
    (r.l || []).forEach((l, i) => { if (plein(l)) fichier.lieux.push({...l, ligne: `${r.ligne} · Salle ou festival ${i + 1}`, rangee: r.ligne, sref: ref}); });
  }
  // (relecture B1 v1.81.3) une même réf. de structure sur des lignes aux champs différents : jamais fusionnées ni devinées → « À vérifier »
  for (const sts of parStref.values()) if (sts.length > 1) sts.forEach(st => { st.stref_incoherent = sts.map(x => x.ligne); });
  return fichier;
}

/**
 * Transfert (export au format d'import, sans perte de liens) : une rangée par structure, avec TOUS ses contacts (étoilés d'abord,
 * puis par nom) et TOUS ses lieux ; puis, si demandé, une rangée par contact sans structure. Réf. transfert = identifiant du
 * contact dans l'espace d'origine (relie une même personne sans e-mail sur plusieurs lignes ; jamais lu comme identifiant ailleurs).
 */
export function rangeesTransfert(structures, base, {sansStructure = false, admin = []} = {}){
  const ctById = new Map(base.contacts.map(c => [c.id, c]));
  const liensDe = new Map(); for (const l of base.contact_structures){ if (!liensDe.has(l.structure_id)) liensDe.set(l.structure_id, []); liensDe.get(l.structure_id).push(l); }
  const evDe = new Map(); for (const e of base.structure_events){ if (!evDe.has(e.structure_id)) evDe.set(e.structure_id, []); evDe.get(e.structure_id).push(e); }
  const nomC = c => [c.first_name, c.last_name].filter(Boolean).join(' ') || c.display_name || '';
  const date = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : null;
  // fiche entière : 2 adresses, 2 numéros, fonctions de la fiche ; fonction PROPRE au rattachement (vide si la fiche n'en a pas)
  const contact = (c, lien) => ({first_name: c.first_name ?? (c.last_name ? null : c.display_name ?? null), last_name: c.last_name ?? null,
    email: c.email ?? null, phone: c.phone ?? null, role: lien?.role ?? null, star: (c.roles || []).includes('★') ? 'Oui' : null,
    email_2: c.email_2 ?? null, phone_2: c.phone_2 ?? null, roles: (c.roles || []).filter(r => r !== '★').join(' ; ') || null, tref: c.id});
  const rangees = structures.map(s => ({
    s: {name: s.name, tags: (s.tags || []).join(' ; ') || null, address: s.address ?? null, postal_code: s.postal_code ?? null, city: s.city ?? null,
      department: s.department_code || s.department_name || null, country: s.country ?? null, website: s.website ?? null,
      generic_email: s.generic_email ?? null, generic_phone: s.generic_phone ?? null,
      notes: s.notes ?? null, capacity_1: s.capacity_1 ?? null, capacity_2: s.capacity_2 ?? null, pricing: s.pricing ?? null, region: s.region ?? null, lat: s.lat ?? null, lng: s.lng ?? null,
      ...Object.fromEntries(admin.map(([k]) => ['adm_' + k, s.admin?.[k] ?? null])),
      stref: s.id},
    c: (liensDe.get(s.id) || []).map(l => ({l, c: ctById.get(l.contact_id)})).filter(x => x.c)
      .sort((a, b) => ((b.c.roles || []).includes('★') - (a.c.roles || []).includes('★')) || nomC(a.c).localeCompare(nomC(b.c), 'fr'))
      .map(x => contact(x.c, x.l)),
    l: (evDe.get(s.id) || []).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr'))
      .map(e => ({kind: e.kind ?? null, name: e.name ?? null, date_start: date(e.date_start), date_end: date(e.date_end), period: e.period ?? null, place: e.place ?? null,
        postal_code: e.postal_code ?? null, city: e.city ?? null, configuration: (LIEU_CONFIGS.find(c => c[0] === e.configuration) || [])[1] ?? null, capacity: e.capacity ?? null, pricing: e.pricing ?? null, price_avg: e.price_avg ?? null, notes: e.notes ?? null})),
  }));
  if (sansStructure){
    const lies = new Set(base.contact_structures.map(l => l.contact_id));
    for (const c of base.contacts.filter(x => !lies.has(x.id)).sort((a, b) => nomC(a).localeCompare(nomC(b), 'fr'))) rangees.push({s: {}, c: [contact(c, null)], l: []});
  }
  return rangees;
}

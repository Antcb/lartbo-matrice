// Chantier v2, §48 à §63 : Tour Management (js/tournees-regles.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const T = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/tournees-regles.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

// heures, passage après minuit
eq(T.parseHm('21:30'), 1290, 'heure');
eq(T.parseHm('01:30', {apres: T.parseHm('22:00')}), 1530, 'après minuit après un repère du soir');
eq(T.parseHm('9h'), 540, '« 9h »');
eq(T.parseHm('25:99'), null, 'heure invalide');
eq(T.hm(1530), '01:30 (+1)', 'affichage après minuit');
eq(T.decalageFuseau('2026-07-01', 'Europe/Paris'), 120, 'Paris en été');
eq(T.decalageFuseau('2026-01-15', 'Europe/London'), 0, 'Londres en hiver');
eq(T.instant('2026-07-01', 600, 'Europe/London') - T.instant('2026-07-01', 600, 'Europe/Paris'), 3600e3, '10:00 à Londres = 1 h après 10:00 à Paris');

// horaires relatifs, fin après minuit, boucle
const ev = [{id: 'c', date: '2026-07-01', type: 'concert', debut: 1290, fin: 1380},
  {id: 'b', date: '2026-07-01', type: 'balances', debut: 0, fin: 60, rel: {ref: 'c', bord: 'debut', ecart: -240}},
  {id: 'd', date: '2026-07-01', type: 'demontage', debut: 0, fin: 90, rel: {ref: 'c', bord: 'fin', ecart: 15}}];
const r = T.resoudre(ev);
eq([r.get('b').debut, r.get('b').fin], [1050, 1110], 'balances 4 h avant le concert, durée gardée');
eq([r.get('d').debut, r.get('d').fin], [1395, 1485], 'démontage 15 min après la fin, finit après minuit');
eq(T.resoudre([{id: 'x', rel: {ref: 'y'}}, {id: 'y', rel: {ref: 'x'}}]).get('x').erreur !== '', true, 'boucle signalée');
eq(T.resoudre([{id: 'x', date: '2026-07-02', rel: {ref: 'c', bord: 'fin', ecart: 0}}, ev[0]]).get('x').debut, 1380 - 1440, 'référence la veille : décalage d’un jour');
eq(T.resoudre([{id: 'n', date: '2026-07-01', debut: 1380, fin: 60}]).get('n').fin, 1500, 'fin avant le début = après minuit');

// incompatibilités
const membres = [{id: 'm1', nom: 'Alex Fictif', postes: ['musicien']}, {id: 'm2', nom: 'Bo Exemple', postes: ['technicien'], periodes: [{du: '2026-07-02', au: '2026-07-05'}]}];
eq(T.present(membres[1], '2026-07-01'), false, 'présence par période');
eq(T.conflits([{id: 'i', date: '2026-07-01', type: 'interview', debut: 1080, fin: 1140, participants: ['m1']}, ev[0], ev[1]], membres).map(c => [c.a, c.b].sort().join('+')),
  ['b+i'], 'interview pendant les balances : conflit pour m1 (m2 absent ce jour)');
eq(T.conflits([{id: 'i', date: '2026-07-01', type: 'interview', debut: 1080, fin: 1140, participants: ['m1'], parallele: true}, ev[1]], membres), [], 'compatibilité explicite');

// décalage groupé et duplication
eq(T.decaler(ev, ['c', 'b'], 30), [{id: 'c', debut: 1320, fin: 1410}], 'relatif dont la référence est décalée : suit sans double décalage');
eq(T.decaler(ev, ['b'], -30), [{id: 'b', rel: {ref: 'c', bord: 'debut', ecart: -270}}], 'relatif seul : écart modifié');
let k = 0; const cp = T.dupliquer(ev, '2026-07-09', () => 'n' + (++k));
eq(cp.map(e => [e.id, e.date, e.rel?.ref ?? null]), [['n1', '2026-07-09', null], ['n2', '2026-07-09', 'n1'], ['n3', '2026-07-09', 'n1']], 'duplication : références renvoyées vers les copies');

// chambres
const heb = [{id: 'h1', nom: 'Hôtel Fictif', arrivee: '2026-07-01', depart: '2026-07-03', chambres: [{type: 'single', numero: '12', occupants: ['m1', 'm2']}, {type: 'autre', numero: '14', occupants: []}]},
  {id: 'h2', nom: 'Gîte Exemple', arrivee: '2026-07-02', depart: '2026-07-03', chambres: [{type: 'twin', occupants: ['m1']}]}];
eq(T.nuits(heb[0]), ['2026-07-01', '2026-07-02'], 'nuits : départ exclu');
const ch = T.controleChambres(heb, membres);
eq(ch.alertes.map(a => a.type).sort(), ['capacite', 'double', 'surcapacite'], 'capacité à indiquer, surcapacité, deux lits la même nuit');

// repas
const rp = [{membre_id: 'm1', date: '2026-07-01', moment: 'diner', prise: 'production', montant: 25}, {membre_id: 'm1', date: '2026-07-01', moment: 'diner', prise: 'production', montant: 25},
  {membre_id: 'm2', date: '2026-07-01', moment: 'dejeuner', prise: 'per_diem', montant: '15,5'}, {membre_id: 'm2', date: '2026-07-01', moment: 'diner', prise: 'organisateur'}, {membre_id: 'm1', date: '2026-07-01', moment: 'dejeuner', prise: 'per_diem'}];
const tr = T.totauxRepas(rp);
eq(tr.parDate['2026-07-01'], {production: 25, per_diem: 15.5, organisateur: 1, aucun: 0, aIndiquer: 1}, 'production et per diem ; organisateur compté sans montant ; montant manquant signalé');
eq(tr.doublons.length, 1, 'même repas saisi deux fois : compté une fois');
eq(T.lignesBudgetRepas('2026-07-01', tr).map(l => l.montant), [25, 15.5], 'lignes de budget recalculées');

// transports
eq(T.controleTransport({passagers: ['m1', 'm2'], chauffeur: 'm3'}, {places: 2}), ['3 personnes pour 2 places'], 'places du véhicule');
eq(T.controleTransport({date: '2026-07-01', depart: 600, arrivee: 1080, passagers: ['m1']}, {evts: ev, membres}), ['arrivée après le début de « Balances »'], 'arrivée après les balances');
eq(T.routeCompatible({finPrecedent: 0, debutSuivant: 3 * 3600e3, dureeSecondes: 4 * 3600}), {ok: false, marge: -60}, 'temps de route supérieur au temps disponible');
eq(T.liensCarte({lat: 47.9, lng: 1.9}).waze, 'https://waze.com/ul?ll=47.9,1.9&navigate=yes', 'lien Waze');

// matériel et chargement
const mat = [{id: 'a', designation: 'Ampli guitare', marque: 'Marque fictive', quantite: 1, poids: 22, valeur: 900, origine: 'Japon', provenance: 'equipe', numero_serie: 'SN-1'},
  {id: 'b', designation: 'Câbles XLR', quantite: 10, poids: 5, valeur: 200, provenance: 'equipe'},
  {id: 'c', designation: 'Console', quantite: 1, provenance: 'organisateur'}];
const ch2 = T.listeChargement(mat, [{materiel_id: 'a', vehicule: 'v1', ordre: 2}, {materiel_id: 'b', vehicule: 'v1', ordre: 1, quantite: 4}, {materiel_id: 'c', vehicule: 'v2'}], {vehicule: 'v1'});
eq([ch2.lignes.map(l => l.materiel_id), ch2.poids, ch2.pieces], [['b', 'a'], 24, 5], 'chargement : ordre, poids au prorata, pièces');
eq(T.listeChargement(mat, [{materiel_id: 'a', ordre: 2}, {materiel_id: 'b', ordre: 1}], {dechargement: true}).lignes.map(l => l.materiel_id), ['a', 'b'], 'déchargement : ordre inverse');

// ATA
const ata = T.ataListe([{materiel_id: 'a'}, {materiel_id: 'b'}, {materiel_id: 'c'}], mat);
eq(ata.lignes.map(l => [l.n, l.numero_serie]), [[1, 'SN-1'], [2, 'NSN']], 'numérotation, NSN sans numéro de série');
eq(ata.exclus.map(x => x.materiel_id), ['c'], 'matériel de l’organisateur exclu');
eq(ata.manques.find(x => x.n === 2).manque, ['pays d’origine', 'articles identiques ? (sinon une ligne par article)'], 'manques signalés (rien inventé)');
eq(ata.totaux, {lignes: 2, pieces: 11, poids: 27, valeurs: {EUR: 1100}}, 'totaux');
eq(T.ataEcheances({valide_jusqu: '2026-07-10'}, '2026-07-01').map(a => a.niveau), ['alerte'], 'échéance proche');
eq(T.ataEcheances({valide_jusqu: '2026-07-10', retour_prevu: '2026-07-05'}, '2026-07-06').some(a => /restituer/.test(a.texte)), true, 'restitution à faire');
eq(T.ataEcheances({valide_jusqu: '2027-01-01', passages: [{pays: 'CH', type: 'entree'}]}, '2026-07-01').some(a => /CH/.test(a.texte)), true, 'entrée sans sortie');
eq(T.ataEcheances({}, '2026-07-01')[0].texte, 'date de validité à indiquer (figure sur le carnet délivré)', 'validité jamais calculée à la place de la CCI');

// guest list
const cfg = {quota: 10, quotas: {m1: 4}, date_limite: '2026-06-30'};
const dem = [{id: 'g1', demandeur: 'm1', invite_nom: 'Invité Un', nombre: 3, statut: 'validee'}, {id: 'g2', demandeur: 'm2', invite_nom: 'Invité Deux', nombre: 6, statut: 'demandee'}];
eq(T.guestEtat(cfg, dem, {maintenant: '2026-06-01', demandeur: 'm1'}), {total: 10, valides: 3, attente: 6, restant: 7, verrouillee: false, quotaPersonne: 4, restantPersonne: 1}, 'état de la liste');
eq(T.guestControle(cfg, dem, {demandeur: 'm1', invite_nom: 'X', nombre: 2}, {maintenant: '2026-06-01'}), 'quota de la personne dépassé (reste 1)', 'quota personnel');
eq(T.guestControle(cfg, dem, {demandeur: 'm1', invite_nom: 'X', nombre: 1}, {maintenant: '2026-07-01'}), 'liste verrouillée', 'date limite passée : verrouillée');
eq(T.guestControle(cfg, [...dem, {id: 'g3', statut: 'validee', nombre: 5}], dem[1], {action: 'valider', maintenant: '2026-06-01'}), 'quota de la représentation dépassé (reste 2)', 'validation au-delà du quota refusée');

// visibilité et feuille de route
eq([...T.droitsMembre({postes: ['musicien']}).rubriques].includes('finances'), false, 'aucune donnée financière par défaut');
eq(T.droitsMembre({postes: ['musicien'], droits: {ajouts: ['finances']}}).rubriques.has('finances'), true, 'ajustement individuel');
eq(T.droitsMembre({postes: ['regisseur']}).general, true, 'régisseur : vision générale');
eq(T.visible({visibilite: {mode: 'postes', postes: ['technicien']}}, membres[0]), false, 'visibilité par poste');
eq(T.visible({visibilite: {mode: 'concernes'}}, membres[0], {concerne: false}), false, 'visible des seules personnes concernées');
const ctx = {tournee: {nom: 'Tournée fictive'}, membres, evts: [...ev, {id: 'p', date: '2026-07-01', type: 'interview', debut: 900, participants: ['m2'], visibilite: {mode: 'concernes'}}],
  jours: [{date: '2026-07-01', show: {salle: 'Salle Exemple'}, lieu: {nom: 'Salle Exemple', ville: 'Villeexemple'}, finances: {cachet: 3000}}, {date: '2026-07-02', lieu: {nom: 'Festival Fictif'}}],
  hebergements: heb, repas: rp, transports: [{id: 't', date: '2026-07-01', type: 'vehicule', depart: 540, passagers: ['m2'], cout: 120}]};
const fm = T.feuilleDeRoute(ctx, membres[0]);
eq([fm.jours.length, fm.jours[0].planning.map(e => e.type), fm.jours[0].finances, fm.jours[0].transports.length], [2, ['balances', 'concert', 'demontage'], undefined, 0], 'feuille de m1 : son programme, sans finances ni transport d’autrui');
eq(fm.jours[0].repas.every(x => x.personne === null), true, 'repas : les siens seulement');
eq(fm.jours[0].suivant, {date: '2026-07-02', lieu: 'Festival Fictif', ville: null, km: null, duree: null}, 'déplacement suivant');
const fg = T.feuilleDeRoute(ctx, null, ['planning', 'finances']);
eq([Object.keys(fg.jours[0]).sort(), fg.jours[0].planning[0].type], [['date', 'finances', 'planning', 'titre'], 'interview'], 'vision générale, rubriques choisies seulement, planning trié');
eq(T.feuilleDeRoute(ctx, membres[1]).jours.map(j => j.date), ['2026-07-02'], 'm2 absent le 1er : journée exclue');

// annonces
eq(T.destinataires({type: 'vehicule', ref: 't'}, ctx), ['m2'], 'passagers d’un véhicule');
eq(T.destinataires({type: 'hebergement', ref: 'h2'}, ctx), ['m1'], 'personnes logées');
eq(T.destinataires({type: 'date', ref: '2026-07-01'}, ctx), ['m1'], 'présents sur une date');
eq(T.destinataires({type: 'postes', ids: ['technicien']}, ctx), ['m2'], 'groupe par poste');
eq(T.prochainsDeparts([{id: 'v', type: 'vol', date: '2026-07-01', debut: 600}], [], T.instant('2026-07-01', 300), 24).map(x => x.id), ['v'], 'rappel de départ');
// R51–R57 (04/12/2026) : contacts et documents d'un événement, étapes d'un transport, documents d'un hébergement et d'une journée
{ const c2 = {tournee: {nom: 'T'}, membres, evts: [{id: 'e1', date: '2026-07-01', type: 'concert', debut: 1260, contacts: [{nom: 'Régie Fictive', fonction: 'régie', telephone: '0600000000'}], documents: [{path: 'tournees/x/a.pdf', name: 'Plan de scène.pdf'}]}],
    jours: [{date: '2026-07-01', documents: [{path: 'tournees/x/j.pdf', name: 'Accès.pdf'}]}], hebergements: [{id: 'h', nom: 'Hôtel Fictif', arrivee: '2026-07-01', depart: '2026-07-02', chambres: [], documents: [{path: 'p', name: 'Réservation.pdf'}]}],
    repas: [], transports: [{id: 't', date: '2026-07-01', type: 'vehicule', depart: 540, etapes: [{lieu: 'Aire Fictive', heure: '11:00'}]}]};
  const f = T.feuilleDeRoute(c2, null);
  eq([f.jours[0].planning[0].contacts[0].nom, f.jours[0].planning[0].documents, f.jours[0].transports[0].etapes, f.jours[0].hebergement[0].documents, f.jours[0].documents],
    ['Régie Fictive', ['Plan de scène.pdf'], [{lieu: 'Aire Fictive', heure: '11:00'}], ['Réservation.pdf'], ['Accès.pdf']], 'feuille : contacts et documents des événements, étapes, documents (noms seulement, jamais le chemin)');
  const fs = T.feuilleDeRoute(c2, null, ['planning']);
  eq([fs.jours[0].planning[0].contacts, fs.jours[0].planning[0].documents], [null, null], 'rubriques non choisies : ni contacts ni documents'); }
// §6 risques 2 et 8 (05/12/2026) : déplacement de tournée au budget, sans double compte ni 0 € inventé
eq(T.montantTransport({payeur: 'artbo', cout: 180}), 180, 'C2-1 : payé par L’ArtBo : son coût');
eq(T.montantTransport({payeur: 'artbo', cout: null}), null, 'C8-1 : coût inconnu → « à renseigner » (avant : 0 € au réel)');
eq(T.montantTransport({payeur: 'note_de_frais', cout: 180}, 172.4), 172.4, 'C2-2 : note de frais : seulement la note validée (avant : 0, ou 180 en double si marqué L’ArtBo)');
eq(T.montantTransport({payeur: 'note_de_frais', cout: 180}, null), null, 'C2-3 : aucune note validée → réel inconnu');
eq(T.montantTransport({payeur: 'artbo', cout: 180, trajet_id: 'x'}), 0, 'C2-4 : relié à un trajet estimé : le trajet porte le coût');
eq(T.montantTransport({payeur: 'organisateur', cout: 180}), 0, 'C2-5 : payé par l’organisateur : hors budget');
eq(T.montantsHebergement({cout_prevu: 400, cout_reel: null}), {forecast: 400, amount: null}, 'C4-1 : hébergement : le prévu reste prévu (avant : 400 recopié en RÉEL)');
eq(T.montantsHebergement({cout_prevu: 400, cout_reel: 385}), {forecast: 400, amount: 385}, 'C4-2 : estimation initiale gardée à côté du réel');
console.log(`tournees-regles : ${n}/${n} essais passés`);

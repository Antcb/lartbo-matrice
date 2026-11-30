// MATRICE — prototype : Répertoire fictif commun (structures, contacts, liens, festivals / salles).
// Source unique des structures et contacts pour Booking, Suivi et Structures (V9). Aucune donnée réelle : noms, adresses,
// mails (domaine .test) et téléphones sont inventés. Champs repris de main (tables structures, contacts, contact_structures, structure_events).
(() => {
  'use strict';
  // Géographie (faits publics) : ville → [département, nom du département, région, pays]
  const GEO = {
    Nantes: ['44', 'Loire-Atlantique', 'Pays de la Loire'], Brest: ['29', 'Finistère', 'Bretagne'], Dijon: ['21', 'Côte-d’Or', 'Bourgogne-Franche-Comté'],
    Lyon: ['69', 'Rhône', 'Auvergne-Rhône-Alpes'], Tours: ['37', 'Indre-et-Loire', 'Centre-Val de Loire'], Lille: ['59', 'Nord', 'Hauts-de-France'],
    Auch: ['32', 'Gers', 'Occitanie'], Sète: ['34', 'Hérault', 'Occitanie'], Rennes: ['35', 'Ille-et-Vilaine', 'Bretagne'], Niort: ['79', 'Deux-Sèvres', 'Nouvelle-Aquitaine'],
    Annecy: ['74', 'Haute-Savoie', 'Auvergne-Rhône-Alpes'], Besançon: ['25', 'Doubs', 'Bourgogne-Franche-Comté'], Poitiers: ['86', 'Vienne', 'Nouvelle-Aquitaine'],
    Marseille: ['13', 'Bouches-du-Rhône', 'Provence-Alpes-Côte d’Azur'], Limoges: ['87', 'Haute-Vienne', 'Nouvelle-Aquitaine'], Vannes: ['56', 'Morbihan', 'Bretagne'],
    Angers: ['49', 'Maine-et-Loire', 'Pays de la Loire'], Rouen: ['76', 'Seine-Maritime', 'Normandie'], Strasbourg: ['67', 'Bas-Rhin', 'Grand Est'], Paris: ['75', 'Paris', 'Île-de-France'],
    Bruxelles: ['', '', 'Région de Bruxelles-Capitale', 'Belgique'],
  };
  const LL = { Nantes: [47.218, -1.554, '44000'], Brest: [48.39, -4.486, '29200'], Dijon: [47.322, 5.041, '21000'], Lyon: [45.764, 4.835, '69001'], Tours: [47.394, .684, '37000'],
    Lille: [50.629, 3.057, '59000'], Auch: [43.646, .586, '32000'], Sète: [43.403, 3.693, '34200'], Rennes: [48.117, -1.678, '35000'], Niort: [46.323, -.459, '79000'],
    Annecy: [45.899, 6.129, '74000'], Besançon: [47.238, 6.024, '25000'], Poitiers: [46.58, .34, '86000'], Marseille: [43.296, 5.37, '13001'], Limoges: [45.833, 1.261, '87000'],
    Vannes: [47.658, -2.76, '56000'], Angers: [47.478, -.563, '49000'], Rouen: [49.443, 1.099, '76000'], Strasbourg: [48.573, 7.752, '67000'], Paris: [48.857, 2.352, '75011'], Bruxelles: [50.85, 4.35, '1000'] };
  const st = (id, name, city, tags, o = {}) => { const g = GEO[city] || [], l = LL[city] || [];
    return { id, name, tags, address: o.address || '', postal_code: l[2] || '', city, department_code: g[0] || '', department_name: g[1] || '', region: g[2] || '', country: g[3] || 'France',
      lat: l[0] ?? null, lng: l[1] ?? null, website: o.website || '', notes: o.notes || '', inactive_at: o.inactive_at || null, admin: o.admin || {}, created_at: o.created_at || '2026-01-10' }; };
  const STRUCTURES = [
    st('st1', 'Le Hangar Bleu', 'Nantes', ['Salle', 'Scène de Musiques Actuelles'], { address: '4 quai des Fictions', website: 'https://hangar-bleu.test', notes: 'Salle de 450 places. Programme surtout le vendredi et le samedi.',
      admin: { legal_name: 'Association Hangar Bleu', legal_form: 'Association loi 1901', siret: '000 000 000 00001', vat_subject: 'Non', signatory: 'Paul Ternier', signatory_role: 'Président', address: '4 quai des Fictions', postal_code: '44000', city: 'Nantes', country: 'France' } }),
    st('st2', 'La Cale Sèche', 'Brest', ['Salle', 'Café Concert'], { address: '9 rue du Port-Imaginaire', website: 'https://calesche.test' }),
    st('st3', 'Théâtre du Rempart', 'Dijon', ['Théâtre', 'Scène nationale'], { address: '1 place de l’Exemple', notes: 'Fiche technique à envoyer à la direction technique.' }),
    st('st4', 'Salle Paul-Verdier', 'Lyon', ['Salle'], { address: '22 rue Fictive' }),
    st('st5', 'Le Préau', 'Tours', ['Association', 'Salle']),
    st('st6', 'La Fabrique Sonore', 'Lille', ['Scène de Musiques Actuelles', 'Salle'], { website: 'https://fabrique-sonore.test' }),
    st('st7', 'Festival des Tilleuls', 'Auch', ['Festival', 'Association'], { notes: 'Festival en plein air, jardin de l’Évêché.' }),
    st('st8', 'Rencontres du Littoral', 'Sète', ['Festival']),
    st('st9', 'Le Grand Kiosque', 'Rennes', ['Salle', 'Café Concert'], { address: '15 boulevard de l’Essai', website: 'https://grand-kiosque.test' }),
    st('st10', 'Festival des Marais', 'Niort', ['Festival', 'Mairie / Collectivité']),
    st('st11', 'Association Ondes Vives', 'Annecy', ['Association', 'Festival']),
    st('st12', 'La Vapeur', 'Dijon', ['Scène de Musiques Actuelles']),
    st('st13', 'Le Moulin', 'Besançon', ['Salle']),
    st('st14', 'Ville de Poitiers — service culture', 'Poitiers', ['Mairie / Collectivité']),
    st('st15', 'Le Rocher', 'Marseille', ['Salle', 'Bar / Club']),
    st('st16', 'Opéra de Limoges', 'Limoges', ['Théâtre']),
    st('sx1', 'Scène des Remparts', 'Vannes', ['Salle', 'Mairie / Collectivité']),
    st('sx2', 'Le Café des Rives', 'Angers', ['Café Concert', 'Bar / Club']),
    st('st17', 'Le Bocal', 'Rouen', ['Bar / Club'], { inactive_at: '2026-06-30', notes: 'Fermé depuis l’été 2026.' }),
    st('st18', 'Les Nuits Lumière', 'Strasbourg', ['Festival']),
    st('st19', 'Agence Contre-Champ', 'Paris', ['Agent tourneur', 'Producteur de Spectacles'], { website: 'https://contre-champ.test' }),
    st('st20', 'Centre culturel Le Phare', 'Bruxelles', ['Salle'], { address: 'Rue de l’Essai 3' }),
  ];
  // Contacts : fonctions (« Poste(s) ») ; ★ = contact principal (règle de main : ★ n'est pas une fonction)
  // V10 : prénom et nom séparés comme dans main (display_name = « Prénom Nom »), notes ; « ★ » dans roles = contact principal (règle actuelle de main)
  const ct = (id, display_name, roles, email, phone, o = {}) => { const [first_name, ...rest] = display_name.split(' ');
    return { id, first_name, last_name: rest.join(' '), display_name, roles, email, phone, email_2: o.email_2 || '', phone_2: o.phone_2 || '', notes: o.notes || '', created_at: o.created_at || '2026-01-15' }; };
  const CONTACTS = [
    ct('c1', 'Camille Rouet', ['Programmateur·rice', '★'], 'c.rouet@kiosque-rennes.test', '06 00 00 01 01'),
    ct('c2', 'Inès Carrel', ['Direction'], 'direction@marais-fest.test', '06 00 00 01 02'),
    ct('c3', 'Inès Moreau', ['Programmateur·rice'], 'ines.moreau@remparts.test', '06 00 00 01 03'),
    ct('c4', 'Paul Ledoux', ['Direction'], 'paul@cafedesrives.test', '02 00 00 01 04'),
    ct('c5', 'Morgane Le Gall', ['Programmateur·rice', '★'], 'morgane@calesche.test', '06 00 00 01 05', { email_2: 'prog@calesche.test' }),
    ct('c6', 'Yann Kerhervé', ['Régie technique'], 'regie@calesche.test', ''),
    ct('c7', 'Sophie Dariot', ['Programmateur·rice'], 'sophie.dariot@verdier.test', ''),
    ct('c8', 'Lucie Fabre', ['Production'], 'lucie@tilleuls.test', '06 00 00 01 08'),
    ct('c9', 'Nathan Esposito', ['Direction'], 'nathan@littoral.test', ''),
    ct('c10', 'Claire Vigier', ['Administration'], 'administration@opera-limoges.test', '05 00 00 01 10'),
    ct('c11', 'Sarah Benali', ['Programmateur·rice'], 'sarah@lerocher.test', ''),
    ct('c12', 'Paul Ternier', ['Président·e'], 'p.ternier@hangarbleu.test', '06 00 00 01 12'),
    ct('c13', 'Hugo Ménard', ['Régie générale'], 'hugo.menard@mail.test', '06 00 00 01 13'),
    ct('c14', 'Léa Garnier', ['Programmateur·rice'], 'lea@hangarbleu.test', ''),
    ct('c15', 'Jules Arnaud', ['Booker'], 'jules@contre-champ.test', '06 00 00 01 15'),
    ct('c16', 'Emma Laurent', ['Manager'], 'emma.laurent@mail.test', '06 00 00 01 16', { notes: 'Rencontrée aux Rencontres du Littoral. Pas encore rattachée à une structure.' }),   // V10 : contact sans structure (état vide)
  ];
  const CONTACT_ROLES = ['Programmateur·rice', 'Direction', 'Administration', 'Production', 'Régie générale', 'Régie technique', 'Communication', 'Billetterie', 'Président·e', 'Booker', 'Manager'];   // constants.js de main
  // Liens contact ↔ structure ; role : fonction propre à CETTE structure (vide = fonctions du contact, règle de main du 05/11/2026)
  const LINKS = [['c1', 'st9'], ['c2', 'st10'], ['c3', 'sx1'], ['c4', 'sx2'], ['c5', 'st2'], ['c6', 'st2'], ['c7', 'st4'], ['c8', 'st7'], ['c9', 'st8'], ['c10', 'st16'],
    ['c11', 'st15'], ['c12', 'st1'], ['c14', 'st1'], ['c13', 'st3', 'Direction technique'], ['c13', 'st12'], ['c15', 'st19'], ['c8', 'st11', 'Coordination']]
    .map(([contact_id, structure_id, role]) => ({ contact_id, structure_id, role: role || null }));
  // Festivals / salles / événements d'une structure (EVENT_KINDS, PRICING de main)
  const ev = (id, structure_id, kind, name, o = {}) => ({ id, structure_id, kind, name, date_start: o.date_start || null, date_end: o.date_end || null, period: o.period || '',
    place: o.place || '', city: o.city || '', capacity: o.capacity || null, pricing: o.pricing || '', price_avg: o.price_avg || null, notes: o.notes || '' });
  const EVENTS = [
    ev('e1', 'st1', 'Salle', 'Le Hangar Bleu', { city: 'Nantes', capacity: 450, pricing: 'Payant', price_avg: 18 }),
    ev('e2', 'st2', 'Salle', 'La Cale Sèche', { city: 'Brest', capacity: 220, pricing: 'Payant', price_avg: 12 }),
    ev('e3', 'st3', 'Salle', 'Grande salle', { city: 'Dijon', capacity: 620, pricing: 'Payant', price_avg: 24 }),
    ev('e4', 'st7', 'Festival', 'Festival des Tilleuls', { date_start: '2027-07-09', date_end: '2027-07-11', period: '2e week-end de juillet', place: 'Jardin de l’Évêché', city: 'Auch', capacity: 1200, pricing: 'Prix libre' }),
    ev('e5', 'st10', 'Festival', 'Festival des Marais', { period: 'mi-juillet', city: 'Niort', capacity: 3000, pricing: 'Payant', price_avg: 25 }),
    ev('e6', 'st8', 'Festival', 'Rencontres du Littoral', { period: 'fin août', city: 'Sète', pricing: 'Gratuit' }),
    ev('e7', 'st9', 'Salle', 'Le Grand Kiosque', { city: 'Rennes', capacity: 300, pricing: 'Payant' }),
    ev('e8', 'st11', 'Festival', 'Les Ondes du Lac', { period: 'juin', city: 'Annecy', capacity: 800, pricing: 'Payant', price_avg: 15 }),
    ev('e9', 'st11', 'Événement', 'Soirée de rentrée', { period: 'septembre', city: 'Annecy', pricing: 'Gratuit' }),
    ev('e10', 'st18', 'Festival', 'Les Nuits Lumière', { date_start: '2027-09-17', date_end: '2027-09-19', city: 'Strasbourg', capacity: 2000, pricing: 'Payant' }),
  ];
  const STRUCT_TAGS = ['Festival', 'Salle', 'Scène de Musiques Actuelles', 'Scène nationale', 'Théâtre', 'Café Concert', 'Bar / Club', 'Association', 'Mairie / Collectivité',
    'Comité des fêtes', 'Agent tourneur', 'Producteur de Spectacles', 'Labels', 'Médias', 'Managers', 'Entreprise'];   // constants.js de main
  const contactsOf = sid => LINKS.filter(l => l.structure_id === sid).map(l => CONTACTS.find(c => c.id === l.contact_id)).filter(Boolean);
  window.MATRICE_REPERTOIRE = { STRUCTURES, CONTACTS, LINKS, EVENTS, STRUCT_TAGS, GEO, LL, contactsOf, CONTACT_ROLES,
    EVENT_KINDS: ['Festival', 'Salle', 'Événement'], PRICING: ['Payant', 'Gratuit', 'Prix libre'] };
})();

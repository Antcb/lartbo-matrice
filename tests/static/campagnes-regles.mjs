// Chantier v2, §41 à §47 : campagnes Brevo (js/campagnes-regles.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const C = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/campagnes-regles.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const d = {structures: [{id: 's1', tags: ['Festival'], department_code: '45', region: 'Centre', capacity_1: 800}, {id: 's2', tags: ['SMAC'], department_code: '75', capacity_1: 300}, {id: 's3', tags: ['Festival'], inactive_at: '2026-01-01'}],
  salles: [{structure_id: 's2', capacity: 1200, configuration: 'plein_air'}],
  contacts: [{id: 'a', email: 'Prog@Festival.invalid', roles: ['Programmateur']}, {id: 'b', email: 'prog@festival.invalid'}, {id: 'c'}, {id: 'e', email: 'pas-une-adresse'},
    {id: 'f', email: 'f@smac.invalid', hors_prospection_at: '2026-01-01'}, {id: 'g', email: 'g@smac.invalid', roles: ['Régisseur']}, {id: 'h', email: 'h@inactif.invalid'}],
  liens: [{contact_id: 'a', structure_id: 's1'}, {contact_id: 'b', structure_id: 's1'}, {contact_id: 'c', structure_id: 's1'}, {contact_id: 'e', structure_id: 's1'}, {contact_id: 'f', structure_id: 's2'}, {contact_id: 'g', structure_id: 's2', role: 'Programmateur'}, {contact_id: 'h', structure_id: 's3'}],
  prospects: [{structure_id: 's2', project_id: 'art-a', status: 'Relancé'}]};
const r = C.destinataires({tags: ['Festival']}, d);
eq(r.retenus.map(x => x.email), ['prog@festival.invalid'], 'une adresse = un envoi ; structure inactive exclue');
eq(r.motifs, {'même adresse qu’un autre contact (un seul envoi)': 1, 'aucune adresse': 1, 'adresse invalide': 1}, 'exclusions expliquées');
eq(C.destinataires({fonctions: ['Programmateur']}, d).retenus.map(x => x.contact_id), ['a', 'g'], 'fonction générale ou propre à la structure');
eq(C.destinataires({jaugeMin: 1000}, d).motifs, {'hors prospection': 1}, 'jauge des salles comprise ; hors prospection jamais retenu');
eq(C.destinataires({configurations: ['plein_air'], projets: ['art-a'], statutsSuivi: ['Relancé']}, d).retenus.map(x => x.contact_id), ['g'], 'configuration des lieux, projet et statut de suivi');
eq(C.destinataires({tags: ['Festival'], exclure: ['b'], inclure: ['g']}, d).retenus.map(x => x.contact_id), ['a', 'g'], 'sélection manuelle : inclusion et exclusion');
eq(C.variable('PRENOM'), '{{ contact.PRENOM }}', 'variable Brevo');
eq(C.variable('prénom}}<script>'), '', 'variable invalide refusée');
const html = C.lettreHTML([{type: 'texte', html: '<p>Bonjour</p>'}, {type: 'bouton', texte: 'Réserver', lien: 'exemple.invalid/billets', couleur: 'red;x'}, {type: 'image', src: 'https://exemple.invalid/a.png', alt: '"x"'}]);
eq([html.includes('href="https://exemple.invalid/billets"'), html.includes('background:#283C63'), html.includes('alt="&quot;x&quot;"')], [true, true, true], 'blocs : lien complété, couleur contrôlée, texte échappé');
eq(C.deplacer([1, 2, 3], 0, 1), [2, 1, 3], 'réorganisation des blocs');
eq(C.actionsPermises('draft', {essai: true}).envoyer, false, 'mode essai : jamais d’envoi réel');
eq([C.actionsPermises('queued').annuler, C.actionsPermises('sent').modifier], [true, false], 'programmation annulable ; envoyée non modifiable');
eq(C.indicateurs({sent: 200, delivered: 190, uniqueViews: 95, uniqueClicks: 19, hardBounces: 4, softBounces: 6, unsubscriptions: 2}),
  {envoyes: 200, delivres: 190, delivrabilite: 95, ouvertures: 95, tauxOuverture: 50, clics: 19, tauxClic: 10, desabonnements: 2, erreurs: 10, plaintes: 0}, 'statistiques');
console.log(`campagnes-regles : ${n}/${n} essais passés`);

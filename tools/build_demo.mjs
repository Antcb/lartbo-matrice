// Version de DÉMONSTRATION de la Matrice (chantier v2, §89) : copie de l'application servie avec la base SIMULÉE des essais
// (tests/fixtures/mock-supabase.js) et des données FICTIVES ; aucun service réel (Supabase, Google, Pennylane, Brevo) n'est joint.
// Usage : node tools/build_demo.mjs <dossier de sortie>   (le dossier est recréé ; rien n'est écrit dans le dépôt)
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = resolve(process.argv[2] || 'demo-matrice');
if (OUT.startsWith(ROOT + '/') && !OUT.includes('/tests/')) { console.error('Sortie hors du dépôt attendue'); process.exit(1); }
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
for (const d of ['js', 'css', 'assets']) cpSync(join(ROOT, d), join(OUT, d), { recursive: true });
let html = readFileSync(join(ROOT, 'index.html'), 'utf8');
html = html.replace('<title>', '<title>Démonstration — ');
writeFileSync(join(OUT, 'index.html'), html);

const MOCK = readFileSync(join(ROOT, 'tests/fixtures/mock-supabase.js'), 'utf8');
// données fictives ajoutées pour les modules du chantier v2 (TVA, trajets, billetterie, canaux)
const EXTRA = `
;(function demo(){
  const D = window.__DB, Y = new Date().getFullYear(), iso = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const set = (key, value) => { const r = D.settings.find(x => x.key === key); if (r) r.value = value; else D.settings.push({ key, value }); };
  set('vehicles', [{ id: 've-demo', nom: 'Utilitaire de démonstration', type: 'utilitaire', carburant: 'gazole', conso: 9.5, classe_peage: '2', places: 3 }]);
  set('fuel_prices', { prix: { gazole: { prix: 1.79, maj_le: new Date().toISOString(), par: 'démonstration' } }, historique: [] });
  set('trajet_depart', { label: 'Base fictive, 45000 Ville', lat: 47.9, lng: 1.9 });
  set('vat_rules', { regles: [{ emetteur: 'artbo', destinataire: 'st-2', nature: 'commission', regime: 'autoliquidation', note: 'Exemple fictif' }], historique: [] });
  D.shows.push({ id: 'demo-bil', project_id: 'art-a', structure_id: 'st-1', venue: 'Salle de démonstration', city: 'Villeexemple', date: Y + '-12-20', status: 'Confirmée Salle',
    contract_type: 'Production', prod_mode: 'production', capacity: 320, break_even: 240, ticketing_enabled: true,
    production: { invitations: 20, tickets: [{ label: 'Plein tarif', qty: 200, price: 25 }, { label: 'Tarif réduit', qty: 100, price: 15 }] } });
  D.ticket_releves.push(
    { id: 'rl-d1', show_id: 'demo-bil', releve_le: iso(-14), total_vendus: 60, source: 'saisie', corrections: [], created_at: iso(-14) },
    { id: 'rl-d2', show_id: 'demo-bil', releve_le: iso(-7), total_vendus: 120, source: 'saisie', corrections: [], created_at: iso(-7) },
    { id: 'rl-d3', show_id: 'demo-bil', releve_le: iso(-1), total_vendus: 190, invitations: 12, par_tarif: { 0: 130, 1: 60 }, source: 'saisie', corrections: [], created_at: iso(-1) });
  // modules du chantier v2 (suite) : tournée, notes de frais, espaces, messagerie multicomptes, campagnes Brevo, paie — tout est fictif
  const d1 = Y + '-12-20', d0 = Y + '-12-19';
  D.tournees.push({ id: 'to-demo', project_id: 'art-a', nom: 'Tournée de démonstration', show_ids: ['demo-bil'], debut: d0, fin: d1, isolee: false, sequences: [], materiel: [{ materiel_id: 'mt-1', vehicule: 'Utilitaire de démonstration', ordre: 1 }],
    jours: { [d1]: { acces: 'Quai de déchargement côté rue (fictif)', technique: 'Fiche technique jointe (fictive)' } } });
  D.tournee_membres.push({ id: 'tm-1', tournee_id: 'to-demo', nom: 'Alex Exemple', mail: 'alex@exemple.invalid', telephone: '06 00 00 00 01', postes: ['musicien'], periodes: [], absences: [], droits: {} },
    { id: 'tm-2', tournee_id: 'to-demo', nom: 'Bo Fictif', postes: ['technicien', 'chauffeur'], periodes: [], absences: [], droits: {} },
    { id: 'tm-3', tournee_id: 'to-demo', nom: 'Cam Témoin', postes: ['tour_manager'], periodes: [], absences: [], droits: {} });
  D.tournee_evenements.push({ id: 'te-1', tournee_id: 'to-demo', date: d0, type: 'depart', nom: 'Départ de la base', debut: 600, tz: 'Europe/Paris', participants: [], visibilite: {} },
    { id: 'te-2', tournee_id: 'to-demo', date: d1, type: 'concert', debut: 1260, fin: 1350, tz: 'Europe/Paris', participants: [], visibilite: {} },
    { id: 'te-3', tournee_id: 'to-demo', date: d1, type: 'balances', debut: 0, fin: 60, rel: { ref: 'te-2', bord: 'debut', ecart: -240 }, tz: 'Europe/Paris', participants: [], visibilite: {} },
    { id: 'te-4', tournee_id: 'to-demo', date: d1, type: 'demontage', debut: 1380, fin: 1530, tz: 'Europe/Paris', participants: ['tm-2'], visibilite: {} });
  D.tournee_hebergements.push({ id: 'th-1', tournee_id: 'to-demo', nom: 'Hôtel de démonstration', adresse: '1 rue Fictive, 45000 Ville', arrivee: d0, depart: Y + '-12-21', petit_dejeuner: 'inclus',
    chambres: [{ id: 'ch-1', type: 'single', numero: '12', occupants: ['tm-1'] }, { id: 'ch-2', type: 'twin', numero: '14', occupants: ['tm-2', 'tm-3'] }], visibilite: {} });
  D.materiel.push({ id: 'mt-1', project_id: 'art-a', designation: 'Ampli guitare (fictif)', marque: 'Marque fictive', quantite: 1, poids: 22, valeur: 900, devise: 'EUR', origine: 'Japon', provenance: 'equipe', numero_serie: 'SN-DEMO-1', actif: true });
  D.espace_comptes.push({ email: 'alex@exemple.invalid', nom: 'Alex Exemple', postes: ['musicien'], projets: ['art-a'], droits: {}, actif: true });
  D.ndf_depenses.push({ id: 'nd-1', personne_email: 'testeur@example.com', date: d0, categorie: 'peage', fournisseur: 'Autoroute fictive', lignes_tva: [{ ttc: 24.6, taux: 20 }], statut_ligne: 'en_attente', devise: 'EUR', show_ids: [] });
  D.mail_comptes.push({ id: 'mc-demo', titulaire: 'testeur@example.com', partage_avec: [], fournisseur: 'imap', adresse: 'contact@pyrprod-fictif.invalid', nom: 'Boîte OVH (fictive)', actif: true,
    identites: [{ adresse: 'contact@pyrprod-fictif.invalid', nom: 'Pyrprod', defaut: true }], imap: { hote: 'ssl0.ovh.net', port: 993 }, smtp: { hote: 'ssl0.ovh.net', port: 465 } });
  D.campagnes_lettres.push({ id: 'cl-1', nom: 'Lettre de démonstration', blocs: [{ type: 'texte', html: '<p>Bonjour {{ contact.PRENOM }},</p><p>Voici nos prochaines dates (fictives).</p>' }, { type: 'bouton', texte: 'Voir les dates', lien: 'exemple.invalid' }] });
  window.__FN_DATA = { ...(window.__FN_DATA || {}),
    'brevo-campagnes': b => ({ campagnes: { ok: true, campaigns: [{ id: 1, name: 'Lettre d’automne (fictive)', subject: 'Nos dates', status: 'sent', sentDate: iso(-30), statistics: { globalStats: { sent: 420, delivered: 410, uniqueViews: 180, uniqueClicks: 41, unsubscriptions: 2 } } },
        { id: 2, name: 'Lettre d’hiver (fictive)', subject: 'Bientôt', status: 'draft', statistics: { globalStats: {} } }] },
      modeles: { ok: true, templates: [{ id: 9, name: 'Modèle maison (fictif)', subject: 'Objet' }] }, expediteurs: { ok: true, senders: [{ id: 1, name: 'Démonstration', email: 'demo@exemple.invalid', active: true }] },
      listes: { ok: true, lists: [{ id: 3, name: 'Programmateurs (fictive)', uniqueSubscribers: 120 }] } })[b.action] || { ok: false, error: 'Démonstration : Brevo n’est pas joint' },
    'agenda-ecrire': { ok: false, error: 'Démonstration : aucun agenda Google n’est joint' }, 'mail-imap': { ok: false, error: 'Démonstration : aucune boîte n’est jointe' },
    'espace-inviter': { ok: false, error: 'Démonstration : aucun mail n’est envoyé' }, 'sauvegarde-lancer': { ok: false, error: 'Démonstration : aucune sauvegarde réelle' } };
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div'); b.className = 'mode-note'; b.setAttribute('role', 'note');
    b.textContent = 'Version de démonstration — données fictives, aucun service réel n’est joint (mails, Drive, Pennylane, Brevo simulés). Les modifications sont perdues au rechargement.';
    document.body.prepend(b);
  });
})();`;
const vend = join(OUT, 'assets/vendor/supabase-js-2.45.4/supabase.js');
writeFileSync(vend, MOCK + EXTRA);
console.log('Démonstration prête : ' + OUT);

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
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div'); b.className = 'mode-note'; b.setAttribute('role', 'note');
    b.textContent = 'Version de démonstration — données fictives, aucun service réel n’est joint (mails, Drive, Pennylane, Brevo simulés). Les modifications sont perdues au rechargement.';
    document.body.prepend(b);
  });
})();`;
const vend = join(OUT, 'assets/vendor/supabase-js-2.45.4/supabase.js');
writeFileSync(vend, MOCK + EXTRA);
console.log('Démonstration prête : ' + OUT);

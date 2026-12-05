// Faux Supabase LOCAL (essais de la fonction mail-imap contre un vrai serveur IMAP Dovecot et un faux SMTP) : imite les seules routes
// utilisées (REST, fonctions SQL, stockage). Données FICTIVES, en mémoire. Usage : node tests/outils/faux-supabase.mjs <port> <fichier-état>
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const [port, etatFichier] = [Number(process.argv[2] || 54321), process.argv[3]];
const E = JSON.parse(readFileSync(etatFichier, 'utf8'));   // {tables: {mail_comptes: [...], mail_threads: [...]}, secrets: {...}, droits: {jeton: bool}, stockage: {"suivi/path": base64}}
const garder = () => writeFileSync(etatFichier, JSON.stringify(E, null, 1));
const filtre = (rows, q) => rows.filter(r => [...q.entries()].every(([k, v]) => {
  if (['select', 'on_conflict', 'limit', 'order'].includes(k)) return true;
  const m = /^eq\.(.*)$/.exec(v); return m ? String(r[k]) === m[1] : true; }));
const corps = req => new Promise(ok => { let b = ''; req.on('data', c => b += c); req.on('end', () => ok(b)); });
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), envoyer = (code, data, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type }); res.end(type === 'application/json' ? JSON.stringify(data) : data); };
  const jeton = String(req.headers.authorization || '').replace(/^Bearer /, '');
  try {
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      const f = u.pathname.slice(13), b = JSON.parse(await corps(req) || '{}');
      if (f === 'droit') return envoyer(200, E.droits?.[jeton] !== false);
      if (f === 'is_team') return envoyer(200, true);
      if (f === 'import_secret') return envoyer(200, E.secrets?.[b.k] ?? null);
      if (f === 'notifier') return envoyer(200, null);
      return envoyer(404, { message: 'fonction inconnue ' + f });
    }
    if (u.pathname.startsWith('/rest/v1/')) {
      const t = u.pathname.slice(9), rows = (E.tables[t] ||= []);
      if (req.method === 'GET') { const out = filtre(rows, u.searchParams);
        // règle de la base imitée : un compte n'est lisible que par son titulaire (jeton = adresse de la personne)
        const vis = t === 'mail_comptes' ? out.filter(c => c.titulaire === jeton || (c.partage_avec || []).includes(jeton) || jeton === 'service') : out;
        return /vnd\.pgrst\.object/.test(req.headers.accept || '') ? (vis.length === 1 ? envoyer(200, vis[0]) : envoyer(406, { message: 'aucune ligne' })) : envoyer(200, vis); }
      if (req.method === 'POST') { const arr = [].concat(JSON.parse(await corps(req))), cle = (u.searchParams.get('on_conflict') || 'id').split(',');
        for (const p of arr) { const ex = rows.find(r => cle.every(k => r[k] != null && String(r[k]) === String(p[k]))); if (ex) Object.assign(ex, p); else rows.push({ id: crypto.randomUUID(), ...p }); }
        garder(); return envoyer(201, arr); }
      if (req.method === 'PATCH') { const p = JSON.parse(await corps(req)); for (const r of filtre(rows, u.searchParams)) Object.assign(r, p); garder(); return envoyer(204, ''); }
    }
    if (u.pathname.startsWith('/storage/v1/object/')) {
      const k = decodeURIComponent(u.pathname.slice(19).replace(/^authenticated\//, '')), b64 = E.stockage?.[k];
      // stockage lu avec les droits de la personne : E.stockage_refus liste les chemins interdits à un jeton
      if (!b64 || (E.stockage_refus?.[jeton] || []).includes(k)) return envoyer(400, { error: 'not_found', message: 'Object not found' });
      return envoyer(200, Buffer.from(b64, 'base64'), 'application/pdf');
    }
    envoyer(404, { message: 'route inconnue ' + u.pathname });
  } catch (e) { envoyer(500, { message: String(e) }); }
}).listen(port, '127.0.0.1', () => console.log('faux supabase prêt', port));
if (!existsSync(etatFichier)) throw new Error('état absent');

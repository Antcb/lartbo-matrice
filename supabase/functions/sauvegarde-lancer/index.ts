// Sauvegarde lancée à la main depuis MATRICE (chantier v2, §18) : déclenche le flux « Sauvegarde quotidienne » du dépôt privé
// lartbo-matrice-backup (bouton « Run workflow » de GitHub), sans attendre la nuit.
// Appel : POST {} avec le jeton de la session → { ok: true } ou { ok: false, error }. Réservé aux administrateurs (est_admin).
// Jeton GitHub : coffre private.import_secrets 'github_dispatch_token' (jeton à portée limitée : dépôt de sauvegarde, droit « Actions : écriture »
// seulement), créé par Anthony (A21). ⚠ Non déployée (chantier v2) ; « Verify JWT » activé ; APRÈS la migration v2_10.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const URL_ = Deno.env.get('SUPABASE_URL')!, ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const DEPOT = 'Antcb/lartbo-matrice-backup', FLUX = 'sauvegarde.yml';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'méthode refusée' }, 405);
  try {
    const moi = createClient(URL_, ANON, { auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
    const { data: ok } = await moi.rpc('est_admin');
    if (ok !== true) return json({ ok: false, error: 'réservé aux administrateurs' }, 403);
    const { data: jeton, error } = await admin.rpc('import_secret', { k: 'github_dispatch_token' });
    if (error || !jeton) return json({ ok: false, error: 'jeton GitHub absent du coffre (à créer)' }, 503);
    const r = await fetch(`https://api.github.com/repos/${DEPOT}/actions/workflows/${FLUX}/dispatches`, { method: 'POST',
      headers: { Authorization: `Bearer ${jeton}`, Accept: 'application/vnd.github+json', 'User-Agent': 'matrice-sauvegarde' }, body: JSON.stringify({ ref: 'main' }) });
    if (r.status !== 204) { console.error('sauvegarde-lancer : GitHub', r.status); return json({ ok: false, error: 'GitHub a refusé le lancement (voir le journal)' }, 502); }
    return json({ ok: true });
  } catch (err) {
    console.error('sauvegarde-lancer : erreur interne', (err as any)?.name || 'inconnue');
    return json({ ok: false, error: 'erreur interne de la fonction sauvegarde-lancer' }, 500);
  }
});

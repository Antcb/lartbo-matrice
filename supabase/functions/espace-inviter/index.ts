// Espaces individuels (chantier v2, §64) : invitation nominative d'une personne à son espace (espace.html).
// Appel par l'application (équipe connectée) : POST { email } avec le jeton de la session → { ok: true, envoye: true } ou { ok: false, error }.
// Contrôles : appelant membre de l'équipe (is_team via son jeton) ; la personne a une fiche espace_comptes active (créée par l'équipe).
// Effet : Supabase envoie à la personne un lien de connexion (création du compte de connexion si besoin, sans mot de passe) vers espace.html.
// Ne donne AUCUN droit : les droits viennent des Réglages (espace_droits) et du compte espace_comptes, contrôlés par les fonctions espace_*.
// ⚠ Non déployée (chantier v2) ; à déployer avec « Verify JWT » activé, APRÈS la migration v2_09. Réglage nécessaire : adresse du site
// (settings.site_url) dans les adresses de redirection autorisées de Supabase Auth.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
// (relecture) droits du profil (v2_10) appliqués aussi par la fonction serveur, avec la même fonction que la base (droit) ; compte sans
// profil : tous les droits ; base pas encore migrée (fonction absente) : comportement d'avant ; toute autre erreur : refus
const peut = async (c: any, fn: 'droit' | 'droit_transversal', args: Record<string, string>) => {
  const { data, error } = await c.rpc(fn, args);
  if (error) return /PGRST202|42883|Could not find the function/.test(`${error.code} ${error.message}`);
  return data !== false;
};

const URL_ = Deno.env.get('SUPABASE_URL')!, SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const refus = (error: string, status: number) => json({ ok: false, error }, status);
const MAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return refus('méthode refusée', 405);
  try {
    const jeton = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const moi = createClient(URL_, ANON, { auth: { persistSession: false }, global: { headers: { Authorization: 'Bearer ' + jeton } } });
    const { data: equipe, error: e1 } = await moi.rpc('is_team');
    if (e1 || equipe !== true) return refus('réservé à l’équipe', 403);
    if (!(await peut(moi, 'droit', { p_module: 'espaces', p_action: 'creation' }))) return refus('droit insuffisant (profil : espaces individuels)', 403);
    const b = await req.json().catch(() => null), email = String(b?.email || '').trim().toLowerCase();
    if (!MAIL.test(email)) return refus('adresse invalide', 400);
    const { data: compte } = await admin.from('espace_comptes').select('email, actif').eq('email', email).maybeSingle();
    if (!compte?.actif) return refus('crée d’abord l’espace de la personne (actif)', 400);
    const { data: site } = await admin.from('settings').select('value').eq('key', 'site_url').maybeSingle();
    const redirectTo = String(site?.value || '').replace(/\/?$/, '/') + 'espace.html';
    // compte de connexion existant : simple lien de connexion ; sinon invitation (création du compte de connexion)
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (error && !/already been registered|already registered|exists/i.test(error.message)) { console.error('espace-inviter', error.status); return refus('invitation impossible pour le moment', 503); }
    if (error) { const r = await admin.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } }); if (r.error) return refus('lien de connexion impossible pour le moment', 503); }
    await admin.from('espace_comptes').update({ invite_le: new Date().toISOString() }).eq('email', email);
    return json({ ok: true, envoye: true });
  } catch (err) {
    console.error('espace-inviter : erreur interne', (err as any)?.name || 'inconnue');
    return refus('erreur interne de la fonction espace-inviter', 500);
  }
});

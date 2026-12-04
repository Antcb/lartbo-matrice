// Écriture des dates Option / Confirmé dans les agendas Google des artistes (chantier v2, §20 à §22). Règles : regles.ts.
//   équipe connectée : { mode: 'apercu', project_id } → plan (créations, modifications, déplacements, suppressions) SANS rien écrire ;
//                      { mode: 'appliquer', project_id } → applique le plan (première synchronisation validée, puis à la demande) ;
//   tâche planifiée (en-tête x-hook-secret = secret « cal_sync_hook ») : { mode: 'file' } → agendas dont une date a changé (agenda_file).
// N'écrit que si l'agenda a l'écriture activée (artist_calendars.ecriture) ET une première synchronisation validée (ecriture_validee_le),
// sauf « appliquer » (qui EST la validation). Une modification faite dans Google ne change jamais MATRICE (rien n'est relu vers les dates).
// ⚠ Non déployée (chantier v2) ; APRÈS la migration v2_11 et l'installation du script d'écriture (apps-script/agenda-ecriture, A25).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { plan } from './regles.ts';
// (relecture) droits du profil (v2_10) appliqués aussi par la fonction serveur, avec la même fonction que la base (droit) ; compte sans
// profil : tous les droits ; base pas encore migrée (fonction absente) : comportement d'avant ; toute autre erreur : refus
const peut = async (c: any, fn: 'droit' | 'droit_transversal', args: Record<string, string>) => {
  const { data, error } = await c.rpc(fn, args);
  if (error) return /PGRST202|42883|Could not find the function/.test(`${error.code} ${error.message}`);
  return data !== false;
};

const URL_ = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const same = (a: string, b: string) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
const DAY = 86_400_000;

async function script(url: string, secret: string, action: string, payload: Record<string, unknown>) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...payload, action, secret }) });
  const j = JSON.parse(await r.text().catch(() => '{}') || '{}'); if (!j?.ok) throw new Error(String(j?.error || 'script d’écriture des agendas : refus').slice(0, 300)); return j;
}
async function synchroniser(cal: any, ecrire: boolean, url: string, secret: string) {
  const { data: shows } = await admin.from('shows').select('id, status, date, date_end, venue, city, archived_at').eq('project_id', cal.project_id);
  const { data: liens } = await admin.from('agenda_liens').select('show_id, event_id, signature').eq('project_id', cal.project_id);
  const { data: reglage } = await admin.from('settings').select('value').eq('key', 'agenda_option_artiste').maybeSingle();
  const now = Date.now(), tmin = new Date(now - 30 * DAY).toISOString(), tmax = new Date(now + 550 * DAY).toISOString();
  const { events } = await script(url, secret, 'lister', { calendar_id: cal.calendar_id, time_min: tmin, time_max: tmax });
  const futur = (shows || []).filter((s: any) => s.date && s.date >= tmin.slice(0, 10));   // fenêtre : dates à venir (et 30 jours passés)
  const p = plan(futur, liens || [], events || [], { option_artiste: reglage?.value === true }, cal.project_id);
  if (!ecrire) return { plan: p };
  const r = await script(url, secret, 'appliquer', { calendar_id: cal.calendar_id, projet: cal.project_id, creer: [...p.creer, ...p.recreer], modifier: p.modifier, supprimer: p.supprimer });
  for (const c of [...r.crees, ...r.modifies]) {
    const voulu = [...p.creer, ...p.recreer, ...p.modifier].find((x: any) => x.show_id === c.show_id);
    await admin.from('agenda_liens').upsert({ show_id: c.show_id, project_id: cal.project_id, calendar_id: cal.calendar_id, event_id: c.event_id, signature: voulu?.signature || null, synced_at: new Date().toISOString() }, { onConflict: 'show_id' });
  }
  for (const s of r.supprimes) await admin.from('agenda_liens').delete().eq('show_id', s.show_id).eq('event_id', s.event_id);
  await admin.from('artist_calendars').update({ ecriture_le: new Date().toISOString(), ecriture_erreur: r.erreurs.length ? r.erreurs.map((e: any) => e.error).join(' ; ').slice(0, 500) : null }).eq('id', cal.id);
  return { plan: p, resultat: { crees: r.crees.length, modifies: r.modifies.length, supprimes: r.supprimes.length, erreurs: r.erreurs } };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'méthode refusée' }, 405);
  try {
    const hook = req.headers.get('x-hook-secret') || '';
    const { data: hs } = hook ? await admin.rpc('import_secret', { k: 'cal_sync_hook' }) : { data: null };
    let auto = !!hook && !!hs && same(hook, String(hs)), team = false;
    let u2: any = null;
    if (!auto) { u2 = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } }, auth: { persistSession: false } });
      const { data } = await u2.rpc('is_team'); team = data === true; }
    if (!auto && !team) return json({ ok: false, error: 'Accès refusé' }, 403);
    const { data: sec } = await admin.rpc('import_secret', { k: 'agenda_ecriture_secret' });
    const { data: u } = await admin.schema('private').from('sync_urls').select('url').eq('key', 'agenda_ecriture').maybeSingle();
    if (!sec || !u?.url) return json({ ok: false, error: 'Script d’écriture des agendas non installé (secret ou adresse absents)' });
    const b = await req.json().catch(() => ({}));
    if (b?.mode === 'apercu' || b?.mode === 'appliquer') {
      if (!team) return json({ ok: false, error: 'Réservé à l’équipe' }, 403);
      if (!(await peut(u2, 'droit', { p_module: 'projets', p_action: b.mode === 'appliquer' ? 'modification' : 'consultation' }))) return json({ ok: false, error: 'Droit insuffisant (profil : projets)' }, 403);
      const { data: cal } = await admin.from('artist_calendars').select('*').eq('project_id', String(b.project_id || '')).maybeSingle();
      if (!cal?.ecriture) return json({ ok: false, error: 'Écriture non activée pour cet agenda' });
      const out = await synchroniser(cal, b.mode === 'appliquer', u.url, String(sec));
      if (b.mode === 'appliquer' && !cal.ecriture_validee_le) await admin.from('artist_calendars').update({ ecriture_validee_le: new Date().toISOString() }).eq('id', cal.id);
      return json({ ok: true, ...out });
    }
    if (b?.mode === 'file' && auto) {
      const { data: file } = await admin.from('agenda_file').select('project_id').limit(50);
      const projets = [...new Set((file || []).map((f: any) => f.project_id))], bilan: any[] = [];
      for (const pid of projets) {
        const { data: cal } = await admin.from('artist_calendars').select('*').eq('project_id', pid).maybeSingle();
        if (cal?.ecriture && cal.ecriture_validee_le && cal.status === 'actif') {
          try { bilan.push({ project_id: pid, ...(await synchroniser(cal, true, u.url, String(sec))).resultat }); }
          catch (e) { await admin.from('artist_calendars').update({ ecriture_erreur: String((e as Error).message).slice(0, 500) }).eq('id', cal.id); continue; }
        }
        await admin.from('agenda_file').delete().eq('project_id', pid);
      }
      return json({ ok: true, bilan });
    }
    return json({ ok: false, error: 'mode inconnu' }, 400);
  } catch (err) {
    console.error('agenda-ecrire', (err as Error)?.message?.slice(0, 200));
    return json({ ok: false, error: 'Synchronisation de l’agenda impossible pour le moment (détail dans le journal du serveur)' }, 500);
  }
});

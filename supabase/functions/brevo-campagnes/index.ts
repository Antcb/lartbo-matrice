// Campagnes Brevo depuis MATRICE (chantier v2, §41 à §47). Brevo reste le SEUL moteur de diffusion : MATRICE appelle l'API officielle v3.
// Équipe connectée seulement ; clé Brevo lue côté serveur (settings.brevo_api_key, jamais dans le navigateur).
// Actions : campagnes, campagne, statistiques, modeles, modele, expediteurs, listes, segments, historique (d'un contact),
//           creer, modifier, dupliquer, test, programmer, annuler, envoyer, liste_depuis_selection.
// Garde-fous : en mode essai (settings.brevo_essai_emails non vide) : envoi réel refusé, test seulement vers ces adresses, liste créée
// limitée à ces adresses ; envoi immédiat seulement avec confirmation explicite { confirmation: 'ENVOYER' } ; une campagne envoyée ne
// se modifie pas ; un modèle d'origine n'est jamais modifié (copie par templateId ou HTML d'une copie).
// Suivi des ouvertures : l'API de création de campagne n'offre AUCUN paramètre pour le désactiver (vérifié le 03/12/2026 dans la
// référence officielle) : affiché comme « actif (réglage Brevo) », jamais présenté comme désactivé.
// ⚠ Non déployée (chantier v2). « liste_depuis_selection » ajoute des contacts à une liste Brevo : interdit tant qu'Anthony n'a pas levé
// la règle « un contact déjà présent dans Brevo n'est jamais modifié, ni ses listes » (A27) — refus explicite sans le réglage brevo_listes_campagnes.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
// (relecture) droits du profil (v2_10) appliqués aussi par la fonction serveur, avec la même fonction que la base (droit) ; compte sans
// profil : tous les droits ; base pas encore migrée (fonction absente) : comportement d'avant ; toute autre erreur : refus
const peut = async (c: any, fn: 'droit' | 'droit_transversal', args: Record<string, string>) => {
  const { data, error } = await c.rpc(fn, args);
  if (error) return /PGRST202|42883|Could not find the function/.test(`${error.code} ${error.message}`);
  return data !== false;
};

const URL_ = Deno.env.get('SUPABASE_URL')!, API = 'https://api.brevo.com/v3';
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const id = (v: unknown) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw new Error('identifiant invalide'); return n; };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'méthode refusée' }, 405);
  try {
    const moi = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
    const { data: equipe } = await moi.rpc('is_team'); if (equipe !== true) return json({ ok: false, error: 'Réservé à l’équipe' }, 403);
    const { data: st } = await admin.from('settings').select('key,value').in('key', ['brevo_api_key', 'brevo_essai_emails', 'brevo_listes_campagnes']);
    const val = (k: string) => st?.find((r: any) => r.key === k)?.value;
    const cle = String(val('brevo_api_key') || ''); if (!cle) return json({ ok: false, error: 'Clé Brevo absente (Réglages › Brevo)' });
    const essai = (Array.isArray(val('brevo_essai_emails')) ? val('brevo_essai_emails') : String(val('brevo_essai_emails') || '').split(/[,\s]+/)).map((x: string) => String(x).trim().toLowerCase()).filter(Boolean);
    const b = await req.json().catch(() => ({}));
    const appel = async (chemin: string, init: RequestInit = {}) => {
      const r = await fetch(API + chemin, { ...init, headers: { 'api-key': cle, accept: 'application/json', 'content-type': 'application/json', ...(init.headers || {}) } });
      const t = await r.text(); const j = t ? JSON.parse(t) : {}; if (!r.ok) throw new Error('Brevo : ' + String(j?.message || r.status).slice(0, 200)); return j;
    };
    const champs = (p: any) => ({ name: p.nom, subject: p.objet, sender: p.expediteur, replyTo: p.reponse || undefined, previewText: p.apercu || undefined,
      recipients: { listIds: p.listes || [], exclusionListIds: p.exclusions || [], segmentIds: p.segments?.length ? p.segments : undefined },
      ...(p.modele_id ? { templateId: id(p.modele_id) } : { htmlContent: String(p.html || '') }), mirrorActive: p.miroir !== false, tag: 'MATRICE' });
    const actionCamp: Record<string, string> = { creer: 'creation', dupliquer: 'creation', modifier: 'modification', annuler: 'modification', test: 'modification',
      programmer: 'modification', envoyer: 'modification', liste_depuis_selection: 'modification' };
    if (!(await peut(moi, 'droit', { p_module: 'communication', p_action: actionCamp[b.action] || 'consultation' }))) return json({ ok: false, error: 'Droit insuffisant (profil : communication)' }, 403);
    switch (b.action) {
      case 'campagnes': return json({ ok: true, ...(await appel(`/emailCampaigns?limit=50&offset=${Number(b.offset) || 0}&sort=desc&statistics=globalStats`)) });
      case 'campagne': return json({ ok: true, campagne: await appel(`/emailCampaigns/${id(b.id)}?statistics=linksStats`) });
      case 'statistiques': return json({ ok: true, campagne: await appel(`/emailCampaigns/${id(b.id)}?statistics=globalStats`), suivi_ouvertures: 'actif (réglage Brevo, non désactivable par l’API)' });
      case 'modeles': return json({ ok: true, ...(await appel('/smtp/templates?templateStatus=true&limit=100&sort=desc')) });
      case 'modele': return json({ ok: true, modele: await appel(`/smtp/templates/${id(b.id)}`) });
      case 'expediteurs': return json({ ok: true, ...(await appel('/senders')) });
      case 'listes': return json({ ok: true, ...(await appel('/contacts/lists?limit=50&sort=desc')) });
      case 'segments': return json({ ok: true, ...(await appel('/contacts/segments?limit=50&sort=desc')) });
      case 'historique': return json({ ok: true, ...(await appel(`/contacts/${encodeURIComponent(String(b.email || ''))}/campaignStats`)) });
      case 'creer': return json({ ok: true, ...(await appel('/emailCampaigns', { method: 'POST', body: JSON.stringify(champs(b)) })) });
      case 'modifier': { const c = await appel(`/emailCampaigns/${id(b.id)}`); if (!['draft', 'suspended'].includes(c.status)) return json({ ok: false, error: 'Campagne déjà programmée ou envoyée : non modifiable' });
        await appel(`/emailCampaigns/${id(b.id)}`, { method: 'PUT', body: JSON.stringify(champs(b)) }); return json({ ok: true }); }
      case 'dupliquer': { const c = await appel(`/emailCampaigns/${id(b.id)}`);
        return json({ ok: true, ...(await appel('/emailCampaigns', { method: 'POST', body: JSON.stringify({ name: 'Copie de ' + c.name, subject: c.subject, sender: { email: c.sender?.email, name: c.sender?.name }, replyTo: c.replyTo, htmlContent: c.htmlContent, recipients: { listIds: c.recipients?.lists || [] }, tag: 'MATRICE' }) })) }); }
      case 'test': { const a = (Array.isArray(b.adresses) ? b.adresses : []).map((x: string) => String(x).trim().toLowerCase()).filter(Boolean);
        // (relecture) liste vide : Brevo enverrait le test à TOUTE la liste de test du compte — refusé ; 10 adresses au plus, toutes valides
        if (!a.length || a.length > 10 || a.some((x: string) => !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(x))) return json({ ok: false, error: 'Indique 1 à 10 adresses de test valides' });
        if (essai.length && a.some((x: string) => !essai.includes(x))) return json({ ok: false, error: 'Mode essai : test vers les adresses d’essai seulement' });
        await appel(`/emailCampaigns/${id(b.id)}/sendTest`, { method: 'POST', body: JSON.stringify({ emailTo: a }) }); return json({ ok: true }); }
      case 'programmer': if (essai.length) return json({ ok: false, error: 'Mode essai : aucune programmation réelle' });
        if (b.confirmation !== 'ENVOYER') return json({ ok: false, error: 'Confirmation d’envoi manquante' });   // envoi réel différé : même confirmation
        if (!b.quand || Date.parse(b.quand) < Date.now() + 5 * 60e3) return json({ ok: false, error: 'Date d’envoi à au moins 5 minutes d’ici' });
        await appel(`/emailCampaigns/${id(b.id)}`, { method: 'PUT', body: JSON.stringify({ scheduledAt: new Date(b.quand).toISOString() }) }); return json({ ok: true });
      case 'annuler': await appel(`/emailCampaigns/${id(b.id)}/status`, { method: 'PUT', body: JSON.stringify({ status: 'suspended' }) }); return json({ ok: true });
      case 'envoyer': if (essai.length) return json({ ok: false, error: 'Mode essai : aucun envoi réel' });
        if (b.confirmation !== 'ENVOYER') return json({ ok: false, error: 'Confirmation d’envoi manquante' });
        await appel(`/emailCampaigns/${id(b.id)}/sendNow`, { method: 'POST' }); return json({ ok: true });
      case 'liste_depuis_selection': {
        if (val('brevo_listes_campagnes') !== true) return json({ ok: false, error: 'Création de listes de campagne non autorisée : elle modifierait les listes de contacts déjà présents dans Brevo (décision A27)' });
        const emails = [...new Set((b.emails || []).map((x: string) => String(x).trim().toLowerCase()))].filter((e: string) => !essai.length || essai.includes(e));
        const l = await appel('/contacts/lists', { method: 'POST', body: JSON.stringify({ name: String(b.nom || 'Sélection MATRICE').slice(0, 100), folderId: Number(b.dossier) || 1 }) });
        for (let i = 0; i < emails.length; i += 150) await appel(`/contacts/lists/${l.id}/contacts/add`, { method: 'POST', body: JSON.stringify({ emails: emails.slice(i, i + 150) }) });
        return json({ ok: true, liste_id: l.id, ajoutes: emails.length });
      }
    }
    return json({ ok: false, error: 'action inconnue' }, 400);
  } catch (e) {
    const m = String((e as Error)?.message || ''); console.error('brevo-campagnes', m.slice(0, 200));
    return json({ ok: false, error: /^Brevo : |identifiant invalide/.test(m) ? m : 'Brevo injoignable pour le moment' }, 502);
  }
});

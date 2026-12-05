// Export complet pour la sauvegarde quotidienne (dépôt privé lartbo-matrice-backup).
// Appel : POST { secret } → { tables: { nom: [lignes] }, files: [{ bucket, path, url, size }] }
// Les liens des fichiers sont temporaires (2 h) ; le secret est dans private.import_secrets ('backup_secret').
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const TABLES = ['app_users', 'settings', 'partners', 'projects', 'structures', 'contacts', 'contact_structures',
  'shows', 'show_payments', 'prospects', 'prospect_logs', 'prospect_files', 'tasks',
  'structure_events', 'project_logs', 'project_members', 'attachments', 'notifications', 'mail_templates', 'employees', 'budget_lines',
  'finance_log', 'commission_transfers',   // journal des modifications financières (lot D1) : à déployer APRÈS la migration v1.42 (sinon la sauvegarde échoue)
  'pennylane_a_rattacher', 'pennylane_rattachements',   // rattachements Pennylane (v1.56.9) : à déployer APRÈS la migration v1.56.9
  'spectacles',   // spectacles d'un artiste (v1.57) : à déployer APRÈS la migration v1.57 (sinon la sauvegarde échoue)
  'result_closures',   // historique des clôtures / réouvertures du résultat (v1.51 ; absent de la sauvegarde JSON jusqu'à la v1.60.3)
  'show_deletions',   // journal des suppressions de dates (v1.60.3) : à déployer APRÈS la migration v1.60.3 (sinon la sauvegarde échoue)
  'artist_calendars', 'artist_calendar_events',   // agendas des artistes (v1.62) : à déployer APRÈS la migration v1.62 des calendriers
  'mail_threads', 'mail_messages', 'mail_sync_state',   // messagerie (v1.61) : à déployer APRÈS la migration v1.61
  'prospection_memoire',   // liste d'opposition des adresses exclues de la prospection (lot Brevo, migration 2026-11-08_brevo_rattachements) : à déployer APRÈS cette migration (sinon la sauvegarde échoue)
  'brevo_fiches', 'brevo_journal',   // registre et journal Brevo (v1.64) : à déployer APRÈS la migration v1.64 (sinon la sauvegarde échoue)
  'facture_corrections',   // corrections de factures émises (v1.68) : à déployer APRÈS la migration v1.68 (sinon la sauvegarde échoue)
  'pennylane_avoirs', 'pennylane_virements',   // avoirs importés de Pennylane (v1.69) : à déployer APRÈS la migration v1.69 (sinon la sauvegarde échoue)
  'reglements',   // encaissements et remboursements (v1.70) : à déployer APRÈS la migration v1.70 (sinon la sauvegarde échoue)
  'factures_remplacees', 'virements_groupes', 'rattachements_journal',   // rattachements manuels (v1.71) : à déployer APRÈS la migration v1.71 (sinon la sauvegarde échoue)
  'annulations', 'annulations_journal',   // fiches d'annulation des dates (v1.72) : à déployer APRÈS la migration v1.72 (sinon la sauvegarde échoue)
  'show_reports', 'commission_restitutions',   // reports de dates et restitutions de commission (v1.74) : à déployer APRÈS la migration v1.74 (sinon la sauvegarde échoue)
  'import_lots',   // récapitulatifs des imports Excel (v1.81) : à déployer APRÈS la migration v1.81 (sinon la sauvegarde échoue)
  'user_preferences',   // préférences personnelles, notifications (v1.82)
  'trajets',
  'ticket_releves',
  'ndf_notes', 'ndf_depenses', 'ndf_avances',
  'tournees', 'tournee_membres', 'tournee_evenements', 'tournee_hebergements', 'tournee_repas', 'tournee_transports', 'materiel', 'ata_carnets', 'guest_demandes', 'tournee_publications', 'tournee_liens', 'tournee_annonces', 'tournee_regimes', 'tournee_couts',
  'espace_comptes', 'espace_dispos', 'dispo_demandes', 'dispo_reponses', 'espace_modifs', 'prestataire_factures',
  'organisations', 'profils', 'utilisateur_profils', 'journal_modifs', 'corbeille',
  'mail_comptes', 'mail_rattachements', 'mail_brouillons',
  'campagnes_selections', 'campagnes_lettres'];   // campagnes Brevo : APRÈS la migration v2_13   // messagerie multicomptes (chantier v2) : APRÈS la migration v2_12   // sécurité (chantier v2) : APRÈS la migration v2_10   // espaces individuels (chantier v2) : à déployer APRÈS la migration v2_09   // Tour Management (chantier v2) : à déployer APRÈS la migration v2_08
  //   // notes de frais (chantier v2) : à déployer APRÈS la migration v2_07   // relevés de billetterie (chantier v2, §25) : à déployer APRÈS la migration v2_05 (sinon la sauvegarde échoue)   // trajets (chantier v2, §11 à §14) : à déployer APRÈS la migration v2_04 (sinon la sauvegarde échoue)   // préférences personnelles, notifications (v1.82) : à déployer APRÈS la migration v1.82 (sinon la sauvegarde échoue)
// colonne(s) de tri pour lire les grandes tables page par page
const ORDER: Record<string, string[]> = { app_users: ['email'], settings: ['key'], contact_structures: ['contact_id', 'structure_id'], prospection_memoire: ['email'], mail_sync_state: ['mailbox'], brevo_fiches: ['email'], user_preferences: ['email'], tournee_regimes: ['membre_id'], espace_comptes: ['email'], dispo_reponses: ['demande_id', 'email'], utilisateur_profils: ['email'] };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

async function all(table: string) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select('*');
    for (const c of ORDER[table] || ['id']) q = q.order(c, { ascending: true });
    const { data, error } = await q.range(from, from + 999);
    if (error) throw new Error(table + ' : ' + error.message);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

Deno.serve(async (req) => {
  try {
    const { secret } = await req.json().catch(() => ({}));
    const { data: expected } = await sb.rpc('import_secret', { k: 'backup_secret' });
    if (!expected || secret !== expected) return json({ error: 'refusé' }, 403);

    const tables: Record<string, unknown[]> = {};
    for (const t of TABLES) tables[t] = await all(t);

    // Tous les fichiers stockés, avec leur espace de stockage : pièces des suivis, tâches, projets, budgets, encaissements,
    // pièces jointes des modèles de mail (« suivi ») et pièces des salariés pas encore rangées dans le Drive (« rh »)
    const T = tables as Record<string, any[]>;
    const files: { bucket: string; path: string; size: number }[] = [
      ...T.prospect_files.filter((f) => f.mime !== 'link'), ...T.attachments,
      ...T.projects.flatMap((p) => [p.photo_path, p.photo_orig].filter(Boolean).map((path: string) => ({ path }))),
      ...T.budget_lines.filter((l) => l.file_path).map((l) => ({ path: l.file_path })),
      ...T.show_payments.filter((p) => p.file_path).map((p) => ({ path: p.file_path })),
      ...T.mail_templates.flatMap((m) => (m.attachments || []).filter((a: any) => a?.path).map((a: any) => ({ path: a.path, size: a.size }))),
    ].filter((f: any) => f.path).map((f: any) => ({ bucket: 'suivi', path: f.path, size: f.size || 0 }))
      .concat(T.employees.flatMap((e) => (e.docs || []).filter((d: any) => d?.path && !d.file_id).map((d: any) => ({ bucket: 'rh', path: d.path, size: 0 }))))
      // fichiers envoyés par les artistes (fiche artiste) pas encore rangés dans le Drive (« artiste »)
      .concat(T.projects.flatMap((p) => (p.artist_docs || []).filter((d: any) => d?.path && !d.file_id).map((d: any) => ({ bucket: 'artiste', path: d.path, size: 0 }))));
    const out: { bucket: string; path: string; url: string; size: number }[] = [];
    for (const bucket of ['suivi', 'rh', 'artiste']) {
      const list = [...new Map(files.filter((f) => f.bucket === bucket).map((f) => [f.path, f])).values()];
      for (let i = 0; i < list.length; i += 100) {
        const chunk = list.slice(i, i + 100);
        const { data, error } = await sb.storage.from(bucket).createSignedUrls(chunk.map((f) => f.path), 7200);
        if (error) throw error;
        // chemin d'origine pour « suivi » (compatible avec les sauvegardes existantes), préfixé pour « rh » et « artiste »
        data.forEach((d, j) => d.signedUrl && out.push({ bucket, path: (bucket === 'suivi' ? '' : bucket + '/') + chunk[j].path, url: d.signedUrl, size: chunk[j].size }));
      }
    }
    return json({ exported_at: new Date().toISOString(), tables, files: out });
  } catch (err) {
    return json({ error: String((err as any)?.message || err) }, 500);
  }
});

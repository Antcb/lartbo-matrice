/*
 * Fausse base Supabase pour les tests (remplace la bibliothèque supabase-js chargée par les pages).
 * Toutes les données sont FICTIVES : aucun nom, aucune adresse, aucun jeton réel. Aucun secret.
 * Les écritures restent en mémoire (window.__DB) et sont journalisées dans window.__calls.
 */
(function () {
  const uid = () => 'id-' + Math.random().toString(36).slice(2, 10);
  const iso = days => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  // dates des concerts dans l'année en cours (le filtre par année de l'application les affiche toutes)
  const Y = new Date().getFullYear(), inYear = md => `${Y}-${md}`;
  const ART = 'art-a', ART2 = 'art-b', PART = 'part-1';
  // (v1.82) window.__USER_EMAIL : compte connecté simulé (deux comptes de l'équipe : préférences personnelles des notifications)
  const USER = window.__USER_EMAIL || 'testeur@example.com';

  const seed = {
    app_users: [{ email: USER, display_name: 'Testeur' }, { email: 'collegue@example.com', display_name: 'Collègue' }],
    settings: [
      { key: 'default_acompte_pct', value: 50 }, { key: 'default_solde_pct', value: 50 },
      { key: 'default_artbo_pct', value: 15 }, { key: 'default_artbo_pct_booking', value: 15 }, { key: 'default_artbo_pct_production', value: 20 },
      { key: 'default_partner_pct', value: 5 }, { key: 'default_cnm_pct', value: 3.5 }, { key: 'movinmotion_payslip_cost', value: 20.3 },
      { key: 'import_masse_emails', value: [USER] },   // personnes autorisées à l'import de masse (v1.81) : le compte de test
    ],
    partners: [{ id: PART, name: 'Partenaire Fictif', default_pct: 5 }],
    projects: [
      { id: ART, name: 'Artiste Alpha', active: true, mode: 'production', default_partner_id: PART, artist_token: 'jeton-artiste-test-0001' },
      { id: ART2, name: 'Artiste Bêta', active: true, mode: 'booking' },
      { id: 'art-c', name: 'Artiste Gamma', active: false, mode: 'booking' },
    ],
    structures: [
      { id: 'st-1', name: 'Salle Exemple', city: 'Villeexemple', country: 'France', department_code: '75', tags: ['Salle'], lat: 48.85, lng: 2.35 },
      { id: 'st-2', name: 'Festival Fictif', city: 'Bourg-Test', country: 'France', department_code: '49', tags: ['Festival'], lat: 47.45, lng: -0.55 },
    ],
    contacts: [{ id: 'ct-1', first_name: 'Camille', last_name: 'Exemple', display_name: 'Camille Exemple', email: 'camille@example.com', roles: ['Programmation'] }],
    contact_structures: [{ contact_id: 'ct-1', structure_id: 'st-1' }],
    shows: [
      { id: 'sh-1', project_id: ART, structure_id: 'st-2', venue: 'Festival Fictif', date: inYear('06-15'), city: 'Bourg-Test', department: '49',
        status: 'Confirmée Festival', contract_type: 'Cession', fee_ht: 6000, artbo_pct: 15, partner_id: PART, partner_pct: 5, prod_mode: 'production',
        communication_enabled: true, ticketing_enabled: false, fiche_token: 'jeton-fiche-test-0001' },
      { id: 'sh-2', project_id: ART, structure_id: 'st-1', venue: 'Salle Exemple', date: inYear('09-20'), city: 'Villeexemple', department: '75',
        status: 'Option Salle', contract_type: 'Cession', fee_ht: 4000, communication_enabled: true },
      { id: 'sh-3', project_id: ART2, venue: 'Lieu Témoin', date: inYear('11-10'), city: 'Testville', department: '13', status: 'Intérêt Salle', prod_mode: 'booking' },
    ],
    show_payments: [
      { id: 'pa-1', show_id: 'sh-1', kind: 'acompte', label: 'Acompte', pct: 50, sort: 10 },
      { id: 'pa-2', show_id: 'sh-1', kind: 'solde', label: 'Solde', pct: 50, sort: 20 },
      { id: 'pa-3', show_id: 'sh-1', kind: 'artbo', label: "Commission L'ArtBo", sort: 30 },
      { id: 'pa-4', show_id: 'sh-1', kind: 'partner', label: 'Commission partenaire', sort: 40 },
    ],
    prospects: [{ id: 'pr-1', name: 'Suivi', project_id: ART, structure_id: 'st-1', status: 'Interest', summary: '- Échange fictif' }],
    prospect_logs: [
      { id: 'lg-1', prospect_id: 'pr-1', date: iso(-3), kind: 'Appel', contact_name: 'Camille', body: '- Note de test' },
      // mail envoyé depuis la Matrice (contenu HTML conservé), avec un lien et un tableau
      { id: 'lg-2', prospect_id: 'pr-1', date: iso(-1), kind: 'Mail', contact_name: 'camille@example.com',
        body: '**Confirmation envoyée** · Salle Exemple\n**Objet :** Confirmation Artiste Alpha\n\nBonjour Camille',
        body_html: '<div>Bonjour <b>Camille</b>,</div><table width="400" align="center"><tr><td colspan="2">Cachet : 4 000 € HT</td></tr></table><div><a href="https://example.com/fiche">Fiche de renseignements</a></div>' },
    ],
    prospect_files: [], budget_lines: [], trajets: [], ticket_releves: [], ndf_notes: [], ndf_depenses: [], ndf_avances: [], tournees: [], tournee_membres: [], tournee_evenements: [], tournee_hebergements: [], tournee_repas: [], tournee_transports: [], materiel: [], ata_carnets: [], guest_demandes: [], tournee_publications: [], tournee_liens: [], tournee_annonces: [], tournee_regimes: [], espace_comptes: [], espace_dispos: [], dispo_demandes: [], dispo_reponses: [], espace_modifs: [], prestataire_factures: [], profils: [], utilisateur_profils: [], mail_comptes: [], mail_rattachements: [], campagnes_selections: [], campagnes_lettres: [], spectacles: [], structure_events: [], project_logs: [], project_members: [], attachments: [],
    notifications: [{ id: 'nt-1', title: 'Notification de test', body: 'Artiste Alpha', created_at: new Date().toISOString(), read_by: [], show_id: 'sh-1' }],
    employees: [{ id: 'em-1', last_name: 'EXEMPLE', first_name: 'Dominique', email: 'dominique@example.com', active: true, info: {}, docs: [], form_token: 'jeton-rh-test-00000001' }],
    mail_templates: [{ id: 'mt-1', project_id: ART, kind: 'confirmation', name: 'Confirmation (test)', subject: 'Confirmation {{artiste}}', html: '<div>Bonjour {{contact}}</div>', attachments: [] }],
    tasks: [
      { id: 'tk-1', title: 'Tâche en retard', status: 'To Do', deadline: iso(-2), project_id: ART, assigned_to: USER, tags: [] },
      { id: 'tk-2', title: 'Tâche à venir', status: 'In Progress', deadline: iso(5), project_id: ART, show_id: 'sh-2', tags: [] },
      { id: 'tk-3', title: 'Tâche terminée', status: 'Done', deadline: iso(-20), done_at: new Date(Date.now() - 20 * 864e5).toISOString(), tags: [] },
    ],
  };
  // Une table inconnue se comporte comme une table vide (client_errors, etc.)
  // outil de rapprochement (tests/outils) : un extrait JSON remplace les données fictives ; tout reste en mémoire, rien n'est envoyé
  const DB = window.__DB = new Proxy(JSON.parse(JSON.stringify(window.__SEED_OVERRIDE || seed)), { get: (o, k) => (k in o ? o[k] : (typeof k === 'string' ? (o[k] = []) : undefined)) });
  window.__calls = [];
  const clone = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  const CONFIRMED = ['Confirmée Salle', 'Confirmée Festival'];

  function builder(table, url) {
    const st = { op: 'select', filters: [], single: false, patch: null, range: null };
    const match = r => st.filters.every(([c, v, how]) => how === 'in' ? v.includes(r[c]) : how === 'neq' ? r[c] !== v : (v === null ? r[c] == null : r[c] === v));
    const exec = () => {
      window.__calls.push({ table, op: st.op, patch: st.patch, filters: st.filters, url: url || null });
      const rows = DB[table];
      // (v1.82) imitation de la RLS de user_preferences : la ligne du compte connecté seulement
      if (table === 'user_preferences' && st.op === 'select') { const d = rows.filter(r => r.email === USER).filter(match); return { data: clone(st.single ? d[0] : d), error: null }; }
      // (v1.82) imitation du déclencheur user_preferences_guard et des règles d'accès : son compte seulement, catégories désactivables
      // seulement, instant de la désactivation posé par le serveur (gardé tant que la catégorie reste désactivée)
      if (table === 'user_preferences' && st.op === 'upsert') { const p = st.patch, email = String(p.email || '').trim().toLowerCase();
        if (email !== USER) return { data: null, error: { code: '42501', message: 'new row violates row-level security policy for table "user_preferences"' } };
        const OK = ['contrats_confirmer', 'contrats_envoyer', 'contrats_signer', 'relances_prospection', 'reponses_mails', 'echeances_admin', 'echeances_fin', 'rappels_production', 'formulaires', 'tournees', 'disponibilites', 'invitations', 'notes_frais', 'validations'];
        const bad = Object.keys(p.notif_off || {}).find(k => !OK.includes(k)); if (bad) return { data: null, error: { code: 'P0001', message: 'Catégorie de notifications inconnue ou impossible à désactiver : ' + bad } };
        let r = rows.find(x => x.email === email); const avant = r?.notif_off || {}, now = window.__SERVER_NOW || new Date().toISOString();
        const off = !('notif_off' in p) ? avant : Object.fromEntries(Object.keys(p.notif_off || {}).map(k => [k, avant[k] || now]));   // colonne absente de l'envoi : inchangée (comme la base)
        // coupure terminée (catégorie réactivée) : gardée par le serveur seul [début, fin] (valeur du client ignorée)
        const coup = structuredClone(r?.notif_coupures || {});
        for (const k of Object.keys(avant)) if (!(k in off)) (coup[k] ||= []).push([avant[k], now]);
        // (chantier v2, migration v2_06) canaux et récapitulatif : valeurs connues seulement (imitation de user_preferences_canaux_guard)
        const canaux = p.notif_canaux ?? r?.notif_canaux ?? {}, recap = 'notif_recap' in p ? p.notif_recap : r?.notif_recap ?? null;
        if (Object.values(canaux).some(v => !['les_deux', 'matrice', 'mail'].includes(v))) return { data: null, error: { code: 'P0001', message: 'Canal inconnu' } };
        if (recap && !['quotidien', 'hebdo', 'immediat'].includes(recap.frequence)) return { data: null, error: { code: 'P0001', message: 'Récapitulatif illisible' } };
        if (!r) { r = { email, created_at: now }; rows.push(r); } Object.assign(r, { notif_off: off, notif_coupures: coup, notif_canaux: canaux, notif_recap: recap, ...('messagerie' in p ? { messagerie: p.messagerie } : {}), updated_at: now });
        return { data: clone(st.single ? r : [r]), error: null }; }
      if (st.op === 'select') { let d = rows.filter(match); if (st.range) d = d.slice(st.range[0], st.range[1] + 1); return { data: clone(st.single ? d[0] : d), error: null }; }
      // (relecture du 05/12/2026) imitation de mail_brouillons_guard : une mise à jour doit augmenter la version (sinon refus 40001)
      if (table === 'mail_brouillons' && st.op === 'update' && rows.filter(match).some(r => !(Number(st.patch.version) > Number(r.version ?? 1))))
        return { data: null, error: { code: '40001', message: 'Brouillon modifié ailleurs entre-temps' } };
      if (table === 'mail_brouillons' && st.op === 'insert' && st.patch && !Array.isArray(st.patch) && st.patch.version == null) st.patch.version = 1;
      if (st.op === 'update') {
        const d = rows.filter(match);
        d.forEach(r => {
          const before = r.status; Object.assign(r, st.patch);
          // imitation du déclencheur serveur de confirmation : création des lignes de facturation
          if (table === 'shows' && CONFIRMED.includes(st.patch.status) && !CONFIRMED.includes(before) && !DB.show_payments.some(p => p.show_id === r.id))
            ['acompte', 'solde', 'artbo'].forEach((k, i) => DB.show_payments.push({ id: uid(), show_id: r.id, kind: k, label: k, pct: k === 'artbo' ? null : 50, sort: (i + 1) * 10 }));
        });
        return { data: clone(st.single ? d[0] : d), error: null };
      }
      // window.__INSERT_ERROR = { table: {code, message} } : création refusée par la base (ex. doublon d'une clé unique, code 23505 — v1.60.4)
      // (v1.60.7) ou une fonction (ligne insérée → erreur ou rien) : refus selon le contenu (ex. colonne pas encore créée)
      if (st.op === 'insert' && window.__INSERT_ERROR && window.__INSERT_ERROR[table]){ const ie = window.__INSERT_ERROR[table], err = typeof ie === 'function' ? ie(st.patch) : ie;
        if (err) return { data: null, error: err }; }
      // window.__MISSING_COL = { table: 'colonne' } : colonne absente de la base (migration pas encore appliquée), comme PostgREST (PGRST204)
      if ((st.op === 'insert' || st.op === 'update') && window.__MISSING_COL && window.__MISSING_COL[table] && [].concat(st.patch).some(r => r && window.__MISSING_COL[table] in r))
        return { data: null, error: { code: 'PGRST204', message: `Could not find the '${window.__MISSING_COL[table]}' column of '${table}' in the schema cache` } };
      if (st.op === 'insert') { const arr = (Array.isArray(st.patch) ? st.patch : [st.patch]).map(r => ({ id: uid(), ...r }));
        // imitation des valeurs par défaut de import_lots (v1.81) : date de création et auteur posés par la base
        // imitation de la garde tournee_liens (chantier v2, migration v2_08) : jeton posé par la base
        if (table === 'tournee_liens') arr.forEach(r => { r.token = (uid() + uid()).replace(/-/g, '').slice(0, 64); r.created_at ||= new Date().toISOString(); });
        if (table === 'tournee_annonces' || table === 'tournee_publications') arr.forEach(r => { r.created_at ||= new Date().toISOString(); r.publie_le ||= r.created_at; r.lectures ||= {}; });
        if (table === 'import_lots') arr.forEach(r => { r.created_at ||= window.__SERVER_NOW || new Date().toISOString(); r.auteur ||= USER; r.lignes ||= []; r.brevo ||= []; });
        // imitation du déclencheur budget_lines_mark_created (v1.67) : première ligne d'une date sans budget → shows.budget_created_at
        if (table === 'budget_lines') for (const r of arr){ const sh = r.show_id && DB.shows.find(x => x.id === r.show_id);
          if (sh && !sh.budget_created_at && !rows.some(x => x.show_id === r.show_id)) sh.budget_created_at = window.__SERVER_NOW || new Date().toISOString();
          rows.push(r); }
        else rows.push(...arr);
        return { data: clone(st.single ? arr[0] : arr), error: null }; }
      // imitation du déclencheur settings_delais_instant (v1.64) : marqueur « @enregistrement » des versions ajoutées → instant du serveur
      if (st.op === 'upsert' && table === 'settings') { const now = window.__SERVER_NOW || new Date().toISOString(), arr = Array.isArray(st.patch) ? st.patch : [st.patch];
        st.patch = arr.map(p => p.key !== 'delais' || !p.value || typeof p.value !== 'object' ? p : { ...p, value: Object.fromEntries(Object.entries(p.value).map(([k, l]) =>
          [k, Array.isArray(l) ? l.map(v => v && typeof v === 'object' ? { ...v, ...(v.from === '@enregistrement' ? { from: now } : {}), ...(v.at === '@enregistrement' ? { at: now } : {}) } : v) : l])) }); }
      if (st.op === 'upsert') { const arr = Array.isArray(st.patch) ? st.patch : [st.patch];
        // (chantier v2) clé par adresse (utilisateur_profils) et identifiant posé par la base pour une ligne nouvelle ; .single() : la ligne
        // (clé par adresse seulement pour utilisateur_profils, par membre pour tournee_regimes : les autres tables gardent id / key)
        const cle = { utilisateur_profils: 'email', tournee_regimes: 'membre_id' }[table];
        const out = arr.map(p => { const r = rows.find(x => (p.id && x.id === p.id) || (p.key && x.key === p.key) || (!p.id && !p.key && cle && p[cle] && x[cle] === p[cle]));
          if (r) return Object.assign(r, p); const n = { ...(st.single && !p.id && !p.key && !cle ? { id: uid() } : {}), ...p }; rows.push(n); return n; });
        return { data: clone(st.single ? out[0] : out), error: null }; }
      // window.__DELETE_ERROR = { table: {code, message} } : suppression refusée par la base (ex. clé étrangère, v1.60.3)
      if (st.op === 'delete' && window.__DELETE_ERROR && window.__DELETE_ERROR[table]) return { data: null, error: window.__DELETE_ERROR[table] };
      if (st.op === 'delete') { const keep = rows.filter(r => !match(r)); rows.length = 0; rows.push(...keep); return { data: null, error: null }; }
      return { data: null, error: null };
    };
    const b = new Proxy({}, {
      get(_, k) {
        if (k === 'then') return (res, rej) => Promise.resolve().then(exec).then(res, rej);
        if (k === 'select') return () => b;
        if (k === 'range') return (a, z) => { st.range = [a, z]; return b; };
        if (k === 'update' || k === 'insert' || k === 'upsert') return p => { st.op = k; st.patch = p; return b; };
        if (k === 'delete') return () => { st.op = 'delete'; return b; };
        if (k === 'eq' || k === 'is') return (c, v) => { st.filters.push([c, v, 'eq']); return b; };
        if (k === 'neq') return (c, v) => { st.filters.push([c, v, 'neq']); return b; };
        if (k === 'in') return (c, a) => { st.filters.push([c, a, 'in']); return b; };
        if (k === 'single' || k === 'maybeSingle') return () => { st.single = true; return b; };
        return () => b;   // order, limit, gt, lt, ilike, not, or… : sans effet dans la fausse base
      },
    });
    return b;
  }

  // v1.60.3 : suppression contrôlée d'une date (migration 2026-11-07_v1.60.3_suppression_date) — refus du résultat clôturé
  // (les autres refus sont essayés sur une vraie base PostgreSQL), copie dans show_deletions, tâches détachées
  const deletionState = id => { const s = DB.shows.find(x => x.id === id); if (!s) return null;
    const devis = !!s.pennylane_quote_id, emis = DB.show_payments.some(p => p.show_id === id && (p.sent_at || p.paid_at || p.invoice_number || p.pennylane_id));
    return { blocked: [s.result_closed_at && 'Le résultat de cette date est clôturé : rouvre-le d’abord (bouton « Rouvrir », avec un motif), puis supprime la date.',
        emis && 'Cette date a des factures émises : elle ne se supprime pas (ses factures et son budget seraient effacés avec elle).',
        devis && 'Cette date est liée à un document Pennylane (devis ou facture) : elle ne se supprime pas (rien n’est jamais supprimé dans Pennylane, le document resterait sans sa date).'].filter(Boolean),
      archive_blocked: [s.result_closed_at && 'Le résultat de cette date est clôturé : rouvre-le d’abord (bouton « Rouvrir », avec un motif).', s.archived_at && 'Cette date est déjà archivée.',
        emis && 'Cette date a des factures émises ou des versements : elle reste dans les listes, les comptes et les relances (pas d’archivage).'].filter(Boolean),
      payments: DB.show_payments.filter(r => r.show_id === id).length, budget_lines: DB.budget_lines.filter(r => r.show_id === id).length,
      tasks: DB.tasks.filter(r => r.show_id === id).length, closures: DB.result_closures.filter(r => r.show_id === id).length }; };
  const RPC = {
    // chantier v2 §64–§68 (imitation simplifiée des fonctions espace_*, migration v2_09) : window.__ESPACE = réponse d'espace_donnees
    espace_donnees: () => window.__ESPACE || { etat: 'sans_acces' },
    mes_droits: () => window.__DROITS ?? null,   // chantier v2 §16 : droits du compte (null = tous)
    // v2_20 (§9, 05/12/2026) : versions publiées SANS rubriques financières (imitation de tournee_publications_logistique)
    tournee_publications_logistique: ({ p_tournee }) => { const sans = j => Array.isArray(j) ? j.map(sans) : j && typeof j === 'object' ? Object.fromEntries(Object.entries(j).filter(([k]) => !['finances', 'cout', 'cout_prevu', 'cout_reel', 'montant', 'payeur', 'prise_en_charge', 'cachet_ht'].includes(k)).map(([k, v]) => [k, sans(v)])) : j;
      return (DB.tournee_publications || []).filter(p => p.tournee_id === p_tournee).map(p => ({ ...p, contenus: sans(p.contenus) })); },
    espace_dispo: () => true, espace_dispo_repondre: () => true, espace_annonce_lue: () => true, espace_invitation: () => 'id-invitation',
    espace_modif: ({ p_champ }) => ['email', 'iban', 'bic', 'ssn', 'first_name', 'last_name', 'id_no', 'passport_no'].includes(p_champ) ? 'a_valider' : 'appliquee',
    espace_depense: () => 'id-depense', espace_facture: () => 'id-facture',
    // v2_19 (§6, 05/12/2026) : imitation de prestataire_facture_reporter — le HT S'AJOUTE au réel ; retrait = soustraction
    prestataire_facture_reporter: ({ p_id, p_ligne, p_ajouter }) => { const f = DB.prestataire_factures.find(x => x.id === p_id);
      if (p_ajouter){ if (f.reporte_ligne) throw Object.assign(new Error('Facture déjà reportée sur une ligne : retire d’abord ce report'), { code: 'P0001' });
        const l = DB.budget_lines.find(x => x.id === p_ligne); const v = Math.round(((l.amount == null ? 0 : Number(l.amount)) + Number(f.montant_ht)) * 100) / 100;
        Object.assign(f, { reporte_ht: f.montant_ht, reporte_ligne: l.id, reporte_sur_vide: l.amount == null }); l.amount = v; return v; }
      const l = DB.budget_lines.find(x => x.id === f.reporte_ligne); const v = l.amount == null ? null : Math.round((Number(l.amount) - Number(f.reporte_ht)) * 100) / 100;
      l.amount = f.reporte_sur_vide && v != null && Math.abs(v) < 0.005 ? null : v; Object.assign(f, { reporte_ht: null, reporte_ligne: null, reporte_sur_vide: null }); return v; },
    espace_modif_traiter: ({ p_id, p_valider }) => { const m = DB.espace_modifs.find(x => x.id === p_id); if (m) m.statut = p_valider ? 'appliquee' : 'refusee'; return p_valider ? 'appliquee' : 'refusee'; },
    // chantier v2 §61 (imitation de route_get / route_lu, migration v2_08) : dernière version publiée pour le destinataire du lien
    route_get: ({ p_token }) => { const l = DB.tournee_liens.find(x => x.token === p_token); if (!l) return { etat: 'inconnu' }; if (l.revoque_le) return { etat: 'revoque' };
      const t = DB.tournees.find(x => x.id === l.tournee_id), p = DB.tournee_publications.filter(x => x.tournee_id === l.tournee_id).sort((a, b) => b.version - a.version)[0];
      if (!p) return { etat: 'non_publie', tournee: t?.nom }; let c = l.membre_id ? p.contenus.membres[l.membre_id] : p.contenus.general;
      if (!c) return { etat: 'non_concerne', tournee: t?.nom };
      if (l.rubriques?.length){ c = { ...c, jours: c.jours.map(j => Object.fromEntries(Object.entries(j).filter(([k]) => ['date', 'titre', ...l.rubriques].includes(k)))) }; if (!l.rubriques.includes('equipe')) delete c.equipe; }
      return { etat: 'ok', tournee: t?.nom, version: p.version, publie_le: p.publie_le || new Date().toISOString(), feuille: c,
        annonces: DB.tournee_annonces.filter(a => a.tournee_id === l.tournee_id && (!l.membre_id || (a.destinataires || []).includes(l.membre_id))).map(a => ({ id: a.id, titre: a.titre, texte: a.texte, importante: a.importante, le: a.created_at || new Date().toISOString(), lue: !!(a.lectures || {})[l.membre_id] })) }; },
    route_lu: ({ p_token, p_annonce }) => { const l = DB.tournee_liens.find(x => x.token === p_token && !x.revoque_le); const a = l && DB.tournee_annonces.find(x => x.id === p_annonce);
      if (!a || !l.membre_id) return false; a.lectures = { ...(a.lectures || {}), [l.membre_id]: new Date().toISOString() }; return true; },
    // (v1.82) rétablissement des relances suspendues par un message rattaché ailleurs (imitation de mail_restore_relances)
    mail_restore_relances: ({ p_prospect }) => { let n = 0;
      for (const t of DB.tasks) if (t.prospect_id === p_prospect && t.status === 'Cancelled' && /Suspendue automatiquement/.test(t.notes || '')) { t.status = 'To Do'; t.done_at = null; t.notes += '\nRétablie à la main.'; n++; }
      return n; },
    // messagerie : boîte anthony@ réservée à son propriétaire (window.__MAILBOX_OWNER = false : autre membre de l'équipe)
    is_mailbox_owner: () => window.__MAILBOX_OWNER ?? true,
    is_team: () => true,
    // v1.66 : textes des mails privés (private.mail_textes) — lus / écrits seulement par le titulaire, jamais écrasés
    mail_texte_lire: ({ p_ids = [] }) => (window.__MAILBOX_OWNER ?? true) ? (window.__DB.mail_textes || []).filter(t => p_ids.includes(t.message_id)) : [],
    mail_texte_ecrire: ({ p_id, p_text }) => { if (!(window.__MAILBOX_OWNER ?? true) || !p_text) return false;
      const T = (window.__DB.mail_textes ||= []); if (T.some(t => t.message_id === p_id)) return false;
      T.push({ message_id: p_id, body_text: p_text }); return true; },
    // v1.70 (L2a) : encaissements et remboursements réels — mêmes contrôles que les fonctions SQL reglement_saisir / reglement_effectuer /
    // reglement_annuler (essayées sur une vraie base PostgreSQL : supabase/repetitions/2026-11-26_v1.70_encaissements_essai.sql)
    reglement_saisir: ({ p_payment, p_sens, p_etat, p_montant, p_date, p_compte, p_reference, p_motif }) => {
      const D = window.__DB, err = m => { throw Object.assign(new Error(m), { code: 'P0001' }); };
      const p = (D.show_payments || []).find(x => x.id === p_payment); if (!p) err('Ligne de facturation introuvable');
      const s = (D.shows || []).find(x => x.id === p.show_id) || {}, mode = s.prod_mode || 'production';
      if (p.hors_calcul != null) err('Ligne hors calcul : aucun encaissement ni remboursement');
      if (!((mode !== 'booking' && ['acompte', 'solde', 'autre'].includes(p.kind)) || (mode === 'booking' && p.kind === 'artbo'))) err('Cette ligne n\'est pas une facture suivie (encaissements : acompte, solde, autre ligne ; en booking, la commission)');
      const t = v => String(v ?? '').trim();
      if (!(p.sent_at || p.paid_at || t(p.invoice_number) || t(p.pennylane_id))) err('Facture pas encore émise : rien à encaisser ni à rembourser');
      if (!['encaissement', 'remboursement'].includes(p_sens) || !['a_faire', 'fait'].includes(p_etat) || (p_etat === 'a_faire' && p_sens !== 'remboursement')) err('Type de mouvement invalide');
      if (p_sens === 'encaissement' && p.paid_at) err('Facture déjà notée payée : son paiement est conservé tel quel');
      const m = Number(p_montant); if (!(m > 0 && m < 1e8)) err('Montant TTC à saisir (positif)');
      if (p_etat === 'fait' && !p_date) err('Date du mouvement à saisir');
      if (p_compte != null && !['compte', 'artbo', 'artiste', 'autre'].includes(p_compte)) err('Compte inconnu');
      const r = { id: 'reg-' + Math.random().toString(36).slice(2, 10), payment_id: p.id, show_id: p.show_id, sens: p_sens, etat: p_etat, montant_ttc: Math.round(m * 100) / 100,
        date: p_etat === 'fait' ? p_date : null, compte: p_compte ?? null, reference: t(p_reference) || null, motif: t(p_motif) || null, source: 'manuel', transaction_id: null,
        avoir_id: null, created_at: new Date().toISOString(), created_by: USER, rapproche_at: null, annule_at: null, annule_par: null, annule_motif: null };
      (D.reglements ||= []).push(r); return r;
    },
    reglement_effectuer: ({ p_id, p_date, p_compte, p_reference }) => {
      const err = m => { throw Object.assign(new Error(m), { code: 'P0001' }); };
      if (!p_date) err('Date du remboursement à saisir');
      if (p_compte != null && !['compte', 'artbo', 'artiste', 'autre'].includes(p_compte)) err('Compte inconnu');
      const r = (window.__DB.reglements || []).find(x => x.id === p_id && x.etat === 'a_faire' && !x.annule_at);
      if (!r) err('Remboursement introuvable, déjà fait ou annulé');
      Object.assign(r, { etat: 'fait', date: p_date, compte: p_compte ?? r.compte, reference: String(p_reference ?? '').trim() || r.reference }); return r;
    },
    reglement_annuler: ({ p_id, p_motif }) => {
      const err = m => { throw Object.assign(new Error(m), { code: 'P0001' }); };
      const m = String(p_motif ?? '').trim(); if (!m || m.length > 500) err('Motif obligatoire (500 caractères au plus)');
      const r = (window.__DB.reglements || []).find(x => x.id === p_id && x.source === 'manuel' && !x.transaction_id && !x.annule_at);
      if (!r) err('Seule une saisie manuelle non rapprochée de Pennylane, pas encore annulée, peut être annulée');
      Object.assign(r, { annule_at: new Date().toISOString(), annule_par: USER, annule_motif: m });
      // statut de la ligne recalculé (décision du 26/11/2026, relecture B1 / B1-bis) — même calcul que le SQL
      const D = window.__DB, p = (D.show_payments || []).find(x => x.id === r.payment_id), rs = (D.reglements || []).filter(x => x.payment_id === r.payment_id);
      if (p && p.paid_at && r.sens === 'encaissement' && r.etat === 'fait') {
        const sh = (D.shows || []).find(x => x.id === p.show_id) || {};
        const vat = Number(p.vat_rate ?? (['artbo', 'partner'].includes(p.kind) ? 20 : sh.vat_rate ?? 5.5)), c = v => Math.round(v * 100) / 100;
        const av = (D.pennylane_avoirs || []).filter(a => a.payment_id === p.id && a.etat === 'rattache' && !a.gone_at).reduce((t, a) => t + (a.amount_ttc != null ? Number(a.amount_ttc) : c(Number(a.amount_ht) * (1 + vat / 100))), 0);
        const net = Math.max(0, c(Number(p.amount) * (1 + vat / 100)) - av), ok = rs.filter(x => x.etat === 'fait' && !x.annule_at);
        const enc = ok.reduce((t, x) => t + (x.sens === 'encaissement' ? 1 : -1) * Number(x.montant_ttc), 0), dernier = ok.filter(x => x.sens === 'encaissement').map(x => x.date).sort().pop() || null;
        if (enc + Number(r.montant_ttc) < net - 0.01) {}                       // pas couverte avant : rien ne change
        else if (dernier && enc >= net - 0.01) { if (p.paid_at === r.date) p.paid_at = dernier; }
        else p.paid_at = null;
      }
      return r;
    },
    // v1.71 (L2b) : rattachements manuels — mêmes contrôles que les fonctions SQL (essayées sur une vraie base PostgreSQL :
    // supabase/repetitions/2026-11-27_v1.71_rattachements_essai.sql)
    ...(() => {
      const err = m => { throw Object.assign(new Error(m), { code: 'P0001' }); };
      const D = () => window.__DB, now = () => new Date().toISOString();
      const journal = (objet, objet_id, action, avant, apres, motif) => (D().rattachements_journal ||= []).push({ id: Math.random(), objet, objet_id: String(objet_id), action, avant, apres, motif: motif || null, auteur: USER, at: now() });
      const suivie = p => { const sh = (D().shows || []).find(x => x.id === p.show_id) || {}; const t = v => String(v ?? '').trim();
        return p.hors_calcul == null && !!(p.sent_at || p.paid_at || t(p.invoice_number) || t(p.pennylane_id))
          && ((sh.prod_mode !== 'booking' && ['acompte', 'solde', 'autre'].includes(p.kind)) || (sh.prod_mode === 'booking' && p.kind === 'artbo')); };
      const avoir = id => (D().pennylane_avoirs || []).find(a => a.id === id) || err('Document introuvable');
      const rembourse = a => (D().reglements || []).some(r => r.avoir_id === a.id && !r.annule_at) && err('Un remboursement est enregistré sur ce document : rattachement inchangé (annule d\'abord le remboursement)');
      const motifOblig = m => { m = String(m ?? '').trim(); if (!m || m.length > 500) err('Motif obligatoire (500 caractères au plus)'); return m; };
      const remplacee = (p, a) => !!a.credited_pennylane_id && a.credited_pennylane_id !== p.pennylane_id && (D().factures_remplacees || []).some(f => f.payment_id === p.id && f.pennylane_id === a.credited_pennylane_id && !f.detache_at);
      return {
        avoir_rattacher: ({ p_avoir, p_payment, p_motif }) => {
          const a = avoir(p_avoir), m = String(p_motif ?? '').trim() || null;
          if (a.gone_at) err('Document disparu de Pennylane : il ne se rattache plus');
          const p = (D().show_payments || []).find(x => x.id === p_payment) || err('Ligne de facturation introuvable');
          if (!suivie(p)) err('Cette ligne ne reçoit pas de document (facture émise suivie, pas hors calcul)');
          if (a.etat === 'rattache' && a.payment_id === p.id) err('Document déjà rattaché à cette ligne');
          if (a.etat !== 'a_rattacher' && !m) err('Motif obligatoire pour corriger un rattachement ou un classement');
          rembourse(a);
          const avant = { etat: a.etat, payment_id: a.payment_id, show_id: a.show_id };
          Object.assign(a, { etat: 'rattache', payment_id: p.id, show_id: p.show_id, reason: null, classement_motif: null, rattache_mode: 'manuel', rattache_origine: a.credited_pennylane_id ?? null, facture_remplacee: remplacee(p, a) });
          journal('avoir', a.id, avant.etat === 'a_rattacher' ? 'rattacher' : 'corriger', avant, { etat: a.etat, payment_id: a.payment_id }, m); return a;
        },
        avoir_confirmer: ({ p_avoir, p_motif }) => {
          const m = motifOblig(p_motif), a = avoir(p_avoir);
          if (a.etat !== 'rattache') err('Document non rattaché : rien à confirmer');
          if ((a.rattache_origine ?? null) === (a.credited_pennylane_id ?? null)) err('Aucun écart à confirmer');
          const avant = { payment_id: a.payment_id, rattache_origine: a.rattache_origine ?? null };
          Object.assign(a, { rattache_origine: a.credited_pennylane_id, rattache_mode: 'manuel' });
          journal('avoir', a.id, 'confirmer', avant, { payment_id: a.payment_id, origine_pennylane: a.credited_pennylane_id }, m); return a;
        },
        avoir_detacher: ({ p_avoir, p_motif }) => {
          const m = motifOblig(p_motif), a = avoir(p_avoir);
          if (a.etat === 'a_rattacher') err('Document déjà « à rattacher »');
          rembourse(a); const avant = { etat: a.etat, payment_id: a.payment_id };
          // v1.73 (L4) : la facture d'origine identifie toujours UNE seule date (lignes qui la suivent ou l'ont remplacée) → date gardée
          const o = String(a.credited_pennylane_id ?? '').trim(), D = window.__DB;
          const dates = o ? [...new Set([...(D.show_payments || []).filter(x => String(x.pennylane_id ?? '') === o).map(x => x.show_id),
            ...(D.factures_remplacees || []).filter(f => String(f.pennylane_id) === o && !f.detache_at).map(f => (D.show_payments || []).find(x => x.id === f.payment_id)?.show_id)].filter(Boolean))] : [];
          Object.assign(a, { etat: 'a_rattacher', payment_id: null, show_id: dates.length === 1 ? dates[0] : null, classement_motif: null, rattache_origine: null, facture_remplacee: false, rattache_mode: 'manuel', reason: 'Détaché à la main : ' + m });
          journal('avoir', a.id, 'detacher', avant, { etat: a.etat, show_id: a.show_id }, m); return a;
        },
        avoir_classer_hors: ({ p_avoir, p_motif }) => {
          const m = motifOblig(p_motif), a = avoir(p_avoir);
          if (a.etat === 'hors_matrice') err('Document déjà classé « Hors MATRICE »');
          rembourse(a); const avant = { etat: a.etat, payment_id: a.payment_id };
          Object.assign(a, { etat: 'hors_matrice', payment_id: null, show_id: null, classement_motif: m, rattache_origine: null, facture_remplacee: false, rattache_mode: 'manuel', reason: null });
          journal('avoir', a.id, 'classer_hors_matrice', avant, { etat: a.etat }, m); return a;
        },
        avoir_qualifier: ({ p_avoir, p_qualification }) => {
          const q = String(p_qualification ?? '').trim() || null;
          if (q && q !== 'erreur_facturation') err('Qualification inconnue');
          const a = avoir(p_avoir); if ((a.qualification ?? null) === q) return a;
          journal('avoir', a.id, 'qualifier', { qualification: a.qualification ?? null }, { qualification: q }); a.qualification = q; return a;
        },
        // appelée seulement par la fonction serveur simulée (réémission lue dans Pennylane) : jamais par l'application
        facture_reemise_enregistrer: ({ p_payment, p_pennylane_id, p_invoice_number, p_url, p_amount_ht, p_motif, p_auteur }) => {
          const p = (D().show_payments || []).find(x => x.id === p_payment) || err('Ligne de facturation introuvable');
          if (!suivie(p)) err('Cette ligne ne suit pas de facture (facture émise suivie, pas hors calcul)');
          if (!p.pennylane_id) err('La ligne n\'est liée à aucune facture Pennylane : rattache-la d\'abord');
          if (p.pennylane_id === p_pennylane_id) err('La ligne suit déjà cette facture');
          if ((D().show_payments || []).some(x => x.pennylane_id === p_pennylane_id || String(x.invoice_number || '').trim().toUpperCase() === String(p_invoice_number).trim().toUpperCase())) err('Cette facture Pennylane est déjà liée à une ligne de MATRICE');
          if (Math.abs(Number(p_amount_ht) - Number(p.amount)) > 0.01) err(`Montant HT différent de la ligne (${p_amount_ht} € contre ${p.amount} €) : ce n'est pas une simple réémission — utilise la correction de facture`);
          const f = { id: 'fr-' + Math.random().toString(36).slice(2, 10), payment_id: p.id, show_id: p.show_id, pennylane_id: p.pennylane_id, invoice_number: p.invoice_number, pennylane_url: p.pennylane_url ?? null, drive_file_id: p.drive_file_id ?? null, reemise_drive_file_id: null,
            remplacee_par_pennylane_id: p_pennylane_id, remplacee_par_numero: String(p_invoice_number).trim(), motif: String(p_motif ?? '').trim() || null, created_at: now(), created_by: p_auteur, detache_at: null, detache_par: null, detache_motif: null };
          (D().factures_remplacees ||= []).push(f);
          const deja = (D().factures_remplacees || []).filter(x => x.payment_id === p.id && x.remplacee_par_pennylane_id === p_pennylane_id && x.reemise_drive_file_id).pop();
          Object.assign(p, { pennylane_id: p_pennylane_id, invoice_number: f.remplacee_par_numero, pennylane_url: p_url || null, drive_file_id: deja ? deja.reemise_drive_file_id : null });
          (D().pennylane_avoirs || []).filter(a => a.payment_id === p.id && a.credited_pennylane_id === f.pennylane_id).forEach(a => { a.facture_remplacee = true; });
          journal('reemission', f.id, 'rattacher', { pennylane_id: f.pennylane_id }, { pennylane_id: p_pennylane_id }, f.motif); return f;
        },
        facture_reemise_detacher: ({ p_id, p_motif }) => {
          const m = motifOblig(p_motif), f = (D().factures_remplacees || []).find(x => x.id === p_id && !x.detache_at) || err('Réémission introuvable ou déjà détachée');
          const p = (D().show_payments || []).find(x => x.id === f.payment_id);
          if (p.pennylane_id !== f.remplacee_par_pennylane_id) err('La ligne ne suit plus cette facture réémise : rien à détacher');
          Object.assign(f, { detache_at: now(), detache_par: USER, detache_motif: m, reemise_drive_file_id: p.drive_file_id ?? null });
          Object.assign(p, { pennylane_id: f.pennylane_id, invoice_number: f.invoice_number, pennylane_url: f.pennylane_url, drive_file_id: f.drive_file_id ?? null });
          (D().pennylane_avoirs || []).filter(a => a.payment_id === p.id && a.credited_pennylane_id === f.pennylane_id).forEach(a => { a.facture_remplacee = false; });
          journal('reemission', f.id, 'detacher', { pennylane_id: f.remplacee_par_pennylane_id }, { pennylane_id: f.pennylane_id }, m); return f;
        },
        virement_groupe_creer: ({ p_montant, p_date, p_reference, p_transaction_id }) => {
          const m = Number(p_montant), t = String(p_transaction_id ?? '').trim() || null;
          if (!(m > 0 && m < 1e8)) err('Montant TTC du virement à saisir (positif)');
          if (!p_date) err('Date du virement à saisir');
          if (!t || !/^\d{1,20}$/.test(t)) err('Identifiant Pennylane du virement à saisir (chiffres seulement, tel qu\'indiqué par la synchronisation)');
          if (t && ((D().pennylane_virements || []).some(x => x.transaction_id === t) || (D().reglements || []).some(x => x.transaction_id === t))) err('Ce virement Pennylane est déjà compté pour une ligne : il ne se répartit pas une seconde fois');
          if (t && (D().virements_groupes || []).some(x => x.transaction_id === t)) err('Ce virement Pennylane est déjà un virement groupé');
          const v = { id: 'vg-' + Math.random().toString(36).slice(2, 10), transaction_id: t, montant_ttc: Math.round(m * 100) / 100, date: p_date, reference: String(p_reference ?? '').trim() || null, created_at: now(), created_by: USER };
          (D().virements_groupes ||= []).push(v); journal('virement_groupe', v.id, 'creer', null, v); return v;
        },
        virement_groupe_affecter: ({ p_virement, p_payment, p_montant, p_compte }) => {
          const v = (D().virements_groupes || []).find(x => x.id === p_virement) || err('Virement groupé introuvable');
          const deja = (D().reglements || []).filter(r => r.virement_groupe_id === v.id && !r.annule_at).reduce((t, r) => t + Number(r.montant_ttc), 0);
          const m = Math.round(Number(p_montant) * 100) / 100;
          if (deja + m > Number(v.montant_ttc) + 0.005) err(`Virement groupé de ${v.montant_ttc} € TTC : ${deja} € TTC déjà attribués — affectation refusée (le cumul ne dépasse jamais le virement)`);
          const r = RPC.reglement_saisir({ p_payment, p_sens: 'encaissement', p_etat: 'fait', p_montant: m, p_date: v.date, p_compte, p_reference: v.reference || 'Virement groupé', p_motif: null });
          r.virement_groupe_id = v.id; journal('virement_groupe', v.id, 'affecter', null, { reglement_id: r.id, payment_id: r.payment_id, montant_ttc: r.montant_ttc }); return r;
        },
      };
    })(),
    // v1.68 : correction d'une facture émise (déverrouillage explicite) — mêmes contrôles que la fonction SQL facture_corriger
    // (essayée sur une vraie base PostgreSQL : supabase/repetitions/2026-11-26_v1.68_correction_facture_essai.sql)
    facture_corriger: ({ p_payment, p_amount, p_pct, p_vat, p_motif, p_regime }) => {   // v2_02 : + régime de TVA
      const D = window.__DB, err = (m, code = 'P0001') => { throw Object.assign(new Error(m), { code }); };
      const m = String(p_motif ?? '').replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, ''); if (!m) err('Motif obligatoire pour corriger une facture émise', '22023');
      if (m.length > 500) err('Motif trop long (500 caractères au plus)', '22023');
      const r = D.show_payments.find(x => x.id === p_payment); if (!r) err('Ligne de facturation introuvable');
      const sh = D.shows.find(x => x.id === r.show_id), selfPaid = r.kind === 'artbo' && (sh?.prod_mode ?? 'production') !== 'booking';
      if (r.hors_calcul != null) err('Ligne hors calcul (gardée pour la traçabilité) : elle ne se corrige pas');
      if (selfPaid) err('Commission de production : ce n’est pas une facture, ses règles de versement restent inchangées');
      if (['acompte', 'solde', 'autre'].includes(r.kind) && sh?.prod_mode === 'booking') err('Date en booking : les factures d’acompte et de solde sont celles de l’artiste, elles ne se corrigent pas ici');
      const f = v => v != null && String(v).trim() !== '';
      if (!['sent_at', 'paid_at', 'invoice_number', 'pennylane_id'].some(k => f(r[k]))) err('Facture pas encore émise : elle se modifie directement dans le tableau');
      if (p_amount == null || !Number.isFinite(Number(p_amount)) || p_amount < 0 || p_amount >= 1e8) err('Montant HT à saisir (0 ou plus, moins de 100 millions)', '22023');
      const amount = Math.round(p_amount * 100) / 100, n = v => v == null ? null : Number(v), reg = f(p_regime) ? String(p_regime).trim() : null;
      if (reg && !['autoliquidation', 'non_soumise'].includes(reg)) err('Régime de TVA inconnu', '22023');
      if (reg && n(p_vat)) err('Autoliquidation ou non soumise : la TVA facturée est de 0 %', '22023');
      if (amount === n(r.amount) && n(p_pct) === n(r.pct) && n(p_vat) === n(r.vat_rate) && reg === (r.vat_regime ?? null)) err('Aucun changement à enregistrer', '22023');
      const before = { amount: n(r.amount), pct: n(r.pct), vat_rate: n(r.vat_rate), vat_regime: r.vat_regime ?? null };
      Object.assign(r, { amount, pct: n(p_pct), vat_rate: n(p_vat), vat_regime: reg });
      D.facture_corrections.push({ id: D.facture_corrections.length + 1, at: new Date().toISOString(), actor: USER, payment_id: r.id, show_id: r.show_id,
        invoice_number: r.invoice_number ?? null, motif: m, before, after: { amount, pct: n(p_pct), vat_rate: n(p_vat), vat_regime: reg } });
      return { ok: true, row: r }; },
    // v1.67 : ligne Movinmotion posée seulement s'il y a une ligne de salaire AU CACHET (même règle que la fonction SQL)
    ensure_movinmotion: ({ p_show }) => { const D = window.__DB, sh = (D.shows || []).find(x => x.id === p_show); if (!sh || sh.prod_mode === 'booking') return null;
      const ls = (D.budget_lines || []).filter(l => l.show_id === p_show);
      if (!ls.some(l => l.category === 'Staff' && (l.pay_mode ?? 'cachet') === 'cachet') || ls.some(l => l.auto === 'movinmotion')) return null;
      const cost = (D.settings || []).find(x => x.key === 'movinmotion_payslip_cost')?.value ?? 20.3;
      D.budget_lines.push({ id: 'mm-' + p_show, project_id: sh.project_id, show_id: p_show, category: 'Movinmotion', label: 'Commission bulletins de paie', supplier: 'Movinmotion', auto: 'movinmotion', payer: 'compte', unit_cost: Number(cost), sort: 99 });
      return null; },
    // v1.66.5 : liens des textes déjà enregistrés — remplacés seulement si le nouveau texte, sans ses adresses de liens, est l'ancien
    mail_texte_liens: ({ p_log, p_old, p_new }) => { const sans = String(p_new).replace(/\[([^\[\]\n]+)\]\(((?:https?:\/\/|mailto:|tel:)[^() \t\n\r\f\v<>]+)\)/gi, '$1');
      if (p_new === p_old) return false; if (sans !== p_old) throw Object.assign(new Error('texte différent'), { code: '22023' });
      const l = window.__DB.prospect_logs.find(x => x.id === p_log && x.mail_text === p_old); if (!l) return false; l.mail_text = p_new; return true; },
    mail_texte_liens_prive: ({ p_id, p_old, p_new }) => { if (!(window.__MAILBOX_OWNER ?? true)) throw Object.assign(new Error('réservé au titulaire'), { code: '42501' });
      const sans = String(p_new).replace(/\[([^\[\]\n]+)\]\(((?:https?:\/\/|mailto:|tel:)[^() \t\n\r\f\v<>]+)\)/gi, '$1');
      if (p_new === p_old) return false; if (sans !== p_old) throw Object.assign(new Error('texte différent'), { code: '22023' });
      const t = (window.__DB.mail_textes || []).find(x => x.message_id === p_id && x.body_text === p_old); if (!t) return false; t.body_text = p_new; return true; },
    // messagerie : boîte anthony@ réservée à son propriétaire (window.__MAILBOX_OWNER = false : autre membre de l'équipe)
    is_mailbox_owner: () => window.__MAILBOX_OWNER ?? true,
    show_deletion_state: a => deletionState(a.p_show),
    delete_show: a => { const id = a.p_show, st = deletionState(id);
      DB.show_deletions.push({ id: DB.show_deletions.length + 1, show_id: id, actor: USER, snapshot: { show: DB.shows.find(x => x.id === id), result_closures: DB.result_closures.filter(r => r.show_id === id) } });
      const show = DB.shows.find(x => x.id === id), ids = DB.tasks.filter(t => t.show_id === id).map(t => t.id);
      DB.tasks.forEach(t => { if (t.show_id === id){ t.show_id = null; t.notes = ['Date supprimée le 07/11/2026 : ' + [show.date, show.venue].join(' · '), t.notes].filter(Boolean).join('\n'); } });
      for (const t of ['result_closures', 'show_payments', 'budget_lines']) { const keep = DB[t].filter(r => r.show_id !== id); DB[t].length = 0; DB[t].push(...keep); }
      const keep = DB.shows.filter(x => x.id !== id); DB.shows.length = 0; DB.shows.push(...keep);
      return { ...st, task_ids: ids }; },
    // archivage : notifications de la date retirées (gardées) ; restauration : relances suspendues jusqu'à leur réactivation explicite
    archive_show: a => { const s = DB.shows.find(x => x.id === a.p_show); Object.assign(s, { archived_at: new Date().toISOString(), archived_by: USER, archived_reason: a.p_reason });
      DB.notifications.forEach(n => { if (n.show_id === a.p_show && !n.withdrawn_at) Object.assign(n, { withdrawn_at: new Date().toISOString(), withdrawn_reason: 'Date archivée' }); }); return null; },
    restore_show: a => { const s = DB.shows.find(x => x.id === a.p_show); Object.assign(s, { archived_at: null, archived_by: null, archived_reason: null, restored_at: new Date().toISOString(), reminders_suspended_at: new Date().toISOString(), reminders_next: null }); return null; },
    reactivate_reminders: a => { const s = DB.shows.find(x => x.id === a.p_show); Object.assign(s, { reminders_suspended_at: null, reminders_reactivated_at: new Date().toISOString(), reminders_next: a.p_next }); return null; },
    // décisions du 09/11/2026 : exclusion manuelle de la prospection (même effet que la fonction SQL set_prospection, sans Brevo)
    // remise d'une adresse partagée : p_avec = autres contacts exclus confirmés, remis aussi (même motif, une trace chacun)
    set_prospection: a => { const at = new Date().toISOString(), tous = a.p_exclure ? [a.p_contact] : [a.p_contact, ...(a.p_avec || [])];
      for (const id of tous) { const c = DB.contacts.find(x => x.id === id);
        const e = { at, action: a.p_exclure ? 'exclusion' : 'remise', origine: 'manuelle', par: USER, motif: a.p_motif + (id === a.p_contact ? '' : ' (adresse partagée)') };
        Object.assign(c, a.p_exclure ? { prospection_exclue_at: at } : { prospection_exclue_at: null, hors_prospection_at: null },
          { prospection_history: [...(c.prospection_history || []), e] }); }
      const c = DB.contacts.find(x => x.id === a.p_contact);
      return { hors_prospection_at: c.hors_prospection_at || null, prospection_exclue_at: c.prospection_exclue_at || null, prospection_history: c.prospection_history, remis: a.p_exclure ? [] : tous }; },
    mail_vars: () => ({ artiste: 'Artiste Alpha', date: 'mardi 1er juin 2027', ville: 'Bourg-Test', lieu: 'Festival Fictif', cachet_ht: '6 000 €', contact: 'Camille',
      lien_fiche: 'https://exemple.invalid/fiche.html?t=jeton-fiche-test-0001' }),
    // v1.40 (A2) : fiche d'une date booking / production avec le mode transmis par le serveur (migration 2026-10-25_v1.40_fiche_mode)
    fiche_get: a => a.p_token === 'jeton-fiche-booking-vide' ? { artist: 'Artiste Bêta', date: inYear('11-12'), date_label: 'date de test', venue: 'Lieu Témoin',
      city: 'Testville', contract_type: 'Cession', fee_ht: 8000, vat: 5.5, fee_ttc: 8440, acompte_pct: 50, prod_mode: 'booking', payments: [],
      structure: { name: 'Lieu Témoin' }, fiche: {}, submitted_at: null, locked: false }
    : ['jeton-fiche-booking-001', 'jeton-fiche-prodmode-01'].includes(a.p_token) ? { artist: 'Artiste Bêta', date: inYear('11-10'), date_label: 'date de test',
      venue: 'Lieu Témoin', city: 'Testville', contract_type: 'Cession', fee_ht: 8000, vat: 5.5, fee_ttc: 8440, acompte_pct: 30,
      prod_mode: a.p_token === 'jeton-fiche-booking-001' ? 'booking' : 'production',
      payments: [{ label: 'Acompte', kind: 'acompte', pct: 30, ht: 2400, due_label: 'à la signature' }, { label: 'Solde', kind: 'solde', pct: 70, ht: 5600, due_label: 'le soir du concert' }],
      structure: { name: 'Lieu Témoin' }, fiche: {}, submitted_at: null, locked: false }
    // v1.60.2 : adresse et code postal du LIEU DE LA DATE renvoyés par fiche_get (différents de ceux de la structure)
    : a.p_token === 'jeton-fiche-lieu-00001' ? { artist: 'Artiste Alpha', date: inYear('06-16'), date_label: 'date de test', venue: 'Salle du Lieu Réel', city: 'Villelieu',
      address: '12 rue du Lieu Réel', postal_code: '30200', cp: '75011', contract_type: 'Cession', fee_ht: 6000, vat: 5.5, fee_ttc: 6330, acompte_pct: 50, payments: [],
      structure: { name: 'Structure Organisatrice', address: '1 avenue du Siège', postal_code: '75011', city: 'Paris' }, fiche: {}, submitted_at: null, locked: false }
    // décision du 07/11/2026 : date sans adresse propre — adresse de la structure reprise seulement si venue_is_structure (case cochée)
    : ['jeton-fiche-lieu-00002', 'jeton-fiche-lieu-00003'].includes(a.p_token) ? { artist: 'Artiste Alpha', date: inYear('06-17'), date_label: 'date de test', venue: 'Salle Sans Adresse', city: null, department: null,
      address: null, postal_code: null, venue_is_structure: a.p_token === 'jeton-fiche-lieu-00003', cp: a.p_token === 'jeton-fiche-lieu-00003' ? '75' : null, contract_type: 'Cession', fee_ht: 6000, vat: 5.5, fee_ttc: 6330, acompte_pct: 50, payments: [],
      structure: { name: 'Structure Organisatrice', address: '1 avenue du Siège', postal_code: '75011', city: 'Paris', admin: { address: '1 avenue du Siège', postal_code: '75011' } }, fiche: {}, submitted_at: null, locked: false }
    : a.p_token === 'jeton-fiche-test-0001' ? { artist: 'Artiste Alpha', date: inYear('06-15'), date_label: 'date de test', venue: 'Festival Fictif', city: 'Bourg-Test',
      contract_type: 'Cession', fee_ht: 6000, vat: 5.5, fee_ttc: 6330, acompte_pct: 50, payments: [{ label: 'Acompte', kind: 'acompte', pct: 50, ht: 3000 }, { label: 'Solde', kind: 'solde', pct: 50, ht: 3000 }],
      structure: { name: 'Festival Fictif' }, fiche: {}, submitted_at: null, locked: false } : null,
    rh_get: a => a.p_token === 'jeton-rh-test-00000001' ? { first_name: 'Dominique', last_name: 'EXEMPLE', email: 'dominique@example.com', info: {}, docs: [], submitted_at: null } : null,
    // v1.72 (L3) : « Annuler la date » — mêmes contrôles et même calcul que les fonctions SQL show_annuler / annulation_corriger /
    // annulation_retablir (essayées sur une vraie base PostgreSQL : supabase/repetitions/2026-11-28_v1.72_annulation_essai.sql)
    ...(() => {
      const err = m => { throw Object.assign(new Error(m), { code: 'P0001' }); };
      const D = () => window.__DB, now = () => new Date().toISOString(), c2 = v => Math.round((Number(v) || 0) * 100) / 100, t = v => String(v ?? '').trim();
      const emise = p => p.hors_calcul == null && !!(p.sent_at || p.paid_at || t(p.invoice_number) || t(p.pennylane_id));
      const show = id => (D().shows || []).find(x => x.id === id);
      const lignes = sid => (D().show_payments || []).filter(p => p.show_id === sid && p.hors_calcul == null && ['acompte', 'solde', 'autre'].includes(p.kind));
      const montant = p => { if (p.amount != null && p.amount !== '') return Number(p.amount); const s = show(p.show_id) || {}, fee = Number(s.fee_ht) || 0;
        if (p.kind === 'solde') return Math.max(0, c2(fee - lignes(p.show_id).filter(a => a.kind === 'acompte').reduce((x, a) => x + (a.amount != null ? Number(a.amount) : a.pct == null ? 0 : Math.round(fee * a.pct) / 100), 0)));
        if (p.kind === 'artbo') return Math.round(fee * Number(p.pct ?? s.artbo_pct ?? 0)) / 100;
        return p.pct == null ? 0 : Math.round(fee * Number(p.pct)) / 100; };
      const avoirHt = p => (D().pennylane_avoirs || []).filter(a => a.payment_id === p.id && a.etat === 'rattache' && !a.gone_at && !a.facture_remplacee).reduce((x, a) => x + Number(a.amount_ht || 0), 0);
      const engagee = s => !!s.contract_signed || (D().show_payments || []).some(p => p.show_id === s.id && emise(p))
        || (D().reglements || []).some(r => r.show_id === s.id && r.etat === 'fait' && !r.annule_at)
        || (D().commission_transfers || []).some(x => (D().show_payments || []).some(p => p.id === x.payment_id && p.show_id === s.id))
        || (D().budget_lines || []).some(l => l.show_id === s.id && (l.amount != null || l.paid_at || l.reimbursed_at || t(l.doc_number) || l.file_path));
      const regime = s => (s.prod_mode || 'production') === 'booking' ? 'booking' : s.contract_type === 'Co-Production' ? 'coprod' : s.contract_type === 'Co-Réalisation' ? 'corea' : 'cession';
      // v1.74 (L6) : la ligne d'indemnité de la fiche active n'est ni comptée ni recalculée (annulation_appliquer)
      const indDe = sid => ((D().annulations || []).find(a => a.show_id === sid && !a.retablie_at) || {}).indemnite_payment_id || null;
      const avecMontant = r => r === 'cession' || r === 'corea' || r === 'coprod';
      // v1.74 (L8) : coréalisation / coproduction — montant dû d'après l'origine (annulation_du_auto)
      const duAuto = (sid, reg, origine) => !['corea', 'coprod'].includes(reg) ? null : origine === 'artiste' ? 0
        : origine === 'organisateur' ? c2(lignes(sid).filter(p => p.kind === 'acompte' && emise(p)).reduce((t, p) => t + Math.max(0, montant(p) - Math.min(avoirHt(p), Math.max(0, montant(p)))), 0)) : null;
      const auto = (sid, reg, origine, m) => { const a = duAuto(sid, reg, origine); if (a == null) return m;
        if (m != null && Math.abs(Number(m) - a) > 0.005) err(`Montant dû calculé d'après l'origine de l'annulation (${a} € HT) : ne le saisis pas`); return a; };
      const appliquer = (sid, du) => {
        const ind = indDe(sid), ls = lignes(sid).filter(p => p.id !== ind), fact = c2(ls.filter(emise).reduce((x, p) => x + Math.max(0, montant(p) - Math.min(avoirHt(p), Math.max(0, montant(p)))), 0));
        const reste = Math.max(0, c2(du - fact)), non = ls.filter(p => !emise(p)).sort((a, b) => (a.sort || 0) - (b.sort || 0) || String(a.id).localeCompare(String(b.id)));
        const cible = (non.find(p => p.kind === 'solde') || non[0] || {}).id;
        const plan = non.map(p => ({ payment_id: p.id, kind: p.kind, label: p.label, pct: p.pct ?? null, amount: p.amount ?? null, montant_initial: c2(montant(p)), nouveau: p.id === cible ? reste : 0 }))
          .map(l => ({ ...l, etat: l.nouveau > 0 ? 'recalculee' : 'abandonnee' }));
        plan.forEach(l => { const p = ls.find(x => x.id === l.payment_id); p.amount = l.nouveau; p.annulation = l.etat; });
        return plan;
      };
      const defaire = a => (a.lignes || []).forEach(l => { const p = (D().show_payments || []).find(x => x.id === l.payment_id); if (p && !emise(p)) { p.amount = l.amount ?? null; p.annulation = null; } });
      const empreinte = sid => JSON.stringify([(D().show_payments || []).filter(p => p.show_id === sid).map(p => [p.id, p.sent_at, p.paid_at, t(p.invoice_number), t(p.pennylane_id), p.annulation ? null : [p.amount, p.pct]]),
        (D().reglements || []).filter(r => r.show_id === sid).map(r => [r.id, r.etat, r.montant_ttc, r.annule_at]),
        (D().pennylane_avoirs || []).filter(a => a.show_id === sid).map(a => [a.id, a.etat, a.payment_id, a.gone_at])]);
      const journal = (a, action, avant, apres, motif) => (D().annulations_journal ||= []).push({ id: Math.random(), annulation_id: a.id, show_id: a.show_id, action, avant, apres, motif, auteur: USER, at: now() });
      const ORIGINES = ['artiste', 'organisateur', 'commun', 'autre'];
      const champs = (reg, p_montant, p_motif, p_decide_le, p_justificatif) => {
        const m = t(p_motif); if (!m || m.length > 1000) err('Motif obligatoire (1 000 caractères au plus)');
        if (!p_decide_le) err('Date de la décision obligatoire');
        if (avecMontant(reg) && (p_montant == null || !Number.isFinite(Number(p_montant)) || Number(p_montant) < 0 || Number(p_montant) >= 1e8)) err('Montant total dû après annulation à saisir (HT, acompte compris ; 0 = sans frais)');
        if (!avecMontant(reg) && p_montant != null) err('Pas de montant à saisir pour cette date (calcul hors de ce lot)');
        return { motif: m, decide_le: p_decide_le, justificatif: t(p_justificatif) || null, montant_du_ht: avecMontant(reg) ? c2(p_montant) : null };
      };
      return {
        show_annuler: ({ p_show, p_montant, p_motif, p_decide_le, p_justificatif, p_origine, p_commission = 'a_revoir', p_origine_precision }) => {
          // v1.72.3 : origine obligatoire, commission « à revoir » / « non due » (mêmes contrôles que la fonction SQL)
          if (!ORIGINES.includes(p_origine)) err('Indique qui est à l\'origine de l\'annulation (artiste, organisateur, décision commune ou autre)');
          if (!['a_revoir', 'non_due'].includes(p_commission)) err('Commission : « à revoir » ou « non due »');
          const s = show(p_show) || err('Date introuvable');
          if (['Annulée', 'Sans Suite'].includes(s.status)) err(`Date déjà en « ${s.status} »`);
          if ((D().annulations || []).some(a => a.show_id === s.id && !a.retablie_at)) err('Cette date a déjà une fiche d\'annulation');
          if (!engagee(s)) err('Date non engagée : elle passe en « Annulée » directement, sans fiche');
          const reg = regime(s), v = champs(reg, auto(s.id, reg, p_origine, p_montant), p_motif, p_decide_le, p_justificatif);
          const initial = { show: { status: s.status, fee_ht: s.fee_ht, vat_rate: s.vat_rate ?? null, contract_type: s.contract_type ?? null, contract_signed: s.contract_signed ?? null, artbo_pct: s.artbo_pct ?? null },
            lignes: (D().show_payments || []).filter(p => p.show_id === s.id).map(p => ({ id: p.id, kind: p.kind, label: p.label, montant_ht: c2(montant(p)), emise: emise(p), invoice_number: p.invoice_number ?? null, paid_at: p.paid_at ?? null })) };
          const a = { id: 'an-' + Math.random().toString(36).slice(2, 10), show_id: s.id, regime: reg, ...v, origine: p_origine, origine_precision: t(p_origine_precision) || null, commission: p_commission,
            statut_avant: s.status, initial, lignes: [], created_at: now(), created_by: USER, retablie_at: null };
          if (avecMontant(reg)) a.lignes = appliquer(s.id, v.montant_du_ht);
          s.status = 'Annulée'; a.empreinte = empreinte(s.id);
          (D().annulations ||= []).push(a); journal(a, 'annuler', { status: a.statut_avant }, { status: 'Annulée', montant_du_ht: a.montant_du_ht }, v.motif); return a;
        },
        annulation_corriger: ({ p_id, p_montant, p_motif, p_decide_le, p_justificatif, p_motif_correction, p_origine = null, p_commission = null, p_origine_precision = null }) => {
          if (p_origine != null && !ORIGINES.includes(p_origine)) err('Indique qui est à l\'origine de l\'annulation (artiste, organisateur, décision commune ou autre)');
          const mc = t(p_motif_correction); if (!mc) err('Motif de la correction obligatoire (1 000 caractères au plus)');
          const a = (D().annulations || []).find(x => x.id === p_id && !x.retablie_at) || err('Fiche d\'annulation introuvable ou rétablie');
          if (p_commission != null && p_commission !== a.commission) err('La commission se change par « Commission… » (fiche d\'annulation)');
          const v = champs(a.regime, auto(a.show_id, a.regime, p_origine ?? a.origine, p_montant), p_motif, p_decide_le, p_justificatif), avant = { montant_du_ht: a.montant_du_ht, motif: a.motif, origine: a.origine, commission: a.commission };
          if (a.indemnite_ht != null && v.montant_du_ht < Number(a.indemnite_ht) - 0.005) err(`Le montant total dû comprend l'indemnité (${a.indemnite_ht} € HT) : il ne peut pas être plus petit (retire d'abord l'indemnité)`);
          if (avecMontant(a.regime)) { const gardees = (a.lignes || []).filter(l => emise((D().show_payments || []).find(p => p.id === l.payment_id) || {})); defaire(a); a.lignes = [...gardees, ...appliquer(a.show_id, c2(v.montant_du_ht - (Number(a.indemnite_ht) || 0)))]; }
          Object.assign(a, v, { corrige_at: now(), corrige_par: USER, origine: p_origine ?? a.origine, commission: p_commission ?? a.commission,
            origine_precision: p_origine == null ? a.origine_precision : (t(p_origine_precision) || null) }); a.empreinte = empreinte(a.show_id);
          journal(a, 'corriger', avant, { montant_du_ht: a.montant_du_ht, motif: a.motif, origine: a.origine, commission: a.commission }, mc); return a;
        },
        // v1.73 (L4) : avenant (case + lien) et clôture — la base revérifie les conditions (annulation_suivi, essai SQL v1.73) ; ici,
        // un refus de la base se simule par window.__RPC_ERROR.annulation_cloturer ; la réouverture automatique est essayée en SQL
        annulation_avenant: ({ p_id, p_signe, p_lien }) => {
          if (p_signe == null) err('Indique si l\'avenant est signé');
          if (p_signe && !t(p_lien)) err('Lien vers l\'avenant signé obligatoire');
          const a = (D().annulations || []).find(x => x.id === p_id && !x.retablie_at) || err('Fiche d\'annulation introuvable ou rétablie');
          const avant = { avenant_signe: !!a.avenant_signe, avenant_lien: a.avenant_lien ?? null };
          Object.assign(a, { avenant_signe: !!p_signe, avenant_lien: t(p_lien) || null });
          journal(a, 'avenant', avant, { avenant_signe: a.avenant_signe, avenant_lien: a.avenant_lien }, null); return a;
        },
        annulation_cloturer: ({ p_id }) => {
          const a = (D().annulations || []).find(x => x.id === p_id && !x.retablie_at) || err('Fiche d\'annulation introuvable ou rétablie');
          if (a.cloture_at) err('Dossier déjà régularisé');
          Object.assign(a, { cloture_at: now(), cloture_par: USER, reouvert_at: null, reouvert_cause: null });
          journal(a, 'cloturer', {}, {}, null); return a;
        },
        // v1.74 (L5) : commission — mêmes contrôles et même effet sur la ligne que la fonction SQL (essai SQL v1.74)
        annulation_commission: ({ p_id, p_statut, p_retenue = null, p_motif }) => {
          if (!['a_revoir', 'non_due', 'maintenue'].includes(p_statut)) err('Commission : « à revoir », « non due » ou « maintenue »');
          const m = t(p_motif); if (!m || m.length > 1000) err('Motif obligatoire (1 000 caractères au plus)');
          if (p_statut === 'maintenue' && !(Number(p_retenue) > 0 && Number(p_retenue) < 1e8)) err('Montant de la commission maintenue à saisir (HT, plus de 0 €)');
          if (p_statut !== 'maintenue' && p_retenue != null) err('Pas de montant pour une commission à revoir ou non due');
          const a = (D().annulations || []).find(x => x.id === p_id && !x.retablie_at) || err('Fiche d\'annulation introuvable ou rétablie');
          if (a.regime === 'coprod') err('Coproduction : pas de commission L\'ArtBo sur cette date');
          const booking = a.regime === 'booking', fige = c => booking ? emise(c) : !!c.paid_at || (D().commission_transfers || []).some(x => x.payment_id === c.id);
          const avant = { commission: a.commission, commission_retenue_ht: a.commission_retenue_ht ?? null };
          if (a.commission_ligne) { const c0 = (D().show_payments || []).find(p => p.id === a.commission_ligne.payment_id); if (c0 && c0.annulation && !fige(c0)) { c0.amount = a.commission_ligne.amount ?? null; c0.annulation = null; } }
          const c = (D().show_payments || []).filter(p => p.show_id === a.show_id && p.hors_calcul == null && p.kind === 'artbo').sort((x, y) => (x.sort || 0) - (y.sort || 0))[0];
          let plan = a.commission_ligne || null;
          if (c && !fige(c)) { plan = null;
            if (p_statut !== 'a_revoir') { const n = p_statut === 'non_due' ? 0 : c2(p_retenue);
              plan = { payment_id: c.id, amount: c.amount ?? null, montant_initial: c2(montant(c)), nouveau: n, etat: n > 0 ? 'recalculee' : 'abandonnee' };
              c.amount = n; c.annulation = plan.etat; } }
          Object.assign(a, { commission: p_statut, commission_retenue_ht: p_statut === 'maintenue' ? c2(p_retenue) : null, commission_ligne: plan }); a.empreinte = empreinte(a.show_id);
          journal(a, 'commission', avant, { commission: a.commission, commission_retenue_ht: a.commission_retenue_ht }, m); return a;
        },
        // v1.74 (L6) : indemnité — ligne distincte comprise dans le montant dû (essai SQL v1.74)
        annulation_indemnite: ({ p_id, p_ht = null, p_tva = null, p_motif }) => {
          const m = t(p_motif); if (!m || m.length > 1000) err('Motif obligatoire (1 000 caractères au plus)');
          const a = (D().annulations || []).find(x => x.id === p_id && !x.retablie_at) || err('Fiche d\'annulation introuvable ou rétablie');
          if (!avecMontant(a.regime) || a.montant_du_ht == null) err('Indemnité : seulement sur une date avec un montant total dû (cession, coréalisation, coproduction)');
          const ht = p_ht == null ? null : c2(p_ht);
          if (ht != null && !(ht > 0)) err('Montant de l\'indemnité : plus de 0 € HT');
          if (ht != null && ht > Number(a.montant_du_ht) + 0.005) err(`L'indemnité fait partie du montant total dû (${a.montant_du_ht} € HT) : elle ne peut pas le dépasser (corrige d'abord le montant dû)`);
          if (ht != null && (p_tva == null || !(Number(p_tva) >= 0 && Number(p_tva) <= 100))) err('TVA de l\'indemnité à choisir (traitement fiscal à préciser)');
          const i = a.indemnite_payment_id ? (D().show_payments || []).find(p => p.id === a.indemnite_payment_id) : null;
          if (i && emise(i) && (ht !== c2(montant(i)) || Number(p_tva) !== Number(i.vat_rate))) err('Facture d\'indemnité déjà émise : elle ne se modifie plus (avoir à émettre dans Pennylane, puis corrige l\'indemnité)');
          const avant = { indemnite_ht: a.indemnite_ht ?? null, indemnite_tva: a.indemnite_tva ?? null };
          const gardees = (a.lignes || []).filter(l => emise((D().show_payments || []).find(p => p.id === l.payment_id) || {})); defaire(a);
          let iid = i ? i.id : null;
          if (ht == null) { if (i && !emise(i)) { D().show_payments.splice(D().show_payments.indexOf(i), 1); iid = null; } }
          else if (i) { if (!emise(i)) Object.assign(i, { amount: ht, vat_rate: Number(p_tva), annulation: 'recalculee' }); }
          else { iid = 'ind-' + Math.random().toString(36).slice(2, 10);
            D().show_payments.push({ id: iid, show_id: a.show_id, kind: 'autre', label: 'Indemnité d\'annulation', amount: ht, vat_rate: Number(p_tva), sort: 900, annulation: 'recalculee', hors_calcul: null }); }
          Object.assign(a, { indemnite_ht: ht, indemnite_tva: ht == null ? null : Number(p_tva), indemnite_payment_id: iid });
          a.lignes = [...gardees, ...appliquer(a.show_id, c2(Number(a.montant_du_ht) - (ht || 0)))]; a.empreinte = empreinte(a.show_id);
          journal(a, 'indemnite', avant, { indemnite_ht: a.indemnite_ht, indemnite_tva: a.indemnite_tva }, m); return a;
        },
        // v1.74 (L9) : document d'avenant généré gardé sur la fiche
        annulation_avenant_doc: ({ p_id, p_doc_id }) => {
          if (!/^[-_A-Za-z0-9]{20,200}$/.test(t(p_doc_id))) err('Identifiant du document généré invalide');
          const a = (D().annulations || []).find(x => x.id === p_id && !x.retablie_at) || err('Fiche d\'annulation introuvable ou rétablie');
          const avant = { avenant_doc_id: a.avenant_doc_id ?? null }; Object.assign(a, { avenant_doc_id: t(p_doc_id), avenant_doc_at: now() });
          journal(a, 'avenant_genere', avant, { avenant_doc_id: a.avenant_doc_id }, null); return a;
        },
        // v1.74 (L7) : report d'une date (essai SQL v1.74 : garde, refus, historique)
        show_reporter: ({ p_show, p_date, p_motif, p_avenant = null }) => {
          const m = t(p_motif); if (!m || m.length > 1000) err('Motif obligatoire (1 000 caractères au plus)');
          if (!p_date) err('Nouvelle date de représentation obligatoire');
          const s = show(p_show) || err('Date introuvable');
          if (!['Confirmée Salle', 'Confirmée Festival'].includes(s.status)) err('Seule une date confirmée se reporte (date annulée : voir sa fiche d\'annulation)');
          if (p_date === s.date) err('La nouvelle date est la même que la date actuelle');
          const r = { id: 'rep-' + Math.random().toString(36).slice(2, 10), show_id: s.id, date_avant: s.date ?? null, date_apres: p_date, motif: m, avenant_lien: t(p_avenant) || null,
            avenant_at: t(p_avenant) ? now() : null, auteur: USER, at: now() };
          const fin = s.date_end && s.date ? new Date(Date.parse(s.date_end + 'T12:00:00Z') + (Date.parse(p_date + 'T12:00:00Z') - Date.parse(s.date + 'T12:00:00Z'))).toISOString().slice(0, 10) : s.date_end ?? null;
          Object.assign(r, { fin_avant: s.date_end ?? null, fin_apres: s.date_end ? fin : null }); s.date = p_date; s.date_end = fin; (D().show_reports ||= []).push(r); return r;
        },
        // v1.74 (L5) : restitution de commission versée en trop (production) — mêmes contrôles que la fonction SQL
        commission_restitution: ({ p_show, p_montant, p_date, p_compte, p_reference }) => {
          if (!(Number(p_montant) > 0)) err('Montant restitué : plus de 0 €');
          if (!p_date) err('Date de la restitution obligatoire');
          if (!['compte', 'artbo', 'artiste', 'autre'].includes(p_compte)) err('Compte de départ obligatoire');
          if (!t(p_reference)) err('Référence du virement obligatoire (200 caractères au plus)');
          const a = (D().annulations || []).find(x => x.show_id === p_show && !x.retablie_at) || err('Date sans fiche d\'annulation : rien à restituer');
          if (['booking', 'coprod'].includes(a.regime)) err('Restitution : seulement pour une commission versée en production (booking : remboursement de la facture de commission)');
          const c = (D().show_payments || []).filter(p => p.show_id === p_show && p.hors_calcul == null && p.kind === 'artbo').sort((x, y) => (x.sort || 0) - (y.sort || 0))[0] || err('Aucune ligne de commission sur cette date');
          const cible = a.commission === 'non_due' ? 0 : a.commission === 'maintenue' ? Number(a.commission_retenue_ht) : null;
          if (cible == null) err('Commission à revoir : décide d\'abord « non due » ou « maintenue »');
          const tr = (D().commission_transfers || []).filter(x => x.payment_id === c.id), verse = tr.length ? tr.reduce((x, y) => x + Number(y.amount), 0) : c.paid_at ? montant(c) : 0;
          const rest = (D().commission_restitutions || []).filter(r => r.payment_id === c.id && !r.annule_at).reduce((x, r) => x + Number(r.montant), 0);
          const reste = c2(verse - rest - cible);
          if (reste <= 0.005) err('Aucun trop-versé à restituer sur cette date');
          if (c2(p_montant) > reste + 0.005) err(`Restitution plus grande que le trop-versé restant (${reste} €)`);
          const r = { id: 'rest-' + Math.random().toString(36).slice(2, 10), show_id: p_show, payment_id: c.id, montant: c2(p_montant), date: p_date, compte: p_compte, reference: t(p_reference),
            auteur: USER, created_at: now(), annule_at: null, annule_par: null, annule_motif: null };
          (D().commission_restitutions ||= []).push(r); return r;
        },
        commission_restitution_annuler: ({ p_id, p_motif }) => {
          if (!t(p_motif)) err('Motif obligatoire (1 000 caractères au plus)');
          const r = (D().commission_restitutions || []).find(x => x.id === p_id) || err('Restitution introuvable');
          if (r.annule_at) err('Restitution déjà annulée');
          Object.assign(r, { annule_at: now(), annule_par: USER, annule_motif: t(p_motif) }); return r;
        },
        show_report_avenant: ({ p_report, p_lien }) => {
          if (!t(p_lien)) err('Lien de l\'avenant de report obligatoire (1 000 caractères au plus)');
          const r = (D().show_reports || []).find(x => x.id === p_report) || err('Report introuvable');
          if (r.avenant_lien) err('Avenant de report déjà joint à ce report');
          Object.assign(r, { avenant_lien: t(p_lien), avenant_at: now() }); return r;
        },
        annulation_retablir: ({ p_id, p_motif }) => {
          const m = t(p_motif); if (!m) err('Motif obligatoire (1 000 caractères au plus)');
          const a = (D().annulations || []).find(x => x.id === p_id && !x.retablie_at) || err('Fiche d\'annulation introuvable ou déjà rétablie');
          if (empreinte(a.show_id) !== a.empreinte) err('Une facture, un avoir, un paiement ou un remboursement a été ajouté ou modifié depuis l\'annulation : la date reste à régulariser (rien n\'est rétabli)');
          if ((D().commission_restitutions || []).some(r => r.show_id === a.show_id && !r.annule_at)) err('Une restitution de commission est enregistrée depuis l\'annulation : la date ne se rétablit plus (annule d\'abord la restitution)');
          defaire(a);
          // v1.74 : commission remise à son montant d'origine (L5), indemnité non émise retirée (L6)
          if (a.commission_ligne) { const c = (D().show_payments || []).find(p => p.id === a.commission_ligne.payment_id); if (c && c.annulation) { c.amount = a.commission_ligne.amount ?? null; c.annulation = null; } }
          if (a.indemnite_payment_id) { const i = (D().show_payments || []).findIndex(p => p.id === a.indemnite_payment_id && !emise(p)); if (i >= 0) D().show_payments.splice(i, 1); }
          show(a.show_id).status = a.statut_avant; Object.assign(a, { retablie_at: now(), retablie_par: USER, retablie_motif: m });
          journal(a, 'retablir', { status: 'Annulée' }, { status: a.statut_avant }, m); return a;
        },
      };
    })(),
    artist_get: a => a.p_token === 'jeton-artiste-test-0001' ? { name: 'Artiste Alpha', info: {}, docs: [], submitted_at: null }
      // v1.60 : structure administrative liée (référence) — données fictives
      : a.p_token === 'jeton-artiste-admin-01' ? { name: 'Artiste Gamma', info: { adm_city: 'Ancienneville' }, docs: [], submitted_at: null,
          admin: { legal_name: 'ASSOCIATION FICTIVE', siret: '00000000000000', city: 'Villefictive', vat_subject: 'Non' } } : null,
  };

  window.supabase = {
    // Adresse du projet demandée par la page (production ou test) : relevée, jamais contactée (lot S0-R8)
    createClient(url) {
      (window.__clientUrls ||= []).push(String(url));
      return {
        from: table => builder(table, String(url)),
        // window.__RPC_ERROR = { nom: {code, message} } : la fonction de la base répond par cette erreur (fonction absente, refus…)
        rpc: async (name, args) => { window.__calls.push({ rpc: name, args, url: String(url), ...(name === 'mes_droits' ? { op: 'select' } : {}) });   /* mes_droits : lecture seule (chantier v2) */ const e = window.__RPC_ERROR && window.__RPC_ERROR[name];
          if (e) return { data: null, error: e };
          // (v1.66.5) refus d'une fonction (exception levée par sa garde) : rendu comme la base, en erreur avec son code
          const f = RPC[name]; try { return { data: f ? clone(f(args || {})) : null, error: null }; } catch (err) { if (!err?.code) throw err; return { data: null, error: { code: err.code, message: err.message } }; } },
        // window.__FN_ERROR = { nom: 'message' } : la fonction serveur répond par cette erreur (essais de la file des résumés IA)
        // (v1.71) window.__rpc(nom, args) : fonction SQL simulée, pour une fonction serveur simulée qui l'appelle (réémission)
        ...(window.__rpc = (n, a) => clone(RPC[n](a)), {}),
        functions: { invoke: async (name, o) => { window.__calls.push({ fn: name, body: o && o.body, url: String(url) });
          const err = window.__FN_ERROR && window.__FN_ERROR[name];
          // window.__FN_DATA = { nom: réponse | (body) => réponse } : réponse simulée de la fonction serveur (agendas des artistes…)
          const d = window.__FN_DATA && window.__FN_DATA[name];
          if (!err && d) return { data: clone(typeof d === 'function' ? d(o && o.body) : d), error: null };
          // window.__FN_REPLY = { nom: corps => réponse } : réponse simulée d'une fonction serveur (messagerie v1.61 : script-google, mail-sync)
          const rep = window.__FN_REPLY && window.__FN_REPLY[name];
          return err ? { data: null, error: { message: err } } : { data: rep ? clone(await rep(o && o.body)) : { ok: true }, error: null }; } },
        storage: { from: bucket => ({ upload: async () => ({ data: {}, error: null }),
          // fichiers effacés notés dans window.__calls ({ storageRemove: bucket, paths }) pour vérifier qu'aucun fichier ne reste orphelin
          remove: async paths => { window.__calls.push({ storageRemove: bucket, paths: [...paths] }); return { data: [], error: null }; },
          // liens temporaires notés à part (window.__signed : stockage, chemin, durée) — messagerie v1.63 : pièces jointes des projets
          createSignedUrl: async (path, expires) => { (window.__signed ||= []).push({ bucket, path, expires }); return { data: { signedUrl: 'about:blank#' + bucket + '/' + path }, error: null }; },
          // window.__STORAGE_LIST = { bucket: [{name, metadata: {size}}] } : contenu simulé d'un dossier (tailles des documents)
          list: async () => ({ data: (window.__STORAGE_LIST && window.__STORAGE_LIST[bucket]) || [], error: null }),
          // window.__STORED = { 'bucket/chemin': contenu texte } : fichier stocké lisible (v1.65 : .eml lu en entier) ; absent → erreur
          download: async path => { const t = (window.__STORED || {})[bucket + '/' + path];
            return t == null ? { data: null, error: { message: 'Object not found' } } : { data: new Blob([Uint8Array.from(t, c => c.charCodeAt(0) & 255)]), error: null }; },
          createSignedUrls: async p => ({ data: p.map(() => ({ signedUrl: 'about:blank' })), error: null }) }) },
        channel: () => { const c = { on: () => c, subscribe: () => c, unsubscribe: async () => 'ok' }; return c; },
        removeChannel: async () => 'ok',
        auth: {
          getSession: async () => ({ data: { session: window.__NO_SESSION ? null : { user: { email: USER } } } }),
          onAuthStateChange: cb => { window.__AUTH_CB = cb; return { data: { subscription: { unsubscribe() {} } } }; },   // window.__AUTH_CB(ev, session) : événement simulé
          signOut: async () => ({ error: null }), signInWithPassword: async () => ({ data: {}, error: null }), signInWithOtp: async () => ({ error: null }), verifyOtp: async () => ({ data: {}, error: null }),
        },
      };
    },
  };
})();

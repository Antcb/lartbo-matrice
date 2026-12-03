-- Chantier v2 — 10 : sécurité, profils et droits, double authentification, historique et corbeille, préparation SaaS
-- (cahier des charges du 03/12/2026, §15 à §19). Règles : js/droits-regles.js (même règle que public.droit, écrite deux fois).
--   organisations / org_courante() : entreprise propriétaire des données (une seule aujourd'hui : L'ArtBoristerie) ; colonne org_id
--     sur les tables du chantier v2 (§19) — l'isolation multi-entreprises n'est PAS activée (reportée) ;
--   securite_2fa (réglage) : double authentification obligatoire pour tous ou pour des comptes choisis ; is_team() exige alors une
--     session vérifiée par code (aal2). SANS ce réglage, is_team() est STRICTEMENT inchangé ;
--   profils / utilisateur_profils : droits par module et action, accès financiers et administratifs, projets autorisés ; un compte
--     sans profil garde tous les droits (aucune coupure) ; appliqués par des règles RESTRICTIVES ajoutées aux tables existantes ;
--   journal_modifs : historique (auteur, date, élément, nature, avant / après des seuls champs modifiés, secrets masqués) ;
--   corbeille : copie de chaque fiche supprimée, restauration et purge définitive réservées aux administrateurs.
-- ⚠ Modifie is_team() (comportement identique sans réglage) et ajoute des règles d'accès aux tables existantes : en production seulement
--   après validation globale, avec la vérification du plan de mise en production (§7.6). AUCUNE donnée existante modifiée. Rejouable.
begin;

-- ───────── §19 : entreprise propriétaire ─────────
create table if not exists public.organisations (id uuid primary key default gen_random_uuid(), nom text not null, parametres jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());
insert into public.organisations (id, nom) values ('00000000-0000-0000-0000-00000000a7b0', 'L''ArtBoristerie Productions') on conflict (id) do nothing;
create or replace function public.org_courante() returns uuid language sql stable as $$ select '00000000-0000-0000-0000-00000000a7b0'::uuid $$;
do $$ declare t text; begin
  foreach t in array array['trajets', 'ticket_releves', 'ndf_notes', 'ndf_depenses', 'ndf_avances', 'tournees', 'tournee_membres', 'tournee_evenements', 'tournee_hebergements',
    'tournee_repas', 'tournee_transports', 'materiel', 'ata_carnets', 'guest_demandes', 'tournee_publications', 'tournee_liens', 'tournee_annonces', 'tournee_regimes',
    'espace_comptes', 'espace_dispos', 'dispo_demandes', 'dispo_reponses', 'espace_modifs', 'prestataire_factures'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists org_id uuid not null default public.org_courante() references public.organisations(id)', t);
    end if;
  end loop;
end $$;
alter table public.organisations enable row level security;
drop policy if exists team_read on public.organisations;
create policy team_read on public.organisations for select to authenticated using (public.is_team());
revoke all on public.organisations from anon;

-- ───────── §16 : double authentification ─────────
-- réglage securite_2fa = {"obligatoire": true} (tous) ou {"comptes": ["adresse", …]} ; session aal2 = code vérifié (Supabase Auth, TOTP)
create or replace function public.aal_suffisant() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  -- valeur mal formée (contrôlée à l'écriture, voir settings_securite_guard) : ignorée plutôt que de bloquer toute l'équipe
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' or not exists (
    select 1 from public.settings where key = 'securite_2fa' and jsonb_typeof(value) = 'object' and (
      (jsonb_typeof(value -> 'obligatoire') = 'boolean' and (value ->> 'obligatoire')::boolean)
      or (jsonb_typeof(value -> 'comptes') = 'array' and lower(coalesce(auth.jwt() ->> 'email', '')) in
          (select lower(x) from jsonb_array_elements(value -> 'comptes') e(v), lateral (select case when jsonb_typeof(e.v) = 'string' then e.v #>> '{}' end x) y where x is not null))))
$$;
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) and public.aal_suffisant();
$$;

-- ───────── §16 : profils et droits ─────────
create table if not exists public.profils (
  id uuid primary key default gen_random_uuid(), org_id uuid not null default public.org_courante() references public.organisations(id),
  cle text, nom text not null, droits jsonb not null default '{}'::jsonb,   -- {modules:{module:[actions]}, financier, administratif, projets:[uuid]|null}
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.utilisateur_profils (
  email text primary key check (email = lower(email)), org_id uuid not null default public.org_courante() references public.organisations(id),
  profil_id uuid references public.profils(id) on delete restrict,
  ajustements jsonb not null default '{}'::jsonb,                            -- {ajouts:{module:[actions]}, retraits:{…}, financier, administratif, projets}
  updated_by text, updated_at timestamptz not null default now()
);
/** Droits effectifs du compte connecté (null = tous : compte sans profil) — même règle que js/droits-regles.js droitsEffectifs */
create or replace function public.mes_droits() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u public.utilisateur_profils; p public.profils; mods jsonb := '{}'; k text; a text; acts text[]; aj jsonb;
begin
  select * into u from public.utilisateur_profils where email = lower(coalesce(auth.jwt() ->> 'email', ''));
  if u.email is null or u.profil_id is null then return null; end if;
  select * into p from public.profils where id = u.profil_id; aj := coalesce(u.ajustements, '{}');
  for k in select jsonb_object_keys(coalesce(p.droits -> 'modules', '{}')) union select jsonb_object_keys(coalesce(aj -> 'ajouts', '{}')) loop
    select coalesce(array_agg(x), '{}') into acts from (
      select jsonb_array_elements_text(coalesce(p.droits -> 'modules' -> k, '[]')) x union select jsonb_array_elements_text(coalesce(aj -> 'ajouts' -> k, '[]'))
      except select jsonb_array_elements_text(coalesce(aj -> 'retraits' -> k, '[]'))) s;
    if not ('consultation' = any(acts)) then acts := '{}'; end if;
    mods := mods || jsonb_build_object(k, to_jsonb(acts));
  end loop;
  return jsonb_build_object('modules', mods,
    'financier', coalesce((aj ->> 'financier')::boolean, (p.droits ->> 'financier')::boolean, false),
    'administratif', coalesce((aj ->> 'administratif')::boolean, (p.droits ->> 'administratif')::boolean, false),
    'projets', coalesce(aj -> 'projets', p.droits -> 'projets'), 'profil', p.nom);
end $$;
create or replace function public.droit(p_module text, p_action text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select d is null or coalesce(d -> 'modules' -> p_module ? p_action, false) from (select public.mes_droits() d) x
$$;
create or replace function public.droit_transversal(p_cle text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select d is null or coalesce((d ->> p_cle)::boolean, false) from (select public.mes_droits() d) x
$$;
create or replace function public.projet_autorise(p_projet uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select d is null or jsonb_typeof(d -> 'projets') is distinct from 'array' or p_projet is null or (d -> 'projets') ? p_projet::text from (select public.mes_droits() d) x
$$;
create or replace function public.mes_projets() returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select case when d is null or jsonb_typeof(d -> 'projets') is distinct from 'array' then null else array(select jsonb_array_elements_text(d -> 'projets')::uuid) end
  from (select public.mes_droits() d) x
$$;
create or replace function public.est_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_team() and public.droit('historique', 'suppression')
$$;
do $$ declare f text; begin
  foreach f in array array['aal_suffisant()', 'mes_droits()', 'droit(text, text)', 'droit_transversal(text)', 'projet_autorise(uuid)', 'mes_projets()', 'est_admin()'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
alter table public.profils enable row level security; alter table public.utilisateur_profils enable row level security;
drop policy if exists team_read on public.profils; drop policy if exists admin_write on public.profils;
create policy team_read on public.profils for select to authenticated using (public.is_team());
create policy admin_write on public.profils for all to authenticated using (public.est_admin()) with check (public.est_admin());
drop policy if exists team_read on public.utilisateur_profils; drop policy if exists admin_write on public.utilisateur_profils;
create policy team_read on public.utilisateur_profils for select to authenticated using (public.is_team());
create policy admin_write on public.utilisateur_profils for all to authenticated using (public.est_admin()) with check (public.est_admin());
revoke all on public.profils, public.utilisateur_profils from anon;
-- un administrateur ne peut pas se retirer à lui-même le droit d'administrer (verrou contre la perte d'accès)
create or replace function public.utilisateur_profils_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_by := auth.jwt() ->> 'email'; new.updated_at := now();
  if new.email = lower(coalesce(auth.jwt() ->> 'email', '')) and new.profil_id is not null
     and not coalesce((select droits -> 'modules' -> 'historique' ? 'suppression' from public.profils where id = new.profil_id), false) then
    raise exception 'Tu ne peux pas retirer tes propres droits d''administration' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.utilisateur_profils_guard() from public, anon, authenticated;
drop trigger if exists utilisateur_profils_guard on public.utilisateur_profils;
create trigger utilisateur_profils_guard before insert or update on public.utilisateur_profils for each row execute function public.utilisateur_profils_guard();
-- (relecture) même verrou quelle que soit la voie : retraits individuels, modification ou suppression du profil lui-même, droits vidés.
-- Avant chaque instruction sur profils / utilisateur_profils : le compte est-il administrateur ? Après : il doit l'être resté.
create or replace function public.admin_avant() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin perform set_config('matrice.etait_admin', case when public.est_admin() then '1' else '0' end, true); return null; end $$;
create or replace function public.admin_apres() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if current_setting('matrice.etait_admin', true) = '1' and not public.est_admin() then
    raise exception 'Tu ne peux pas retirer tes propres droits d''administration' using errcode = 'P0001'; end if;
  return null;
end $$;
revoke all on function public.admin_avant(), public.admin_apres() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['profils', 'utilisateur_profils'] loop
    execute format('drop trigger if exists admin_avant on public.%I', t); execute format('drop trigger if exists admin_apres on public.%I', t);
    execute format('create trigger admin_avant before insert or update or delete on public.%I for each statement execute function public.admin_avant()', t);
    execute format('create trigger admin_apres after insert or update or delete on public.%I for each statement execute function public.admin_apres()', t);
  end loop;
end $$;

-- (relecture) Réglages : le droit « Réglages › modifier » est exigé par la base ; les réglages qui donnent des droits ou lèvent un verrou
-- (double authentification, gestionnaires, valideurs, droits des espaces, listes et mode essai Brevo) sont réservés aux administrateurs.
create or replace function public.reglage_sensible(p_key text) returns boolean language sql immutable as $$
  select p_key in ('securite_2fa', 'tm_gestionnaires', 'tm_postes', 'ndf_valideurs', 'espace_droits', 'brevo_listes_campagnes', 'brevo_essai_emails', 'agenda_option_artiste')
$$;
do $$ declare o text; c text := '(select public.droit(''reglages'', ''modification'')) and (not public.reglage_sensible(key) or (select public.est_admin()))'; begin
  foreach o in array array['insert', 'update', 'delete'] loop
    execute format('drop policy if exists droits_%s on public.settings', o);
    execute format('create policy droits_%s on public.settings as restrictive for %s to authenticated %s', o, o,
      case o when 'insert' then 'with check (' || c || ')' when 'update' then 'using (' || c || ') with check (' || c || ')' else 'using (' || c || ')' end);
  end loop;
end $$;
-- securite_2fa : forme contrôlée ; une obligation qui viserait le compte qui l'enregistre exige une session vérifiée par code (aal2)
create or replace function public.settings_securite_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.key <> 'securite_2fa' then return new; end if;
  if jsonb_typeof(new.value) <> 'object' or (new.value ? 'obligatoire' and jsonb_typeof(new.value -> 'obligatoire') <> 'boolean')
     or (new.value ? 'comptes' and (jsonb_typeof(new.value -> 'comptes') <> 'array'
         or exists (select 1 from jsonb_array_elements(new.value -> 'comptes') e(v) where jsonb_typeof(e.v) <> 'string'))) then
    raise exception 'Réglage securite_2fa mal formé : {"obligatoire": vrai/faux, "comptes": ["adresse", …]}' using errcode = '22023'; end if;
  if auth.jwt() ->> 'email' is not null and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' and (coalesce((new.value ->> 'obligatoire')::boolean, false)
     or lower(coalesce(auth.jwt() ->> 'email', '')) in (select lower(e.v #>> '{}') from jsonb_array_elements(coalesce(new.value -> 'comptes', '[]')) e(v))) then
    raise exception 'Active d''abord ton code de connexion et connecte-toi avec lui : sinon cette obligation te couperait l''accès' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.settings_securite_guard() from public, anon, authenticated;
drop trigger if exists settings_securite_guard on public.settings;
create trigger settings_securite_guard before insert or update on public.settings for each row execute function public.settings_securite_guard();

-- (relecture) projets autorisés : appliqués aussi aux tables reliées par une date, un paiement, un suivi, une tournée ou une note.
-- Règle : un élément rattaché à un projet non autorisé est refusé ; un élément rattaché à AUCUN projet (tâche générale, suivi sans
-- artiste, modèle commun) reste visible (élément commun, à confirmer : A30). Fonctions plpgsql : rien n'est vérifié à la création.
create or replace function public.projets_ok(p_projet uuid, p_projets uuid[] default null) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m uuid[] := public.mes_projets(); l uuid[] := array_remove(coalesce(p_projets, '{}') || p_projet, null);
begin return m is null or cardinality(l) = 0 or l && m; end $$;
create or replace function public.show_ok(p_show uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return p_show is null or public.mes_projets() is null or exists (select 1 from public.shows s where s.id = p_show and public.projets_ok(s.project_id)); end $$;
create or replace function public.paiement_ok(p_paiement uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return p_paiement is null or public.mes_projets() is null or exists (select 1 from public.show_payments p where p.id = p_paiement and public.show_ok(p.show_id)); end $$;
create or replace function public.suivi_ok(p_suivi uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return p_suivi is null or public.mes_projets() is null or exists (select 1 from public.prospects p where p.id = p_suivi and public.projets_ok(p.project_id, p.project_ids)); end $$;
create or replace function public.tournee_ok(p_tournee uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return p_tournee is null or public.mes_projets() is null or exists (select 1 from public.tournees t where t.id = p_tournee and public.projets_ok(t.project_id)); end $$;
create or replace function public.note_ok(p_note uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return p_note is null or public.mes_projets() is null or exists (select 1 from public.ndf_notes n where n.id = p_note and public.projets_ok(n.project_id)); end $$;
do $$ declare f text; begin
  foreach f in array array['projets_ok(uuid, uuid[])', 'show_ok(uuid)', 'paiement_ok(uuid)', 'suivi_ok(uuid)', 'tournee_ok(uuid)', 'note_ok(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- règles RESTRICTIVES : s'ajoutent aux règles existantes (team_all…) et ne peuvent que restreindre ; table absente : ignorée
do $$ declare r record; ops text[] := array['select', 'insert', 'update', 'delete']; acts text[] := array['consultation', 'creation', 'modification', 'suppression']; i int; cond text; portee text;
begin
  for r in select * from (values
    ('shows', 'booking', null), ('prospects', 'booking', null), ('prospect_logs', 'booking', null), ('prospect_files', 'booking', null),
    ('budget_lines', 'production', 'financier'), ('spectacles', 'production', null), ('show_payments', 'finances', 'financier'), ('reglements', 'finances', 'financier'),
    ('commission_transfers', 'finances', 'financier'), ('facture_corrections', 'finances', 'financier'), ('ticket_releves', 'billetterie', null), ('trajets', 'production', null),
    ('structures', 'contacts', null), ('contacts', 'contacts', null), ('contact_structures', 'contacts', null), ('projects', 'projets', null), ('project_members', 'projets', null),
    ('project_logs', 'projets', null), ('tasks', 'taches', null), ('mail_threads', 'mails', null), ('mail_templates', 'communication', null),
    ('employees', 'salaries', 'administratif'), ('tournees', 'tournees', null), ('tournee_membres', 'tournees', null), ('tournee_evenements', 'tournees', null),
    ('tournee_hebergements', 'tournees', null), ('tournee_repas', 'tournees', null), ('tournee_transports', 'tournees', null), ('materiel', 'tournees', null), ('ata_carnets', 'tournees', null),
    ('guest_demandes', 'tournees', null), ('ndf_notes', 'frais', 'financier'), ('ndf_depenses', 'frais', 'financier'), ('ndf_avances', 'frais', 'financier'),
    ('espace_comptes', 'espaces', null), ('espace_modifs', 'espaces', 'administratif'), ('prestataire_factures', 'espaces', 'financier')) v(t, module, transversal) loop
    if to_regclass('public.' || r.t) is null then continue; end if;
    -- portée projet de la table : TOUS ses liens (projet, date, paiement, suivi, tournée, note) doivent être autorisés
    select string_agg(x, ' and ') into portee from (
      select 'public.projets_ok(id)' x where r.t = 'projects'
      union all select 'public.projets_ok(project_id' || case when exists (select 1 from information_schema.columns c2 where c2.table_schema = 'public' and c2.table_name = r.t and c2.column_name = 'project_ids') then ', project_ids' else '' end || ')'
        from information_schema.columns c where c.table_schema = 'public' and c.table_name = r.t and c.column_name = 'project_id'
      union all select case c.column_name when 'show_id' then 'public.show_ok(show_id)' when 'payment_id' then 'public.paiement_ok(payment_id)'
          when 'prospect_id' then 'public.suivi_ok(prospect_id)' when 'tournee_id' then 'public.tournee_ok(tournee_id)' when 'note_id' then 'public.note_ok(note_id)' end
        from information_schema.columns c where c.table_schema = 'public' and c.table_name = r.t and c.column_name in ('show_id', 'payment_id', 'prospect_id', 'tournee_id', 'note_id')
          and not (r.t = 'shows' and c.column_name = 'prospect_id')) y;
    for i in 1..4 loop
      cond := format('(select public.droit(%L, %L))', r.module, acts[i])
        || case when r.transversal is not null then format(' and (select public.droit_transversal(%L))', r.transversal) else '' end
        || case when portee is not null then ' and ((select public.mes_projets()) is null or ' || portee || ')' else '' end;
      execute format('drop policy if exists droits_%s on public.%I', ops[i], r.t);
      execute format('create policy droits_%s on public.%I as restrictive for %s to authenticated %s', ops[i], r.t, ops[i],
        case when ops[i] = 'insert' then 'with check (' || cond || ')' when ops[i] = 'update' then 'using (' || cond || ') with check (' || cond || ')' else 'using (' || cond || ')' end);
    end loop;
  end loop;
end $$;

-- ───────── §17 : historique et corbeille ─────────
create table if not exists public.journal_modifs (
  id bigserial primary key, org_id uuid not null default public.org_courante(), table_name text not null, ligne_id text, op text not null check (op in ('creation', 'modification', 'suppression', 'restauration')),
  auteur text, at timestamptz not null default now(), changements jsonb not null default '[]'::jsonb   -- [{champ, avant, apres}] (secrets masqués)
);
create index if not exists journal_modifs_ligne on public.journal_modifs (table_name, ligne_id, at desc);
create table if not exists public.corbeille (
  id uuid primary key default gen_random_uuid(), org_id uuid not null default public.org_courante(), table_name text not null, ligne_id text not null, ligne jsonb not null,
  libelle text, supprime_par text, supprime_le timestamptz not null default now(), restaure_par text, restaure_le timestamptz
);
create index if not exists corbeille_table on public.corbeille (table_name, supprime_le desc);
alter table public.journal_modifs enable row level security; alter table public.corbeille enable row level security;
drop policy if exists lecture on public.journal_modifs; drop policy if exists lecture on public.corbeille;
create policy lecture on public.journal_modifs for select to authenticated using (public.is_team() and (select public.droit('historique', 'consultation')));
create policy lecture on public.corbeille for select to authenticated using (public.est_admin());
revoke all on public.journal_modifs, public.corbeille from anon; revoke insert, update, delete, truncate on public.journal_modifs, public.corbeille from authenticated;

create or replace function public.masquer(j jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, case when k ~* '(^|_)(ssn|iban|bic|id_no|passport_no|licence_no|secret|password|api_key|token)($|_)' and v <> 'null'::jsonb then '"•••"'::jsonb
    when k = 'info' and jsonb_typeof(v) = 'object' then public.masquer(v) else v end), '{}'::jsonb) from jsonb_each(j) e(k, v)
$$;
create or replace function public.journaliser() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare a jsonb := case when tg_op <> 'INSERT' then public.masquer(to_jsonb(old)) end; b jsonb := case when tg_op <> 'DELETE' then public.masquer(to_jsonb(new)) end;
  ch jsonb; id text := coalesce(b ->> 'id', a ->> 'id', b ->> 'key', a ->> 'key', b ->> 'email', a ->> 'email'); qui text := coalesce(auth.jwt() ->> 'email', current_user);
begin
  select coalesce(jsonb_agg(jsonb_build_object('champ', k, 'avant', a -> k, 'apres', b -> k)), '[]') into ch
    from (select jsonb_object_keys(coalesce(a, '{}') || coalesce(b, '{}')) k) x where k not in ('updated_at', 'created_at') and (a -> k) is distinct from (b -> k);
  if tg_table_name = 'settings' and id ~* '(secret|password|api_key|token|_key$)' then   -- réglage secret : valeur jamais copiée
    ch := (select coalesce(jsonb_agg(e || jsonb_build_object('avant', '"•••"'::jsonb, 'apres', '"•••"'::jsonb)), '[]') from jsonb_array_elements(ch) e); end if;
  if tg_op = 'UPDATE' and ch = '[]'::jsonb then return null; end if;
  insert into public.journal_modifs (table_name, ligne_id, op, auteur, changements)
    values (tg_table_name, id, case tg_op when 'INSERT' then 'creation' when 'UPDATE' then 'modification' else 'suppression' end, qui, case when tg_op = 'DELETE' then '[]'::jsonb else ch end);
  if tg_op = 'DELETE' and tg_table_name <> 'settings' and coalesce(current_setting('matrice.sans_corbeille', true), '') <> '1' then
    insert into public.corbeille (table_name, ligne_id, ligne, libelle, supprime_par)   -- copie COMPLÈTE (non masquée) : lecture réservée aux administrateurs
      values (tg_table_name, id, to_jsonb(old), coalesce(to_jsonb(old) ->> 'name', to_jsonb(old) ->> 'nom', to_jsonb(old) ->> 'venue', to_jsonb(old) ->> 'title', to_jsonb(old) ->> 'label', to_jsonb(old) ->> 'designation'), qui);
  end if;
  return null;
end $$;
revoke all on function public.journaliser() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['shows', 'structures', 'contacts', 'projects', 'prospects', 'tasks', 'show_payments', 'budget_lines', 'employees', 'settings', 'app_users',
    'tournees', 'tournee_membres', 'materiel', 'ata_carnets', 'espace_comptes', 'prestataire_factures', 'ndf_notes', 'profils', 'utilisateur_profils', 'spectacles', 'mail_templates'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists journal on public.%I', t);
    execute format('create trigger journal after insert or update or delete on public.%I for each row execute function public.journaliser()', t);
  end loop;
end $$;
-- restauration d'une fiche de la corbeille (administrateurs) : réinsérée telle qu'elle était ; refus si l'identifiant existe déjà
create or replace function public.corbeille_restaurer(p_id uuid) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.corbeille%rowtype;
begin
  if not public.est_admin() then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  select * into c from public.corbeille where id = p_id for update;
  if c.id is null or c.restaure_le is not null then raise exception 'Élément introuvable ou déjà restauré' using errcode = 'P0001'; end if;
  begin
    execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', c.table_name, c.table_name) using c.ligne;
  exception when unique_violation then raise exception 'Un élément avec le même identifiant existe déjà' using errcode = 'P0001';
            when foreign_key_violation then raise exception 'Restauration impossible : un élément lié a été supprimé (restaurer d''abord celui-ci)' using errcode = 'P0001';
  end;
  update public.corbeille set restaure_le = now(), restaure_par = auth.jwt() ->> 'email' where id = p_id;
  insert into public.journal_modifs (table_name, ligne_id, op, auteur) values (c.table_name, c.ligne_id, 'restauration', auth.jwt() ->> 'email');
  return c.table_name;
end $$;
create or replace function public.corbeille_purger(p_id uuid) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.est_admin() then raise exception 'Suppression définitive : réservée aux administrateurs' using errcode = '42501'; end if;
  delete from public.corbeille where id = p_id; return found;
end $$;
revoke all on function public.corbeille_restaurer(uuid), public.corbeille_purger(uuid) from public, anon;
grant execute on function public.corbeille_restaurer(uuid), public.corbeille_purger(uuid) to authenticated;

commit;
-- Retour arrière (après export) : is_team() d'origine (sans aal_suffisant), drop des règles droits_* et des déclencheurs « journal »,
-- puis des tables organisations, profils, utilisateur_profils, journal_modifs, corbeille et des colonnes org_id (validation CONVENTIONS §7.8).

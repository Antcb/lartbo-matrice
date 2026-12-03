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
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' or not exists (
    select 1 from public.settings where key = 'securite_2fa' and (coalesce((value ->> 'obligatoire')::boolean, false)
      or lower(coalesce(auth.jwt() ->> 'email', '')) in (select lower(jsonb_array_elements_text(coalesce(value -> 'comptes', '[]'::jsonb))))))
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

-- règles RESTRICTIVES : s'ajoutent aux règles existantes (team_all…) et ne peuvent que restreindre ; table absente : ignorée
do $$ declare r record; ops text[] := array['select', 'insert', 'update', 'delete']; acts text[] := array['consultation', 'creation', 'modification', 'suppression']; i int; cond text; projet boolean;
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
    projet := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = r.t and column_name = 'project_id');
    for i in 1..4 loop
      cond := format('(select public.droit(%L, %L))', r.module, acts[i])
        || case when r.transversal is not null then format(' and (select public.droit_transversal(%L))', r.transversal) else '' end
        || case when projet then ' and ((select public.mes_projets()) is null or project_id is null or project_id = any(coalesce((select public.mes_projets()), ''{}''::uuid[])))' else '' end;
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

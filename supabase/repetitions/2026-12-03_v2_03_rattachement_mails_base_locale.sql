-- Chantier v2 — 03 (§38) : BASE LOCALE JETABLE (PostgreSQL 16 nu, jamais la production). Colonnes utilisées seulement ; la fonction
-- d'avant (v1.61) est chargée telle quelle depuis sa migration par le script d'essai. Données FICTIVES. Usage : tests/outils/rattachement-pg.sh
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create table public.structures (id uuid primary key default gen_random_uuid(), name text);
create table public.projects (id uuid primary key default gen_random_uuid(), name text);
create table public.prospects (id uuid primary key default gen_random_uuid(), structure_id uuid, project_id uuid, project_ids uuid[], status text, mail_thread_id text);
create table public.shows (id uuid primary key default gen_random_uuid(), structure_id uuid);
create table public.contacts (id uuid primary key default gen_random_uuid(), email text, email_2 text);
create table public.contact_structures (contact_id uuid, structure_id uuid);
create table public.prospect_logs (id uuid primary key default gen_random_uuid(), prospect_id uuid, import_key text);
create table public.mail_threads (id uuid primary key default gen_random_uuid(), gmail_thread_id text, participants text[] default '{}',
  structure_id uuid, prospect_id uuid, project_id uuid, show_id uuid, link_status text default 'a_rattacher', link_reason text, subject text);
create table public.mail_messages (id uuid primary key default gen_random_uuid(), thread_id uuid, rfc_message_id text, ref_ids text[] default '{}');

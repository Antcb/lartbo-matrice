#!/usr/bin/env bash
# Chantier v2 — 15 (§82) : migrations v2_04…v2_09 puis v2_15 (notifications des nouveaux modules) DEUX fois sur une base LOCALE JETABLE ; essais.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2notif_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL <<'SQL'
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$;
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $f$;
create or replace function auth.uid() returns uuid language sql stable as $f$ select nullif(auth.jwt() ->> 'sub', '')::uuid $f$;
create schema if not exists storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create or replace function storage.foldername(name text) returns text[] language sql immutable as $f$ select string_to_array(name, '/') $f$;
alter table storage.objects enable row level security;
create table public.app_users (email text primary key); insert into public.app_users values ('anthony@lartboristerie.com');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $f$;
create table public.settings (key text primary key, value jsonb not null);
create table public.projects (id uuid primary key default gen_random_uuid(), name text);
create table public.shows (id uuid primary key default gen_random_uuid(), project_id uuid, date date, venue text, city text, status text, archived_at timestamptz, fee_ht numeric);
create table public.employees (id uuid primary key default gen_random_uuid(), first_name text, last_name text, email text, phone text, info jsonb default '{}', docs jsonb default '[]', form_token text, updated_at timestamptz);
create table public.contacts (id uuid primary key default gen_random_uuid());
create table public.project_members (id uuid primary key default gen_random_uuid());
create table public.notifications (id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), kind text, title text not null, body text, show_id uuid, task_id uuid, project_id uuid, dedupe_key text unique, read_by text[] not null default '{}', emailed_at timestamptz);
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, amount numeric, forecast numeric, label text);
grant usage on schema public, auth, storage to authenticated, anon; grant select on public.app_users, public.settings to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
SQL
for f in v2_04_trajets v2_07_notes_frais v2_08_tournees v2_09_espaces; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_$f.sql >/dev/null 2>&1; done
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_15_notifications_modules.sql 2>&1 | grep -v "NOTICE" || true
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_15_notifications_modules.sql 2>&1 | grep -v "NOTICE\|does not exist, skipping" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
grant all on all tables in schema public to authenticated;
set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
insert into ndf_notes (id, personne_email, libelle) values ('00000000-0000-0000-0000-0000000000d1', 'anthony@lartboristerie.com', 'Note fictive');
update ndf_notes set statut = 'soumise'; update ndf_notes set libelle = 'Renommée';
reset role;
select pg_temp.ok((select count(*) = 1 and min(kind) = 'ndf_soumise' from notifications), 'note soumise : une notification, aucune pour un simple renommage');
insert into tournees (id, nom) values ('00000000-0000-0000-0000-0000000000f1', 'Tournée fictive');
insert into tournee_annonces (tournee_id, titre, importante) values ('00000000-0000-0000-0000-0000000000f1', 'Départ avancé', true), ('00000000-0000-0000-0000-0000000000f1', 'Info', false);
select pg_temp.ok((select count(*) = 1 from notifications where kind = 'tournee_annonce'), 'annonce : seulement les modifications importantes');
insert into tournee_evenements (tournee_id, date, type, debut) values ('00000000-0000-0000-0000-0000000000f1', current_date + 1, 'depart', 540);
insert into ata_carnets (numero, valide_jusqu) values ('ATA-FICTIF', current_date + 10);
select public.rappels_v2(); select public.rappels_v2();
select pg_temp.ok((select count(*) = 2 from notifications where kind in ('ata_echeance', 'tournee_depart')), 'rappels datés : ATA et départ, jamais en double');
select pg_temp.ok(public.notif_categories_desactivables() @> array['tournees', 'notes_frais', 'validations'] and not ('alertes' = any(public.notif_categories_desactivables())), 'catégories désactivables complétées ; alertes jamais désactivables');
select 'BILAN v2_15 : tous les essais sont passés';
SQL

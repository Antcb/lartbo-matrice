#!/usr/bin/env bash
# Chantier v2 — 11 (§20 à §22) : migration v2_11 DEUX fois sur une base LOCALE JETABLE ; essais de la file de resynchronisation.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2ag_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL <<'SQL'
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$;
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $f$;
create table public.app_users (email text primary key); insert into public.app_users values ('anthony@lartboristerie.com');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $f$ select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $f$;
create table public.shows (id uuid primary key default gen_random_uuid(), project_id uuid, status text, date date, date_end date, venue text, city text, archived_at timestamptz, fee_ht numeric);
create table public.artist_calendars (id uuid primary key default gen_random_uuid(), project_id uuid unique, calendar_id text, status text default 'actif');
grant usage on schema public, auth to authenticated; grant all on all tables in schema public to authenticated;
SQL
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_11_agenda_ecriture.sql 2>&1 | grep -v NOTICE || true
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_11_agenda_ecriture.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
insert into artist_calendars (project_id, calendar_id) values ('00000000-0000-0000-0000-0000000000b1', 'agenda-fictif'), ('00000000-0000-0000-0000-0000000000b2', 'autre');
insert into shows (id, project_id, status, date) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Option Salle', '2027-03-13');
select pg_temp.ok((select count(*) = 0 from agenda_file), 'écriture non activée : rien en file');
update artist_calendars set ecriture = true where calendar_id = 'agenda-fictif';
update shows set status = 'Confirmée Salle';
select pg_temp.ok((select count(*) = 1 from agenda_file), 'changement de statut : agenda en file');
update shows set fee_ht = 5000;
select pg_temp.ok((select count(*) = 1 from agenda_file), 'changement financier : aucune écriture (rien transmis)');
update shows set date = '2027-04-02'; delete from shows;
select pg_temp.ok((select count(*) = 3 from agenda_file), 'report et suppression : en file');
set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
do $f$ begin insert into agenda_liens (show_id, project_id, calendar_id, event_id) values (gen_random_uuid(), gen_random_uuid(), 'x', 'y'); raise exception 'ÉCHEC : lien écrit par le navigateur' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK liens écrits par le serveur seulement'; end $f$;
select 'BILAN v2_11 : tous les essais sont passés';
SQL

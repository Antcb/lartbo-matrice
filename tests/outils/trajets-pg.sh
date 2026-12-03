#!/usr/bin/env bash
# Chantier v2 — 04 (§11 à §14) : migration des trajets appliquée DEUX fois sur une base PostgreSQL LOCALE JETABLE, puis essais.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2traj_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $f$;
create table public.app_users (email text primary key); insert into public.app_users values ('equipe@exemple.invalid');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $f$;
create or replace function public.touch_updated_at() returns trigger language plpgsql as $f$ begin new.updated_at := now(); return new; end $f$;
create table public.projects (id uuid primary key default gen_random_uuid(), name text);
create table public.shows (id uuid primary key default gen_random_uuid(), project_id uuid);
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, category text, label text, forecast numeric, amount numeric);
grant usage on schema public, auth to authenticated; grant select on public.app_users to authenticated;
SQL
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_04_trajets.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_04_trajets.sql 2>&1 | grep -v "already exists" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
grant all on public.trajets, public.budget_lines to authenticated;
insert into projects values ('00000000-0000-0000-0000-0000000000a1', 'Artiste fictif');
insert into shows values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1');
set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
insert into trajets (id, project_id, label, show_ids, vehicules) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'Aller fictif',
  '{00000000-0000-0000-0000-0000000000b1}', '[{"nom":"Utilitaire","conso":9.5,"prix_carburant":1.8}]');
select pg_temp.ok((select count(*) = 1 from trajets), 'équipe : trajet enregistré');
insert into budget_lines (show_id, category, label, forecast, trajet_id) values ('00000000-0000-0000-0000-0000000000b1', 'VHR', 'Trajet : Aller fictif', 104.22, '00000000-0000-0000-0000-0000000000c1');
do $f$ begin insert into budget_lines (show_id, category, label, forecast, trajet_id) values ('00000000-0000-0000-0000-0000000000b1', 'VHR', 'doublon', 1, '00000000-0000-0000-0000-0000000000c1');
  raise exception 'ÉCHEC : deux parts du même trajet sur une date' using errcode = 'Z9999';
exception when unique_violation then raise notice 'OK une seule part d''un trajet par date (aucune double comptabilisation)'; end $f$;
do $f$ begin insert into trajets (label, vehicules) values ('  ', '[]'); raise exception 'ÉCHEC : libellé vide' using errcode = 'Z9999';
exception when check_violation then raise notice 'OK libellé obligatoire'; end $f$;
do $f$ begin insert into trajets (label, km_saisi) values ('x', -3); raise exception 'ÉCHEC : km négatif' using errcode = 'Z9999';
exception when check_violation then raise notice 'OK kilométrage négatif refusé'; end $f$;
reset role; set request.jwt.claims = '{"email":"inconnu@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 0 from trajets), 'compte hors équipe : aucun trajet visible');
reset role; reset request.jwt.claims;
delete from trajets where id = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.ok((select trajet_id is null and forecast = 104.22 from budget_lines where label like 'Trajet%'), 'trajet supprimé : la ligne de budget reste (détachée), rien n''est perdu');
select 'BILAN v2_04 : tous les essais sont passés';
SQL

#!/usr/bin/env bash
# Chantier v2 — 05 (§23 à §29) : migration de la billetterie appliquée DEUX fois sur une base PostgreSQL LOCALE JETABLE, puis essais.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2bil_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL <<'SQL'
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$;
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $f$;
create table public.app_users (email text primary key); insert into public.app_users values ('equipe@exemple.invalid');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $f$;
create table public.shows (id uuid primary key default gen_random_uuid());
grant usage on schema public, auth to authenticated; grant execute on function auth.jwt() to authenticated;
SQL
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_05_billetterie.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_05_billetterie.sql 2>&1 | grep -v "already exists\|does not exist, skipping" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
grant select, insert, update, delete on public.ticket_releves to authenticated;   -- droits par défaut de Supabase (delete retiré par la migration)
revoke delete on public.ticket_releves from authenticated;
insert into shows values ('00000000-0000-0000-0000-0000000000a1');
set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
insert into ticket_releves (id, show_id, releve_le, total_vendus, corrections) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', '2026-03-01', 50, '[{"faux":1}]');
select pg_temp.ok((select corrections = '[]'::jsonb and created_by = 'equipe@exemple.invalid' from ticket_releves), 'relevé saisi : auteur posé par le serveur, historique non falsifiable');
update ticket_releves set total_vendus = 55 where id = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.ok((select jsonb_array_length(corrections) = 1 and corrections -> 0 -> 'avant' ->> 'total_vendus' = '50' from ticket_releves), 'correction tracée (avant / après, auteur)');
do $f$ begin insert into ticket_releves (show_id, releve_le, total_vendus) values ('00000000-0000-0000-0000-0000000000a1', '2026-03-01', 60);
  raise exception 'ÉCHEC : deux relevés le même jour' using errcode = 'Z9999';
exception when unique_violation then raise notice 'OK un seul relevé actif par date et par jour (doublon refusé)'; end $f$;
do $f$ begin update ticket_releves set annule_at = now() where id = '00000000-0000-0000-0000-0000000000b1';
  raise exception 'ÉCHEC : annulation sans motif' using errcode = 'Z9999';
exception when sqlstate '22023' then raise notice 'OK annulation sans motif refusée'; end $f$;
update ticket_releves set annule_at = now(), annule_motif = 'Erreur de saisie' where id = '00000000-0000-0000-0000-0000000000b1';
do $f$ begin delete from ticket_releves; raise exception 'ÉCHEC : relevé effacé' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK un relevé ne s''efface pas (annulation seulement)'; end $f$;
insert into ticket_releves (show_id, releve_le, total_vendus) values ('00000000-0000-0000-0000-0000000000a1', '2026-03-01', 60);
select pg_temp.ok((select count(*) = 2 from ticket_releves), 'relevé annulé gardé, nouveau relevé le même jour accepté');
do $f$ begin insert into ticket_releves (show_id, releve_le, total_vendus) values ('00000000-0000-0000-0000-0000000000a1', '2026-03-02', -1);
  raise exception 'ÉCHEC : total négatif' using errcode = 'Z9999';
exception when check_violation then raise notice 'OK total négatif refusé'; end $f$;
reset role; set request.jwt.claims = '{"email":"inconnu@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 0 from ticket_releves), 'compte hors équipe : aucun relevé visible');
select 'BILAN v2_05 : tous les essais sont passés';
SQL

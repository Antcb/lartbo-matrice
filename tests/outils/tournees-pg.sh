#!/usr/bin/env bash
# Chantier v2 — 08 (§48 à §63) : migrations v2_04 (trajets) puis v2_08 (Tour Management) DEUX fois sur une base LOCALE JETABLE ; essais.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2tm_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL <<'SQL'
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$;
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $f$;
create table public.app_users (email text primary key); insert into public.app_users values ('anthony@lartboristerie.com'), ('equipe@exemple.invalid');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $f$;
create table public.settings (key text primary key, value jsonb not null);
create table public.projects (id uuid primary key default gen_random_uuid());
create table public.shows (id uuid primary key default gen_random_uuid());
create table public.employees (id uuid primary key default gen_random_uuid());
create table public.contacts (id uuid primary key default gen_random_uuid());
create table public.project_members (id uuid primary key default gen_random_uuid());
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, amount numeric, forecast numeric, label text);
grant usage on schema public, auth to authenticated, anon; grant select on public.app_users, public.settings to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
SQL
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_04_trajets.sql >/dev/null 2>&1
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_08_tournees.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_08_tournees.sql 2>&1 | grep -v "already exists\|does not exist, skipping" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
insert into shows (id) values ('00000000-0000-0000-0000-0000000000c1');
grant all on all tables in schema public to authenticated; revoke truncate on all tables in schema public from authenticated;
update shows set guest_list = '{"quota": 4}';
set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
insert into tournees (id, nom) values ('00000000-0000-0000-0000-0000000000f1', 'Tournée fictive');
insert into tournee_membres (id, tournee_id, nom, postes) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', 'Alex Fictif', '{musicien}'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f1', 'Bo Exemple', '{technicien}');
do $f$ begin insert into tournee_regimes (membre_id, regime, accord_le) values ('00000000-0000-0000-0000-0000000000a1', 'végétarien', current_date); raise exception 'ÉCHEC : régime saisi par un non-gestionnaire' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK régimes et allergies : réservés aux gestionnaires'; end $f$;
do $f$ begin insert into tournee_repas (tournee_id, membre_id, date, moment, prise) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', '2026-07-01', 'diner', 'production'),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', '2026-07-01', 'diner', 'per_diem'); raise exception 'ÉCHEC : repas compté deux fois' using errcode = 'Z9999';
exception when unique_violation then raise notice 'OK un repas par personne, jour et moment'; end $f$;
insert into tournee_publications (tournee_id, version, contenus, publie_par) values ('00000000-0000-0000-0000-0000000000f1', 42,
  '{"general": {"jours": [{"date": "2026-07-01", "planning": [], "finances": {"cachet": 3000}}]}, "membres": {"00000000-0000-0000-0000-0000000000a1": {"jours": [{"date": "2026-07-01", "planning": [{"nom": "Balances"}], "repas": []}], "equipe": []}}}', 'pirate@exemple.invalid');
select pg_temp.ok((select version = 1 and publie_par = 'equipe@exemple.invalid' from tournee_publications), 'publication : version et auteur posés par le serveur');
do $f$ begin update tournee_publications set note = 'x'; raise exception 'ÉCHEC : version publiée modifiée' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK version publiée figée'; end $f$;
do $f$ begin insert into tournee_liens (tournee_id) values ('00000000-0000-0000-0000-0000000000f1'); raise exception 'ÉCHEC : lien général par un non-gestionnaire' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK lien « vision générale » réservé aux gestionnaires'; end $f$;
insert into tournee_liens (tournee_id, membre_id, token, rubriques) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'jeton-choisi-par-le-client-xxxxxxxxxxxxxxx', '{planning}');
select pg_temp.ok((select token <> 'jeton-choisi-par-le-client-xxxxxxxxxxxxxxx' and length(token) = 64 from tournee_liens), 'jeton posé par le serveur');
insert into tournee_annonces (tournee_id, titre, destinataires) values ('00000000-0000-0000-0000-0000000000f1', 'Départ avancé de 30 min', '{00000000-0000-0000-0000-0000000000a1}');
insert into guest_demandes (show_id, demandeur, invite_nom, nombre, statut) values ('00000000-0000-0000-0000-0000000000c1', 'm1', 'Invité Un', 3, 'validee');
select pg_temp.ok((select statut = 'demandee' from guest_demandes), 'invitation : toujours déposée « demandée »');
do $f$ begin update guest_demandes set statut = 'validee'; raise exception 'ÉCHEC : invitation validée par un non-gestionnaire' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK validation des invitations réservée'; end $f$;
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
update guest_demandes set statut = 'validee';
insert into guest_demandes (show_id, demandeur, invite_nom, nombre) values ('00000000-0000-0000-0000-0000000000c1', 'm2', 'Invité Deux', 2);
do $f$ begin update guest_demandes set statut = 'validee' where invite_nom = 'Invité Deux'; raise exception 'ÉCHEC : quota dépassé' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK quota de la représentation jamais dépassé'; end $f$;
do $f$ begin update guest_demandes set statut = 'refusee' where invite_nom = 'Invité Deux'; raise exception 'ÉCHEC : refus sans motif' using errcode = 'Z9999';
exception when sqlstate '22023' then raise notice 'OK refus motivé'; end $f$;
reset role; update shows set guest_list = '{"quota": 4, "verrouillee": true}';
set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
do $f$ begin insert into guest_demandes (show_id, demandeur, invite_nom) values ('00000000-0000-0000-0000-0000000000c1', 'm1', 'Tardif'); raise exception 'ÉCHEC : dépôt sur liste verrouillée' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK liste verrouillée : plus de dépôt'; end $f$;
reset role; set role anon;
do $f$ declare r jsonb; tk text; begin
  select token into tk from tournee_liens limit 1; raise exception 'ÉCHEC : anonyme lit les liens' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK anonyme : aucune lecture directe'; end $f$;
reset role;
create temp table tk as select token, (select id from tournee_annonces limit 1) as ann from tournee_liens; grant select on tk to anon;
set role anon;
select pg_temp.ok((select (public.route_get(token) -> 'feuille' -> 'jours' -> 0) ?& array['date', 'planning'] and not ((public.route_get(token) -> 'feuille' -> 'jours' -> 0) ? 'repas')
  and not ((public.route_get(token) -> 'feuille') ? 'equipe') from tk), 'route_get : feuille du destinataire, rubriques du lien seulement');
select pg_temp.ok((select public.route_get(token) -> 'feuille' -> 'jours' -> 0 -> 'finances' is null from tk), 'route_get : aucune donnée de la vision générale');
select pg_temp.ok((select jsonb_array_length(public.route_get(token) -> 'annonces') = 1 from tk), 'route_get : annonces destinées à la personne');
select pg_temp.ok((select public.route_lu(token, ann) from tk), 'confirmation de lecture');
select pg_temp.ok((public.route_get('x') ->> 'etat') = 'inconnu', 'jeton inconnu : rien');
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
update tournee_liens set revoque_le = now();
do $f$ begin update tournee_liens set revoque_le = null; raise exception 'ÉCHEC : lien rétabli' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK lien révoqué définitivement'; end $f$;
reset role; set role anon;
select pg_temp.ok((select public.route_get(token) ->> 'etat' = 'revoque' from tk), 'lien révoqué : plus aucune consultation');
-- (relecture B8) lien d'une personne présente : jamais supprimé directement ; personne retirée de la tournée : retrait possible, lien disparu
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
do $f$ begin delete from tournee_liens; raise exception 'ÉCHEC : lien supprimé' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK lien d''une personne présente : se révoque, ne se supprime pas'; end $f$;
delete from tournee_membres where id = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.ok((select count(*) = 0 from tournee_membres where id = '00000000-0000-0000-0000-0000000000a1') and (select count(*) = 0 from tournee_liens where membre_id = '00000000-0000-0000-0000-0000000000a1'), 'personne retirée de la tournée : retrait accepté, ses liens partent avec elle');
select pg_temp.ok((select count(*) = 0 from tournee_liens where membre_id is null), 'aucun lien devenu « vision générale »');
reset role; set role anon;
select pg_temp.ok((select public.route_get(token) ->> 'etat' = 'inconnu' from tk), 'lien de la personne retirée : plus aucune consultation');
reset role;
select 'BILAN v2_08 : tous les essais sont passés';
SQL

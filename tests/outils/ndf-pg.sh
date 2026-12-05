#!/usr/bin/env bash
# Chantier v2 — 07 (§69 à §75) : migrations v2_04 (trajets) puis v2_07 (notes de frais) DEUX fois sur une base LOCALE JETABLE ; essais.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2ndf_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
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
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, amount numeric, forecast numeric, label text);
grant usage on schema public, auth to authenticated; grant select on public.app_users, public.settings to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
SQL
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_04_trajets.sql >/dev/null 2>&1
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_07_notes_frais.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_07_notes_frais.sql 2>&1 | grep -v "already exists\|does not exist, skipping" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
grant all on public.ndf_notes, public.ndf_depenses, public.ndf_avances to authenticated; revoke truncate on public.ndf_notes, public.ndf_depenses, public.ndf_avances from authenticated;
set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
insert into ndf_notes (id, personne_email, libelle) values ('00000000-0000-0000-0000-0000000000a1', 'equipe@exemple.invalid', 'Tournée fictive');
insert into ndf_depenses (id, note_id, personne_email, date, categorie, lignes_tva, statut_ligne, montant_accepte) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'equipe@exemple.invalid', '2026-03-01', 'carburant', '[{"ttc":80,"taux":20}]', 'acceptee', 999);
select pg_temp.ok((select statut_ligne = 'en_attente' and montant_accepte is null from ndf_depenses), 'saisie : acceptation forcée par le client ignorée');
update ndf_notes set statut = 'soumise';
select pg_temp.ok((select soumise_le is not null and jsonb_array_length(historique) = 2 from ndf_notes), 'note soumise : date et historique posés par le serveur');
do $f$ begin update ndf_depenses set lignes_tva = '[{"ttc":90}]'; raise exception 'ÉCHEC : dépense modifiée après envoi' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK note transmise : dépense non modifiable par la personne'; end $f$;
do $f$ begin update ndf_notes set statut = 'validee'; raise exception 'ÉCHEC : validée par un non-valideur' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK validation réservée aux valideurs'; end $f$;
do $f$ begin insert into ndf_avances (personne_email, date, montant) values ('equipe@exemple.invalid', '2026-03-01', 100); raise exception 'ÉCHEC : avance par un non-valideur' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK avances réservées aux valideurs'; end $f$;
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
do $f$ begin update ndf_depenses set statut_ligne = 'refusee'; raise exception 'ÉCHEC : refus sans motif' using errcode = 'Z9999';
exception when sqlstate '22023' then raise notice 'OK refus d''une dépense : motif obligatoire'; end $f$;
update ndf_depenses set statut_ligne = 'acceptee', montant_accepte = 75;
update ndf_notes set statut = 'validee';
select pg_temp.ok((select valideur = 'anthony@lartboristerie.com' and validee_le is not null from ndf_notes), 'validée : valideur et date posés par le serveur');
insert into ndf_avances (personne_email, date, montant) values ('equipe@exemple.invalid', '2026-03-01', 50);
do $f$ begin update ndf_notes set statut = 'brouillon'; raise exception 'ÉCHEC : retour en brouillon' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK note validée : pas de retour en brouillon'; end $f$;
update ndf_notes set statut = 'remboursee', remboursements = '[{"date":"2026-03-10","montant":25,"compte":"Compte fictif","reference":"VIR-1"}]';
select pg_temp.ok((select jsonb_array_length(historique) = 4 from ndf_notes), 'remboursée : historique complet (brouillon, soumise, validée, remboursée)');
do $f$ begin delete from ndf_depenses; raise exception 'ÉCHEC : dépense supprimée' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK dépense d''une note transmise : jamais supprimée'; end $f$;
-- (relecture B7) note transmise : jamais supprimée (ni par un non-valideur, ni par un valideur) ; brouillon : supprimable
reset role; set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
do $f$ begin delete from ndf_notes; raise exception 'ÉCHEC : note remboursée supprimée' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK note transmise : jamais supprimée (non-valideur)'; end $f$;
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
do $f$ begin delete from ndf_notes; raise exception 'ÉCHEC : note remboursée supprimée' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK note transmise : jamais supprimée (valideur)'; end $f$;
insert into ndf_notes (personne_email, libelle) values ('anthony@lartboristerie.com', 'Brouillon à jeter');
delete from ndf_notes where statut = 'brouillon';
select pg_temp.ok((select count(*) = 1 from ndf_notes), 'brouillon supprimable, note remboursée gardée');
select 'BILAN v2_07 : tous les essais sont passés';
SQL

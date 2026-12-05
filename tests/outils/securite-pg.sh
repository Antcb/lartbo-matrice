#!/usr/bin/env bash
# Chantier v2 — 10 (§15 à §19) : migrations v2_04…v2_10 DEUX fois sur une base LOCALE JETABLE ; essais des profils, de la double
# authentification, de l'historique et de la corbeille.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2sec_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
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
create table public.app_users (email text primary key); insert into public.app_users values ('anthony@lartboristerie.com'), ('booking@exemple.invalid');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $f$;
create table public.settings (key text primary key, value jsonb not null);
create table public.projects (id uuid primary key default gen_random_uuid(), name text);
create table public.shows (id uuid primary key default gen_random_uuid(), project_id uuid references public.projects(id), date date, venue text, city text, status text, archived_at timestamptz, fee_ht numeric, guest_list jsonb);
create table public.show_payments (id uuid primary key default gen_random_uuid(), show_id uuid, amount numeric);
create table public.employees (id uuid primary key default gen_random_uuid(), first_name text, last_name text, email text, phone text, info jsonb default '{}', docs jsonb default '[]', form_token text, updated_at timestamptz);
create table public.contacts (id uuid primary key default gen_random_uuid());
create table public.project_members (id uuid primary key default gen_random_uuid());
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, project_id uuid, amount numeric, forecast numeric, label text);
do $$ declare t text; begin foreach t in array array['projects', 'shows', 'show_payments', 'employees', 'budget_lines', 'settings'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('create policy team_all on public.%I for all to authenticated using (public.is_team()) with check (public.is_team())', t); end loop; end $$;
grant usage on schema public, auth, storage to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated;
grant all on all tables in schema public to authenticated;
SQL
for f in v2_04_trajets v2_05_billetterie v2_07_notes_frais v2_08_tournees v2_09_espaces; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_$f.sql >/dev/null 2>&1 || true; done
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_10_securite.sql 2>&1 | grep -v "NOTICE" || true
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_10_securite.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist, skipping" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
grant all on all tables in schema public to authenticated; grant usage, select on all sequences in schema public to authenticated;
insert into projects values ('00000000-0000-0000-0000-0000000000b1', 'Artiste fictif'), ('00000000-0000-0000-0000-0000000000b2', 'Autre artiste');
insert into shows (id, project_id, venue, fee_ht) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Salle Exemple', 3000),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b2', 'Salle Étrangère', 2000);
insert into show_payments (show_id, amount) values ('00000000-0000-0000-0000-0000000000c1', 1500);
insert into employees (first_name, info) values ('Alex', '{"iban": "FR76 FICTIF", "city": "Ville"}');
set request.jwt.claims = '{"email":"booking@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 2 from shows) and (select count(*) = 1 from show_payments) and (select count(*) = 1 from employees), 'sans profil : comportement inchangé (tous les droits)');
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
insert into profils (id, nom, droits) values ('00000000-0000-0000-0000-0000000000d1', 'Booking', '{"modules": {"booking": ["consultation", "creation", "modification"], "projets": ["consultation"]}, "financier": false, "administratif": false, "projets": ["00000000-0000-0000-0000-0000000000b1"]}'),
  ('00000000-0000-0000-0000-0000000000d2', 'Lecture', '{"modules": {"booking": ["consultation"]}}');
insert into utilisateur_profils (email, profil_id) values ('booking@exemple.invalid', '00000000-0000-0000-0000-0000000000d1');
do $f$ begin insert into utilisateur_profils (email, profil_id) values ('anthony@lartboristerie.com', '00000000-0000-0000-0000-0000000000d2'); raise exception 'ÉCHEC : administrateur s''est retiré ses droits' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK un administrateur ne peut pas se retirer ses propres droits'; end $f$;
reset role; set request.jwt.claims = '{"email":"booking@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 1 from shows), 'projets autorisés : dates des autres artistes invisibles (base)');
select pg_temp.ok((select count(*) = 0 from show_payments), 'sans accès financier : paiements invisibles');
select pg_temp.ok((select count(*) = 0 from employees), 'sans accès administratif : salariés invisibles');
update shows set venue = 'Salle Renommée' where id = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.ok((select venue = 'Salle Renommée' from shows), 'modification autorisée par le profil');
delete from shows where id = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.ok((select count(*) = 1 from shows), 'suppression refusée par la base (droit absent)');
do $f$ begin insert into shows (project_id, venue) values ('00000000-0000-0000-0000-0000000000b2', 'Hors périmètre'); raise exception 'ÉCHEC : création hors projets autorisés' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK création refusée hors des projets autorisés'; end $f$;
select pg_temp.ok(public.est_admin() = false, 'profil Booking : pas administrateur');
-- (relecture B2) Réglages : droit exigé par la base ; réglages sensibles réservés aux administrateurs
do $f$ begin insert into settings values ('brevo_listes_campagnes', 'true'); raise exception 'ÉCHEC : réglage écrit sans droit' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK réglage refusé sans le droit « Réglages »'; end $f$;
do $f$ begin insert into settings values ('securite_2fa', '{"comptes": ["autre@exemple.invalid"]}'); raise exception 'ÉCHEC : obligation posée par un non-administrateur' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK double authentification : réglage réservé aux administrateurs'; end $f$;
-- (relecture B3) projets autorisés sur les tables reliées : paiement et budget d'une date d'un autre artiste invisibles
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
insert into profils (id, nom, droits) values ('00000000-0000-0000-0000-0000000000d3', 'Production P1', '{"modules": {"booking": ["consultation"], "production": ["consultation"], "finances": ["consultation"], "projets": ["consultation"]}, "financier": true, "projets": ["00000000-0000-0000-0000-0000000000b1"]}');
update utilisateur_profils set profil_id = '00000000-0000-0000-0000-0000000000d3' where email = 'booking@exemple.invalid';
insert into show_payments (show_id, amount) values ('00000000-0000-0000-0000-0000000000c2', 999);
insert into budget_lines (show_id, amount, label) values ('00000000-0000-0000-0000-0000000000c2', 50, 'Ligne P2 sans projet'), ('00000000-0000-0000-0000-0000000000c1', 40, 'Ligne P1');
reset role; set request.jwt.claims = '{"email":"booking@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 1 from show_payments) and (select bool_and(show_id = '00000000-0000-0000-0000-0000000000c1') from show_payments), 'projets autorisés : paiement d''une date d''un autre artiste invisible');
select pg_temp.ok((select count(*) = 1 from budget_lines) and (select bool_and(label = 'Ligne P1') from budget_lines), 'projets autorisés : budget relié par la date (sans projet) filtré');
select pg_temp.ok((select count(*) = 1 from projects), 'projets autorisés : liste des projets filtrée');
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
update utilisateur_profils set profil_id = '00000000-0000-0000-0000-0000000000d1' where email = 'booking@exemple.invalid';
-- (relecture B1) un administrateur ne peut se retirer ses droits par aucune voie
insert into profils (id, nom, droits) values ('00000000-0000-0000-0000-0000000000a1', 'Administrateur', '{"modules": {"historique": ["consultation", "creation", "modification", "suppression"], "reglages": ["consultation", "modification"], "booking": ["consultation"]}, "financier": true, "administratif": true}');
insert into utilisateur_profils (email, profil_id) values ('anthony@lartboristerie.com', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok(public.est_admin(), 'administrateur avec profil');
do $f$ begin update utilisateur_profils set ajustements = '{"retraits": {"historique": ["suppression"]}}' where email = 'anthony@lartboristerie.com'; raise exception 'ÉCHEC : retrait individuel accepté' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK retrait individuel de ses propres droits refusé'; end $f$;
do $f$ begin update profils set droits = '{"modules": {"historique": ["suppression"]}}' where id = '00000000-0000-0000-0000-0000000000a1'; raise exception 'ÉCHEC : profil vidé accepté' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK modification de son propre profil qui retire l''administration refusée'; end $f$;
select pg_temp.ok(public.est_admin(), 'toujours administrateur');
do $f$ begin insert into settings values ('securite_2fa', '{"obligatoire": "oui"}'); raise exception 'ÉCHEC : valeur mal formée acceptée' using errcode = 'Z9999';
exception when sqlstate '22023' then raise notice 'OK securite_2fa mal formé refusé'; end $f$;
do $f$ begin insert into settings values ('securite_2fa', '{"obligatoire": true}'); raise exception 'ÉCHEC : obligation sans code actif' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK obligation qui couperait l''accès de son auteur refusée'; end $f$;
delete from utilisateur_profils where email = 'anthony@lartboristerie.com';
reset role; set request.jwt.claims = ''; insert into settings values ('securite_2fa', '{"comptes": ["booking@exemple.invalid"]}');
set request.jwt.claims = '{"email":"booking@exemple.invalid","aal":"aal1"}'; set role authenticated;
select pg_temp.ok(public.is_team() = false and (select count(*) = 0 from shows), 'double authentification exigée : session sans code refusée');
reset role; set request.jwt.claims = '{"email":"booking@exemple.invalid","aal":"aal2"}'; set role authenticated;
select pg_temp.ok(public.is_team(), 'session vérifiée par code : accès');
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com","aal":"aal1"}'; set role authenticated;
select pg_temp.ok(public.is_team(), 'compte non concerné par l''obligation : accès inchangé');
update shows set fee_ht = 3200 where id = '00000000-0000-0000-0000-0000000000c1';
update employees set info = '{"iban": "FR76 NOUVEAU", "city": "Ville"}';
select pg_temp.ok((select changements = '[{"champ": "fee_ht", "avant": 3000, "apres": 3200}]'::jsonb and auteur = 'anthony@lartboristerie.com' from journal_modifs where table_name = 'shows' and op = 'modification' order by id desc limit 1), 'historique : auteur, champ, avant, après');
select pg_temp.ok((select changements::text not like '%FR76%' from journal_modifs where table_name = 'employees' order by id desc limit 1), 'historique : IBAN masqué');
delete from shows where id = '00000000-0000-0000-0000-0000000000c2';
select pg_temp.ok((select count(*) = 1 from corbeille where table_name = 'shows'), 'suppression : fiche copiée dans la corbeille');
select pg_temp.ok(public.corbeille_restaurer((select id from corbeille where table_name = 'shows')) = 'shows', 'restauration par un administrateur');
select pg_temp.ok((select count(*) = 2 from shows), 'fiche restaurée telle qu''elle était');
reset role; set request.jwt.claims = '{"email":"booking@exemple.invalid","aal":"aal2"}'; set role authenticated;
do $f$ begin perform public.corbeille_purger(gen_random_uuid()); raise exception 'ÉCHEC : purge par un non-administrateur' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK suppression définitive réservée aux administrateurs'; end $f$;
select pg_temp.ok((select count(*) = 0 from corbeille), 'corbeille illisible hors administrateurs');
reset role; set request.jwt.claims = ''; insert into settings values ('brevo_api_key', '"cle-fictive"'); update settings set value = '"autre-cle"' where key = 'brevo_api_key';
select pg_temp.ok((select bool_and(changements::text not like '%cle-fictive%' and changements::text not like '%autre-cle%') from journal_modifs where table_name = 'settings'), 'réglage secret : jamais copié dans l''historique');
select pg_temp.ok((select count(*) = 0 from tournees) and exists (select 1 from information_schema.columns where table_name = 'tournees' and column_name = 'org_id'), 'tables du chantier : entreprise propriétaire (org_id)');
select 'BILAN v2_10 : tous les essais sont passés';
SQL

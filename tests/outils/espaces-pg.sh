#!/usr/bin/env bash
# Chantier v2 — 09 (§64 à §68) : migrations v2_04, v2_07, v2_08 puis v2_09 (espaces individuels) DEUX fois sur une base LOCALE JETABLE ; essais.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2esp_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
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
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, amount numeric, forecast numeric, label text);
grant usage on schema public, auth, storage to authenticated, anon; grant select on public.app_users, public.settings to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
SQL
for f in v2_04_trajets v2_07_notes_frais v2_08_tournees; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_$f.sql >/dev/null 2>&1; done
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_09_espaces.sql 2>&1 | grep -v "NOTICE" || true
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_09_espaces.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist, skipping" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
grant all on all tables in schema public to authenticated; revoke truncate on all tables in schema public from authenticated;
insert into projects values ('00000000-0000-0000-0000-0000000000b1', 'Artiste fictif'), ('00000000-0000-0000-0000-0000000000b2', 'Autre artiste');
insert into shows (id, project_id, date, venue, status) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', current_date + 30, 'Salle Exemple', 'Confirmée Salle'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', current_date + 40, 'Festival Fictif', 'Option Festival'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b1', current_date + 50, 'Autre Salle', 'Confirmée Salle'),
  ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000b2', current_date + 50, 'Salle Étrangère', 'Confirmée Salle');
insert into employees (id, first_name, last_name, email, info, form_token) values ('00000000-0000-0000-0000-0000000000e1', 'Alex', 'Fictif', 'alex@exemple.invalid', '{"iban": "FR76 FICTIF", "city": "Villeexemple"}', 'jeton-rh-fictif');
insert into espace_comptes (email, nom, postes, projets, employee_id) values ('alex@exemple.invalid', 'Alex Fictif', '{musicien}', '{00000000-0000-0000-0000-0000000000b1}', '00000000-0000-0000-0000-0000000000e1');
insert into tournees (id, project_id, nom, show_ids) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', 'Tournée fictive', '{00000000-0000-0000-0000-0000000000c1}');
insert into tournee_membres (id, tournee_id, nom, mail, postes) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', 'Alex Fictif', 'Alex@Exemple.invalid', '{musicien}');
alter table tournee_publications disable trigger tournee_publications_guard;
insert into tournee_publications (tournee_id, version, contenus) values ('00000000-0000-0000-0000-0000000000f1', 1,
  '{"general": {"jours": []}, "membres": {"00000000-0000-0000-0000-0000000000a1": {"jours": [{"date": "2027-01-01", "planning": [], "transports": [{"x": 1}], "hebergement": []}], "equipe": []}}}');
alter table tournee_publications enable trigger tournee_publications_guard;
set request.jwt.claims = '{"email":"intrus@exemple.invalid","sub":"00000000-0000-0000-0000-00000000ff99"}'; set role authenticated;
select pg_temp.ok((public.espace_donnees() ->> 'etat') = 'sans_acces', 'personne non invitée : aucun accès');
select pg_temp.ok((select count(*) = 0 from espace_comptes), 'tables de l''équipe invisibles (RLS)');
reset role; set request.jwt.claims = '{"email":"alex@exemple.invalid","sub":"00000000-0000-0000-0000-0000000000aa"}'; set role authenticated;
select pg_temp.ok((select jsonb_agg(x ->> 'lieu') = '["Salle Exemple"]' from jsonb_array_elements(public.espace_donnees() -> 'dates') x), 'dates : confirmées et concernées seulement (défaut prudent)');
select pg_temp.ok((public.espace_donnees() -> 'feuilles' -> 0 -> 'feuille' -> 'jours' -> 0) ? 'planning' and not ((public.espace_donnees() -> 'feuilles' -> 0 -> 'feuille' -> 'jours' -> 0) ? 'transports'), 'feuille de route : horaires oui, transports non (droits du poste)');
select pg_temp.ok((public.espace_donnees() -> 'dossier' -> 'champs' ->> 'iban') = '__rempli__' and (public.espace_donnees() -> 'dossier' -> 'champs' ->> 'city') = 'Villeexemple', 'dossier : IBAN jamais renvoyé');
select pg_temp.ok(public.espace_donnees() -> 'ndf' = 'null'::jsonb, 'notes de frais : fermées par défaut');
do $f$ begin perform public.espace_depense('{"date":"2027-01-01","categorie":"repas","lignes_tva":[]}'); raise exception 'ÉCHEC : dépense sans droit' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK dépense refusée sans le droit « notes de frais »'; end $f$;
select pg_temp.ok(public.espace_modif('city', 'Bourg-Test') = 'appliquee', 'champ ordinaire : appliqué');
select pg_temp.ok(public.espace_modif('iban', 'FR76 NOUVEAU') = 'a_valider', 'IBAN : à valider par l''administration');
select pg_temp.ok((select info ->> 'iban' = 'FR76 FICTIF' from employees), 'IBAN inchangé avant validation');
do $f$ begin perform public.espace_modif('payroll_id', 'x'); raise exception 'ÉCHEC : matricule modifié' using errcode = 'Z9999';
exception when sqlstate '22023' then raise notice 'OK champ tenu par l''équipe : refusé'; end $f$;
select pg_temp.ok(public.espace_dispo(current_date + 25, current_date + 35, 'indisponible', 'congés'), 'indisponibilité déclarée');
do $f$ begin perform public.espace_invitation('00000000-0000-0000-0000-0000000000c4', 'Invité', null, 1, null); raise exception 'ÉCHEC : invitation hors de ses dates' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK invitation : droit requis et date concernée'; end $f$;
reset role; insert into settings values ('espace_droits', '{"musicien": {"confirmees": true, "options": true, "toutes_dates": true, "invitations": true, "factures": true}}');
set request.jwt.claims = '{"email":"alex@exemple.invalid","sub":"00000000-0000-0000-0000-0000000000aa"}'; set role authenticated;
select pg_temp.ok((select count(*) = 3 from jsonb_array_elements(public.espace_donnees() -> 'dates')), 'droits réglés par Anthony : options et toutes les dates du projet (jamais un autre projet)');
select pg_temp.ok(public.espace_donnees() -> 'feuilles' = '[]'::jsonb, 'réglage du poste sans feuilles de route : aucune');
select pg_temp.ok(public.espace_invitation('00000000-0000-0000-0000-0000000000c1', 'Invité Fictif', null, 2, null) is not null, 'invitation demandée depuis l''espace');
reset role; select pg_temp.ok((select statut = 'demandee' and demandeur = '00000000-0000-0000-0000-0000000000a1' from guest_demandes), 'invitation : demandée au nom du membre, à valider');
set request.jwt.claims = '{"email":"alex@exemple.invalid","sub":"00000000-0000-0000-0000-0000000000aa"}'; set role authenticated;
do $f$ begin perform public.espace_facture('{"montant_ttc": 300, "fichier_path": "espace:00000000-0000-0000-0000-0000000000bb/f.pdf"}'); raise exception 'ÉCHEC : fichier d''un autre' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK facture : fichier de son propre dossier seulement'; end $f$;
select pg_temp.ok(public.espace_facture('{"montant_ttc": 300, "numero": "F-1", "fichier_path": "espace:00000000-0000-0000-0000-0000000000aa/f.pdf", "show_id": "00000000-0000-0000-0000-0000000000c1"}') is not null, 'facture déposée et transmise');
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
select pg_temp.ok(public.espace_modif_traiter((select id from espace_modifs where champ = 'iban'), true, null) = 'appliquee', 'IBAN validé par l''équipe');
select pg_temp.ok((select info ->> 'iban' = 'FR76 NOUVEAU' from employees) and (select valeur is null from espace_modifs where champ = 'iban'), 'IBAN appliqué ; valeur effacée de la trace');
do $f$ begin update prestataire_factures set statut = 'reglee'; raise exception 'ÉCHEC : réglée sans validation' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK facture : transmise → réglée impossible sans validation'; end $f$;
update prestataire_factures set statut = 'validee';
select pg_temp.ok((select traite_par = 'anthony@lartboristerie.com' from prestataire_factures), 'facture validée : auteur posé par le serveur');
reset role;
select 'BILAN v2_09 : tous les essais sont passés';
SQL

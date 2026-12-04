#!/usr/bin/env bash
# Chantier v2 — 16 (décisions du 04/12/2026 : comptes sans profil, A30, A31, A33, A34) : migrations v2_04…v2_15 puis v2_16 DEUX fois
# sur une base LOCALE JETABLE ; essais de contournement. Aucune donnée réelle.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv216_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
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
create table public.app_users (email text primary key); insert into public.app_users values ('anthony@lartboristerie.com'), ('production@lartboristerie.com');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $f$;
create table public.settings (key text primary key, value jsonb not null);
create table public.projects (id uuid primary key default gen_random_uuid(), name text);
create table public.shows (id uuid primary key default gen_random_uuid(), project_id uuid references public.projects(id), date date, venue text, city text, status text, archived_at timestamptz, fee_ht numeric, guest_list jsonb);
create table public.show_payments (id uuid primary key default gen_random_uuid(), show_id uuid, amount numeric);
create table public.tasks (id uuid primary key default gen_random_uuid(), project_id uuid, title text);
create table public.employees (id uuid primary key default gen_random_uuid(), first_name text, last_name text, email text, phone text, info jsonb default '{}', docs jsonb default '[]', form_token text, updated_at timestamptz);
create table public.contacts (id uuid primary key default gen_random_uuid());
create table public.project_members (id uuid primary key default gen_random_uuid());
create table public.notifications (id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), kind text, title text not null, body text, show_id uuid, task_id uuid, project_id uuid, dedupe_key text unique);
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, project_id uuid, amount numeric, forecast numeric, label text);
do $$ declare t text; begin foreach t in array array['projects', 'shows', 'show_payments', 'employees', 'budget_lines', 'settings', 'tasks', 'notifications'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('create policy team_all on public.%I for all to authenticated using (public.is_team()) with check (public.is_team())', t); end loop; end $$;
create or replace function public.is_mailbox_owner(m text) returns boolean language sql stable as $f$ select m = 'anthony' and lower(auth.jwt() ->> 'email') = 'anthony@lartboristerie.com' $f$;
create table public.structures (id uuid primary key default gen_random_uuid()); create table public.prospects (id uuid primary key default gen_random_uuid());
create table public.user_preferences (email text primary key);
create table public.mail_threads (id uuid primary key default gen_random_uuid(), mailbox text not null default 'anthony', subject text, prospect_id uuid);
alter table public.mail_threads enable row level security;
create policy mailbox_owner on public.mail_threads for all to authenticated using (public.is_mailbox_owner(mailbox)) with check (public.is_mailbox_owner(mailbox));
grant usage on schema public, auth, storage to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated;
grant all on all tables in schema public to authenticated;
SQL
for f in v2_04_trajets v2_05_billetterie v2_07_notes_frais v2_08_tournees v2_09_espaces v2_10_securite v2_15_notifications_modules; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_$f.sql >/dev/null 2>&1 || true; done
sudo -u postgres $PSQL -f supabase/migrations/2026-12-04_v2_16_droits_decisions.sql 2>&1 | grep -v "NOTICE" || true
sudo -u postgres $PSQL -f supabase/migrations/2026-12-04_v2_16_droits_decisions.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist, skipping" || true
# v2_18 (corrections de la relecture du 04/12) : après v2_12 et v2_17 (messagerie), appliquée DEUX fois
for f in 2026-12-03_v2_12_messagerie_multicomptes 2026-12-04_v2_17_messagerie_imap; do sudo -u postgres $PSQL -f supabase/migrations/$f.sql >/dev/null 2>&1 || true; done
for i in 1 2; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-04_v2_18_correctifs_relecture.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist, skipping" || true; done
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
grant all on all tables in schema public to authenticated; grant usage, select on all sequences in schema public to authenticated;
select pg_temp.ok((select count(*) = 2 from utilisateur_profils u join profils p on p.id = u.profil_id where p.cle = 'administrateur')
  and (select count(*) = 1 from profils where cle = 'administrateur'), 'comptes existants : profil Administrateur explicite, un seul profil créé (migration rejouée)');
insert into projects values ('00000000-0000-0000-0000-0000000000b1', 'Artiste fictif'), ('00000000-0000-0000-0000-0000000000b2', 'Autre artiste');
insert into shows (id, project_id, venue, city, date, fee_ht, status) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Salle Exemple', 'Villeexemple', '2027-03-13', 3000, 'Option Salle'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b2', 'Salle Étrangère', 'Ailleurs', '2027-04-02', 2000, 'Option Salle');
insert into tasks (title, project_id) values ('Tâche générale', null), ('Tâche P1', '00000000-0000-0000-0000-0000000000b1');
insert into show_payments (show_id, amount) values ('00000000-0000-0000-0000-0000000000c1', 1500);
-- 1. comptes existants : accès inchangé
set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; set role authenticated;
select pg_temp.ok((select count(*) = 2 from shows) and (select count(*) = 1 from show_payments) and public.est_admin(), 'compte existant : accès d''aujourd''hui conservé (Administrateur)');
-- 2. nouveau compte sans profil : aucun droit
reset role; set request.jwt.claims = ''; insert into app_users values ('nouveau@exemple.invalid');
set request.jwt.claims = '{"email":"nouveau@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 0 from shows) and (select count(*) = 0 from tasks) and (select count(*) = 0 from show_payments), 'nouveau compte sans profil : aucune donnée visible');
do $f$ begin insert into shows (venue) values ('Intrus'); raise exception 'ÉCHEC : création sans profil' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK nouveau compte sans profil : aucune création'; end $f$;
do $f$ begin insert into settings values ('site_url', '"x"'); raise exception 'ÉCHEC : réglage sans profil' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK nouveau compte sans profil : aucun réglage'; end $f$;
-- 3. A30 : éléments sans projet
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
insert into profils (id, nom, droits) values ('00000000-0000-0000-0000-0000000000d1', 'Booking P1', '{"modules": {"booking": ["consultation", "creation", "modification"], "taches": ["consultation"]}, "financier": false, "projets": ["00000000-0000-0000-0000-0000000000b1"]}'),
  ('00000000-0000-0000-0000-0000000000d2', 'Booking P1 + commun', '{"modules": {"booking": ["consultation", "creation", "modification", "validation"], "taches": ["consultation"], "parametres": ["consultation", "modification"]}, "financier": false, "projets": ["00000000-0000-0000-0000-0000000000b1"], "sans_projet": true}');
insert into utilisateur_profils (email, profil_id) values ('nouveau@exemple.invalid', '00000000-0000-0000-0000-0000000000d1');
reset role; set request.jwt.claims = '{"email":"nouveau@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 1 from tasks) and (select bool_and(title = 'Tâche P1') from tasks), 'A30 : profil limité sans le droit « éléments sans projet » : tâche générale invisible');
reset role; set request.jwt.claims = ''; update utilisateur_profils set profil_id = '00000000-0000-0000-0000-0000000000d2' where email = 'nouveau@exemple.invalid';
set request.jwt.claims = '{"email":"nouveau@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 2 from tasks), 'A30 : avec le droit « éléments sans projet » : tâche générale visible');
select pg_temp.ok((select count(*) = 0 from show_payments), 'A30 : aucun accès implicite aux informations financières');
-- 4. A31 : confirmer une date
reset role; set request.jwt.claims = ''; update utilisateur_profils set profil_id = '00000000-0000-0000-0000-0000000000d1' where email = 'nouveau@exemple.invalid';
set request.jwt.claims = '{"email":"nouveau@exemple.invalid"}'; set role authenticated;
do $f$ begin update shows set status = 'Confirmée Salle' where id = '00000000-0000-0000-0000-0000000000c1'; raise exception 'ÉCHEC : confirmation sans le droit Valider' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK A31 : confirmer une date demande « Booking › Valider »'; end $f$;
reset role; set request.jwt.claims = ''; update utilisateur_profils set profil_id = '00000000-0000-0000-0000-0000000000d2' where email = 'nouveau@exemple.invalid';
set request.jwt.claims = '{"email":"nouveau@exemple.invalid"}'; set role authenticated;
update shows set status = 'Confirmée Salle', confirmation_a_finaliser = true where id = '00000000-0000-0000-0000-0000000000c1';
reset role; set request.jwt.claims = '';
select pg_temp.ok((select status = 'Confirmée Salle' from shows where id = '00000000-0000-0000-0000-0000000000c1'), 'A31 : date confirmée sans accès financier');
select pg_temp.ok((select count(*) = 1 from notifications where kind = 'confirmation_a_finaliser' and body not like '%€%' and body not like '%3000%'), 'A31 : suite financière notifiée, sans montant');
-- 5. A34 : paramètres opérationnels
set request.jwt.claims = '{"email":"nouveau@exemple.invalid"}'; set role authenticated;
insert into settings values ('fuel_prices', '{"gazole": {"prix": 1.8}}');
do $f$ begin insert into settings values ('default_acompte_pct', '30'); raise exception 'ÉCHEC : réglage ordinaire avec le seul droit opérationnel' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK A34 : « paramètres opérationnels » ne donne pas les autres réglages'; end $f$;
reset role; select pg_temp.ok((select count(*) = 1 from settings where key = 'fuel_prices'), 'A34 : prix du carburant modifié avec le droit « paramètres opérationnels »');
-- 6. A33 : notes de frais
insert into app_users values ('equipe@exemple.invalid');
insert into profils (id, nom, droits) values ('00000000-0000-0000-0000-0000000000d3', 'Frais sans finances', '{"modules": {"frais": ["consultation", "creation", "modification"]}, "financier": false}');
insert into utilisateur_profils (email, profil_id) values ('equipe@exemple.invalid', '00000000-0000-0000-0000-0000000000d3');
insert into ndf_notes (id, personne_email, libelle) values ('00000000-0000-0000-0000-0000000000a1', 'equipe@exemple.invalid', 'Note de l''équipier'),
  ('00000000-0000-0000-0000-0000000000a2', 'autre@exemple.invalid', 'Note d''une autre personne');
insert into ndf_depenses (personne_email, date, categorie, lignes_tva, note_id) values ('equipe@exemple.invalid', '2027-01-01', 'repas', '[{"ttc": 20}]', '00000000-0000-0000-0000-0000000000a1'),
  ('autre@exemple.invalid', '2027-01-01', 'repas', '[{"ttc": 99}]', '00000000-0000-0000-0000-0000000000a2');
set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 1 from ndf_notes) and (select count(*) = 1 from ndf_depenses) and (select bool_and(personne_email = 'equipe@exemple.invalid') from ndf_depenses), 'A33 : sans accès financier : seulement ses propres notes et montants');
reset role; set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; set role authenticated;
select pg_temp.ok((select count(*) = 2 from ndf_depenses), 'A33 : valideur / accès financier : toutes les notes');
reset role; set request.jwt.claims = '';
insert into espace_comptes (email, nom, postes, projets) values ('presta@exemple.invalid', 'Presta Fictif', '{prestataire}', '{00000000-0000-0000-0000-0000000000b1}');
set request.jwt.claims = '{"email":"presta@exemple.invalid","sub":"00000000-0000-0000-0000-0000000000aa"}'; set role authenticated;
select pg_temp.ok(public.espace_facture('{"montant_ttc": 300, "numero": "F-1", "fichier_path": "espace:00000000-0000-0000-0000-0000000000aa/f.pdf", "project_id": "00000000-0000-0000-0000-0000000000b1"}') is not null, 'facture déposée sur un projet de l''espace');
do $f$ begin perform public.espace_facture('{"montant_ttc": 300, "fichier_path": "espace:00000000-0000-0000-0000-0000000000aa/g.pdf", "project_id": "00000000-0000-0000-0000-0000000000b2"}'); raise exception 'ÉCHEC : projet hors espace' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK A34 : facture sur un projet hors de l''espace refusée'; end $f$;
reset role; set request.jwt.claims = '';
select pg_temp.ok((select count(*) = 1 from notifications where kind = 'prestataire_facture' and body not like '%300%' and body not like '%€%'), 'A33 : notification de facture sans montant');
-- ───────── v2_18 : corrections de la relecture (B1, B2, A31) ─────────
reset role; set request.jwt.claims = '';
insert into app_users values ('sansprofil@exemple.invalid');
insert into tournees (id, project_id, nom) values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'Tournée fictive');
insert into tournee_publications (tournee_id, version, contenus) values ('00000000-0000-0000-0000-0000000000e1', 1, '{"general": {"jours": [{"finances": {"cachet": 5000}}]}}');
set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; insert into tournee_liens (tournee_id) values ('00000000-0000-0000-0000-0000000000e1'); set request.jwt.claims = '';
insert into espace_dispos (email, du, au, etat) values ('presta@exemple.invalid', '2027-03-01', '2027-03-02', 'indisponible');
insert into notifications (kind, title) values ('essai', 'Notification fictive');
set request.jwt.claims = '{"email":"sansprofil@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 0 from tournee_publications) and (select count(*) = 0 from tournee_liens) and (select count(*) = 0 from espace_dispos) and (select count(*) = 0 from notifications),
  'B1 : compte sans profil : ni feuilles de route publiées, ni jetons, ni disponibilités, ni notifications');
reset role; set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
select pg_temp.ok((select count(*) = 0 from tournee_publications) and (select count(*) = 0 from tournee_liens) and (select count(*) >= 1 from notifications),
  'B1 : profil sans Tour Management ni accès financier : feuilles et jetons invisibles ; notifications visibles (profil)');
reset role; set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; set role authenticated;
select pg_temp.ok((select count(*) = 1 from tournee_publications) and (select count(*) = 1 from tournee_liens), 'B1 : administrateur : feuilles publiées et liens visibles (inchangé)');
-- B2 : dépense dans la note VALIDÉE d'une autre personne / dans sa propre note transmise : refusée ; dans son brouillon : acceptée
reset role; set request.jwt.claims = '';
set session_replication_role = replica;   -- préparation des données d'essai seulement (notes déjà transmises / validées)
insert into ndf_notes (id, personne_email, libelle, statut) values ('00000000-0000-0000-0000-0000000000a9', 'autre@exemple.invalid', 'Note validée d''un autre', 'validee'),
  ('00000000-0000-0000-0000-0000000000a8', 'equipe@exemple.invalid', 'Ma note transmise', 'soumise');
set session_replication_role = origin;
set request.jwt.claims = '{"email":"equipe@exemple.invalid"}'; set role authenticated;
do $f$ begin insert into ndf_depenses (personne_email, date, categorie, lignes_tva, note_id) values ('equipe@exemple.invalid', '2027-01-02', 'repas', '[{"ttc": 10}]', '00000000-0000-0000-0000-0000000000a9');
  raise exception 'ÉCHEC : dépense ajoutée à la note validée d''un autre' using errcode = 'Z9999'; exception when insufficient_privilege then raise notice 'OK B2 : dépense dans la note validée d''une autre personne : refusée'; end $f$;
do $f$ begin insert into ndf_depenses (personne_email, date, categorie, lignes_tva, note_id) values ('equipe@exemple.invalid', '2027-01-02', 'repas', '[{"ttc": 10}]', '00000000-0000-0000-0000-0000000000a8');
  raise exception 'ÉCHEC : dépense ajoutée à une note transmise' using errcode = 'Z9999'; exception when insufficient_privilege then raise notice 'OK B2 : dépense dans sa propre note transmise : refusée'; end $f$;
insert into ndf_depenses (personne_email, date, categorie, lignes_tva, note_id) values ('equipe@exemple.invalid', '2027-01-03', 'repas', '[{"ttc": 12}]', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok(true, 'B2 : dépense dans son propre brouillon : acceptée');
reset role; set request.jwt.claims = '';
select pg_temp.ok((select count(*) = 0 from ndf_depenses where note_id = '00000000-0000-0000-0000-0000000000a9'), 'B2 : la note validée de l''autre personne est intacte');
-- A31 : « confirmation à finaliser » levée seulement avec l'accès financier
update shows set confirmation_a_finaliser = true where id = '00000000-0000-0000-0000-0000000000c1';
set request.jwt.claims = '{"email":"equipe@exemple.invalid"}';
do $f$ begin update shows set confirmation_a_finaliser = false where id = '00000000-0000-0000-0000-0000000000c1';
  raise exception 'ÉCHEC : confirmation levée sans accès financier' using errcode = 'Z9999'; exception when insufficient_privilege then raise notice 'OK A31 : confirmation à finaliser levée sans accès financier : refusée'; end $f$;
set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; update shows set confirmation_a_finaliser = false where id = '00000000-0000-0000-0000-0000000000c1';
set request.jwt.claims = ''; select pg_temp.ok((select not confirmation_a_finaliser from shows where id = '00000000-0000-0000-0000-0000000000c1'), 'A31 : levée par un compte avec l''accès financier');
select 'BILAN v2_16 + v2_18 : tous les essais sont passés';
SQL

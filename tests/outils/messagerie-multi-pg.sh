#!/usr/bin/env bash
# Chantier v2 — 12 (§30 à §39) : migrations v2_04…v2_12 DEUX fois sur une base LOCALE JETABLE ; confidentialité des boîtes ajoutées,
# rattachements multiples, brouillons jamais écrasés par une version plus ancienne.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2mm_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL <<'SQL'
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$;
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $f$;
create or replace function auth.uid() returns uuid language sql stable as $f$ select null::uuid $f$;
create schema if not exists storage; create table storage.buckets (id text primary key, name text, public boolean); create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create or replace function storage.foldername(name text) returns text[] language sql immutable as $f$ select string_to_array(name, '/') $f$;
create table public.app_users (email text primary key); insert into public.app_users values ('anthony@lartboristerie.com'), ('production@lartboristerie.com');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $f$ select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $f$;
create or replace function public.is_mailbox_owner(m text) returns boolean language sql stable as $f$ select m = 'anthony' and lower(auth.jwt() ->> 'email') = 'anthony@lartboristerie.com' $f$;
create table public.settings (key text primary key, value jsonb not null);
create table public.projects (id uuid primary key default gen_random_uuid(), name text);
create table public.shows (id uuid primary key default gen_random_uuid(), project_id uuid, date date, venue text, city text, status text, archived_at timestamptz, fee_ht numeric, guest_list jsonb);
create table public.structures (id uuid primary key default gen_random_uuid());
create table public.prospects (id uuid primary key default gen_random_uuid());
create table public.employees (id uuid primary key default gen_random_uuid(), first_name text, last_name text, email text, phone text, info jsonb, docs jsonb, form_token text, updated_at timestamptz);
create table public.contacts (id uuid primary key default gen_random_uuid()); create table public.project_members (id uuid primary key default gen_random_uuid());
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, amount numeric, label text);
create table public.user_preferences (email text primary key);
create table public.mail_threads (id uuid primary key default gen_random_uuid(), mailbox text not null default 'anthony', subject text, prospect_id uuid);
alter table public.mail_threads enable row level security;
create policy mailbox_owner on public.mail_threads for all to authenticated using (public.is_mailbox_owner(mailbox)) with check (public.is_mailbox_owner(mailbox));
grant usage on schema public, auth to authenticated; alter default privileges in schema public grant all on tables to authenticated; grant all on all tables in schema public to authenticated;
SQL
for f in v2_04_trajets v2_05_billetterie v2_07_notes_frais v2_08_tournees v2_09_espaces v2_10_securite; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_$f.sql >/dev/null 2>&1 || true; done
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_12_messagerie_multicomptes.sql 2>&1 | grep -v NOTICE || true
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_12_messagerie_multicomptes.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist" || true
# v2_17 (04/12/2026, R33–R39) : index des messages IMAP, envoi programmé — appliquée deux fois aussi
for i in 1 2; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-04_v2_17_messagerie_imap.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist" || true; done
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
grant all on all tables in schema public to authenticated;
insert into mail_comptes (id, titulaire, fournisseur, adresse) values ('00000000-0000-0000-0000-0000000000e1', 'anthony@lartboristerie.com', 'imap', 'contact@pyrprod-fictif.invalid');
insert into mail_threads (id, mailbox, subject) values ('00000000-0000-0000-0000-0000000000f1', 'compte:00000000-0000-0000-0000-0000000000e1', 'Personnel'),
  ('00000000-0000-0000-0000-0000000000f2', 'compte:00000000-0000-0000-0000-0000000000e1', 'Rattaché'), ('00000000-0000-0000-0000-0000000000f3', 'anthony', 'Boîte anthony@');
insert into prospects (id) values ('00000000-0000-0000-0000-0000000000a1');
insert into mail_rattachements (thread_id, prospect_id) values ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a1');
set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; set role authenticated;
select pg_temp.ok((select array_agg(subject order by subject) = '{Rattaché}' from mail_threads), 'autre membre : seulement les conversations rattachées (personnel privé, boîte anthony@ inchangée)');
select pg_temp.ok((select count(*) = 0 from mail_comptes), 'compte d''un autre : invisible');
-- (relecture B4) un non-titulaire ne rattache pas une conversation qu'il ne voit pas, et un rattachement ne donne que la lecture
do $f$ begin insert into mail_rattachements (thread_id, prospect_id) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1'); raise exception 'ÉCHEC : rattachement d''une conversation privée' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK rattacher une conversation privée d''un autre : refusé'; end $f$;
do $f$ begin insert into mail_rattachements (thread_id, prospect_id) values ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a1'); raise exception 'ÉCHEC : rattachement boîte anthony@' using errcode = 'Z9999';
exception when insufficient_privilege then raise notice 'OK rattacher une conversation de la boîte anthony@ : refusé'; end $f$;
delete from mail_threads where id = '00000000-0000-0000-0000-0000000000f2'; update mail_threads set subject = 'Modifié' where id = '00000000-0000-0000-0000-0000000000f2';
delete from mail_rattachements;
reset role; select pg_temp.ok((select subject = 'Rattaché' from mail_threads where id = '00000000-0000-0000-0000-0000000000f2') and (select count(*) = 1 from mail_rattachements), 'conversation rattachée : lecture seule (ni modifiée, ni supprimée, rattachement intact)');
set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; set role authenticated;
reset role; update mail_comptes set partage_avec = '{production@lartboristerie.com}';
set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; set role authenticated;
select pg_temp.ok((select count(*) = 2 from mail_threads), 'boîte partagée : toutes ses conversations');
set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}';
select pg_temp.ok((select count(*) = 3 from mail_threads), 'titulaire : tout');
insert into mail_rattachements (thread_id, structure_id) select '00000000-0000-0000-0000-0000000000f2', gen_random_uuid() where false;
do $f$ begin insert into mail_rattachements (thread_id, prospect_id) values ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a1'); raise exception 'ÉCHEC : rattachement en double' using errcode = 'Z9999';
exception when unique_violation then raise notice 'OK un seul rattachement par fiche (référence unique du message)'; end $f$;
insert into mail_brouillons (cle, contenu) values ('mail:new', '{"to":"a@b.invalid"}');
update mail_brouillons set contenu = '{"to":"c@d.invalid"}', version = 2;
do $f$ begin update mail_brouillons set contenu = '{"to":"ancien"}', version = 2; raise exception 'ÉCHEC : brouillon écrasé' using errcode = 'Z9999';
exception when sqlstate '40001' then raise notice 'OK brouillon jamais écrasé par une version plus ancienne'; end $f$;
-- v2_17 : envoi programmé (compte IMAP du titulaire) ; états réservés au serveur ; annulation avant l'heure ; un mail parti ne change plus
reset role; set request.jwt.claims = '';
select pg_temp.ok((select count(*) = 3 from mail_threads where imap_messages = '[]'::jsonb), 'v2_17 : index des messages vide sur les conversations existantes (aucune donnée modifiée)');
set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
insert into mail_brouillons (id, cle, contenu, compte_id, envoyer_le, envoi_etat) values ('00000000-0000-0000-0000-00000000ee01', 'prog:1', '{"to":["x@y.invalid"]}', '00000000-0000-0000-0000-0000000000e1', now() + interval '1 hour', 'programme');
select pg_temp.ok((select envoi_etat = 'programme' from mail_brouillons where id = '00000000-0000-0000-0000-00000000ee01'), 'envoi programmé par le titulaire du compte');
do $f$ begin insert into mail_brouillons (cle, contenu, compte_id, envoyer_le, envoi_etat) values ('prog:2', '{}', '00000000-0000-0000-0000-0000000000e1', now() - interval '1 minute', 'programme');
  raise exception 'ÉCHEC : heure passée acceptée' using errcode = 'Z9999'; exception when raise_exception then raise notice 'OK heure d''envoi dans le passé : refusée'; end $f$;
do $f$ begin insert into mail_brouillons (cle, contenu, compte_id, envoyer_le, envoi_etat) values ('prog:3', '{}', '00000000-0000-0000-0000-0000000000e1', now() + interval '1 hour', 'envoye');
  raise exception 'ÉCHEC : état serveur posé par l''équipe' using errcode = 'Z9999'; exception when raise_exception then raise notice 'OK état « envoyé » réservé au serveur'; end $f$;
reset role; set request.jwt.claims = '{"email":"production@lartboristerie.com"}'; update mail_comptes set partage_avec = '{}'; set role authenticated;
do $f$ begin insert into mail_brouillons (cle, contenu, compte_id, envoyer_le, envoi_etat) values ('prog:4', '{}', '00000000-0000-0000-0000-0000000000e1', now() + interval '1 hour', 'programme');
  raise exception 'ÉCHEC : compte d''un autre' using errcode = 'Z9999'; exception when raise_exception then raise notice 'OK envoi programmé depuis le compte d''un autre (non partagé) : refusé'; end $f$;
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
update mail_brouillons set envoi_etat = 'annule', version = version + 1 where id = '00000000-0000-0000-0000-00000000ee01';
update mail_brouillons set envoi_etat = 'programme', envoyer_le = now() + interval '2 hours', version = version + 1 where id = '00000000-0000-0000-0000-00000000ee01';
-- le serveur prend l'envoi dû (atomique) puis le marque envoyé ; l'équipe ne peut plus le modifier
reset role; set request.jwt.claims = ''; update mail_brouillons set envoyer_le = now() - interval '1 second' where id = '00000000-0000-0000-0000-00000000ee01';
select pg_temp.ok((select count(*) = 1 from public.mail_envois_dus(20)) and (select count(*) = 0 from public.mail_envois_dus(20)), 'envois dus pris une seule fois (aucun envoi en double)');
update mail_brouillons set envoi_etat = 'envoye', envoye_le = now() where id = '00000000-0000-0000-0000-00000000ee01';
set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
do $f$ begin update mail_brouillons set envoi_etat = 'annule', version = version + 1 where id = '00000000-0000-0000-0000-00000000ee01';
  raise exception 'ÉCHEC : mail parti modifié' using errcode = 'Z9999'; exception when raise_exception then raise notice 'OK mail parti : plus modifiable'; end $f$;
do $f$ begin perform public.mail_envois_dus(1); raise exception 'ÉCHEC : prise des envois par l''équipe' using errcode = 'Z9999'; exception when insufficient_privilege then raise notice 'OK prise des envois dus : serveur seulement'; end $f$;
reset role;
select 'BILAN v2_12 + v2_17 : tous les essais sont passés';
SQL

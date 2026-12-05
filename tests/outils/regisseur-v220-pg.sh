#!/usr/bin/env bash
# Chantier v2 — 20 (§9 des consignes du 05/12/2026 : régisseur sans accès financier) : base LOCALE JETABLE, migrations v2_04…v2_19
# puis v2_20 appliquée DEUX fois ; essais S1 à S3 avec deux comptes fictifs. Aucune donnée réelle. Usage : bash tests/outils/regisseur-v220-pg.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv220_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL <<'SQL'
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if; end $$;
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
create or replace function public.setting_text(k text) returns text language sql stable as $f$ select value #>> '{}' from public.settings where key = k $f$;
create table public.projects (id uuid primary key default gen_random_uuid(), name text, mode text default 'production', default_artbo_pct numeric);
create table public.shows (id uuid primary key default gen_random_uuid(), project_id uuid references public.projects(id), date date, venue text, city text, status text,
  archived_at timestamptz, fee_ht numeric, guest_list jsonb, prod_mode text not null default 'production', prod_mode_manual boolean not null default false,
  artbo_pct numeric, partner_pct numeric, contract_type text, corea_share numeric, result_closed_at timestamptz);
create table public.show_payments (id uuid primary key default gen_random_uuid(), show_id uuid references public.shows(id), kind text, label text, pct numeric, amount numeric, sort int default 0,
  sent_at date, paid_at date, invoice_number text, pennylane_id text, hors_calcul text, coprod_role text, coprod_holder text);
create table public.commission_transfers (id uuid primary key default gen_random_uuid(), payment_id uuid, amount numeric);
create table public.tasks (id uuid primary key default gen_random_uuid(), project_id uuid, title text);
create table public.employees (id uuid primary key default gen_random_uuid(), first_name text, last_name text, email text, phone text, info jsonb default '{}', docs jsonb default '[]', form_token text, updated_at timestamptz);
create table public.contacts (id uuid primary key default gen_random_uuid());
create table public.project_members (id uuid primary key default gen_random_uuid());
create table public.notifications (id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), kind text, title text not null, body text, show_id uuid, task_id uuid, project_id uuid, dedupe_key text unique);
create table public.budget_lines (id uuid primary key default gen_random_uuid(), show_id uuid, project_id uuid, amount numeric, forecast numeric, label text, category text, auto text, payer text, vat_rate numeric);
do $$ declare t text; begin foreach t in array array['projects', 'shows', 'show_payments', 'employees', 'budget_lines', 'settings', 'tasks', 'notifications'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('create policy team_all on public.%I for all to authenticated using (public.is_team()) with check (public.is_team())', t); end loop; end $$;
create or replace function public.is_mailbox_owner(m text) returns boolean language sql stable as $f$ select m = 'anthony' and lower(auth.jwt() ->> 'email') = 'anthony@lartboristerie.com' $f$;
create table public.structures (id uuid primary key default gen_random_uuid()); create table public.prospects (id uuid primary key default gen_random_uuid());
create table public.user_preferences (email text primary key);
create table public.mail_threads (id uuid primary key default gen_random_uuid(), mailbox text not null default 'anthony', subject text, prospect_id uuid);
-- fonctions de production, recopiées de la base en ligne (pg_get_functiondef, lecture du 05/12/2026)
create or replace function public.payment_is_emitted(p public.show_payments) returns boolean language sql stable set search_path to 'public' as $f$
  select p.hors_calcul is null and case when p.kind = 'artbo' and exists (select 1 from public.shows s where s.id = p.show_id and coalesce(s.prod_mode, 'production') <> 'booking')
              then p.paid_at is not null
              else p.sent_at is not null or p.paid_at is not null or nullif(btrim(p.invoice_number), '') is not null or nullif(btrim(p.pennylane_id), '') is not null end $f$;
create or replace function public.corea_share_of(p_show uuid) returns numeric language sql stable set search_path to 'public' as $f$
  select coalesce((select s.corea_share from public.shows s where s.id = p_show and s.contract_type = 'Co-Réalisation'), 0) $f$;
create or replace function public.default_commission_pct(p_show uuid, p_mode text) returns numeric language sql stable set search_path to 'public' as $f$
  select coalesce(pr.default_artbo_pct,
           case when nullif(btrim(public.setting_text(k.cle)), '')::numeric > 0 then nullif(btrim(public.setting_text(k.cle)), '')::numeric end,
           case when k.mode = 'booking' then 15 else 20 end)
    from public.shows s left join public.projects pr on pr.id = s.project_id
    cross join lateral (select coalesce(p_mode, s.prod_mode, pr.mode, 'production') mode) m
    cross join lateral (select m.mode, case when m.mode = 'booking' then 'default_artbo_pct_booking' else 'default_artbo_pct_production' end cle) k
   where s.id = p_show $f$;
create or replace function public.show_has_financial_record(p_show uuid) returns boolean language sql stable set search_path to 'public' as $f$
  select exists (select 1 from public.show_payments p where p.show_id = p_show and p.hors_calcul is null
                   and (p.sent_at is not null or p.paid_at is not null or nullif(btrim(p.invoice_number), '') is not null or nullif(btrim(p.pennylane_id), '') is not null
                        or exists (select 1 from public.commission_transfers t where t.payment_id = p.id))) $f$;
create or replace function public.payment_amount_for(p public.show_payments, p_fee numeric, p_artbo numeric, p_partner numeric, p_mode text) returns numeric language plpgsql stable set search_path to 'public' as $f$
declare fee numeric := coalesce(p_fee, 0); pct_com numeric; base numeric;
begin
  if p.amount is not null then return p.amount; end if;
  if p.kind in ('artbo', 'partner') then pct_com := coalesce(p_artbo, public.default_commission_pct(p.show_id, p_mode), 0); base := fee + public.corea_share_of(p.show_id);
    if p.kind = 'artbo' then return round(base * coalesce(p.pct, pct_com)) / 100; end if; return round(base * pct_com * coalesce(p.pct, p_partner, 0) / 100) / 100; end if;
  if p.kind = 'cnm' or p.pct is null then return null; end if;
  return round(fee * p.pct) / 100;
end $f$;
create or replace function public.payment_amount_now(p public.show_payments) returns numeric language sql stable set search_path to 'public' as $f$
  select public.payment_amount_for(p, s.fee_ht, s.artbo_pct, s.partner_pct, s.prod_mode) from public.shows s where s.id = p.show_id $f$;
create or replace function public.project_mode_to_shows() returns trigger language plpgsql as $f$
begin
  if new.mode is distinct from old.mode then
    update public.shows s set prod_mode = new.mode where s.project_id = new.id and not s.prod_mode_manual and not public.show_has_financial_record(s.id);
  end if; return new;
end $f$;
create trigger project_mode_to_shows after update on public.projects for each row execute function public.project_mode_to_shows();
create or replace function public.result_lock_payments() returns trigger language plpgsql set search_path = public as $f$
begin
  if not exists (select 1 from shows where result_closed_at is not null and id in (case when tg_op <> 'INSERT' then old.show_id end, case when tg_op <> 'DELETE' then new.show_id end)) then return coalesce(new, old); end if;
  if (tg_op = 'INSERT' and new.coprod_role is not null) or (tg_op = 'DELETE' and old.coprod_role is not null)
     or (tg_op = 'UPDATE' and (old.coprod_role is not null or new.coprod_role is not null) and (new.coprod_role is distinct from old.coprod_role or new.coprod_holder is distinct from old.coprod_holder
       or new.amount is distinct from old.amount or new.pct is distinct from old.pct or new.kind is distinct from old.kind or new.show_id is distinct from old.show_id)) then
    raise exception 'Résultat clôturé : les recettes qualifiées de cette date sont verrouillées. Rouvre le résultat (avec un motif) pour les modifier.';
  end if; return coalesce(new, old);
end $f$;
create trigger result_lock_payments before insert or update or delete on public.show_payments for each row execute function public.result_lock_payments();
grant usage on schema public, auth, storage to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated;
grant all on all tables in schema public to authenticated;
SQL
for f in 2026-12-03_v2_04_trajets 2026-12-03_v2_05_billetterie 2026-12-03_v2_07_notes_frais 2026-12-03_v2_08_tournees 2026-12-03_v2_09_espaces 2026-12-03_v2_10_securite 2026-12-03_v2_15_notifications_modules \
         2026-12-04_v2_16_droits_decisions 2026-12-03_v2_12_messagerie_multicomptes 2026-12-04_v2_17_messagerie_imap 2026-12-04_v2_18_correctifs_relecture; do
  sudo -u postgres $PSQL -f supabase/migrations/$f.sql >/dev/null 2>&1 || true; done
for i in 1 2; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-05_v2_19_risques_calcul.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist, skipping" || true; done
# données fictives AVANT v2_20 : un montant déjà saisi dans un déplacement (copié puis retiré de la table logistique par v2_20)
sudo -u postgres $PSQL <<'SQL'
insert into public.app_users values ('regie@example.com'), ('compta@example.com');
insert into public.settings values ('tm_gestionnaires', '["regie@example.com", "compta@example.com"]') on conflict (key) do update set value = excluded.value;   -- les deux comptes sont gestionnaires : seul l'accès financier les distingue
insert into public.projects (id, name) values ('00000000-0000-0000-0000-0000000000b0', 'Projet fictif');
insert into public.tournees (id, project_id, nom) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b0', 'Tournée fictive');
insert into public.tournee_membres (id, tournee_id, nom) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'Alex Fictif');
insert into public.tournee_transports (id, tournee_id, date, cout, payeur) values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1', '2027-03-13', 120, 'artbo');
insert into public.profils (id, nom, droits) values
  ('00000000-0000-0000-0000-0000000000f1', 'Tour management', '{"modules": {"tournees": ["consultation", "creation", "modification", "suppression"], "historique": ["consultation"]}, "financier": false, "administratif": false}'),
  ('00000000-0000-0000-0000-0000000000f2', 'Compta', '{"modules": {"tournees": ["consultation", "creation", "modification", "suppression"], "historique": ["consultation"]}, "financier": true, "administratif": false}');
insert into public.utilisateur_profils (email, profil_id) values ('regie@example.com', '00000000-0000-0000-0000-0000000000f1'), ('compta@example.com', '00000000-0000-0000-0000-0000000000f2');
insert into public.tournee_publications (tournee_id, version, contenus) values ('00000000-0000-0000-0000-0000000000c1', 1,
  '{"general": {"jours": [{"finances": {"cachet_ht": 3000}, "lieu": {"nom": "Salle"}}], "transports": [{"cout": 120, "lieu_depart": "A"}]}, "membres": {}}');
SQL
for i in 1 2; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-05_v2_20_regisseur_logistique.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist, skipping" || true; done
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
create or replace function pg_temp.refus(q text, m text) returns void language plpgsql as $f$ begin
  begin execute q; exception when others then raise notice 'OK % (refusé : %)', m, sqlerrm; return; end; raise exception 'ÉCHEC : % (accepté)', m; end $f$;
grant all on all tables in schema public to authenticated;
select pg_temp.ok((select cout from tournee_couts where objet = 'transport') = 120 and (select cout from tournee_transports) is null, 'S1-1 : montant existant copié dans tournee_couts, retiré de la table logistique');
set role authenticated;
select set_config('request.jwt.claims', '{"email": "regie@example.com", "aal": "aal2"}', false);
select pg_temp.ok((select count(*) from tournee_transports) = 1, 'S1-2 : régisseur (sans accès financier) : la logistique est lisible');
select pg_temp.ok((select count(*) from tournee_couts) = 0, 'S1-3 : régisseur : aucun montant lisible');
update tournee_transports set lieu_arrivee = 'Gare C';
select pg_temp.ok((select lieu_arrivee from tournee_transports) = 'Gare C', 'S1-4 : régisseur : logistique modifiable');
select pg_temp.refus($q$update tournee_transports set cout = 99$q$, 'S1-5 : régisseur : montant dans la table logistique');
select pg_temp.refus($q$insert into tournee_couts (tournee_id, objet, objet_id, cout) values ('00000000-0000-0000-0000-0000000000c1', 'transport', '00000000-0000-0000-0000-0000000000e1', 5)$q$, 'S1-6 : régisseur : écriture d''un montant');
select pg_temp.ok((select count(*) from tournee_publications) = 0, 'S2-1 : régisseur : contenu complet des versions publiées non lisible');
select pg_temp.ok((select contenus::text from tournee_publications_logistique('00000000-0000-0000-0000-0000000000c1')) not like '%3000%'
  and (select contenus::text from tournee_publications_logistique('00000000-0000-0000-0000-0000000000c1')) not like '%120%'
  and (select contenus::text from tournee_publications_logistique('00000000-0000-0000-0000-0000000000c1')) like '%Salle%', 'S2-2 : régisseur : versions lues sans finances (lieu gardé, cachet et coût retirés)');
insert into tournee_publications (tournee_id, version, contenus) values ('00000000-0000-0000-0000-0000000000c1', 1, '{"general": {}, "membres": {}}');
select pg_temp.ok((select max(version) from tournee_publications_logistique('00000000-0000-0000-0000-0000000000c1')) = 2, 'S2-3 : régisseur : publication possible, numéro calculé sur toutes les versions (2, pas de doublon)');
insert into tournee_liens (tournee_id, membre_id) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1');
select pg_temp.ok((select count(*) from tournee_liens) = 1, 'S3-1 : régisseur : lien privé d''une personne créé et lisible');
select pg_temp.refus($q$insert into tournee_liens (tournee_id, membre_id) values ('00000000-0000-0000-0000-0000000000c1', null)$q$, 'S3-2 : régisseur : lien « vision générale » (finances)');
select set_config('request.jwt.claims', '{"email": "compta@example.com", "aal": "aal2"}', false);
select pg_temp.ok((select cout from tournee_couts) = 120, 'S1-7 : accès financier : montant lisible');
update tournee_couts set cout = 150;
select pg_temp.ok((select cout from tournee_couts) = 150, 'S1-8 : accès financier : montant modifiable');
select pg_temp.refus($q$insert into tournee_couts (tournee_id, objet, objet_id, cout) values ('00000000-0000-0000-0000-0000000000c1', 'hebergement', '00000000-0000-0000-0000-0000000000e1', 5)$q$, 'S1-9 : coût rattaché à un élément absent');
select pg_temp.ok((select count(*) from tournee_publications) = 2, 'S2-4 : accès financier : contenu complet lisible');
insert into tournee_liens (tournee_id, membre_id) values ('00000000-0000-0000-0000-0000000000c1', null);
select pg_temp.ok((select count(*) from tournee_liens where membre_id is null) = 1, 'S3-3 : accès financier : lien « vision générale » possible');
delete from tournee_transports;
select pg_temp.ok((select count(*) from tournee_couts) = 0, 'S1-10 : élément supprimé : son coût suit (aucun coût orphelin)');
select pg_temp.ok((select count(*) from journal_modifs where table_name = 'tournee_couts') > 0, 'S4-1 : accès financier : historique des montants lisible');
select set_config('request.jwt.claims', '{"email": "regie@example.com", "aal": "aal2"}', false);
select pg_temp.ok((select count(*) from journal_modifs where table_name = 'tournee_couts') = 0, 'S4-2 : régisseur avec le droit Historique : aucun montant lu dans l''historique (relecture du 05/12)');
reset role;
SQL
echo "v2_20 (régisseur sans accès financier) : essais terminés (base locale jetable, v2_20 appliquée deux fois)."

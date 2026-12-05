#!/usr/bin/env bash
# Chantier v2 — 19 (risques de calcul, §6 des consignes du 05/12/2026) : base LOCALE JETABLE, migrations v2_04…v2_18 sur une base
# réduite, fonctions de production recopiées telles qu'en ligne (lecture du 05/12/2026), puis v2_19 appliquée DEUX fois ; essais
# numérotés C1 à C5 (avant / après). Aucune donnée réelle. Usage (racine du dépôt, PostgreSQL 16 démarré) : bash tests/outils/risques-v219-pg.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv219_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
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
# AVANT v2_19 : constat du défaut (transaction annulée, rien ne reste)
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
begin;
insert into projects values ('00000000-0000-0000-0000-0000000000a0', 'Avant', 'production', null);
insert into shows (id, project_id, venue, date, fee_ht) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a0', 'Passée', current_date - 30, 3000),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a0', 'Cachet inconnu', current_date + 9, null);
insert into show_payments (show_id, kind, pct) values ('00000000-0000-0000-0000-0000000000a2', 'acompte', 30);
update projects set mode = 'booking' where id = '00000000-0000-0000-0000-0000000000a0';
do $$ begin raise notice 'AVANT C3 : date passée après changement de mode → % (défaut : booking)', (select prod_mode from shows where id = '00000000-0000-0000-0000-0000000000a1');
  raise notice 'AVANT C5 : acompte 30 %% d''un cachet inconnu → % € (défaut : 0)', (select public.payment_amount_now(p) from show_payments p where show_id = '00000000-0000-0000-0000-0000000000a2'); end $$;
rollback;
SQL
for i in 1 2; do sudo -u postgres $PSQL -f supabase/migrations/2026-12-05_v2_19_risques_calcul.sql 2>&1 | grep -v "NOTICE\|already exists\|does not exist, skipping" || true; done
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
create or replace function pg_temp.refus(q text, m text) returns void language plpgsql as $f$ begin
  begin execute q; exception when others then raise notice 'OK % (refusé : %)', m, sqlerrm; return; end; raise exception 'ÉCHEC : % (accepté)', m; end $f$;
grant all on all tables in schema public to authenticated; grant usage, select on all sequences in schema public to authenticated;
set session_replication_role = replica;
insert into projects values ('00000000-0000-0000-0000-0000000000b1', 'Artiste fictif', 'production', null);
insert into shows (id, project_id, venue, date, fee_ht, prod_mode) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Salle Passée', current_date - 30, 3000, 'production'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', 'Salle Future', current_date + 30, 3000, 'production'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b1', 'Sans jour', null, 3000, 'production'),
  ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000b1', 'Cachet inconnu', current_date + 60, null, 'production'),
  ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000b1', 'Coproduction close', current_date - 10, 4000, 'production');
update shows set contract_type = 'Co-Production', result_closed_at = now() where id = '00000000-0000-0000-0000-0000000000c5';
insert into show_payments (id, show_id, kind, pct) values ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000c4', 'acompte', 30),
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000c4', 'artbo', null),
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000c5', 'autre', 10);
update show_payments set coprod_role = 'hors_resultat' where id = '00000000-0000-0000-0000-0000000000d6';
insert into budget_lines (id, show_id, label, amount) values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c2', 'Technique', 300),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000c2', 'Lumière', null);
insert into prestataire_factures (id, email, numero, montant_ht, montant_ttc, statut) values ('00000000-0000-0000-0000-0000000000f1', 'presta@exemple.invalid', 'F1', 450, 540, 'validee'),
  ('00000000-0000-0000-0000-0000000000f2', 'presta@exemple.invalid', 'F2', 200, 240, 'validee'), ('00000000-0000-0000-0000-0000000000f3', 'presta@exemple.invalid', 'F3', null, 120, 'validee'),
  ('00000000-0000-0000-0000-0000000000f4', 'presta@exemple.invalid', 'F4', 80, 96, 'transmise');
update prestataire_factures set budget_line_id = '00000000-0000-0000-0000-0000000000e1';   -- factures rattachées à la ligne « Technique »
insert into budget_lines (id, show_id, label, amount, auto) values ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000c2', 'Commission (calculée)', 100, 'artbo');
insert into tournees (id, nom) values ('00000000-0000-0000-0000-00000000a001', 'Tournée fictive') on conflict do nothing;
insert into tournee_transports (id, tournee_id, type, date, cout, payeur) values ('00000000-0000-0000-0000-00000000a101', '00000000-0000-0000-0000-00000000a001', 'train', current_date + 29, 180, 'artbo'),
  ('00000000-0000-0000-0000-00000000a102', '00000000-0000-0000-0000-00000000a001', 'train', current_date + 29, 120, 'note_de_frais');
set session_replication_role = origin;

-- C1 (R68) : la facture S'AJOUTE (avant v2_19 : l'application REMPLAÇAIT 300 par 450)
set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
select pg_temp.ok(public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', true) = 750, 'C1-1 : réel 300 € + facture 450 € HT = 750 € (avant : 450 €)');
select pg_temp.refus($q$select public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', true)$q$, 'C1-2 : même facture reportée deux fois');
select pg_temp.ok(public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000e1', true) = 950, 'C1-3 : deuxième facture sur la même ligne : 750 + 200 = 950');
select pg_temp.refus($q$select public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000e1', true)$q$, 'C1-4 : HT inconnu : rien reporté (jamais 0 €)');
select pg_temp.refus($q$select public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000e1', true)$q$, 'C1-5 : facture non validée');
select pg_temp.refus($q$update prestataire_factures set montant_ht = 999 where id = '00000000-0000-0000-0000-0000000000f1'$q$, 'C1-6 : montant d’une facture reportée inchangeable');
select pg_temp.ok(public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f1', null, false) = 500, 'C1-7 : retrait du report : 950 − 450 = 500 (l’autre pièce reste)');
select pg_temp.refus($q$select public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e2', true)$q$, 'C1-11 : ligne autre que celle rattachée à la facture');
select pg_temp.refus($q$update prestataire_factures set reporte_ht = 1, reporte_ligne = '00000000-0000-0000-0000-0000000000e2' where id = '00000000-0000-0000-0000-0000000000f3'$q$, 'C1-12 : colonnes du report écrites en direct (hors fonction)');
select pg_temp.refus($q$delete from prestataire_factures where id = '00000000-0000-0000-0000-0000000000f2'$q$, 'C1-13 : facture reportée supprimée (son montant resterait dans le réel)');
update prestataire_factures set budget_line_id = '00000000-0000-0000-0000-0000000000e3' where id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.refus($q$select public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e3', true)$q$, 'C1-14 : ligne calculée automatiquement');
update prestataire_factures set budget_line_id = '00000000-0000-0000-0000-0000000000e2' where id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.ok(public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e2', true) = 450, 'C1-8 : ligne sans réel : la facture seule');
select pg_temp.ok(public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f1', null, false) is not distinct from 0, 'C1-9a : retrait sur la ligne d’abord vide');
select pg_temp.ok((select amount from budget_lines where id = '00000000-0000-0000-0000-0000000000e2') is null, 'C1-9b : la ligne vide redevient vide (réel inconnu, pas 0 €)');
reset role; set request.jwt.claims = ''; insert into app_users values ('sansfinance@exemple.invalid');
insert into profils (cle, nom, droits) values ('essai_sans_finance', 'Sans finance', '{"modules": {"budget": ["consultation", "modification"]}, "financier": false}'::jsonb) on conflict do nothing;
insert into utilisateur_profils (email, profil_id) select 'sansfinance@exemple.invalid', id from profils where cle = 'essai_sans_finance' on conflict do nothing;
set request.jwt.claims = '{"email":"sansfinance@exemple.invalid"}'; set role authenticated;
select pg_temp.refus($q$select public.prestataire_facture_reporter('00000000-0000-0000-0000-0000000000f2', null, false)$q$, 'C1-10 : compte sans accès financier');

-- C2 : déplacement payé par L'ArtBo + note de frais = double compte refusé
reset role; set request.jwt.claims = '{"email":"anthony@lartboristerie.com"}'; set role authenticated;
select pg_temp.refus($q$insert into ndf_depenses (personne_email, date, categorie, lignes_tva, transport_id) values ('membre@exemple.invalid', current_date, 'train', '[{"ttc": 180}]', '00000000-0000-0000-0000-00000000a101')$q$,
  'C2-1 : dépense liée à un déplacement « payé par L’ArtBo » (avant : comptée deux fois)');
insert into ndf_depenses (id, personne_email, date, categorie, lignes_tva, transport_id) values ('00000000-0000-0000-0000-00000000a201', 'membre@exemple.invalid', current_date, 'train', '[{"ttc": 120}]', '00000000-0000-0000-0000-00000000a102');
select pg_temp.ok(true, 'C2-2 : dépense liée à un déplacement « payé par note de frais » acceptée');
select pg_temp.refus($q$update tournee_transports set payeur = 'artbo' where id = '00000000-0000-0000-0000-00000000a102'$q$, 'C2-3 : le déplacement ne repasse pas « payé par L’ArtBo » tant qu’une note le porte');

-- C3 (F16) : changement de mode de l'artiste
reset role; update projects set mode = 'booking' where id = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.ok((select prod_mode from shows where id = '00000000-0000-0000-0000-0000000000c1') = 'production', 'C3-1 : date PASSÉE : garde son mode (avant v2_19 : passait en booking)');
select pg_temp.ok((select prod_mode from shows where id = '00000000-0000-0000-0000-0000000000c2') = 'booking', 'C3-2 : date future non engagée : suit l’artiste');
select pg_temp.ok((select prod_mode from shows where id = '00000000-0000-0000-0000-0000000000c3') = 'booking', 'C3-3 : date sans jour : suit l’artiste');
update projects set mode = 'production' where id = '00000000-0000-0000-0000-0000000000b1';

-- C4 (K15) : ligne hors calcul payée après la clôture
update show_payments set paid_at = current_date, amount = 400 where id = '00000000-0000-0000-0000-0000000000d6';
select pg_temp.ok((select amount from show_payments where id = '00000000-0000-0000-0000-0000000000d6') = 400, 'C4-1 : ligne « Hors calcul » sans montant notée payée après la clôture : gel 10 % × 4 000 = 400 € accepté (avant : refusé)');
select pg_temp.refus($q$update show_payments set amount = 999 where id = '00000000-0000-0000-0000-0000000000d6'$q$, 'C4-2 : tout autre changement de montant reste verrouillé');

-- C5 : cachet inconnu → montant inconnu
select pg_temp.ok(public.payment_amount_now((select p from show_payments p where id = '00000000-0000-0000-0000-0000000000d4')) is null, 'C5-1 : acompte 30 % d’un cachet inconnu : montant null (avant : 0 €)');
select pg_temp.ok(public.payment_amount_now((select p from show_payments p where id = '00000000-0000-0000-0000-0000000000d5')) is null, 'C5-2 : commission d’un cachet inconnu : null (avant : 0 €)');
update shows set fee_ht = 2000 where id = '00000000-0000-0000-0000-0000000000c4';
select pg_temp.ok(public.payment_amount_now((select p from show_payments p where id = '00000000-0000-0000-0000-0000000000d4')) = 600, 'C5-3 : cachet saisi : 30 % × 2 000 = 600 €');
select pg_temp.ok(public.payment_amount_now((select p from show_payments p where id = '00000000-0000-0000-0000-0000000000d5')) = 400, 'C5-4 : commission : 20 % (Réglages production) × 2 000 = 400 €');
SQL
echo "Chantier v2 — 19 : essais terminés (v2_19 appliquée deux fois)."

-- Chantier v2 — 02 (TVA, §10) : BASE LOCALE JETABLE (PostgreSQL 16 nu, jamais Supabase, jamais la production).
-- Structures réduites aux colonnes utilisées ; fonctions de production qui ne changent pas recopiées (payment_is_emitted, v1.44) ou
-- simplifiées (payment_amount_now = montant figé, sinon % du cachet). Les fonctions réécrites par la migration sont présentes dans
-- leur version d'avant (marqueurs vérifiés par ses gardes). Données FICTIVES. Usage : tests/outils/tva-pg.sh
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create extension if not exists pgcrypto;
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create or replace function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
grant usage on schema auth to authenticated, anon, service_role;
grant usage on schema public to authenticated, anon, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create table public.app_users (email text primary key);
insert into public.app_users values ('equipe@exemple.invalid');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $$;
create table public.settings (key text primary key, value jsonb not null);
create table public.structures (id uuid primary key default gen_random_uuid(), name text);
create table public.projects (id uuid primary key default gen_random_uuid(), name text, admin_structure_id uuid);
create table public.partners (id uuid primary key default gen_random_uuid(), name text);
create table public.shows (id uuid primary key default gen_random_uuid(), project_id uuid, structure_id uuid, partner_id uuid, prod_mode text, fee_ht numeric, vat_rate numeric, artbo_pct numeric);
create table public.show_payments (id uuid primary key default gen_random_uuid(), show_id uuid, kind text, label text, amount numeric, pct numeric, vat_rate numeric,
  sent_at date, paid_at date, invoice_number text, pennylane_id text, hors_calcul text, sort int);
create table public.facture_corrections (id uuid primary key default gen_random_uuid(), at timestamptz default now(), actor text, payment_id uuid, show_id uuid,
  invoice_number text, motif text, before jsonb, after jsonb);
create table public.pennylane_avoirs (id uuid primary key default gen_random_uuid(), payment_id uuid, show_id uuid, etat text, gone_at timestamptz,
  facture_remplacee boolean default false, amount_ht numeric, amount_ttc numeric);
create table public.reglements (id uuid primary key default gen_random_uuid(), payment_id uuid, sens text, etat text, montant_ttc numeric, date date, annule_at timestamptz);
create table public.annulations (id uuid primary key default gen_random_uuid(), show_id uuid, retablie_at timestamptz, regime text, commission text,
  commission_retenue_ht numeric, montant_du_ht numeric, avenant_signe boolean, avenant_lien text, indemnite_ht numeric);
create table public.commission_transfers (id uuid primary key default gen_random_uuid(), payment_id uuid, amount numeric);
create table public.commission_restitutions (id uuid primary key default gen_random_uuid(), payment_id uuid, montant numeric, annule_at timestamptz);
-- v1.44 (texte de production)
create or replace function public.payment_is_emitted(p public.show_payments)
returns boolean language sql stable set search_path = public as $$
  select p.hors_calcul is null and case when p.kind = 'artbo' and exists (select 1 from public.shows s where s.id = p.show_id and coalesce(s.prod_mode, 'production') <> 'booking')
              then p.paid_at is not null
              else p.sent_at is not null or p.paid_at is not null or nullif(btrim(p.invoice_number), '') is not null or nullif(btrim(p.pennylane_id), '') is not null end
$$;
-- simplifiée (essai) : montant figé, sinon % du cachet
create or replace function public.payment_amount_now(p public.show_payments) returns numeric language sql stable set search_path = public as $$
  select coalesce(p.amount, round((select s.fee_ht from public.shows s where s.id = p.show_id) * coalesce(p.pct, 0)) / 100) $$;
create or replace function public.avoir_couvert(p_payment uuid) returns numeric language sql stable set search_path = public as $$
  select coalesce(sum(a.amount_ht), 0) from public.pennylane_avoirs a where a.payment_id = p_payment and a.etat = 'rattache' and a.gone_at is null and not a.facture_remplacee $$;
create or replace function public.annulation_encaisse_ht(p public.show_payments) returns numeric language sql stable set search_path = public as $$ select 0::numeric $$;
-- versions d'avant la migration (marqueurs attendus par ses gardes)
create or replace function public.reglement_couverture(p public.show_payments, out net numeric, out enc numeric, out dernier date, out nb int)
 language plpgsql stable as $$ begin
  -- v1.71 (L2b) : avoirs d'une facture remplacée exclus
  net := 0; enc := 0; perform coalesce(p.vat_rate, case when p.kind in ('artbo', 'partner') then 20 end); end $$;
create or replace function public.annulation_tva(p public.show_payments) returns numeric language sql stable as $$ select coalesce(p.vat_rate, 5.5) $$;
create or replace function public.annulation_suivi(p_show uuid) returns jsonb language plpgsql stable as $$ declare c_tva numeric; begin
  c_tva := coalesce(c.vat_rate, 20); return null; end $$;

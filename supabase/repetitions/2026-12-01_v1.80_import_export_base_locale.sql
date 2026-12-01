-- v1.80 — BASE LOCALE JETABLE (PostgreSQL 16 nu, jamais Supabase, jamais la production) pour essayer la migration de l'import / export.
-- Usage : createdb essai180 ; psql -d essai180 -f ce_fichier ;
--         psql -d essai180 -v ON_ERROR_STOP=1 -f supabase/migrations/2026-12-01_v1.80_import_export.sql   (DEUX fois : rejouable)
--         psql -d essai180 -v ON_ERROR_STOP=1 -f supabase/repetitions/2026-12-01_v1.80_import_export_essai.sql
-- Reproduit ce dont la migration dépend (is_team, clean_email / clean_phone de la v1.36, settings et ses règles d'accès de production,
-- structures) avec les droits PAR DÉFAUT de Supabase. Données FICTIVES (domaines example.*).
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create extension if not exists pgcrypto;
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth to authenticated, anon;
grant usage on schema public to authenticated, anon, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create table public.app_users (email text primary key, display_name text);
-- l'adresse autorisée par défaut est celle de la migration (anthony@lartboristerie.com) ; une collègue de l'équipe non autorisée
insert into public.app_users values ('anthony@lartboristerie.com', 'Titulaire'), ('collegue@example.com', 'Collègue');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $$;
-- v1.36 (corps identiques)
create or replace function public.clean_email(t text) returns text language sql immutable as $$
  select nullif(regexp_replace(regexp_replace(lower(regexp_replace(coalesce(t,''), '[\s​-‏‪-‮⁠﻿]', '', 'g')), '\(.*\)$', ''), '\.$', ''), '')
$$;
create or replace function public.clean_phone(t text) returns text language sql immutable as $$
  select nullif(btrim(regexp_replace(coalesce(t,''), '[​-‏‪-‮⁠﻿]', '', 'g')), '')
$$;
create table public.settings (key text primary key, value jsonb not null);
alter table public.settings enable row level security;
create or replace function public.is_secret_setting(k text) returns boolean language sql immutable as $$ select k in ('brevo_api_key', 'brevo_hook_secret', 'drive_webhook_secret') $$;
create or replace function public.setting_write_ok(k text, v jsonb) returns boolean language sql stable set search_path = public as $$
  select case when public.is_secret_setting(k) or k = 'functions_base_url' then false else true end $$;
create policy settings_team_read on public.settings for select to authenticated using (is_team() and not is_secret_setting(key));
create policy settings_team_insert on public.settings for insert to authenticated with check (is_team() and setting_write_ok(key, value));
create policy settings_team_update on public.settings for update to authenticated using (is_team() and not is_secret_setting(key)) with check (is_team() and setting_write_ok(key, value));
create policy settings_team_delete on public.settings for delete to authenticated using (is_team() and not is_secret_setting(key));
insert into public.settings values ('autre_reglage', '"x"');
create table public.structures (id uuid primary key default gen_random_uuid(), name text not null, tags text[] not null default '{}',
  postal_code text, city text, country text, department_code text, department_name text, admin jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz);
alter table public.structures enable row level security;
create policy team_all on public.structures for all to authenticated using (is_team()) with check (is_team());
insert into public.structures (id, name, postal_code) values ('00000000-0000-0000-0000-00000000a001', 'Salle Fictive', '23190');

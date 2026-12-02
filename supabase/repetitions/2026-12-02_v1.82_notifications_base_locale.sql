-- v1.82 — BASE LOCALE JETABLE (PostgreSQL 16 nu, jamais Supabase, jamais la production) pour essayer la migration des notifications
-- personnalisables et REJOUER un événement de réponse avec la vraie fonction mail_suspend (corps relevé en production le 02/12/2026,
-- lecture seule).
-- Usage : createdb essai182 ; psql -d essai182 -f ce_fichier ;
--         psql -d essai182 -v ON_ERROR_STOP=1 -f supabase/migrations/2026-12-02_v1.82_notifications_preferences.sql   (DEUX fois : rejouable)
--         psql -d essai182 -v ON_ERROR_STOP=1 -f supabase/repetitions/2026-12-02_v1.82_notifications_essai.sql
-- Droits PAR DÉFAUT de Supabase. Données FICTIVES (domaines example.*).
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
insert into public.app_users values ('anthony@lartboristerie.com', 'Anthony'), ('production@lartboristerie.com', 'Production');
create or replace function public.is_team() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where email = lower(auth.jwt() ->> 'email')) $$;
-- notifications : structure et règle d'accès de production (commune à l'équipe)
create table public.notifications (id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), kind text, title text not null, body text,
  show_id uuid, task_id uuid, project_id uuid, dedupe_key text unique, read_by text[] not null default '{}', emailed_at timestamptz, withdrawn_at timestamptz, withdrawn_reason text);
alter table public.notifications enable row level security;
create policy team_all on public.notifications for all to authenticated using (is_team()) with check (is_team());
insert into public.notifications (kind, title, dedupe_key, created_at) values ('suivi', 'Réponse reçue — Salle Ancienne', 'mail-reponse:ancien', now() - interval '1 day');
-- messagerie et relances (colonnes utilisées par mail_suspend)
create table public.structures (id uuid primary key default gen_random_uuid(), name text not null);
create table public.prospects (id uuid primary key default gen_random_uuid(), structure_id uuid references structures, name text);
create table public.tasks (id uuid primary key default gen_random_uuid(), prospect_id uuid, auto_kind text, status text, done_at timestamptz, notes text, created_at timestamptz default now());
create table public.mail_messages (id uuid primary key default gen_random_uuid(), thread_id uuid, mailbox text, gmail_message_id text, rfc_message_id text, ref_ids text[],
  direction text, from_addr text, from_name text, to_addrs text[], cc_addrs text[], subject text, snippet text, sent_at timestamptz, attachments jsonb, prospect_log_id uuid,
  created_at timestamptz default now(), auto_kind text, suspended_tasks uuid[] not null default '{}');
insert into public.structures values ('00000000-0000-0000-0000-0000000000a1', 'Salle Fictive');
insert into public.prospects values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Suivi fictif');
insert into public.tasks (id, prospect_id, auto_kind, status, created_at) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'relance_mail', 'To Do', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', 'relance_tel', 'To Do', now() - interval '2 days');
-- corps de production (lecture seule, 02/12/2026) : mail_is_reply et mail_suspend, inchangés
create or replace function public.mail_is_reply(m mail_messages) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select m.direction = 'in' and m.auto_kind is null
    and coalesce(m.from_addr, '') !~* '^(mailer-daemon|mail-daemon|postmaster|microsoftexchange[0-9a-f]*)@'
    and not exists (select 1 from app_users u where lower(u.email) = lower(coalesce(m.from_addr, '')))
$function$;
create or replace function public.mail_suspend(p_msg uuid, p_prospect uuid) returns integer language plpgsql security definer set search_path to 'public' as $function$
declare m mail_messages%rowtype; ids uuid[]; st_name text;
begin
  select * into m from mail_messages where id = p_msg;
  if not found or p_prospect is null then return 0; end if;
  if m.direction = 'in' and m.auto_kind = 'auto' and coalesce(m.sent_at, now()) > now() - interval '3 days' then
    select s.name into st_name from prospects p left join structures s on s.id = p.structure_id where p.id = p_prospect;
    insert into notifications (kind, title, body, dedupe_key)
      values ('suivi', 'Réponse automatique — ' || coalesce(st_name, 'suivi'), coalesce(m.from_addr, '') || ' : « ' || coalesce(m.subject, '')
        || ' » (absence ou accusé automatique : relances maintenues)', 'mail-auto:' || m.id)
      on conflict (dedupe_key) do nothing;
  end if;
  if not public.mail_is_reply(m) then return 0; end if;
  with c as (
    update tasks set status = 'Cancelled', done_at = now(),
      notes = coalesce(notes || E'\n', '') || 'Suspendue automatiquement : réponse reçue le '
        || to_char(coalesce(m.sent_at, now()) at time zone 'Europe/Paris', 'DD/MM/YYYY') || ' (' || coalesce(m.from_addr, '?') || ').'
      where prospect_id = p_prospect and auto_kind in ('relance_mail', 'relance_tel') and status not in ('Done', 'Cancelled')
        and created_at < coalesce(m.sent_at, now())
      returning id)
  select coalesce(array_agg(id), '{}') into ids from c;
  if cardinality(ids) > 0 then update mail_messages set suspended_tasks = suspended_tasks || ids where id = p_msg; end if;
  if coalesce(m.sent_at, now()) > now() - interval '3 days' then
    select s.name into st_name from prospects p left join structures s on s.id = p.structure_id where p.id = p_prospect;
    insert into notifications (kind, title, body, dedupe_key)
      values ('suivi', 'Réponse reçue — ' || coalesce(st_name, 'suivi'), coalesce(m.from_addr, '') || ' : « ' || coalesce(m.subject, '') || ' »',
        'mail-reponse:' || m.id)
      on conflict (dedupe_key) do nothing;
  end if;
  return cardinality(ids);
end $function$;

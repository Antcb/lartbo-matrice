-- v1.82 — Priorité 15 (demande d'Anthony du 02/12/2026) : notifications personnalisables, réglage PROPRE à chaque compte.
--   Table user_preferences : une ligne par compte (adresse de connexion), créée au premier réglage ; aucune ligne = tout est reçu
--   (comportement d'avant la v1.82). notif_off = {catégorie désactivée: instant de la désactivation}, instant posé par le SERVEUR.
--   notif_coupures = {catégorie: [[début, fin], …]} : coupures TERMINÉES, écrites par le serveur seul à la réactivation (valeur du
--   client ignorée) ; ce qui est arrivé pendant une coupure reste masqué après la réactivation (décision d'Anthony, 02/12/2026 17 h 48).
--   Lecture et écriture : sa propre ligne seulement (équipe) ; aucune suppression depuis l'application ; le script Google (clé de
--   service) lit toutes les lignes pour le récapitulatif quotidien par mail.
--   Catégories désactivables : notif_categories_desactivables() — même liste que js/notif-categories.js (DESACTIVABLES) et
--   apps-script/Code.gs (NOTIF_CATS_), comparées par tests/static/notif-categories.mjs. Les alertes indispensables (sauvegarde,
--   facture sur une date archivée) n'y sont pas : refusées par la base.
-- AUCUNE donnée existante modifiée ; aucune fonction existante réécrite ; table notifications inchangée. Rejouable.
-- Création de table en production : sur feu vert d'Anthony (CLAUDE.md §3), par ce fichier de migration.
-- Après application : redéployer backup-export (table ajoutée à la sauvegarde JSON), publier l'application, mettre à jour le script
-- Google de production@ (récapitulatif par compte).
begin;

do $$ begin
  if to_regprocedure('public.is_team()') is null or to_regclass('public.app_users') is null then
    raise exception 'v1.82 : dépendance absente (is_team, app_users) — rien n’est appliqué';
  end if;
end $$;

create table if not exists public.user_preferences (
  email text primary key check (email = lower(btrim(email)) and email <> ''),
  notif_off jsonb not null default '{}'::jsonb check (jsonb_typeof(notif_off) = 'object'),
  notif_coupures jsonb not null default '{}'::jsonb check (jsonb_typeof(notif_coupures) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.user_preferences add column if not exists notif_coupures jsonb not null default '{}'::jsonb check (jsonb_typeof(notif_coupures) = 'object');
comment on table public.user_preferences is 'Préférences personnelles de chaque compte (v1.82) : notif_off = catégories de notifications désactivées pour ce compte seul, avec l’instant de la désactivation';

create or replace function public.notif_categories_desactivables() returns text[] language sql immutable set search_path = public as $$
  select array['contrats_confirmer', 'contrats_envoyer', 'contrats_signer', 'relances_prospection', 'reponses_mails',
               'echeances_fin', 'rappels_production', 'formulaires']::text[]
$$;

-- catégories connues seulement ; instant de la désactivation posé ici (gardé tant que la catégorie reste désactivée) ; coupure
-- terminée (catégorie retirée de notif_off) ajoutée à notif_coupures [début, fin = maintenant] ; compte inchangeable
create or replace function public.user_preferences_guard() returns trigger language plpgsql set search_path = public as $$
declare k text; maintenant text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  avant jsonb := case when tg_op = 'UPDATE' then coalesce(old.notif_off, '{}'::jsonb) else '{}'::jsonb end; res jsonb := '{}'::jsonb;
  coup jsonb := case when tg_op = 'UPDATE' then coalesce(old.notif_coupures, '{}'::jsonb) else '{}'::jsonb end;
begin
  new.email := lower(btrim(new.email));
  if tg_op = 'UPDATE' and new.email is distinct from old.email then raise exception 'Le compte d’une préférence ne change pas.'; end if;
  if jsonb_typeof(coalesce(new.notif_off, '{}'::jsonb)) <> 'object' then raise exception 'Préférences de notifications illisibles.'; end if;
  for k in select jsonb_object_keys(coalesce(new.notif_off, '{}'::jsonb)) loop
    if not (k = any(public.notif_categories_desactivables())) then
      raise exception 'Catégorie de notifications inconnue ou impossible à désactiver : %', k;
    end if;
    res := res || jsonb_build_object(k, coalesce(avant -> k, to_jsonb(maintenant)));
  end loop;
  for k in select jsonb_object_keys(avant) loop
    if not (res ? k) then
      coup := jsonb_set(coup, array[k], coalesce(coup -> k, '[]'::jsonb) || jsonb_build_array(jsonb_build_array(avant -> k, to_jsonb(maintenant))));
    end if;
  end loop;
  new.notif_off := res;
  new.notif_coupures := coup;
  new.updated_at := now();
  if tg_op = 'INSERT' then new.created_at := now(); end if;
  return new;
end $$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'user_preferences_guard' and tgrelid = 'public.user_preferences'::regclass) then
    create trigger user_preferences_guard before insert or update on public.user_preferences
      for each row execute function public.user_preferences_guard();
  end if;
end $$;

alter table public.user_preferences enable row level security;
revoke all on public.user_preferences from anon;
drop policy if exists user_preferences_lecture on public.user_preferences;
create policy user_preferences_lecture on public.user_preferences for select to authenticated
  using (public.is_team() and email = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists user_preferences_creation on public.user_preferences;
create policy user_preferences_creation on public.user_preferences for insert to authenticated
  with check (public.is_team() and email = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists user_preferences_modification on public.user_preferences;
create policy user_preferences_modification on public.user_preferences for update to authenticated
  using (public.is_team() and email = lower(coalesce(auth.jwt() ->> 'email', '')))
  with check (public.is_team() and email = lower(coalesce(auth.jwt() ->> 'email', '')));
revoke delete, truncate on public.user_preferences from authenticated;
grant select, insert, update on public.user_preferences to authenticated;
grant select on public.user_preferences to service_role;

commit;

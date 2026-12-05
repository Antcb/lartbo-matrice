-- Chantier v2 — 06 : notifications, canaux et fréquences par compte (cahier des charges du 03/12/2026, §82–§83).
-- Complète la v1.82 (table user_preferences) SANS la réécrire : colonnes ajoutées, protection ajoutée par un second déclencheur.
--   notif_canaux = {catégorie: 'les_deux' | 'matrice' | 'mail'} (absent = les deux) ; « aucune » reste la désactivation v1.82 (notif_off,
--     coupures gardées par le serveur) ; les alertes indispensables ont toujours un canal.
--   notif_recap = {frequence: 'quotidien' | 'hebdo' | 'immediat', heure: 0..23, jour: 1..7} (absent = récapitulatif du matin, comme avant).
--   notif_dernier_recap = instant du dernier récapitulatif de CE compte : écrit par le script Google (clé de service) seulement.
-- Même règle : js/notif-canaux.js et apps-script/Code.gs (comparées par tests/static/notif-canaux.mjs).
-- AUCUNE donnée existante modifiée. Rejouable. Retour arrière en fin de fichier.
begin;

alter table public.user_preferences add column if not exists notif_canaux jsonb not null default '{}'::jsonb;
alter table public.user_preferences add column if not exists notif_recap jsonb;
alter table public.user_preferences add column if not exists notif_dernier_recap timestamptz;
comment on column public.user_preferences.notif_canaux is 'Canal par catégorie : les_deux, matrice ou mail (chantier v2, §83)';
comment on column public.user_preferences.notif_recap is 'Récapitulatif par mail : fréquence, heure, jour (chantier v2, §83)';
comment on column public.user_preferences.notif_dernier_recap is 'Dernier récapitulatif envoyé à ce compte (script Google seulement)';

create or replace function public.user_preferences_canaux_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare k text; v text; service boolean := coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin', 'service_role');
begin
  if jsonb_typeof(coalesce(new.notif_canaux, '{}'::jsonb)) <> 'object' then raise exception 'Canaux de notifications illisibles.'; end if;
  for k, v in select key, value #>> '{}' from jsonb_each(coalesce(new.notif_canaux, '{}'::jsonb)) loop
    if not (k = any(public.notif_categories_desactivables() || array['alertes', 'autres'])) then raise exception 'Catégorie de notifications inconnue : %', k; end if;
    if v is null or v not in ('les_deux', 'matrice', 'mail') then raise exception 'Canal inconnu pour % : choisir MATRICE, mail ou les deux', k; end if;
  end loop;
  if new.notif_recap is not null and not (jsonb_typeof(new.notif_recap) = 'object'
       and new.notif_recap ->> 'frequence' in ('quotidien', 'hebdo', 'immediat')
       and coalesce(new.notif_recap ->> 'heure', '7') ~ '^([0-9]|1[0-9]|2[0-3])$'
       and coalesce(new.notif_recap ->> 'jour', '1') ~ '^[1-7]$') then
    raise exception 'Récapitulatif illisible : fréquence, heure (0 à 23) et jour (1 à 7)';
  end if;
  if not service and new.notif_dernier_recap is distinct from (case when tg_op = 'UPDATE' then old.notif_dernier_recap end) then
    raise exception 'La date du dernier récapitulatif est tenue par le script d’envoi.';
  end if;
  return new;
end $$;
revoke all on function public.user_preferences_canaux_guard() from public, anon, authenticated;
drop trigger if exists user_preferences_canaux_guard on public.user_preferences;
create trigger user_preferences_canaux_guard before insert or update on public.user_preferences
  for each row execute function public.user_preferences_canaux_guard();

commit;

-- Retour arrière : drop trigger user_preferences_canaux_guard on public.user_preferences ; drop function public.user_preferences_canaux_guard() ;
-- les colonnes peuvent rester (le script et l'application les ignorent si elles sont vides).

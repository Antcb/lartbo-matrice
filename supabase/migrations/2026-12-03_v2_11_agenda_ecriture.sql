-- Chantier v2 — 11 : écriture des dates Option / Confirmé dans les agendas Google des artistes (cahier des charges du 03/12/2026, §20 à §22).
-- Règles : supabase/functions/agenda-ecrire/regles.ts ; script : apps-script/agenda-ecriture (projet DISTINCT, calendar.events) ;
-- le script de lecture et la lecture des disponibilités (v1.62) ne changent pas.
--   artist_calendars.ecriture : activation par agenda ; ecriture_validee_le : première synchronisation prévisualisée et validée ;
--   agenda_liens : date ↔ événement créé par MATRICE (un seul par date : aucun doublon) ;
--   agenda_file : dates à resynchroniser (changement de statut, de date, de lieu, suppression) — traitée par la tâche planifiée.
-- ⚠ En production seulement après validation globale (A9) ; secret « agenda_ecriture_secret » et adresse « agenda_ecriture » à créer
--   à l'installation du script (A25) ; tâche planifiée à ajouter (même modèle que cal_sync_tick, mode « file »). Rejouable.
begin;
alter table public.artist_calendars add column if not exists ecriture boolean not null default false;
alter table public.artist_calendars add column if not exists ecriture_validee_le timestamptz;
alter table public.artist_calendars add column if not exists ecriture_le timestamptz;
alter table public.artist_calendars add column if not exists ecriture_erreur text;
create table if not exists public.agenda_liens (
  show_id uuid primary key,   -- pas de clé étrangère : une date supprimée doit pouvoir retirer son événement
  project_id uuid not null, calendar_id text not null, event_id text not null, signature text, synced_at timestamptz not null default now()
);
create table if not exists public.agenda_file (id bigserial primary key, project_id uuid not null, show_id uuid, at timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['agenda_liens', 'agenda_file'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists team_read on public.%I', t);
    execute format('create policy team_read on public.%I for select to authenticated using (public.is_team())', t);   -- écrites par le serveur seulement
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
  end loop;
end $$;
-- une date change (statut, jour, lieu, ville, archivage) ou disparaît : son agenda est mis dans la file s'il a l'écriture activée
create or replace function public.agenda_a_resynchroniser() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p uuid := coalesce(new.project_id, old.project_id);
begin
  if tg_op = 'UPDATE' and (new.status, new.date, new.date_end, new.venue, new.city, new.archived_at, new.project_id)
     is not distinct from (old.status, old.date, old.date_end, old.venue, old.city, old.archived_at, old.project_id) then return null; end if;
  insert into public.agenda_file (project_id, show_id) select c.project_id, coalesce(new.id, old.id) from public.artist_calendars c
    where c.ecriture and c.project_id in (p, old.project_id);
  return null;
end $$;
revoke all on function public.agenda_a_resynchroniser() from public, anon, authenticated;
drop trigger if exists agenda_a_resynchroniser on public.shows;
create trigger agenda_a_resynchroniser after insert or update or delete on public.shows for each row execute function public.agenda_a_resynchroniser();
commit;
-- Retour arrière : désactiver l'écriture (artist_calendars.ecriture = false) arrête toute écriture ; puis drop du déclencheur, des deux
-- tables et des quatre colonnes (validation CONVENTIONS §7.8). Les événements déjà créés restent dans les agendas (marque matrice=1).

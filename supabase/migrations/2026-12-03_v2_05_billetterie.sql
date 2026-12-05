-- Chantier v2 — 05 : billetterie, source de référence des ventes (cahier des charges du 03/12/2026, §23 à §29).
-- Règles : js/ticketing-regles.js (testées par tests/static/ticketing-regles.mjs) ; écran : js/views/ticketing.js.
--   NOUVELLE TABLE public.ticket_releves : relevés de ventes (CUMUL à une date), par tarif si connu, invitations ; corrections
--     tracées par le serveur (corrections : avant / après, auteur, instant) ; un relevé erroné s'annule (annule_at), jamais effacé ;
--   shows.billetterie : frais (fixe par billet, % des ventes, forfait, à la charge du public ou de l'organisateur), remboursements,
--     encaissements réels (un billet vendu n'est pas un encaissement).
-- Le dernier relevé VENTILÉ d'une date en production est reporté par l'application dans ses billets vendus par tarif
-- (shows.production.tickets[].real_qty) et ses invitations réelles : le budget réel lit toujours les mêmes champs (aucun double compte).
-- ⚠ Création d'une table : en production seulement après l'autorisation explicite d'Anthony (CLAUDE.md §3). AUCUNE donnée existante
-- modifiée. Rejouable. Retour arrière en fin de fichier.
begin;

alter table public.shows add column if not exists billetterie jsonb;
comment on column public.shows.billetterie is 'Frais de billetterie, remboursements et encaissements réels (chantier v2, §27)';

create table if not exists public.ticket_releves (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows(id) on delete cascade,
  releve_le date not null,
  total_vendus integer not null check (total_vendus >= 0),
  invitations integer check (invitations is null or invitations >= 0),
  par_tarif jsonb,                                -- {clé du tarif: billets vendus (cumul)} ; vide = relevé global (recette estimée)
  source text not null default 'saisie' check (source in ('saisie', 'import', 'plateforme')),
  note text,
  corrections jsonb not null default '[]'::jsonb, -- écrit par le serveur seulement
  annule_at timestamptz,
  annule_motif text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ticket_releves_par_tarif_check check (par_tarif is null or jsonb_typeof(par_tarif) = 'object')
);
comment on table public.ticket_releves is 'Relevés de ventes de billets (cumul à une date), corrections tracées — chantier v2, §25';
create index if not exists ticket_releves_show_idx on public.ticket_releves (show_id, releve_le);
create unique index if not exists ticket_releves_un_par_jour on public.ticket_releves (show_id, releve_le) where annule_at is null;

-- corrections tracées par le serveur (valeur du client ignorée) ; un relevé annulé ne revient pas
create or replace function public.ticket_releves_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then new.corrections := '[]'::jsonb; new.created_by := coalesce(auth.jwt() ->> 'email', new.created_by); return new; end if;
  if old.annule_at is not null and new.annule_at is distinct from old.annule_at then raise exception 'Relevé annulé : il ne se rétablit pas (saisis un nouveau relevé)' using errcode = 'P0001'; end if;
  if new.annule_at is not null and old.annule_at is null and nullif(btrim(coalesce(new.annule_motif, '')), '') is null then
    raise exception 'Motif obligatoire pour annuler un relevé' using errcode = '22023'; end if;
  new.corrections := old.corrections;
  if (new.total_vendus, new.invitations, new.par_tarif, new.releve_le) is distinct from (old.total_vendus, old.invitations, old.par_tarif, old.releve_le) then
    new.corrections := old.corrections || jsonb_build_array(jsonb_build_object('at', now(), 'par', auth.jwt() ->> 'email',
      'avant', jsonb_build_object('releve_le', old.releve_le, 'total_vendus', old.total_vendus, 'invitations', old.invitations, 'par_tarif', old.par_tarif),
      'apres', jsonb_build_object('releve_le', new.releve_le, 'total_vendus', new.total_vendus, 'invitations', new.invitations, 'par_tarif', new.par_tarif)));
  end if;
  new.updated_at := now(); new.created_by := old.created_by; new.created_at := old.created_at;
  return new;
end $$;
revoke all on function public.ticket_releves_guard() from public, anon, authenticated;
drop trigger if exists ticket_releves_guard on public.ticket_releves;
create trigger ticket_releves_guard before insert or update on public.ticket_releves for each row execute function public.ticket_releves_guard();

alter table public.ticket_releves enable row level security;
drop policy if exists team_read on public.ticket_releves;
drop policy if exists team_insert on public.ticket_releves;
drop policy if exists team_update on public.ticket_releves;
create policy team_read on public.ticket_releves for select to authenticated using (public.is_team());
create policy team_insert on public.ticket_releves for insert to authenticated with check (public.is_team());
create policy team_update on public.ticket_releves for update to authenticated using (public.is_team()) with check (public.is_team());
revoke all on public.ticket_releves from anon;
revoke delete, truncate on public.ticket_releves from authenticated;   -- un relevé s'annule (motif), il ne s'efface pas
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ticket_releves') then
    alter publication supabase_realtime add table public.ticket_releves;
  end if;
end $$;

commit;

-- Retour arrière (après export des relevés saisis) : drop table public.ticket_releves ; drop function public.ticket_releves_guard() ;
-- alter table public.shows drop column billetterie (validation spécifique d'Anthony, CONVENTIONS §7.8).

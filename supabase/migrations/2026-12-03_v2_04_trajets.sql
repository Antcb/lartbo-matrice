-- Chantier v2 — 04 : véhicules, carburant, trajets et affectation aux budgets (cahier des charges du 03/12/2026, §11 à §14).
-- Règles : js/trajets-regles.js (testées par tests/static/trajets-regles.mjs) ; écran : js/trajets.js.
--   réglages : `vehicles` (liste des véhicules), `fuel_prices` (prix de référence par carburant, historique), `trajet_depart`
--              (lieu habituel de départ) — table settings existante, aucune nouvelle table pour eux ;
--   projects.default_vehicle_ids : véhicules proposés par défaut pour un artiste ;
--   NOUVELLE TABLE public.trajets : un déplacement (départ, étapes, retour, véhicules avec prix et consommation COPIÉS au calcul,
--              autres frais HT / TVA / TTC, dates concernées et parts) ;
--   budget_lines.trajet_id : part d'un trajet dans le budget d'une date (estimation = prévu ; le réel se saisit sur la même ligne :
--              aucune double comptabilisation).
-- ⚠ Création d'une table : en production seulement après l'autorisation explicite d'Anthony (CLAUDE.md §3). AUCUNE donnée existante
-- modifiée. Rejouable. Retour arrière en fin de fichier.
begin;

alter table public.projects add column if not exists default_vehicle_ids text[] not null default '{}';
comment on column public.projects.default_vehicle_ids is 'Véhicules (réglage vehicles) proposés par défaut sur les trajets de l’artiste — chantier v2, §11';

create table if not exists public.trajets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null,
  label text not null,
  date date,
  depart jsonb,                                   -- {kind: habituel | precedent | adresse, label, lat, lng, show_id}
  etapes jsonb not null default '[]'::jsonb,      -- [{label, lat, lng, show_id}] dans l'ordre
  retour boolean not null default false,          -- retour au point de départ
  km_calcule numeric,                             -- itinéraire routier calculé (OSRM, gratuit)
  km_saisi numeric,                               -- kilométrage saisi : prioritaire (alternative manuelle)
  vehicules jsonb not null default '[]'::jsonb,   -- [{vehicle_id, nom, carburant, conso, prix_carburant, prix_source, cout_km, peage, km}] : références COPIÉES
  frais jsonb not null default '[]'::jsonb,       -- [{type, label, ht, tva, ttc, paye_le}]
  show_ids uuid[] not null default '{}',          -- dates concernées
  parts jsonb,                                    -- {show_id: % } ; vide = parts égales
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trajets_label_check check (btrim(label) <> ''),
  constraint trajets_km_check check ((km_calcule is null or km_calcule >= 0) and (km_saisi is null or km_saisi >= 0)),
  constraint trajets_json_check check (jsonb_typeof(etapes) = 'array' and jsonb_typeof(vehicules) = 'array' and jsonb_typeof(frais) = 'array'
                                       and (parts is null or jsonb_typeof(parts) = 'object') and (depart is null or jsonb_typeof(depart) = 'object'))
);
comment on table public.trajets is 'Déplacements estimés (véhicules, carburant, péages, autres frais) et leur répartition entre les dates — chantier v2, §11 à §14';
create index if not exists trajets_project_idx on public.trajets (project_id);
create index if not exists trajets_shows_idx on public.trajets using gin (show_ids);
alter table public.trajets enable row level security;
drop policy if exists team_all on public.trajets;
create policy team_all on public.trajets for all to authenticated using (public.is_team()) with check (public.is_team());
revoke all on public.trajets from anon;
revoke truncate on public.trajets from authenticated;   -- relecture : jamais de vidage global depuis l'application
do $$ begin
  if exists (select 1 from pg_proc where proname = 'touch_updated_at' and pronamespace = 'public'::regnamespace) then
    drop trigger if exists trajets_touch on public.trajets;
    create trigger trajets_touch before update on public.trajets for each row execute function public.touch_updated_at();
  end if;
end $$;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trajets') then
    alter publication supabase_realtime add table public.trajets;
  end if;
end $$;

alter table public.budget_lines add column if not exists trajet_id uuid references public.trajets(id) on delete set null;
comment on column public.budget_lines.trajet_id is 'Part d’un trajet dans le budget de la date (prévu = estimation ; réel saisi sur la même ligne) — chantier v2, §14';
create unique index if not exists budget_lines_trajet_show on public.budget_lines (trajet_id, show_id) where trajet_id is not null;

commit;

-- Retour arrière (seulement si aucun trajet réel n'a été saisi, sinon exporter d'abord) :
--   drop index public.budget_lines_trajet_show ; alter table public.budget_lines drop column trajet_id ;
--   drop table public.trajets ; alter table public.projects drop column default_vehicle_ids ;
--   (suppression d'objets : validation spécifique d'Anthony, CONVENTIONS §7.8).

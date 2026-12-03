-- Chantier v2 — 13 : campagnes Brevo (cahier des charges du 03/12/2026, §41 à §47). Règles : js/campagnes-regles.js ; Brevo : fonction brevo-campagnes.
--   campagnes_selections : sélections de destinataires enregistrées (dynamiques : critères relus à chaque usage ; fixes : adresses figées) ;
--   campagnes_lettres    : lettres composées par blocs dans MATRICE avant création de la campagne dans Brevo (les modèles Brevo d'origine
--                          ne sont jamais copiés ici ni modifiés).
-- Aucune donnée de contact modifiée ; aucune campagne ne crée de suivi ni d'action de prospection. Rejouable.
begin;
create table if not exists public.campagnes_selections (
  id uuid primary key default gen_random_uuid(), org_id uuid not null default public.org_courante() references public.organisations(id),
  nom text not null, dynamique boolean not null default true, criteres jsonb not null default '{}'::jsonb, adresses text[] not null default '{}',
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.campagnes_lettres (
  id uuid primary key default gen_random_uuid(), org_id uuid not null default public.org_courante() references public.organisations(id),
  nom text not null, blocs jsonb not null default '[]'::jsonb check (jsonb_typeof(blocs) = 'array'), brevo_campagne_id bigint,
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['campagnes_selections', 'campagnes_lettres'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists team_all on public.%I', t);
    execute format('create policy team_all on public.%I for all to authenticated using (public.is_team() and (select public.droit(''communication'', ''consultation''))) with check (public.is_team() and (select public.droit(''communication'', ''modification'')))', t);
    execute format('revoke all on public.%I from anon', t); execute format('revoke truncate on public.%I from authenticated', t);
  end loop;
end $$;
commit;

-- Chantier v2 — 07 : notes de frais (cahier des charges du 03/12/2026, §69 à §75). Règles : js/ndf-regles.js ; écran : js/ndf.js.
--   ndf_notes     : une note (personne, période, projet / tournée, statut, validation, remboursements, historique tenu par le serveur) ;
--   ndf_depenses  : une dépense (lignes de TVA, devise, justificatif, affectation dates / tournée / projet, trajet, ligne acceptée ou
--                   refusée avec motif) — saisie progressive, regroupée ensuite dans une note ;
--   ndf_avances   : avances versées à une personne ;
--   budget_lines.ndf_depense_id : dépense validée reportée au budget (une seule fois par date).
-- Valideurs : réglage ndf_valideurs (adresses) ; à défaut, les deux comptes qui valident aujourd'hui (anthony@, production@).
-- ⚠ Nouvelles tables : en production seulement après validation globale (A9). AUCUNE donnée existante modifiée. Rejouable.
begin;

create or replace function public.ndf_valideur() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_team() and lower(coalesce(auth.jwt() ->> 'email', '')) = any(coalesce(
    (select array(select lower(jsonb_array_elements_text(value))) from public.settings where key = 'ndf_valideurs' and jsonb_typeof(value) = 'array'),
    array['anthony@lartboristerie.com', 'production@lartboristerie.com']))
$$;
revoke all on function public.ndf_valideur() from public, anon;
grant execute on function public.ndf_valideur() to authenticated;

create table if not exists public.ndf_notes (
  id uuid primary key default gen_random_uuid(),
  personne_email text, employee_id uuid references public.employees(id) on delete restrict,
  libelle text, periode_debut date, periode_fin date,
  project_id uuid references public.projects(id) on delete set null, tournee_id uuid,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'soumise', 'a_corriger', 'validee', 'refusee', 'partiellement_remboursee', 'remboursee')),
  soumise_le timestamptz, valideur text, validee_le timestamptz, motif text,
  remboursements jsonb not null default '[]'::jsonb check (jsonb_typeof(remboursements) = 'array'),   -- [{date, montant, compte, reference}]
  historique jsonb not null default '[]'::jsonb,                                                      -- écrit par le serveur
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint ndf_notes_personne check (personne_email is not null or employee_id is not null)
);
create table if not exists public.ndf_depenses (
  id uuid primary key default gen_random_uuid(),
  note_id uuid references public.ndf_notes(id) on delete set null,
  personne_email text, employee_id uuid references public.employees(id) on delete restrict,
  date date not null, categorie text not null, nature text, fournisseur text, description text,
  lignes_tva jsonb not null default '[]'::jsonb check (jsonb_typeof(lignes_tva) = 'array'),          -- [{ht, taux, tva, ttc}]
  tva_recuperable boolean not null default false, montant_remboursable numeric(12,2),
  devise text not null default 'EUR', taux_conversion numeric,
  justificatif_path text, justificatif_nom text,
  show_ids uuid[] not null default '{}', tournee_id uuid, project_id uuid references public.projects(id) on delete set null,
  trajet_id uuid references public.trajets(id) on delete set null,
  ik jsonb,                                                                                             -- {km, bareme_id, montant, vehicule}
  commentaire text,
  statut_ligne text not null default 'en_attente' check (statut_ligne in ('en_attente', 'acceptee', 'refusee')),
  motif_ligne text, montant_accepte numeric(12,2),
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint ndf_depenses_personne check (personne_email is not null or employee_id is not null)
);
create table if not exists public.ndf_avances (
  id uuid primary key default gen_random_uuid(),
  personne_email text, employee_id uuid references public.employees(id) on delete restrict,
  note_id uuid references public.ndf_notes(id) on delete set null,
  date date not null, montant numeric(12,2) not null check (montant > 0), mode text, reference text, commentaire text,
  created_by text, created_at timestamptz not null default now(),
  constraint ndf_avances_personne check (personne_email is not null or employee_id is not null)
);
create index if not exists ndf_depenses_note_idx on public.ndf_depenses (note_id);
create index if not exists ndf_depenses_personne_idx on public.ndf_depenses (personne_email, employee_id);
alter table public.budget_lines add column if not exists ndf_depense_id uuid references public.ndf_depenses(id) on delete set null;
create unique index if not exists budget_lines_ndf_show on public.budget_lines (ndf_depense_id, show_id) where ndf_depense_id is not null;

-- statut d'une note : transitions permises, validation par un valideur, historique et dates posés par le serveur (même règle :
-- js/ndf-regles.js transitionPermise) ; une note validée / remboursée ne voit plus ses dépenses changer (sauf par un valideur)
create or replace function public.ndf_notes_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare me text := coalesce(auth.jwt() ->> 'email', ''); ok boolean;
begin
  -- (relecture) une note transmise (soumise, validée, refusée, remboursée) ne se supprime plus, par personne : seule une note en
  -- brouillon ou à corriger peut l'être (même règle que ses dépenses)
  if tg_op = 'DELETE' then
    if old.statut not in ('brouillon', 'a_corriger') then raise exception 'Note de frais transmise : elle ne se supprime plus' using errcode = 'P0001'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.statut <> 'brouillon' then raise exception 'Une note commence en brouillon' using errcode = 'P0001'; end if;
    new.historique := jsonb_build_array(jsonb_build_object('at', now(), 'par', me, 'statut', 'brouillon')); new.created_by := me; return new;
  end if;
  new.historique := old.historique; new.created_by := old.created_by; new.updated_at := now();
  if new.statut is distinct from old.statut then
    ok := (old.statut, new.statut) in (('brouillon', 'soumise'), ('a_corriger', 'soumise'), ('soumise', 'a_corriger'), ('soumise', 'validee'), ('soumise', 'refusee'),
           ('validee', 'partiellement_remboursee'), ('validee', 'remboursee'), ('partiellement_remboursee', 'remboursee'));
    if not ok then raise exception 'Changement de statut impossible : % → %', old.statut, new.statut using errcode = 'P0001'; end if;
    if new.statut in ('a_corriger', 'validee', 'refusee', 'partiellement_remboursee', 'remboursee') and not public.ndf_valideur() then
      raise exception 'Réservé aux personnes qui valident les notes de frais (Réglages)' using errcode = '42501'; end if;
    if new.statut in ('a_corriger', 'refusee') and nullif(btrim(coalesce(new.motif, '')), '') is null then
      raise exception 'Motif obligatoire' using errcode = '22023'; end if;
    if new.statut = 'soumise' then new.soumise_le := now(); end if;
    if new.statut in ('validee', 'refusee') then new.valideur := me; new.validee_le := now(); end if;
    new.historique := old.historique || jsonb_build_array(jsonb_build_object('at', now(), 'par', me, 'statut', new.statut, 'motif', new.motif));
  elsif new.remboursements is distinct from old.remboursements and not public.ndf_valideur() then
    raise exception 'Réservé aux personnes qui valident les notes de frais (Réglages)' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.ndf_notes_guard() from public, anon, authenticated;
drop trigger if exists ndf_notes_guard on public.ndf_notes;
create trigger ndf_notes_guard before insert or update or delete on public.ndf_notes for each row execute function public.ndf_notes_guard();

create or replace function public.ndf_depenses_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare st text;
begin
  if tg_op = 'DELETE' then
    select statut into st from public.ndf_notes where id = old.note_id;
    if st in ('soumise', 'validee', 'partiellement_remboursee', 'remboursee', 'refusee') then raise exception 'Note de frais transmise : la dépense ne se supprime plus' using errcode = 'P0001'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then new.created_by := coalesce(auth.jwt() ->> 'email', new.created_by); new.statut_ligne := 'en_attente'; new.montant_accepte := null; return new; end if;
  select statut into st from public.ndf_notes where id = coalesce(old.note_id, new.note_id);
  if (new.statut_ligne, new.montant_accepte, new.motif_ligne) is distinct from (old.statut_ligne, old.montant_accepte, old.motif_ligne) and not public.ndf_valideur() then
    raise exception 'Acceptation ou refus d''une dépense : réservé aux personnes qui valident' using errcode = '42501'; end if;
  if new.statut_ligne = 'refusee' and nullif(btrim(coalesce(new.motif_ligne, '')), '') is null then raise exception 'Motif obligatoire pour refuser une dépense' using errcode = '22023'; end if;
  if st in ('soumise', 'validee', 'partiellement_remboursee', 'remboursee', 'refusee') and not public.ndf_valideur()
     and (to_jsonb(new) - array['updated_at']) is distinct from (to_jsonb(old) - array['updated_at']) then
    raise exception 'Note de frais transmise : la dépense ne se modifie plus (demande une correction)' using errcode = 'P0001'; end if;
  new.updated_at := now(); new.created_by := old.created_by;
  return new;
end $$;
revoke all on function public.ndf_depenses_guard() from public, anon, authenticated;
drop trigger if exists ndf_depenses_guard on public.ndf_depenses;
create trigger ndf_depenses_guard before insert or update or delete on public.ndf_depenses for each row execute function public.ndf_depenses_guard();

do $$ declare t text; begin
  foreach t in array array['ndf_notes', 'ndf_depenses', 'ndf_avances'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists team_all on public.%I', t);
    execute format('create policy team_all on public.%I for all to authenticated using (public.is_team()) with check (public.is_team())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate on public.%I from authenticated', t);
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
-- avances : versées par un valideur seulement
create or replace function public.ndf_avances_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if not public.ndf_valideur() then raise exception 'Avances : réservé aux personnes qui valident les notes de frais' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then new.created_by := auth.jwt() ->> 'email'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.ndf_avances_guard() from public, anon, authenticated;
drop trigger if exists ndf_avances_guard on public.ndf_avances;
create trigger ndf_avances_guard before insert or update or delete on public.ndf_avances for each row execute function public.ndf_avances_guard();

commit;
-- Retour arrière (après export) : drop des trois tables, de leurs fonctions et de budget_lines.ndf_depense_id (validation CONVENTIONS §7.8).

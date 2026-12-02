-- v1.81 — Partie I, priorité 01 (demande d'Anthony du 01/12/2026) : import Excel des structures, contacts et salles / festivals,
-- export prospection depuis Structures.
--   1. Fiche Structure : « E-mail générique » (structures.generic_email) et « Téléphone générique » (structures.generic_phone),
--      nettoyés comme ceux des contacts (clean_email, clean_phone : minuscules, espaces et caractères invisibles retirés).
--   2. Import de masse réservé à une LISTE d'adresses (décision d'Anthony du 01/12 : liste dans les Réglages, au départ anthony@ seul) :
--      réglage import_masse_emails, fonction import_masse_ok(), garde import_masse_guard (la liste ne se crée, ne se supprime ni ne se
--      renomme depuis l'application ; seule une personne déjà autorisée la modifie, et elle doit y rester).
--   3. Table import_lots : récapitulatif daté de chaque lot (création autorisée par Anthony le 01/12/2026, application en production
--      seulement avec son feu vert). Lecture : l'équipe ; création et suivi : personnes autorisées, pour leurs propres lots ; aucune
--      suppression (historique).
--   4. (02/12/2026) structures.transfert_ref : réf. de la structure d'origine posée par l'import d'un fichier « Exporter pour transfert »
--      (rejeu sans doublon, même entre deux structures identiques de l'espace d'origine) ; jamais saisie à la main.
-- AUCUNE donnée existante modifiée. Rejouable. Aucune fonction existante réécrite (objets nouveaux seulement).
-- Après application : redéployer backup-export (table import_lots ajoutée à la sauvegarde JSON).
begin;

do $$ begin
  if to_regprocedure('public.is_team()') is null or to_regprocedure('public.clean_email(text)') is null
     or to_regprocedure('public.clean_phone(text)') is null or to_regclass('public.settings') is null or to_regclass('public.structures') is null then
    raise exception 'v1.81 : dépendance absente (is_team, clean_email, clean_phone, settings, structures) — rien n’est appliqué';
  end if;
end $$;

-- 1. Champs génériques de la fiche Structure
alter table public.structures add column if not exists generic_email text;
alter table public.structures add column if not exists generic_phone text;
comment on column public.structures.generic_email is 'E-mail générique de la structure (contact@…) : import, repli de l’export prospection (v1.81)';
comment on column public.structures.generic_phone is 'Téléphone générique de la structure : import, repli de l’export prospection (v1.81)';

create or replace function public.structures_generique_clean() returns trigger language plpgsql set search_path = public as $$
begin
  new.generic_email := public.clean_email(new.generic_email);
  new.generic_phone := public.clean_phone(new.generic_phone);
  return new;
end $$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'structures_generique_clean' and tgrelid = 'public.structures'::regclass) then
    create trigger structures_generique_clean before insert or update of generic_email, generic_phone on public.structures
      for each row execute function public.structures_generique_clean();
  end if;
end $$;

-- 1 bis. Réf. de transfert d'une structure (02/12/2026)
alter table public.structures add column if not exists transfert_ref text;
comment on column public.structures.transfert_ref is 'Réf. de la structure dans l’espace MATRICE d’origine, posée par l’import d’un fichier de transfert (v1.81) ; jamais saisie à la main';
create index if not exists structures_transfert_ref_idx on public.structures (lower(transfert_ref)) where transfert_ref is not null;

-- 2. Personnes autorisées à l'import de masse
insert into public.settings (key, value) values ('import_masse_emails', '["anthony@lartboristerie.com"]'::jsonb)
  on conflict (key) do nothing;

create or replace function public.import_masse_ok() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_team() and exists (
    select 1 from public.settings s,
      jsonb_array_elements_text(case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end) e
    where s.key = 'import_masse_emails' and lower(btrim(e)) = lower(coalesce(auth.jwt() ->> 'email', '')) and btrim(e) <> '')
$$;
revoke all on function public.import_masse_ok() from public, anon;
grant execute on function public.import_masse_ok() to authenticated, service_role;

create or replace function public.import_masse_guard() returns trigger language plpgsql set search_path = public as $$
declare
  moi text := lower(coalesce(auth.jwt() ->> 'email', ''));
  vise boolean := (tg_op <> 'INSERT' and old.key = 'import_masse_emails') or (tg_op <> 'DELETE' and new.key = 'import_masse_emails');
begin
  -- « insérer ou mettre à jour » (Réglages : upsert) : la garde d'insertion passe d'abord ; ligne déjà là = c'est une modification,
  -- contrôlée ensuite par la garde de mise à jour
  if tg_op = 'INSERT' and vise and exists (select 1 from public.settings where key = 'import_masse_emails') then return new; end if;
  if vise and current_user::text in ('anon', 'authenticated') then
    if tg_op <> 'UPDATE' or new.key is distinct from old.key then
      raise exception 'La liste des personnes autorisées à l’import de masse ne peut être ni créée, ni supprimée, ni renommée depuis l’application.';
    end if;
    if not public.import_masse_ok() then
      raise exception 'Seule une personne déjà autorisée à l’import de masse peut modifier cette liste.';
    end if;
    if jsonb_typeof(new.value) <> 'array'
       or exists (select 1 from jsonb_array_elements(new.value) e where jsonb_typeof(e) <> 'string')
       or not exists (select 1 from jsonb_array_elements_text(new.value) e where lower(btrim(e)) = moi) then
      raise exception 'La liste doit rester une liste d’adresses et te contenir (sinon plus personne ne pourrait la modifier).';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'import_masse_guard' and tgrelid = 'public.settings'::regclass) then
    create trigger import_masse_guard before insert or update or delete on public.settings
      for each row execute function public.import_masse_guard();
  end if;
end $$;

-- 3. Récapitulatif daté des lots importés
create table if not exists public.import_lots (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  auteur text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  fichier text,
  mode text not null check (mode in ('completer', 'mettre_a_jour')),
  statut text not null default 'en cours' check (statut in ('en cours', 'terminé', 'interrompu')),
  bilan jsonb not null default '{}'::jsonb,
  lignes jsonb not null default '[]'::jsonb,
  brevo jsonb not null default '[]'::jsonb
);
comment on table public.import_lots is 'Récapitulatif daté de chaque import de masse (v1.81) : bilan, détail ligne par ligne (motifs, avant / après), état de la synchronisation Brevo';
alter table public.import_lots enable row level security;
revoke all on public.import_lots from anon;
drop policy if exists import_lots_lecture on public.import_lots;
create policy import_lots_lecture on public.import_lots for select to authenticated using (public.is_team());
drop policy if exists import_lots_creation on public.import_lots;
create policy import_lots_creation on public.import_lots for insert to authenticated
  with check (public.import_masse_ok() and auteur = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists import_lots_suivi on public.import_lots;
create policy import_lots_suivi on public.import_lots for update to authenticated
  using (public.import_masse_ok() and auteur = lower(coalesce(auth.jwt() ->> 'email', '')))
  with check (public.import_masse_ok() and auteur = lower(coalesce(auth.jwt() ->> 'email', '')));
revoke delete, truncate on public.import_lots from authenticated;
grant select, insert, update on public.import_lots to authenticated;
grant select on public.import_lots to service_role;

commit;

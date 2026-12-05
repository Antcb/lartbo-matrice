-- Chantier v2 — 08 : Tour Management (cahier des charges du 03/12/2026, §48 à §63). Règles : js/tournees-regles.js ; écran : js/tournees.js ;
-- page de consultation : route.html (js/route-page.js).
--   tournees              : une tournée (ou une date isolée, isolee = true) d'un projet, ses dates, séquences, compléments par jour, matériel affecté ;
--   tournee_membres       : équipe de la tournée (salarié, membre du projet, contact ou personne libre), postes, périodes, remplacements, droits ;
--   tournee_regimes       : régimes et allergies — RÉSERVÉ aux gestionnaires de tournée (Réglages), saisis seulement avec accord ;
--   tournee_evenements    : planning fait d'événements (heures en minutes, ≥ 1440 = après minuit ; relatifs ; fuseau ; visibilité) ;
--                           journées types d'un projet : tournee_id vide, project_id + modele ;
--   tournee_hebergements, tournee_repas, tournee_transports : hébergements (chambres nominatives), repas / per diem, déplacements ;
--   materiel, ata_carnets : inventaire par projet, carnets ATA (documents préparatoires — le carnet officiel est délivré par la CCI) ;
--   guest_demandes + shows.guest_list : invitations par représentation ;
--   tournee_publications  : versions publiées (figées) des feuilles de route, une par personne + la vision générale ;
--   tournee_liens         : liens privés révocables (jeton) ; route_get / route_lu : consultation sans compte ;
--   tournee_annonces      : annonces ciblées, confirmations de lecture.
-- Gestionnaires : réglage tm_gestionnaires (adresses) ; à défaut anthony@, production@.
-- ⚠ Nouvelles tables : en production seulement après validation globale (A9). AUCUNE donnée existante modifiée. Rejouable.
begin;

create or replace function public.tm_gestionnaire() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_team() and lower(coalesce(auth.jwt() ->> 'email', '')) = any(coalesce(
    (select array(select lower(jsonb_array_elements_text(value))) from public.settings where key = 'tm_gestionnaires' and jsonb_typeof(value) = 'array'),
    array['anthony@lartboristerie.com', 'production@lartboristerie.com']))
$$;
revoke all on function public.tm_gestionnaire() from public, anon;
grant execute on function public.tm_gestionnaire() to authenticated;

create table if not exists public.tournees (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete restrict,
  nom text not null, isolee boolean not null default false,
  show_ids uuid[] not null default '{}', debut date, fin date,
  sequences jsonb not null default '[]'::jsonb check (jsonb_typeof(sequences) = 'array'),       -- [{nom, du, au}]
  jours jsonb not null default '{}'::jsonb check (jsonb_typeof(jours) = 'object'),             -- {date: {titre, acces, technique, consignes, documents, contacts_locaux}}
  materiel jsonb not null default '[]'::jsonb check (jsonb_typeof(materiel) = 'array'),        -- [{materiel_id, quantite, vehicule, dates, ordre}]
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.tournee_membres (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid not null references public.tournees(id) on delete cascade,
  employee_id uuid references public.employees(id) on delete set null, project_member_id uuid references public.project_members(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  nom text not null, mail text, telephone text,
  postes text[] not null default '{}', periodes jsonb not null default '[]'::jsonb, absences date[] not null default '{}',
  remplace_id uuid references public.tournee_membres(id) on delete set null,
  droits jsonb not null default '{}'::jsonb,       -- {ajouts:[rubriques], retraits:[rubriques], general:bool}
  loge_ailleurs boolean not null default false, disponibilites text, sort int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.tournee_regimes (
  membre_id uuid primary key references public.tournee_membres(id) on delete cascade,
  regime text, allergies text, accord_le date not null,      -- saisi seulement avec l'accord de la personne (date de l'accord)
  updated_by text, updated_at timestamptz not null default now()
);
create table if not exists public.tournee_evenements (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid references public.tournees(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade, modele text,      -- journée type (tournee_id vide)
  date date, type text not null default 'autre', nom text,
  debut int check (debut between -1440 and 4320), fin int check (fin between -1440 and 4320), tz text not null default 'Europe/Paris',
  rel jsonb,                                       -- {ref, bord: 'debut'|'fin', ecart}
  lieu text, participants uuid[] not null default '{}', responsable uuid, contacts jsonb not null default '[]'::jsonb,
  documents jsonb not null default '[]'::jsonb, consignes text, visibilite jsonb not null default '{}'::jsonb, parallele boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint tournee_evenements_cadre check (tournee_id is not null or (project_id is not null and modele is not null))
);
create table if not exists public.tournee_hebergements (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid not null references public.tournees(id) on delete cascade,
  nom text not null, adresse text, lat double precision, lng double precision, telephone text, contact text,
  arrivee date, depart date, heure_arrivee text, heure_depart text, reservation text,
  chambres jsonb not null default '[]'::jsonb check (jsonb_typeof(chambres) = 'array'),       -- [{id, type, capacite, numero, occupants:[membre]}]
  petit_dejeuner text, parking text, infos text, documents jsonb not null default '[]'::jsonb,
  prise_en_charge text check (prise_en_charge is null or prise_en_charge in ('organisateur', 'production', 'autre')),
  cout_prevu numeric(12,2), cout_reel numeric(12,2), visibilite jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.tournee_repas (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid not null references public.tournees(id) on delete cascade,
  membre_id uuid not null references public.tournee_membres(id) on delete cascade,
  date date not null, moment text not null check (moment in ('petit_dejeuner', 'dejeuner', 'diner', 'apres_concert')),
  prise text not null check (prise in ('organisateur', 'production', 'per_diem', 'aucun')), montant numeric(10,2) check (montant is null or montant >= 0), lieu text,
  unique (membre_id, date, moment)                -- un repas par personne, jour et moment : jamais compté deux fois
);
create table if not exists public.tournee_transports (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid not null references public.tournees(id) on delete cascade,
  type text not null default 'vehicule' check (type in ('vehicule', 'vol', 'train', 'local', 'autre')), libelle text,
  date date not null, depart int, date_arrivee date, arrivee int, tz text not null default 'Europe/Paris', tz_arrivee text,
  lieu_depart text, lieu_arrivee text, etapes jsonb not null default '[]'::jsonb,
  vehicule text, chauffeur uuid references public.tournee_membres(id) on delete set null, passagers uuid[] not null default '{}',
  reference text, billets jsonb not null default '[]'::jsonb, cout numeric(12,2), payeur text,
  trajet_id uuid references public.trajets(id) on delete set null, visibilite jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.materiel (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete restrict,
  designation text not null, marque text, modele text, categorie text, quantite int not null default 1 check (quantite > 0), identiques boolean not null default false,
  proprietaire text, reference text, numero_serie text, valeur numeric(12,2), devise text not null default 'EUR', poids numeric(10,2), origine text,
  etat text, provenance text not null default 'equipe' check (provenance in ('equipe', 'organisateur', 'location', 'mis_a_disposition', 'intervenant')),
  cout_location numeric(12,2), documents jsonb not null default '[]'::jsonb, actif boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.ata_carnets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete restrict, tournee_id uuid references public.tournees(id) on delete set null,
  numero text, organisme text, titulaire text, delivre_le date, valide_jusqu date, retour_prevu date, pays text[] not null default '{}',
  selection jsonb not null default '[]'::jsonb check (jsonb_typeof(selection) = 'array'),     -- [{materiel_id, quantite}]
  passages jsonb not null default '[]'::jsonb check (jsonb_typeof(passages) = 'array'),       -- [{date, pays, bureau, type: sortie|entree|transit|reimportation, visa}]
  restitue_le date, documents jsonb not null default '[]'::jsonb, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.shows add column if not exists guest_list jsonb;   -- {quota, quotas:{membre: n}, date_limite, verrouillee, transmise_le}
create table if not exists public.guest_demandes (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows(id) on delete cascade,
  demandeur text not null,                        -- membre de tournée (id) ou compte (adresse)
  invite_nom text not null, invite_prenom text, nombre int not null default 1 check (nombre between 1 and 50), acces text,
  statut text not null default 'demandee' check (statut in ('demandee', 'validee', 'refusee')), motif text,
  traite_par text, traite_le timestamptz, created_by text, created_at timestamptz not null default now()
);
create table if not exists public.tournee_publications (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid not null references public.tournees(id) on delete cascade,
  version int not null, contenus jsonb not null,  -- {general: feuille, membres: {membre_id: feuille}}
  note text, publie_par text, publie_le timestamptz not null default now(),
  unique (tournee_id, version)
);
create table if not exists public.tournee_liens (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid not null references public.tournees(id) on delete cascade,
  membre_id uuid references public.tournee_membres(id) on delete cascade,     -- vide = vision générale
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  rubriques text[],                               -- vide = toutes celles autorisées
  cree_par text, created_at timestamptz not null default now(), revoque_le timestamptz, dernier_acces timestamptz
);
create table if not exists public.tournee_annonces (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid not null references public.tournees(id) on delete cascade,
  cible jsonb not null default '{}'::jsonb, destinataires uuid[] not null default '{}',
  titre text not null, texte text, importante boolean not null default false,
  lectures jsonb not null default '{}'::jsonb,    -- {membre_id: horodatage}
  created_by text, created_at timestamptz not null default now()
);
create index if not exists tournee_membres_t on public.tournee_membres (tournee_id);
create index if not exists tournee_evenements_t on public.tournee_evenements (tournee_id, date);
create index if not exists tournee_repas_t on public.tournee_repas (tournee_id, date);
create index if not exists tournee_transports_t on public.tournee_transports (tournee_id, date);
create index if not exists guest_demandes_show on public.guest_demandes (show_id);
alter table public.budget_lines add column if not exists tournee_id uuid references public.tournees(id) on delete set null;
alter table public.budget_lines add column if not exists tournee_cle text;   -- repas_production, per_diem, hebergement:<id> : une ligne par date, recalculée
create unique index if not exists budget_lines_tournee_cle on public.budget_lines (tournee_id, show_id, tournee_cle) where tournee_id is not null;

-- accès : équipe (is_team) ; régimes et allergies : gestionnaires seulement ; anonymes : rien (consultation par route_get)
do $$ declare t text; begin
  foreach t in array array['tournees', 'tournee_membres', 'tournee_evenements', 'tournee_hebergements', 'tournee_repas', 'tournee_transports', 'materiel', 'ata_carnets',
                           'guest_demandes', 'tournee_publications', 'tournee_liens', 'tournee_annonces', 'tournee_regimes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists team_all on public.%I', t);
    if t = 'tournee_regimes' then
      execute format('create policy team_all on public.%I for all to authenticated using (public.tm_gestionnaire()) with check (public.tm_gestionnaire())', t);
    else
      execute format('create policy team_all on public.%I for all to authenticated using (public.is_team()) with check (public.is_team())', t);
    end if;
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate on public.%I from authenticated', t);
    if t <> 'tournee_regimes' and exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- publications : numéro de version et auteur posés par le serveur ; une version publiée ne se modifie ni ne se supprime
create or replace function public.tournee_publications_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op <> 'INSERT' then raise exception 'Une version publiée ne se modifie pas : publier une nouvelle version' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('tournee_pub:' || new.tournee_id));
  new.version := coalesce((select max(version) from public.tournee_publications where tournee_id = new.tournee_id), 0) + 1;
  new.publie_par := auth.jwt() ->> 'email'; new.publie_le := now();
  if jsonb_typeof(new.contenus -> 'general') <> 'object' or jsonb_typeof(new.contenus -> 'membres') <> 'object' then
    raise exception 'Contenu de publication incomplet' using errcode = '22023'; end if;
  return new;
end $$;
revoke all on function public.tournee_publications_guard() from public, anon, authenticated;
drop trigger if exists tournee_publications_guard on public.tournee_publications;
create trigger tournee_publications_guard before insert or update or delete on public.tournee_publications for each row execute function public.tournee_publications_guard();

-- liens : jeton et auteur posés par le serveur ; seule la révocation se modifie ; un lien « vision générale » est réservé aux gestionnaires
create or replace function public.tournee_liens_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''); new.cree_par := auth.jwt() ->> 'email'; new.revoque_le := null;
    if new.membre_id is null and not public.tm_gestionnaire() then raise exception 'Lien « vision générale » : réservé aux gestionnaires de tournée' using errcode = '42501'; end if;
    return new;
  end if;
  -- (relecture) suppression : seulement par cascade, quand la personne retirée de la tournée ou la tournée elle-même n'existe plus
  -- (le lien disparaît avec elle et ne donne plus accès à rien) ; un lien d'une personne toujours présente se révoque
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.tournees where id = old.tournee_id)
       or (old.membre_id is not null and not exists (select 1 from public.tournee_membres where id = old.membre_id)) then return old; end if;
    raise exception 'Un lien se révoque, il ne se supprime pas' using errcode = 'P0001';
  end if;
  if (new.token, new.tournee_id, new.membre_id) is distinct from (old.token, old.tournee_id, old.membre_id) then raise exception 'Lien non modifiable (créer un nouveau lien)' using errcode = 'P0001'; end if;
  if old.revoque_le is not null and new.revoque_le is null then raise exception 'Un lien révoqué ne se rétablit pas' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.tournee_liens_guard() from public, anon, authenticated;
drop trigger if exists tournee_liens_guard on public.tournee_liens;
create trigger tournee_liens_guard before insert or update or delete on public.tournee_liens for each row execute function public.tournee_liens_guard();

-- invitations : validation / refus par un gestionnaire (motif pour un refus) ; liste verrouillée ou date limite passée : plus de dépôt ;
-- quota de la représentation jamais dépassé à la validation (même règle : js/tournees-regles.js guestControle)
create or replace function public.guest_demandes_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare cfg jsonb; valides int;
begin
  select guest_list into cfg from public.shows where id = coalesce(new.show_id, old.show_id);
  if tg_op = 'INSERT' then
    new.statut := 'demandee'; new.traite_par := null; new.traite_le := null; new.created_by := auth.jwt() ->> 'email';
    if (coalesce((cfg ->> 'verrouillee')::boolean, false) or (cfg ->> 'date_limite') is not null and current_date > (cfg ->> 'date_limite')::date) and not public.tm_gestionnaire() then
      raise exception 'Liste d''invitations verrouillée' using errcode = 'P0001'; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.statut = 'validee' and not public.tm_gestionnaire() then raise exception 'Invitation validée : réservé aux gestionnaires' using errcode = '42501'; end if;
    return old;
  end if;
  if new.statut is distinct from old.statut then
    if not public.tm_gestionnaire() then raise exception 'Validation des invitations : réservée aux gestionnaires de tournée' using errcode = '42501'; end if;
    if new.statut = 'refusee' and nullif(btrim(coalesce(new.motif, '')), '') is null then raise exception 'Motif obligatoire' using errcode = '22023'; end if;
    if new.statut = 'validee' and (cfg ->> 'quota') is not null then
      select coalesce(sum(nombre), 0) into valides from public.guest_demandes where show_id = new.show_id and statut = 'validee' and id <> new.id;
      if valides + new.nombre > (cfg ->> 'quota')::int then raise exception 'Quota d''invitations dépassé (reste %)', greatest(0, (cfg ->> 'quota')::int - valides) using errcode = 'P0001'; end if;
    end if;
    new.traite_par := auth.jwt() ->> 'email'; new.traite_le := now();
  elsif old.statut = 'validee' and (new.nombre, new.invite_nom) is distinct from (old.nombre, old.invite_nom) and not public.tm_gestionnaire() then
    raise exception 'Invitation validée : réservé aux gestionnaires' using errcode = '42501';
  end if;
  new.created_by := old.created_by;
  return new;
end $$;
revoke all on function public.guest_demandes_guard() from public, anon, authenticated;
drop trigger if exists guest_demandes_guard on public.guest_demandes;
create trigger guest_demandes_guard before insert or update or delete on public.guest_demandes for each row execute function public.guest_demandes_guard();

-- annonces : auteur posé par le serveur ; lectures écrites seulement par route_lu (ou par l'équipe pour elle-même)
create or replace function public.tournee_annonces_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then new.created_by := auth.jwt() ->> 'email'; new.lectures := '{}'::jsonb; return new; end if;
  if (new.titre, new.texte, new.cible, new.destinataires, new.importante) is distinct from (old.titre, old.texte, old.cible, old.destinataires, old.importante) then
    raise exception 'Une annonce envoyée ne se modifie pas : publier une nouvelle annonce' using errcode = 'P0001'; end if;
  new.created_by := old.created_by; return new;
end $$;
revoke all on function public.tournee_annonces_guard() from public, anon, authenticated;
drop trigger if exists tournee_annonces_guard on public.tournee_annonces;
create trigger tournee_annonces_guard before insert or update on public.tournee_annonces for each row execute function public.tournee_annonces_guard();

-- consultation par lien privé : la DERNIÈRE version publiée, celle du destinataire, rubriques du lien seulement ; révoqué / inconnu : rien
create or replace function public.route_get(p_token text) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare l public.tournee_liens%rowtype; p public.tournee_publications%rowtype; c jsonb; t public.tournees%rowtype; ann jsonb;
begin
  if p_token is null or length(p_token) < 32 then return jsonb_build_object('etat', 'inconnu'); end if;
  select * into l from public.tournee_liens where token = p_token;
  if not found then return jsonb_build_object('etat', 'inconnu'); end if;
  if l.revoque_le is not null then return jsonb_build_object('etat', 'revoque'); end if;
  if l.membre_id is not null and not exists (select 1 from public.tournee_membres where id = l.membre_id) then return jsonb_build_object('etat', 'revoque'); end if;
  select * into t from public.tournees where id = l.tournee_id;
  select * into p from public.tournee_publications where tournee_id = l.tournee_id order by version desc limit 1;
  if not found then return jsonb_build_object('etat', 'non_publie', 'tournee', t.nom); end if;
  c := case when l.membre_id is null then p.contenus -> 'general' else p.contenus -> 'membres' -> (l.membre_id::text) end;
  if c is null then return jsonb_build_object('etat', 'non_concerne', 'tournee', t.nom, 'version', p.version, 'publie_le', p.publie_le); end if;
  if l.rubriques is not null and cardinality(l.rubriques) > 0 then
    c := jsonb_set(c, '{jours}', coalesce((select jsonb_agg((select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(j) as e(k, v) where k in ('date', 'titre') or k = any(l.rubriques))
           order by o) from jsonb_array_elements(c -> 'jours') with ordinality as x(j, o)), '[]'::jsonb));
    if not ('equipe' = any(l.rubriques)) then c := c - 'equipe'; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'titre', a.titre, 'texte', a.texte, 'importante', a.importante, 'le', a.created_at,
           'lue', l.membre_id is not null and a.lectures ? l.membre_id::text) order by a.created_at desc), '[]'::jsonb) into ann
    from public.tournee_annonces a where a.tournee_id = l.tournee_id and (l.membre_id is null or l.membre_id = any(a.destinataires));
  update public.tournee_liens set dernier_acces = now() where id = l.id;
  return jsonb_build_object('etat', 'ok', 'tournee', t.nom, 'version', p.version, 'publie_le', p.publie_le, 'feuille', c, 'annonces', ann);
end $$;
revoke all on function public.route_get(text) from public;
grant execute on function public.route_get(text) to anon, authenticated;

create or replace function public.route_lu(p_token text, p_annonce uuid) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare l public.tournee_liens%rowtype;
begin
  select * into l from public.tournee_liens where token = p_token and revoque_le is null and length(p_token) >= 32;
  if not found or l.membre_id is null then return false; end if;
  update public.tournee_annonces set lectures = lectures || jsonb_build_object(l.membre_id::text, now())
    where id = p_annonce and tournee_id = l.tournee_id and l.membre_id = any(destinataires) and not lectures ? l.membre_id::text;
  return found;
end $$;
revoke all on function public.route_lu(text, uuid) from public;
grant execute on function public.route_lu(text, uuid) to anon, authenticated;

commit;
-- Retour arrière (après export) : drop des tables ci-dessus, de leurs fonctions, de shows.guest_list et de budget_lines.tournee_id / tournee_cle
-- (validation CONVENTIONS §7.8).

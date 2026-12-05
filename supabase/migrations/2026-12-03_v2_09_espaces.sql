-- Chantier v2 — 09 : espaces individuels (cahier des charges du 03/12/2026, §64 à §68). Règles : js/espace-regles.js ; gestion : js/espaces.js ;
-- page personnelle : espace.html (js/espace-page.js) ; invitation : fonction serveur espace-inviter (compte de connexion par mail).
--   espace_comptes   : une personne invitée (adresse = identifiant), ses postes, ses projets, ses ajustements de droits ;
--   espace_dispos    : indisponibilités déclarées ; dispo_demandes / dispo_reponses : demandes de disponibilité et réponses ;
--   espace_modifs    : modifications du dossier administratif (sensibles : à valider) et demandes de correction de l'administration, historique ;
--   prestataire_factures : factures déposées par les personnes payées sur facture (transmise → validée / refusée → réglée).
-- Accès d'une personne : AUCUN accès direct aux tables ; tout passe par les fonctions espace_* (filtrage par le serveur selon les
-- droits du poste réglés par Anthony — même règle que js/espace-regles.js droitsCompte, écrite deux fois). Équipe : is_team().
-- Données sensibles (n° de sécurité sociale, IBAN, BIC, pièces d'identité, permis) jamais renvoyées : « déjà renseigné ».
-- ⚠ Nouvelles tables : en production seulement après validation globale (A9). AUCUNE donnée existante modifiée. Rejouable.
begin;

create table if not exists public.espace_comptes (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  nom text not null, postes text[] not null default '{}', projets uuid[] not null default '{}',
  droits jsonb not null default '{}'::jsonb,           -- {ajouts:[droit], retraits:[droit]}
  employee_id uuid references public.employees(id) on delete set null,
  actif boolean not null default true, invite_le timestamptz, invite_par text, derniere_connexion timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.espace_dispos (
  id uuid primary key default gen_random_uuid(),
  email text not null references public.espace_comptes(email) on delete cascade on update cascade,
  du date not null, au date, etat text not null default 'indisponible' check (etat in ('indisponible', 'disponible')), note text,
  created_at timestamptz not null default now(), check (au is null or au >= du)
);
create table if not exists public.dispo_demandes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null, show_ids uuid[] not null default '{}', dates date[] not null default '{}',
  message text, destinataires text[] not null default '{}', created_by text, created_at timestamptz not null default now(), cloturee boolean not null default false
);
create table if not exists public.dispo_reponses (
  demande_id uuid not null references public.dispo_demandes(id) on delete cascade, email text not null,
  reponse text not null check (reponse in ('disponible', 'confirme', 'indisponible', 'refuse', 'en_attente')), note text, at timestamptz not null default now(),
  primary key (demande_id, email)
);
create table if not exists public.espace_modifs (
  id uuid primary key default gen_random_uuid(),
  email text not null, employee_id uuid references public.employees(id) on delete set null,
  champ text not null, valeur text, sens text not null default 'personne' check (sens in ('personne', 'administration')),
  statut text not null check (statut in ('a_valider', 'appliquee', 'refusee', 'a_corriger', 'corrigee')), motif text,
  traite_par text, traite_le timestamptz, created_by text, created_at timestamptz not null default now()
);
create table if not exists public.prestataire_factures (
  id uuid primary key default gen_random_uuid(),
  email text not null, numero text, date_facture date, montant_ht numeric(12,2), montant_ttc numeric(12,2) not null check (montant_ttc >= 0),
  fichier_path text, fichier_nom text,
  show_id uuid references public.shows(id) on delete set null, tournee_id uuid references public.tournees(id) on delete set null, project_id uuid references public.projects(id) on delete set null,
  statut text not null default 'transmise' check (statut in ('transmise', 'validee', 'refusee', 'reglee')), motif text,
  traite_par text, traite_le timestamptz, reglee_le date, reference_reglement text, budget_line_id uuid references public.budget_lines(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists espace_dispos_email on public.espace_dispos (email);
create index if not exists espace_modifs_email on public.espace_modifs (email);
create index if not exists prestataire_factures_email on public.prestataire_factures (email);

do $$ declare t text; begin
  foreach t in array array['espace_comptes', 'espace_dispos', 'dispo_demandes', 'dispo_reponses', 'espace_modifs', 'prestataire_factures'] loop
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

-- factures : seule l'équipe change le statut (transitions de js/espace-regles.js transitionFacture ; motif pour un refus)
create or replace function public.prestataire_factures_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then new.statut := 'transmise'; new.traite_par := null; new.traite_le := null; return new; end if;
  if new.statut is distinct from old.statut then
    if not (old.statut, new.statut) in (('transmise', 'validee'), ('transmise', 'refusee'), ('validee', 'reglee')) then
      raise exception 'Changement de statut impossible : % → %', old.statut, new.statut using errcode = 'P0001'; end if;
    if new.statut = 'refusee' and nullif(btrim(coalesce(new.motif, '')), '') is null then raise exception 'Motif obligatoire' using errcode = '22023'; end if;
    new.traite_par := auth.jwt() ->> 'email'; new.traite_le := now();
  end if;
  if (new.email, new.montant_ttc, new.fichier_path) is distinct from (old.email, old.montant_ttc, old.fichier_path) then
    raise exception 'Facture déposée : non modifiable (demander une nouvelle facture)' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.prestataire_factures_guard() from public, anon, authenticated;
drop trigger if exists prestataire_factures_guard on public.prestataire_factures;
create trigger prestataire_factures_guard before insert or update on public.prestataire_factures for each row execute function public.prestataire_factures_guard();

-- ───────── droits (même règle que js/espace-regles.js droitsCompte) ─────────
create or replace function public.espace_droits_de(c public.espace_comptes) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare cfg jsonb := coalesce((select value from public.settings where key = 'espace_droits' and jsonb_typeof(value) = 'object'), '{}'::jsonb);
  cles text[] := array['interets', 'options', 'confirmees', 'toutes_dates', 'feuilles', 'horaires', 'transports', 'hebergements', 'contacts', 'documents', 'admin', 'ndf',
                       'invitations', 'annonces', 'disponibilites', 'factures'];
  defaut jsonb := '{"feuilles": true, "horaires": true, "annonces": true, "admin": true, "disponibilites": true, "confirmees": true}';
  d jsonb := '{}'::jsonb; p text; x jsonb; k text;
begin
  foreach k in array cles loop d := d || jsonb_build_object(k, false); end loop;
  foreach p in array coalesce(c.postes, '{}') loop
    x := coalesce(cfg -> p, case when p = 'prestataire' then defaut || '{"factures": true}' else defaut end);
    foreach k in array cles loop if coalesce((x ->> k)::boolean, false) then d := d || jsonb_build_object(k, true); end if; end loop;
  end loop;
  for k in select jsonb_array_elements_text(coalesce(c.droits -> 'ajouts', '[]')) loop if k = any(cles) then d := d || jsonb_build_object(k, true); end if; end loop;
  for k in select jsonb_array_elements_text(coalesce(c.droits -> 'retraits', '[]')) loop if k = any(cles) then d := d || jsonb_build_object(k, false); end if; end loop;
  return d;
end $$;
revoke all on function public.espace_droits_de(public.espace_comptes) from public, anon, authenticated;

/** compte de la personne connectée (actif) ; null sinon */
create or replace function public.espace_compte() returns public.espace_comptes language sql stable security definer set search_path = public, pg_temp as $$
  select * from public.espace_comptes where email = lower(coalesce(auth.jwt() ->> 'email', '')) and actif and coalesce(auth.jwt() ->> 'email', '') <> ''
$$;
revoke all on function public.espace_compte() from public, anon;
grant execute on function public.espace_compte() to authenticated;

-- ───────── lecture : tout l'espace d'une personne, filtré par le serveur ─────────
create or replace function public.espace_donnees() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes; d jsonb; concernees uuid[]; out jsonb; emp public.employees%rowtype; secrets text[] := array['ssn', 'iban', 'bic', 'id_no', 'passport_no', 'licence_no'];
  dossier jsonb := null; feuilles jsonb := '[]'; f jsonb; r record; retirer text[];
begin
  c := public.espace_compte(); if c.email is null then return jsonb_build_object('etat', 'sans_acces'); end if;
  d := public.espace_droits_de(c);
  update public.espace_comptes set derniere_connexion = now() where email = c.email;
  select coalesce(array_agg(distinct s), '{}') into concernees from public.tournees t, unnest(t.show_ids) s
    where exists (select 1 from public.tournee_membres m where m.tournee_id = t.id and lower(m.mail) = c.email);
  -- feuilles de route : dernière version publiée de chaque tournée où la personne est dans l'équipe, rubriques selon ses droits
  retirer := array_remove(array[case when not (d ->> 'horaires')::boolean then 'planning' end, case when not (d ->> 'transports')::boolean then 'transports' end,
    case when not (d ->> 'hebergements')::boolean then 'hebergement' end, case when not (d ->> 'contacts')::boolean then 'contacts_locaux' end,
    case when not (d ->> 'documents')::boolean then 'documents' end], null);
  if (d ->> 'feuilles')::boolean then
    for r in select t.id, t.nom, m.id as membre, p.version, p.publie_le, p.contenus -> 'membres' -> (m.id::text) as fe
      from public.tournee_membres m join public.tournees t on t.id = m.tournee_id
      join lateral (select * from public.tournee_publications where tournee_id = t.id order by version desc limit 1) p on true
      where lower(m.mail) = c.email loop
      if r.fe is null then continue; end if;
      f := jsonb_set(r.fe, '{jours}', coalesce((select jsonb_agg(j - retirer order by o) from jsonb_array_elements(r.fe -> 'jours') with ordinality x(j, o)), '[]'));
      if not (d ->> 'contacts')::boolean then f := f - 'equipe'; end if;
      feuilles := feuilles || jsonb_build_array(jsonb_build_object('tournee_id', r.id, 'tournee', r.nom, 'membre_id', r.membre, 'version', r.version, 'publie_le', r.publie_le, 'feuille', f));
    end loop;
  end if;
  if (d ->> 'admin')::boolean then
    select * into emp from public.employees where id = c.employee_id or (c.employee_id is null and lower(email) = c.email) order by (id = c.employee_id) desc limit 1;
    if emp.id is not null then
      dossier := jsonb_build_object('champs', (select coalesce(jsonb_object_agg(k, case when k = any(secrets) and nullif(v #>> '{}', '') is not null then '"__rempli__"'::jsonb else v end), '{}')
          from jsonb_each(coalesce(emp.info, '{}') || jsonb_strip_nulls(jsonb_build_object('first_name', emp.first_name, 'last_name', emp.last_name, 'email', emp.email, 'phone', emp.phone))) e(k, v)),
        'pieces', (select coalesce(jsonb_agg(jsonb_build_object('kind', x ->> 'kind', 'label', x ->> 'label', 'at', x ->> 'at')), '[]') from jsonb_array_elements(coalesce(emp.docs, '[]')) x),
        'lien_questionnaire', emp.form_token,
        'modifs', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'champ', m.champ, 'sens', m.sens, 'statut', m.statut, 'motif', m.motif, 'le', m.created_at,
            'valeur', case when m.champ = any(secrets) then null else m.valeur end) order by m.created_at desc), '[]') from public.espace_modifs m where m.email = c.email));
    end if;
  end if;
  out := jsonb_build_object('etat', 'ok', 'compte', jsonb_build_object('email', c.email, 'nom', c.nom, 'postes', c.postes), 'droits', d,
    'projets', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.name) order by p.name), '[]') from public.projects p where p.id = any(c.projets)),
    'dates', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'date', s.date, 'lieu', s.venue, 'ville', s.city, 'statut', s.status, 'projet', s.project_id, 'concernee', s.id = any(concernees)) order by s.date), '[]')
      from public.shows s where s.project_id = any(c.projets) and s.archived_at is null and s.date is not null
        and ((s.status like 'Intérêt%' and (d ->> 'interets')::boolean) or (s.status like 'Option%' and (d ->> 'options')::boolean) or (s.status like 'Confirm%' and (d ->> 'confirmees')::boolean))
        and ((d ->> 'toutes_dates')::boolean or s.id = any(concernees))),
    'feuilles', feuilles,
    'annonces', case when (d ->> 'annonces')::boolean then (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'titre', a.titre, 'texte', a.texte, 'importante', a.importante, 'le', a.created_at,
        'lue', a.lectures ? m.id::text, 'tournee', t.nom) order by a.created_at desc), '[]') from public.tournee_annonces a join public.tournee_membres m on m.id = any(a.destinataires) and lower(m.mail) = c.email
        join public.tournees t on t.id = a.tournee_id) else '[]' end,
    'invitations', case when (d ->> 'invitations')::boolean then jsonb_build_object(
        'demandes', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'show_id', g.show_id, 'invite', g.invite_nom || coalesce(' ' || g.invite_prenom, ''), 'nombre', g.nombre, 'statut', g.statut, 'motif', g.motif)), '[]')
          from public.guest_demandes g where g.demandeur in (select m.id::text from public.tournee_membres m where lower(m.mail) = c.email)),
        'representations', (select coalesce(jsonb_agg(jsonb_build_object('show_id', s.id, 'date', s.date, 'lieu', s.venue, 'ville', s.city,
            'verrouillee', coalesce((s.guest_list ->> 'verrouillee')::boolean, false) or (s.guest_list ->> 'date_limite') is not null and current_date > (s.guest_list ->> 'date_limite')::date,
            'date_limite', s.guest_list ->> 'date_limite') order by s.date), '[]') from public.shows s where s.id = any(concernees) and s.date >= current_date)) else null end,
    'dispos', case when (d ->> 'disponibilites')::boolean then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'du', x.du, 'au', x.au, 'etat', x.etat, 'note', x.note) order by x.du), '[]') from public.espace_dispos x where x.email = c.email) else '[]' end,
    'demandes_dispo', case when (d ->> 'disponibilites')::boolean then (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'message', q.message, 'dates', q.dates, 'projet', q.project_id, 'le', q.created_at,
        'reponse', (select to_jsonb(rr) - 'demande_id' - 'email' from public.dispo_reponses rr where rr.demande_id = q.id and rr.email = c.email)) order by q.created_at desc), '[]')
        from public.dispo_demandes q where c.email = any(q.destinataires) and not q.cloturee) else '[]' end,
    'dossier', dossier,
    'ndf', case when (d ->> 'ndf')::boolean then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'date', x.date, 'categorie', x.categorie, 'fournisseur', x.fournisseur, 'lignes_tva', x.lignes_tva,
        'statut_ligne', x.statut_ligne, 'motif_ligne', x.motif_ligne, 'note', (select n.statut from public.ndf_notes n where n.id = x.note_id)) order by x.date desc), '[]') from public.ndf_depenses x where lower(x.personne_email) = c.email) else null end,
    'factures', case when (d ->> 'factures')::boolean then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'numero', x.numero, 'date', x.date_facture, 'montant_ttc', x.montant_ttc, 'statut', x.statut,
        'motif', x.motif, 'reglee_le', x.reglee_le, 'show_id', x.show_id) order by x.created_at desc), '[]') from public.prestataire_factures x where x.email = c.email) else null end);
  return out;
end $$;
revoke all on function public.espace_donnees() from public, anon;
grant execute on function public.espace_donnees() to authenticated;

-- ───────── écritures de la personne (chacune contrôle son droit) ─────────
create or replace function public.espace_droit(k text) returns public.espace_comptes language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes;
begin
  c := public.espace_compte(); if c.email is null then raise exception 'Accès non autorisé' using errcode = '42501'; end if;
  if not coalesce((public.espace_droits_de(c) ->> k)::boolean, false) then raise exception 'Non autorisé pour ce poste' using errcode = '42501'; end if;
  return c;
end $$;
revoke all on function public.espace_droit(text) from public, anon, authenticated;

create or replace function public.espace_dispo(p_du date, p_au date, p_etat text, p_note text, p_supprimer uuid default null) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes := public.espace_droit('disponibilites');
begin
  if p_supprimer is not null then delete from public.espace_dispos where id = p_supprimer and email = c.email; return found; end if;
  if p_du is null or (p_au is not null and p_au < p_du) then raise exception 'Période invalide' using errcode = '22023'; end if;
  insert into public.espace_dispos (email, du, au, etat, note) values (c.email, p_du, p_au, coalesce(p_etat, 'indisponible'), left(p_note, 500)); return true;
end $$;
create or replace function public.espace_dispo_repondre(p_demande uuid, p_reponse text, p_note text) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes := public.espace_droit('disponibilites');
begin
  if not exists (select 1 from public.dispo_demandes where id = p_demande and c.email = any(destinataires) and not cloturee) then raise exception 'Demande introuvable' using errcode = 'P0002'; end if;
  insert into public.dispo_reponses (demande_id, email, reponse, note) values (p_demande, c.email, p_reponse, left(p_note, 500))
    on conflict (demande_id, email) do update set reponse = excluded.reponse, note = excluded.note, at = now();
  return true;
end $$;
create or replace function public.espace_annonce_lue(p_annonce uuid) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes := public.espace_droit('annonces'); m uuid;
begin
  select tm.id into m from public.tournee_annonces a join public.tournee_membres tm on tm.id = any(a.destinataires) and lower(tm.mail) = c.email where a.id = p_annonce limit 1;
  if m is null then return false; end if;
  update public.tournee_annonces set lectures = lectures || jsonb_build_object(m::text, now()) where id = p_annonce and not lectures ? m::text; return true;
end $$;
create or replace function public.espace_invitation(p_show uuid, p_nom text, p_prenom text, p_nombre int, p_acces text) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes := public.espace_droit('invitations'); m uuid; cfg jsonb; deja int; v_id uuid;
begin
  select tm.id into m from public.tournee_membres tm join public.tournees t on t.id = tm.tournee_id where lower(tm.mail) = c.email and p_show = any(t.show_ids) limit 1;
  if m is null then raise exception 'Date non concernée' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p_nom, '')), '') is null then raise exception 'Nom de l''invité à indiquer' using errcode = '22023'; end if;
  select s.guest_list into cfg from public.shows s where s.id = p_show;
  if (cfg -> 'quotas' ->> m::text) is not null then
    select coalesce(sum(nombre), 0) into deja from public.guest_demandes where show_id = p_show and demandeur = m::text and statut <> 'refusee';
    if deja + greatest(1, coalesce(p_nombre, 1)) > (cfg -> 'quotas' ->> m::text)::int then raise exception 'Quota personnel dépassé' using errcode = 'P0001'; end if;
  end if;
  insert into public.guest_demandes (show_id, demandeur, invite_nom, invite_prenom, nombre, acces) values (p_show, m::text, btrim(p_nom), nullif(btrim(coalesce(p_prenom, '')), ''), greatest(1, coalesce(p_nombre, 1)), p_acces)
    returning guest_demandes.id into v_id;   -- garde guest_demandes_guard : liste verrouillée / date limite contrôlées
  return v_id;
end $$;
-- dossier administratif : champ modifiable (liste de js/espace-regles.js CHAMPS_MODIFIABLES) ; sensible → à valider ; sinon appliqué et tracé
create or replace function public.espace_modif(p_champ text, p_valeur text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes := public.espace_droit('admin'); e public.employees%rowtype; v_statut text;
  sensibles text[] := array['email', 'first_name', 'last_name', 'birth_name', 'birth_date', 'birth_city', 'birth_dept', 'birth_country', 'nationality', 'ssn', 'conges_spectacles',
    'iban', 'bic', 'id_no', 'id_issued', 'id_expires', 'passport_no', 'passport_issued', 'passport_expires', 'licence_no'];
  modifiables text[] := array['civility', 'phone', 'address', 'postal_code', 'city', 'country', 'has_licence', 'licence', 'licence_issued', 'licence_expires', 'licence_b_date',
    'sncf_card', 'flying_blue', 'diet'] || sensibles;
begin
  if not (p_champ = any(modifiables)) then raise exception 'Champ non modifiable depuis l''espace' using errcode = '22023'; end if;
  select * into e from public.employees where id = c.employee_id or (c.employee_id is null and lower(email) = c.email) order by (id = c.employee_id) desc limit 1;
  if e.id is null then raise exception 'Aucun dossier administratif rattaché' using errcode = 'P0002'; end if;
  v_statut := case when p_champ = any(sensibles) then 'a_valider' else 'appliquee' end;
  if v_statut = 'appliquee' then
    if p_champ = 'phone' then execute format('update public.employees set %I = $1, updated_at = now() where id = $2', p_champ) using nullif(btrim(p_valeur), ''), e.id;
    else update public.employees set info = coalesce(info, '{}') || jsonb_build_object(p_champ, nullif(btrim(p_valeur), '')), updated_at = now() where id = e.id; end if;
  end if;
  update public.espace_modifs em set statut = 'corrigee', traite_le = now() where em.email = c.email and em.champ = p_champ and em.sens = 'administration' and em.statut = 'a_corriger';
  insert into public.espace_modifs (email, employee_id, champ, valeur, statut, created_by) values (c.email, e.id, p_champ, left(p_valeur, 500), v_statut, c.email);
  return v_statut;
end $$;
create or replace function public.espace_depense(p jsonb) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes := public.espace_droit('ndf'); v_id uuid;
begin
  if (p ->> 'date') is null or (p ->> 'categorie') is null or jsonb_typeof(p -> 'lignes_tva') <> 'array' then raise exception 'Dépense incomplète' using errcode = '22023'; end if;
  if (p ->> 'justificatif_path') is not null and (p ->> 'justificatif_path') not like 'espace:' || auth.uid()::text || '/%' then raise exception 'Justificatif non autorisé' using errcode = '42501'; end if;
  insert into public.ndf_depenses (personne_email, date, categorie, fournisseur, description, lignes_tva, devise, taux_conversion, justificatif_path, justificatif_nom, commentaire)
    values (c.email, (p ->> 'date')::date, p ->> 'categorie', p ->> 'fournisseur', p ->> 'description', p -> 'lignes_tva', coalesce(p ->> 'devise', 'EUR'), (p ->> 'taux_conversion')::numeric,
      p ->> 'justificatif_path', p ->> 'justificatif_nom', p ->> 'commentaire') returning ndf_depenses.id into v_id;
  return v_id;
end $$;
create or replace function public.espace_facture(p jsonb) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes := public.espace_droit('factures'); v_id uuid;
begin
  if (p ->> 'montant_ttc') is null or (p ->> 'fichier_path') is null then raise exception 'Facture et montant TTC à joindre' using errcode = '22023'; end if;
  if (p ->> 'fichier_path') not like 'espace:' || auth.uid()::text || '/%' then raise exception 'Fichier non autorisé' using errcode = '42501'; end if;
  if (p ->> 'show_id') is not null and not exists (select 1 from public.shows where id = (p ->> 'show_id')::uuid and project_id = any(c.projets)) then raise exception 'Date non autorisée' using errcode = '42501'; end if;
  insert into public.prestataire_factures (email, numero, date_facture, montant_ht, montant_ttc, fichier_path, fichier_nom, show_id, project_id)
    values (c.email, p ->> 'numero', (p ->> 'date_facture')::date, (p ->> 'montant_ht')::numeric, (p ->> 'montant_ttc')::numeric, p ->> 'fichier_path', p ->> 'fichier_nom',
      (p ->> 'show_id')::uuid, coalesce((p ->> 'project_id')::uuid, (select project_id from public.shows where id = (p ->> 'show_id')::uuid))) returning prestataire_factures.id into v_id;
  return v_id;
end $$;
do $$ declare f text; begin
  foreach f in array array['espace_dispo(date, date, text, text, uuid)', 'espace_dispo_repondre(uuid, text, text)', 'espace_annonce_lue(uuid)', 'espace_invitation(uuid, text, text, int, text)',
                           'espace_modif(text, text)', 'espace_depense(jsonb)', 'espace_facture(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- validation par l'équipe d'une modification sensible (appliquée au dossier, historique gardé ; valeur secrète effacée de la trace)
create or replace function public.espace_modif_traiter(p_id uuid, p_valider boolean, p_motif text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.espace_modifs%rowtype;
begin
  if not public.is_team() then raise exception 'Réservé à l''équipe' using errcode = '42501'; end if;
  select * into m from public.espace_modifs where id = p_id for update;
  if m.id is null or m.statut <> 'a_valider' then raise exception 'Modification déjà traitée' using errcode = 'P0001'; end if;
  if not p_valider and nullif(btrim(coalesce(p_motif, '')), '') is null then raise exception 'Motif obligatoire' using errcode = '22023'; end if;
  if p_valider then
    if m.champ in ('first_name', 'last_name', 'email') then execute format('update public.employees set %I = $1, updated_at = now() where id = $2', m.champ) using nullif(btrim(m.valeur), ''), m.employee_id;
    else update public.employees set info = coalesce(info, '{}') || jsonb_build_object(m.champ, nullif(btrim(m.valeur), '')), updated_at = now() where id = m.employee_id; end if;
  end if;
  update public.espace_modifs set statut = case when p_valider then 'appliquee' else 'refusee' end, motif = p_motif, traite_par = auth.jwt() ->> 'email', traite_le = now(),
    valeur = case when champ in ('ssn', 'iban', 'bic', 'id_no', 'passport_no', 'licence_no') then null else valeur end where id = p_id;
  return case when p_valider then 'appliquee' else 'refusee' end;
end $$;
revoke all on function public.espace_modif_traiter(uuid, boolean, text) from public, anon;
grant execute on function public.espace_modif_traiter(uuid, boolean, text) to authenticated;

-- stockage : dossier « espace/<identifiant du compte> » ; dépôt et lecture par la personne pour SON dossier seulement ; équipe : tout
insert into storage.buckets (id, name, public) values ('espace', 'espace', false) on conflict (id) do nothing;
do $$ begin
  drop policy if exists espace_personne_depot on storage.objects;
  create policy espace_personne_depot on storage.objects for insert to authenticated
    with check (bucket_id = 'espace' and (storage.foldername(name))[1] = auth.uid()::text and (public.espace_compte()).email is not null);
  drop policy if exists espace_personne_lecture on storage.objects;
  create policy espace_personne_lecture on storage.objects for select to authenticated
    using (bucket_id = 'espace' and (storage.foldername(name))[1] = auth.uid()::text and (public.espace_compte()).email is not null);
  drop policy if exists espace_equipe on storage.objects;
  create policy espace_equipe on storage.objects for all to authenticated using (bucket_id = 'espace' and public.is_team()) with check (bucket_id = 'espace' and public.is_team());
end $$;

commit;
-- Retour arrière (après export) : drop des six tables, des fonctions espace_* et des règles du stockage « espace » (validation CONVENTIONS §7.8).

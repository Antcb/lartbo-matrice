-- Chantier v2 — 16 : décisions d'Anthony du 04/12/2026 sur les droits (A30, A31, A33, A34 et comptes sans profil).
--   Profils : un compte de l'équipe SANS profil n'a plus AUCUN droit (il en avait tous) ; les comptes existants reçoivent
--             explicitement le profil « Administrateur » (accès identique à aujourd'hui, aucune coupure).
--   A30 : droit « Éléments sans projet » (sans_projet) dans chaque profil : un profil limité à des projets ne voit un élément
--         rattaché à aucun projet que s'il a ce droit ; les informations financières et administratives restent soumises à leur
--         propre accès (aucun accès implicite).
--   A31 : confirmer une date = droit « Booking › Valider » ; les lignes de facturation sont créées par la base (déclencheur
--         existant shows_confirmed, inchangé) sans aucun accès financier ; le budget type et le mail de confirmation (qui contient
--         le cachet) sont mis en attente pour une personne qui a l'accès financier (notification sans montant).
--   A33 : notes de frais lisibles par la personne concernée, les valideurs et l'accès financier seulement ; aucune notification
--         ne contient de montant ; historique des notes de frais réservé aux mêmes personnes.
--   A34 : habilitation « Paramètres opérationnels » (module parametres) pour les réglages opérationnels (prix du carburant,
--         véhicules, départ habituel des trajets) sans le droit sur tous les Réglages ; facture de prestataire : projet limité aux
--         projets de l'espace.
-- ⚠ Environnement isolé seulement (aucune autorisation de mise en production au 04/12/2026). Aucune donnée existante modifiée hors
--   l'attribution explicite du profil Administrateur aux comptes de l'équipe (même accès qu'avant). Rejouable.
begin;

-- ───────── Comptes sans profil : aucun droit ; A30 : sans_projet ─────────
create or replace function public.mes_droits() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); u public.utilisateur_profils; p public.profils; mods jsonb := '{}'; k text; acts text[]; aj jsonb;
begin
  if me = '' then return null; end if;   -- aucune session (fonctions serveur, tâches planifiées) : non concerné
  select * into u from public.utilisateur_profils where email = me;
  if u.email is null or u.profil_id is null then   -- (04/12) compte sans profil : AUCUN droit
    return jsonb_build_object('modules', '{}'::jsonb, 'financier', false, 'administratif', false, 'projets', '[]'::jsonb, 'sans_projet', false, 'profil', null);
  end if;
  select * into p from public.profils where id = u.profil_id; aj := coalesce(u.ajustements, '{}');
  for k in select jsonb_object_keys(coalesce(p.droits -> 'modules', '{}')) union select jsonb_object_keys(coalesce(aj -> 'ajouts', '{}')) loop
    select coalesce(array_agg(x), '{}') into acts from (
      select jsonb_array_elements_text(coalesce(p.droits -> 'modules' -> k, '[]')) x union select jsonb_array_elements_text(coalesce(aj -> 'ajouts' -> k, '[]'))
      except select jsonb_array_elements_text(coalesce(aj -> 'retraits' -> k, '[]'))) s;
    if not ('consultation' = any(acts)) then acts := '{}'; end if;
    mods := mods || jsonb_build_object(k, to_jsonb(acts));
  end loop;
  return jsonb_build_object('modules', mods,
    'financier', coalesce((aj ->> 'financier')::boolean, (p.droits ->> 'financier')::boolean, false),
    'administratif', coalesce((aj ->> 'administratif')::boolean, (p.droits ->> 'administratif')::boolean, false),
    'projets', coalesce(aj -> 'projets', p.droits -> 'projets'),
    'sans_projet', coalesce((aj ->> 'sans_projet')::boolean, (p.droits ->> 'sans_projet')::boolean, false), 'profil', p.nom);
end $$;
-- droit() : null (aucune session) = non concerné, comme avant
create or replace function public.projets_ok(p_projet uuid, p_projets uuid[] default null) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m uuid[] := public.mes_projets(); l uuid[] := array_remove(coalesce(p_projets, '{}') || p_projet, null);
begin
  if m is null then return true; end if;                       -- profil sans limite de projets
  if cardinality(l) = 0 then return coalesce((public.mes_droits() ->> 'sans_projet')::boolean, false); end if;   -- A30
  return l && m;
end $$;

-- Profil Administrateur explicite (tous les modules, toutes les actions, accès financier et administratif, éléments sans projet)
do $$ declare v_id uuid; mods jsonb := '{}'; k text; begin
  foreach k in array array['booking', 'production', 'finances', 'billetterie', 'communication', 'contacts', 'projets', 'taches', 'mails', 'salaries', 'tournees', 'frais',
                           'espaces', 'reglages', 'parametres', 'historique'] loop
    mods := mods || jsonb_build_object(k, '["consultation", "creation", "modification", "suppression", "import", "export", "validation"]'::jsonb);
  end loop;
  select id into v_id from public.profils where cle = 'administrateur' order by created_at limit 1;
  if v_id is null then
    insert into public.profils (cle, nom, droits) values ('administrateur', 'Administrateur',
      jsonb_build_object('modules', mods, 'financier', true, 'administratif', true, 'projets', null, 'sans_projet', true)) returning id into v_id;
  else   -- profil existant : il reçoit le nouveau module « parametres » et les éléments sans projet, rien ne lui est retiré
    update public.profils set droits = jsonb_set(jsonb_set(droits, '{modules,parametres}', mods -> 'parametres', true), '{sans_projet}', 'true'::jsonb, true) where id = v_id;
  end if;
  -- comptes de l'équipe sans profil : profil Administrateur (accès d'aujourd'hui conservé)
  if to_regclass('public.app_users') is not null then
    insert into public.utilisateur_profils (email, profil_id)
      select lower(a.email), v_id from public.app_users a where a.email is not null
      on conflict (email) do update set profil_id = excluded.profil_id where public.utilisateur_profils.profil_id is null;
  end if;
end $$;

-- ───────── A31 : confirmer une date = Booking › Valider ; suite financière mise en attente ─────────
alter table public.shows add column if not exists confirmation_a_finaliser boolean not null default false;
comment on column public.shows.confirmation_a_finaliser is 'Date confirmée par une personne sans accès financier : budget type et mail de confirmation à faire par une personne qui a l''accès financier (v2_16, A31)';
create or replace function public.shows_confirmer_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if auth.jwt() ->> 'email' is null then return new; end if;   -- fonctions serveur et tâches planifiées : non concernées
  if coalesce(new.status, '') like 'Confirmée%' and (tg_op = 'INSERT' or coalesce(old.status, '') not like 'Confirmée%')
     and not public.droit('booking', 'validation') then
    raise exception 'Confirmer une date demande le droit « Booking › Valider »' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and new.confirmation_a_finaliser and not old.confirmation_a_finaliser then
    perform public.notifier('confirmation_a_finaliser', 'confirm:' || new.id, 'Date confirmée : conditions et mail de confirmation à finaliser',
      coalesce(new.venue, 'date') || coalesce(' · ' || new.city, '') || coalesce(' · ' || to_char(new.date, 'DD/MM/YYYY'), ''), new.id, new.project_id);
  end if;
  return new;
end $$;
revoke all on function public.shows_confirmer_guard() from public, anon, authenticated;
drop trigger if exists shows_confirmer_guard on public.shows;
create trigger shows_confirmer_guard before insert or update on public.shows for each row execute function public.shows_confirmer_guard();
-- notifier() est réservé au serveur : le déclencheur ci-dessus l'appelle avec les droits de son propriétaire
alter function public.shows_confirmer_guard() security definer;

-- ───────── A33 : notes de frais ─────────
do $$ declare t text; op text; acts text[] := array['consultation', 'creation', 'modification', 'suppression']; ops text[] := array['select', 'insert', 'update', 'delete']; i int; portee text; cond text;
begin
  foreach t in array array['ndf_notes', 'ndf_depenses', 'ndf_avances'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    select string_agg(x, ' and ') into portee from (
      select 'public.projets_ok(project_id)' x from information_schema.columns c where c.table_schema = 'public' and c.table_name = t and c.column_name = 'project_id'
      union all select case c.column_name when 'show_id' then 'public.show_ok(show_id)' when 'tournee_id' then 'public.tournee_ok(tournee_id)' when 'note_id' then 'public.note_ok(note_id)' end
        from information_schema.columns c where c.table_schema = 'public' and c.table_name = t and c.column_name in ('show_id', 'tournee_id', 'note_id')) y;
    for i in 1..4 loop
      op := ops[i];
      -- la personne concernée (ses propres lignes) OU le droit Notes de frais avec l'accès financier ou la qualité de valideur
      cond := '(lower(coalesce(personne_email, '''')) = lower(coalesce(auth.jwt() ->> ''email'', ''-'')) or ('
        || format('(select public.droit(%L, %L))', 'frais', acts[i]) || ' and ((select public.droit_transversal(''financier'')) or (select public.ndf_valideur()))'
        || case when portee is not null then ' and ((select public.mes_projets()) is null or ' || portee || ')' else '' end || '))';
      execute format('drop policy if exists droits_%s on public.%I', op, t);
      execute format('create policy droits_%s on public.%I as restrictive for %s to authenticated %s', op, t, op,
        case op when 'insert' then 'with check (' || cond || ')' when 'update' then 'using (' || cond || ') with check (' || cond || ')' else 'using (' || cond || ')' end);
    end loop;
  end loop;
end $$;
-- notifications sans montant (factures de prestataires) ; même définition qu'en v2_15 pour le reste
create or replace function public.notif_v2() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  case tg_table_name
    when 'ndf_notes' then
      if tg_op = 'UPDATE' and new.statut is distinct from old.statut and new.statut <> 'brouillon' then
        perform public.notifier('ndf_' || new.statut, 'ndf:' || new.id || ':' || new.statut || ':' || jsonb_array_length(new.historique),
          'Note de frais ' || replace(new.statut, '_', ' '), coalesce(new.libelle, '') || ' · ' || coalesce(new.personne_email, 'salarié') || coalesce(' · motif : ' || new.motif, ''), null, new.project_id); end if;
    when 'prestataire_factures' then perform public.notifier('prestataire_facture', 'presta:' || new.id, 'Facture de prestataire à valider',
      new.email || coalesce(' · facture ' || new.numero, ''), new.show_id, new.project_id);   -- A33 : aucun montant
    when 'espace_modifs' then if new.statut = 'a_valider' then perform public.notifier('espace_modif', 'modif:' || new.id, 'Modification de dossier à valider', new.email || ' · ' || new.champ); end if;
    when 'dispo_reponses' then perform public.notifier('dispo_reponse', 'dispo:' || new.demande_id || ':' || new.email || ':' || new.reponse, 'Réponse de disponibilité', new.email || ' : ' || new.reponse);
    when 'espace_dispos' then if new.etat = 'indisponible' then perform public.notifier('dispo_indispo', 'indispo:' || new.id, 'Indisponibilité déclarée', new.email || ' · du ' || new.du || coalesce(' au ' || new.au, '')); end if;
    when 'guest_demandes' then perform public.notifier('guest_demande', 'guest:' || new.id, 'Demande d''invitation', new.invite_nom || ' · ' || new.nombre || ' place(s)', new.show_id);
    when 'tournee_publications' then perform public.notifier('tournee_publication', 'tpub:' || new.tournee_id || ':' || new.version, 'Feuille de route publiée', 'version ' || new.version);
    when 'tournee_annonces' then if new.importante then perform public.notifier('tournee_annonce', 'tann:' || new.id, 'Annonce importante : ' || new.titre, coalesce(new.texte, '')); end if;
  end case;
  return null;
end $$;
revoke all on function public.notif_v2() from public, anon, authenticated;
-- historique : les lignes des notes de frais et des factures de prestataires ne sont lisibles qu'avec l'accès financier ou par un valideur
drop policy if exists lecture on public.journal_modifs;
create policy lecture on public.journal_modifs for select to authenticated using (public.is_team() and (select public.droit('historique', 'consultation'))
  and (table_name not in ('ndf_notes', 'ndf_depenses', 'ndf_avances', 'prestataire_factures') or (select public.droit_transversal('financier')) or (select public.ndf_valideur())));

-- ───────── A34 : paramètres opérationnels ─────────
create or replace function public.reglage_operationnel(p_key text) returns boolean language sql immutable as $$
  select p_key in ('fuel_prices', 'vehicles', 'trajet_depart')
$$;
do $$ declare o text; c text := '((select public.droit(''reglages'', ''modification'')) and (not public.reglage_sensible(key) or (select public.est_admin())))'
  || ' or (public.reglage_operationnel(key) and (select public.droit(''parametres'', ''modification'')))'; begin
  foreach o in array array['insert', 'update', 'delete'] loop
    execute format('drop policy if exists droits_%s on public.settings', o);
    execute format('create policy droits_%s on public.settings as restrictive for %s to authenticated %s', o, o,
      case o when 'insert' then 'with check (' || c || ')' when 'update' then 'using (' || c || ') with check (' || c || ')' else 'using (' || c || ')' end);
  end loop;
end $$;
-- facture de prestataire déposée depuis un espace : projet limité aux projets de l'espace (même sans date)
create or replace function public.espace_facture(p jsonb) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.espace_comptes := public.espace_droit('factures'); v_id uuid; v_projet uuid;
begin
  if (p ->> 'montant_ttc') is null or (p ->> 'fichier_path') is null then raise exception 'Facture et montant TTC à joindre' using errcode = '22023'; end if;
  if (p ->> 'fichier_path') not like 'espace:' || auth.uid()::text || '/%' then raise exception 'Fichier non autorisé' using errcode = '42501'; end if;
  if (p ->> 'show_id') is not null and not exists (select 1 from public.shows where id = (p ->> 'show_id')::uuid and project_id = any(c.projets)) then raise exception 'Date non autorisée' using errcode = '42501'; end if;
  v_projet := coalesce((p ->> 'project_id')::uuid, (select project_id from public.shows where id = (p ->> 'show_id')::uuid));
  if v_projet is not null and not (v_projet = any(c.projets)) then raise exception 'Projet non autorisé' using errcode = '42501'; end if;   -- A34
  insert into public.prestataire_factures (email, numero, date_facture, montant_ht, montant_ttc, fichier_path, fichier_nom, show_id, project_id)
    values (c.email, p ->> 'numero', (p ->> 'date_facture')::date, (p ->> 'montant_ht')::numeric, (p ->> 'montant_ttc')::numeric, p ->> 'fichier_path', p ->> 'fichier_nom',
      (p ->> 'show_id')::uuid, v_projet) returning prestataire_factures.id into v_id;
  return v_id;
end $$;
revoke all on function public.espace_facture(jsonb) from public, anon;
grant execute on function public.espace_facture(jsonb) to authenticated;
commit;
-- Retour arrière : recréer mes_droits / projets_ok / notif_v2 / espace_facture et les règles de settings, ndf_* et journal_modifs
-- depuis v2_10, v2_15 et v2_09 ; supprimer le déclencheur shows_confirmer_guard ; la colonne shows.confirmation_a_finaliser et les
-- attributions du profil Administrateur peuvent rester (sans effet avec l'ancienne définition de mes_droits).

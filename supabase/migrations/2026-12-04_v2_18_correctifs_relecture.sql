-- Chantier v2 — 18 : corrections de la relecture indépendante du 04/12/2026 (commit 8abf865). Fonctions et règles seulement ;
-- AUCUNE table créée, AUCUNE donnée existante modifiée (une colonne ajoutée vide : aucune). Rejouable. À appliquer après v2_17.
--   B1 : tables du chantier v2 qui n'avaient que la règle d'équipe (team_all) : droits des profils appliqués aussi —
--        feuilles de route publiées et liens privés (Tour Management + accès FINANCIER : la vision générale contient les finances),
--        annonces, régimes (Tour Management + accès administratif), disponibilités et demandes (Espaces), liens et file d'agenda
--        (Booking), campagnes (Communication) ; notifications : réservées aux comptes qui ont un profil (un compte sans profil n'a aucun droit) ;
--   B2 : une dépense ne s'ajoute (ni ne se déplace) dans une note que si la note est à la même personne et encore modifiable
--        (brouillon ou à corriger) — sauf valideur des notes de frais ;
--   facultatifs : envoi programmé (aucun changement d'état après l'heure ; envoi interrompu signalé, jamais renvoyé seul) ;
--        « confirmation à finaliser » levée seulement par un compte avec l'accès financier (A31).
begin;

-- ───────── B1 : règles RESTRICTIVES (même modèle que v2_10 : droit du module, accès transversal, portée projet) ─────────
do $$ declare r record; ops text[] := array['select', 'insert', 'update', 'delete']; acts text[] := array['consultation', 'creation', 'modification', 'suppression']; i int; cond text; portee text;
begin
  for r in select * from (values
    ('tournee_publications', 'tournees', 'financier'), ('tournee_liens', 'tournees', 'financier'), ('tournee_annonces', 'tournees', null),
    ('tournee_regimes', 'tournees', 'administratif'), ('espace_dispos', 'espaces', null), ('dispo_demandes', 'espaces', null), ('dispo_reponses', 'espaces', null),
    ('agenda_liens', 'booking', null), ('agenda_file', 'booking', null), ('campagnes_selections', 'communication', null), ('campagnes_lettres', 'communication', null)) v(t, module, transversal) loop
    if to_regclass('public.' || r.t) is null then continue; end if;
    select string_agg(x, ' and ') into portee from (
      select 'public.projets_ok(project_id)' x from information_schema.columns c where c.table_schema = 'public' and c.table_name = r.t and c.column_name = 'project_id'
      union all select case c.column_name when 'show_id' then 'public.show_ok(show_id)' when 'tournee_id' then 'public.tournee_ok(tournee_id)' end
        from information_schema.columns c where c.table_schema = 'public' and c.table_name = r.t and c.column_name in ('show_id', 'tournee_id')) y;
    for i in 1..4 loop
      cond := format('(select public.droit(%L, %L))', r.module, acts[i])
        || case when r.transversal is not null then format(' and (select public.droit_transversal(%L))', r.transversal) else '' end
        || case when portee is not null then ' and ((select public.mes_projets()) is null or ' || portee || ')' else '' end;
      execute format('drop policy if exists droits_%s on public.%I', ops[i], r.t);
      execute format('create policy droits_%s on public.%I as restrictive for %s to authenticated %s', ops[i], r.t, ops[i],
        case when ops[i] = 'insert' then 'with check (' || cond || ')' when ops[i] = 'update' then 'using (' || cond || ') with check (' || cond || ')' else 'using (' || cond || ')' end);
    end loop;
  end loop;
end $$;
-- notifications : un compte sans profil ne voit rien (comptes avec un profil : inchangé)
create or replace function public.a_un_profil() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select d is null or (d ->> 'profil') is not null from (select public.mes_droits() d) x
$$;
revoke all on function public.a_un_profil() from public, anon; grant execute on function public.a_un_profil() to authenticated;
do $$ declare o text; begin
  if to_regclass('public.notifications') is null then return; end if;
  foreach o in array array['select', 'insert', 'update', 'delete'] loop
    execute format('drop policy if exists droits_%s on public.notifications', o);
    execute format('create policy droits_%s on public.notifications as restrictive for %s to authenticated %s', o, o,
      case o when 'insert' then 'with check ((select public.a_un_profil()))' when 'update' then 'using ((select public.a_un_profil())) with check ((select public.a_un_profil()))' else 'using ((select public.a_un_profil()))' end);
  end loop;
end $$;

-- ───────── B2 : une dépense dans la note d'une autre personne ou dans une note transmise : refusée ─────────
create or replace function public.ndf_note_etat(p_note uuid) returns table (personne_email text, employee_id uuid, statut text)
language sql stable security definer set search_path = public, pg_temp as $$ select lower(personne_email), employee_id, statut from public.ndf_notes where id = p_note $$;
revoke all on function public.ndf_note_etat(uuid) from public, anon; grant execute on function public.ndf_note_etat(uuid) to authenticated;
create or replace function public.ndf_depenses_note_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare n record;
begin
  if current_user not in ('authenticated', 'anon') or new.note_id is null then return new; end if;   -- serveur : non concerné ; dépense hors note : libre
  if tg_op = 'UPDATE' and new.note_id is not distinct from old.note_id and new.personne_email is not distinct from old.personne_email
     and new.employee_id is not distinct from old.employee_id then return new; end if;                -- ni note ni personne changées : règles existantes
  select * into n from public.ndf_note_etat(new.note_id);
  if not found then raise exception 'Note de frais introuvable' using errcode = '42501'; end if;
  if public.ndf_valideur() then return new; end if;                                                    -- valideur : règles de v2_07
  if coalesce(n.personne_email, '') <> lower(coalesce(new.personne_email, '')) or n.employee_id is distinct from new.employee_id then
    raise exception 'Une dépense ne s''ajoute qu''à une note de la même personne' using errcode = '42501'; end if;
  if n.statut not in ('brouillon', 'a_corriger') then
    raise exception 'Note transmise ou validée : on n''y ajoute plus de dépense' using errcode = '42501'; end if;
  return new;
end $$;
revoke all on function public.ndf_depenses_note_guard() from public, anon, authenticated;
drop trigger if exists ndf_depenses_note_guard on public.ndf_depenses;
create trigger ndf_depenses_note_guard before insert or update on public.ndf_depenses for each row execute function public.ndf_depenses_note_guard();

-- ───────── Envoi programmé : aucun changement d'état après l'heure ; envoi interrompu signalé (jamais renvoyé automatiquement) ─────────
create or replace function public.mail_brouillons_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare equipe boolean := current_user in ('authenticated', 'anon');   -- rôle de la requête (la fonction n'est pas « security definer »)
begin
  if equipe and tg_op = 'UPDATE' and new.version <= old.version then   -- serveur (rôle service) : met à jour l'état d'envoi sans version
    raise exception 'Brouillon modifié ailleurs entre-temps (version %)', old.version using errcode = '40001'; end if;
  if equipe then
    if tg_op = 'UPDATE' and old.envoi_etat in ('envoi', 'envoye') then raise exception 'Mail déjà parti : il ne se modifie plus'; end if;
    if tg_op = 'UPDATE' and old.envoi_etat = 'programme' and old.envoyer_le <= now() and new.envoi_etat is distinct from old.envoi_etat then
      raise exception 'Trop tard : l''envoi est en cours'; end if;
    if new.envoi_etat in ('envoi', 'envoye', 'erreur') and (tg_op = 'INSERT' or new.envoi_etat is distinct from old.envoi_etat) then
      raise exception 'État d''envoi réservé au serveur'; end if;
    if new.envoi_etat = 'programme' then
      if new.envoyer_le is null or new.envoyer_le <= now() + interval '1 minute' then raise exception 'Heure d''envoi programmé : au moins une minute dans le futur'; end if;
      if new.compte_id is null or not public.mail_compte_acces('compte:' || new.compte_id) then raise exception 'Envoi programmé : compte de messagerie non autorisé'; end if;
    end if;
  end if;
  new.updated_at := now(); return new;
end $$;
revoke all on function public.mail_brouillons_guard() from public, anon, authenticated;
create or replace function public.mail_envois_dus(p_max int default 20) returns setof public.mail_brouillons
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- envoi commencé il y a plus de 15 minutes sans réponse du serveur : signalé, JAMAIS renvoyé (il est peut-être parti)
  update public.mail_brouillons set envoi_etat = 'erreur', envoi_erreur = 'Envoi interrompu : vérifie le dossier « Envoyés » avant de reprogrammer'
   where envoi_etat = 'envoi' and updated_at < now() - interval '15 minutes';
  return query update public.mail_brouillons b set envoi_etat = 'envoi'
   where b.id in (select id from public.mail_brouillons where envoi_etat = 'programme' and envoyer_le <= now() order by envoyer_le limit greatest(1, least(p_max, 50)) for update skip locked)
  returning b.*;
end $$;
revoke all on function public.mail_envois_dus(int) from public, anon, authenticated;

-- ───────── A31 : « confirmation à finaliser » levée seulement avec l'accès financier ─────────
create or replace function public.shows_confirmer_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if auth.jwt() ->> 'email' is null then return new; end if;   -- fonctions serveur et tâches planifiées : non concernées
  if coalesce(new.status, '') like 'Confirmée%' and (tg_op = 'INSERT' or coalesce(old.status, '') not like 'Confirmée%')
     and not public.droit('booking', 'validation') then
    raise exception 'Confirmer une date demande le droit « Booking › Valider »' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and old.confirmation_a_finaliser and not new.confirmation_a_finaliser and not public.droit_transversal('financier') then
    raise exception 'Seul un compte avec l''accès financier finalise une confirmation' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and new.confirmation_a_finaliser and not old.confirmation_a_finaliser then
    perform public.notifier('confirmation_a_finaliser', 'confirm:' || new.id, 'Date confirmée : conditions et mail de confirmation à finaliser',
      coalesce(new.venue, 'date') || coalesce(' · ' || new.city, '') || coalesce(' · ' || to_char(new.date, 'DD/MM/YYYY'), ''), new.id, new.project_id);
  end if;
  return new;
end $$;
revoke all on function public.shows_confirmer_guard() from public, anon, authenticated;
alter function public.shows_confirmer_guard() security definer;
commit;
-- Retour arrière : drop policy droits_* sur les tables listées en B1 et sur notifications (sans perte) ; drop trigger ndf_depenses_note_guard ;
-- fonctions mail_brouillons_guard, mail_envois_dus et shows_confirmer_guard recréées depuis v2_17 / v2_16.

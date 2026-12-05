-- Chantier v2 — 15 : notifications des nouveaux modules (cahier des charges du 03/12/2026, §82). MÊME liste de catégories que
-- js/notif-categories.js et apps-script/Code.gs (NOTIF_CATS_), comparées par tests/static/notif-categories.mjs (dernière définition).
-- Réutilise la table notifications (dedupe_key unique : jamais de doublon) et les préférences v1.82 / v2_06 (canal, fréquence, coupures).
-- Désactiver une catégorie ne supprime jamais une tâche, une échéance, une donnée ni un automatisme. Rejouable.
begin;
create or replace function public.notif_categories_desactivables() returns text[] language sql immutable set search_path = public as $$
  select array['contrats_confirmer', 'contrats_envoyer', 'contrats_signer', 'relances_prospection', 'reponses_mails', 'echeances_admin',
               'echeances_fin', 'rappels_production', 'formulaires', 'tournees', 'disponibilites', 'invitations', 'notes_frais', 'validations']::text[]
$$;
create or replace function public.notifier(p_kind text, p_cle text, p_titre text, p_texte text, p_show uuid default null, p_projet uuid default null) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.notifications (kind, dedupe_key, title, body, show_id, project_id) values (p_kind, p_cle, left(p_titre, 200), left(p_texte, 500), p_show, p_projet)
  on conflict (dedupe_key) do nothing
$$;
revoke all on function public.notifier(text, text, text, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.notif_v2() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  case tg_table_name
    when 'ndf_notes' then
      if tg_op = 'UPDATE' and new.statut is distinct from old.statut and new.statut <> 'brouillon' then
        perform public.notifier('ndf_' || new.statut, 'ndf:' || new.id || ':' || new.statut || ':' || jsonb_array_length(new.historique),
          'Note de frais ' || replace(new.statut, '_', ' '), coalesce(new.libelle, '') || ' · ' || coalesce(new.personne_email, 'salarié') || coalesce(' · motif : ' || new.motif, ''), null, new.project_id); end if;
    when 'prestataire_factures' then perform public.notifier('prestataire_facture', 'presta:' || new.id, 'Facture de prestataire à valider', new.email || ' · ' || new.montant_ttc || ' € TTC', new.show_id, new.project_id);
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
do $$ declare t text; begin
  foreach t in array array['ndf_notes', 'prestataire_factures', 'espace_modifs', 'dispo_reponses', 'espace_dispos', 'guest_demandes', 'tournee_publications', 'tournee_annonces'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists notif_v2 on public.%I', t);
    execute format('create trigger notif_v2 after insert or update on public.%I for each row execute function public.notif_v2()', t);
  end loop;
end $$;
-- rappels datés (à appeler par la tâche planifiée existante, après generate_reminders) : carnets ATA, départs dans les 24 h
create or replace function public.rappels_v2() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := 0; r record;
begin
  for r in select * from public.ata_carnets where restitue_le is null and valide_jusqu is not null and valide_jusqu <= current_date + 30 loop
    perform public.notifier('ata_echeance', 'ata:' || r.id || ':' || case when r.valide_jusqu < current_date then 'expire' else 'proche' end,
      case when r.valide_jusqu < current_date then 'Carnet ATA expiré' else 'Carnet ATA proche de son échéance' end, coalesce(r.numero, 'carnet') || ' · ' || r.valide_jusqu, null, r.project_id); n := n + 1;
  end loop;
  for r in select e.*, t.nom as tnom from public.tournee_evenements e join public.tournees t on t.id = e.tournee_id
     where e.type in ('depart', 'vol', 'train') and e.date between current_date and current_date + 1 and e.debut is not null loop
    perform public.notifier('tournee_depart', 'depart:' || r.id || ':' || r.date, 'Départ : ' || coalesce(r.nom, r.type), r.tnom || ' · ' || r.date); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.rappels_v2() from public, anon, authenticated;
commit;

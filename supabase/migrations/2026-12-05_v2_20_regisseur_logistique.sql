-- Chantier v2 — 20 : §9 des consignes du 05/12/2026 — « un régisseur consulte la logistique autorisée SANS accès financier général ».
-- À appliquer après v2_19. Rejouable. Aucune suppression de table ni de colonne. Tables v2 absentes de la production au 05/12/2026
-- (vérifié en lecture seule : to_regclass('public.tournee_transports') = null) : la copie des coûts ci-dessous ne touche aucune donnée réelle.
--   S1 : les MONTANTS de la logistique (coût d'un déplacement, coûts prévu / réel d'un hébergement, montant d'un repas / per diem) quittent
--        les tables logistiques pour une table dédiée « tournee_couts », lisible et modifiable seulement avec le module Tour Management
--        ET l'accès financier ; les colonnes d'origine restent (jamais supprimées) mais n'acceptent plus de montant (garde) ;
--   S2 : feuilles de route publiées : un compte du module Tour Management SANS accès financier peut publier (le contenu publié est construit
--        à partir de ce qu'il voit : sans montants) et lire les versions publiées SANS leurs rubriques financières (fonction dédiée) ;
--        numéro de version calculé par le serveur sur TOUTES les versions (fonction du serveur : plus de doublon de numéro) ;
--   S3 : liens privés : un compte du module crée et gère les liens « par personne » ; le lien « vision générale » (qui contient les
--        finances) reste réservé à l'accès financier.
begin;

-- ───────── S1 : table des coûts ─────────
create table if not exists public.tournee_couts (
  id uuid primary key default gen_random_uuid(),
  tournee_id uuid not null references public.tournees(id) on delete cascade,
  objet text not null check (objet in ('transport', 'hebergement', 'repas')),
  objet_id uuid not null,
  cout numeric(12,2), cout_prevu numeric(12,2), cout_reel numeric(12,2), montant numeric(10,2) check (montant is null or montant >= 0),
  org_id uuid not null default public.org_courante() references public.organisations(id),
  updated_at timestamptz not null default now(),
  unique (objet, objet_id)
);
alter table public.tournee_couts enable row level security;
drop policy if exists team_all on public.tournee_couts;
create policy team_all on public.tournee_couts for all to authenticated using (public.is_team()) with check (public.is_team());
revoke all on public.tournee_couts from anon; revoke truncate on public.tournee_couts from authenticated;
do $$ declare o text; a text; i int; ops text[] := array['select', 'insert', 'update', 'delete']; acts text[] := array['consultation', 'creation', 'modification', 'suppression']; cond text;
begin
  for i in 1..4 loop
    cond := format('(select public.droit(%L, %L)) and (select public.droit_transversal(%L)) and ((select public.mes_projets()) is null or public.tournee_ok(tournee_id))', 'tournees', acts[i], 'financier');
    execute format('drop policy if exists droits_%s on public.tournee_couts', ops[i]);
    execute format('create policy droits_%s on public.tournee_couts as restrictive for %s to authenticated %s', ops[i], ops[i],
      case when ops[i] = 'insert' then 'with check (' || cond || ')' when ops[i] = 'update' then 'using (' || cond || ') with check (' || cond || ')' else 'using (' || cond || ')' end);
  end loop;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tournee_couts') then
    alter publication supabase_realtime add table public.tournee_couts;
  end if;
end $$;
-- historique (relecture du 05/12/2026) : les lignes des tables réservées à l'accès financier (montants de tournée compris) ou à l'accès
-- administratif ne sont lisibles qu'avec cet accès (ou par un valideur des notes de frais pour les notes) — même règle que les tables elles-mêmes
drop policy if exists lecture on public.journal_modifs;
create policy lecture on public.journal_modifs for select to authenticated using (public.is_team() and (select public.droit('historique', 'consultation'))
  and (table_name not in ('ndf_notes', 'ndf_depenses', 'ndf_avances', 'prestataire_factures', 'budget_lines', 'show_payments', 'reglements', 'commission_transfers',
       'facture_corrections', 'tournee_couts') or (select public.droit_transversal('financier'))
       or (table_name in ('ndf_notes', 'ndf_depenses', 'ndf_avances') and (select public.ndf_valideur())))
  and (table_name not in ('employees', 'espace_modifs') or (select public.droit_transversal('administratif'))));
drop trigger if exists journal on public.tournee_couts;
create trigger journal after insert or update or delete on public.tournee_couts for each row execute function public.journaliser();

-- l'objet doit exister dans la même tournée (jamais un coût orphelin ou rattaché à une autre tournée)
create or replace function public.tournee_couts_guard() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare tid uuid;
begin
  if new.objet = 'transport' then select tournee_id into tid from public.tournee_transports where id = new.objet_id;
  elsif new.objet = 'hebergement' then select tournee_id into tid from public.tournee_hebergements where id = new.objet_id;
  else select tournee_id into tid from public.tournee_repas where id = new.objet_id; end if;
  if tid is null or tid <> new.tournee_id then raise exception 'Coût rattaché à un élément absent de cette tournée' using errcode = '23503'; end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.tournee_couts_guard() from public, anon, authenticated;
drop trigger if exists tournee_couts_guard on public.tournee_couts;
create trigger tournee_couts_guard before insert or update on public.tournee_couts for each row execute function public.tournee_couts_guard();

-- copie des montants déjà saisis (aucun en production) puis colonnes d'origine vidées
insert into public.tournee_couts (tournee_id, objet, objet_id, cout) select tournee_id, 'transport', id, cout from public.tournee_transports where cout is not null on conflict (objet, objet_id) do nothing;
insert into public.tournee_couts (tournee_id, objet, objet_id, cout_prevu, cout_reel) select tournee_id, 'hebergement', id, cout_prevu, cout_reel from public.tournee_hebergements
  where cout_prevu is not null or cout_reel is not null on conflict (objet, objet_id) do nothing;
insert into public.tournee_couts (tournee_id, objet, objet_id, montant) select tournee_id, 'repas', id, montant from public.tournee_repas where montant is not null on conflict (objet, objet_id) do nothing;
update public.tournee_transports set cout = null where cout is not null;
update public.tournee_hebergements set cout_prevu = null, cout_reel = null where cout_prevu is not null or cout_reel is not null;
update public.tournee_repas set montant = null where montant is not null;

-- garde : plus aucun montant dans les tables logistiques (lisibles sans accès financier)
create or replace function public.tournee_logistique_sans_montant() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare j jsonb := to_jsonb(new);
begin
  if (tg_table_name = 'tournee_transports' and j ->> 'cout' is not null)
     or (tg_table_name = 'tournee_hebergements' and (j ->> 'cout_prevu' is not null or j ->> 'cout_reel' is not null))
     or (tg_table_name = 'tournee_repas' and j ->> 'montant' is not null) then
    raise exception 'Les montants de la tournée sont enregistrés à part (accès financier) : table tournee_couts' using errcode = '42501'; end if;
  return new;
end $$;
revoke all on function public.tournee_logistique_sans_montant() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['tournee_transports', 'tournee_hebergements', 'tournee_repas'] loop
    execute format('drop trigger if exists sans_montant on public.%I', t);
    execute format('create trigger sans_montant before insert or update on public.%I for each row execute function public.tournee_logistique_sans_montant()', t);
  end loop;
end $$;
-- un objet supprimé emporte son coût (aucun coût orphelin)
create or replace function public.tournee_couts_suivre() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.tournee_couts where objet = tg_argv[0] and objet_id = old.id;
  return old;
end $$;
revoke all on function public.tournee_couts_suivre() from public, anon, authenticated;
drop trigger if exists couts_suivre on public.tournee_transports; drop trigger if exists couts_suivre on public.tournee_hebergements; drop trigger if exists couts_suivre on public.tournee_repas;
create trigger couts_suivre after delete on public.tournee_transports for each row execute function public.tournee_couts_suivre('transport');
create trigger couts_suivre after delete on public.tournee_hebergements for each row execute function public.tournee_couts_suivre('hebergement');
create trigger couts_suivre after delete on public.tournee_repas for each row execute function public.tournee_couts_suivre('repas');

-- ───────── S2 : publications ─────────
-- numéro de version : calculé sur toutes les versions, quel que soit ce que le compte voit (fonction du serveur)
create or replace function public.tournee_publications_guard() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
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
-- règles : lecture directe = accès financier (contenu complet) ; publication = module Tour Management (création)
drop policy if exists droits_insert on public.tournee_publications;
create policy droits_insert on public.tournee_publications as restrictive for insert to authenticated
  with check ((select public.droit('tournees', 'creation')) and ((select public.mes_projets()) is null or public.tournee_ok(tournee_id)));
-- versions publiées SANS les rubriques financières, pour le module Tour Management (régisseur) : en-têtes + contenus allégés
create or replace function public.retirer_finances(j jsonb) returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select case jsonb_typeof(j)
    when 'object' then coalesce((select jsonb_object_agg(k, public.retirer_finances(v)) from jsonb_each(j) e(k, v)
      where k not in ('finances', 'cout', 'cout_prevu', 'cout_reel', 'montant', 'payeur', 'prise_en_charge', 'cachet_ht')), '{}'::jsonb)
    when 'array' then coalesce((select jsonb_agg(public.retirer_finances(v) order by n) from jsonb_array_elements(j) with ordinality a(v, n)), '[]'::jsonb)
    else j end
$$;
create or replace function public.tournee_publications_logistique(p_tournee uuid) returns table (id uuid, version int, publie_le timestamptz, publie_par text, note text, contenus jsonb)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (public.is_team() and public.droit('tournees', 'consultation') and (public.mes_projets() is null or public.tournee_ok(p_tournee))) then
    raise exception 'Accès refusé' using errcode = '42501'; end if;
  return query select p.id, p.version, p.publie_le, p.publie_par, p.note, public.retirer_finances(p.contenus)
    from public.tournee_publications p where p.tournee_id = p_tournee order by p.version desc;
end $$;
revoke all on function public.retirer_finances(jsonb) from public, anon;
grant execute on function public.retirer_finances(jsonb) to authenticated;
revoke all on function public.tournee_publications_logistique(uuid) from public, anon;
grant execute on function public.tournee_publications_logistique(uuid) to authenticated;

-- ───────── S3 : liens privés ─────────
do $$ declare o text; i int; ops text[] := array['select', 'insert', 'update', 'delete']; acts text[] := array['consultation', 'creation', 'modification', 'suppression']; cond text;
begin
  for i in 1..4 loop
    cond := format('(select public.droit(%L, %L)) and ((select public.mes_projets()) is null or public.tournee_ok(tournee_id))', 'tournees', acts[i])
      || ' and (membre_id is not null or (select public.droit_transversal(''financier'')))';   -- « vision générale » : accès financier
    execute format('drop policy if exists droits_%s on public.tournee_liens', ops[i]);
    execute format('create policy droits_%s on public.tournee_liens as restrictive for %s to authenticated %s', ops[i], ops[i],
      case when ops[i] = 'insert' then 'with check (' || cond || ')' when ops[i] = 'update' then 'using (' || cond || ') with check (' || cond || ')' else 'using (' || cond || ')' end);
  end loop;
end $$;

commit;
-- Retour arrière (sur accord d'Anthony) : recopier tournee_couts dans les colonnes d'origine APRÈS avoir retiré les déclencheurs
-- sans_montant / couts_suivre / tournee_couts_guard, puis rétablir les règles v2_18 de tournee_publications et tournee_liens
-- (bloc B1 de v2_18 rejoué) et la règle « lecture » de journal_modifs de v2_16 ; drop function tournee_publications_logistique, retirer_finances, tournee_logistique_sans_montant,
-- tournee_couts_suivre, tournee_couts_guard ; la table tournee_couts n'est supprimée qu'avec accord explicite.

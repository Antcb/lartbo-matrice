-- Chantier v2 — 19 : risques de calcul (§6 des consignes du 05/12/2026). Fonctions, règles et colonnes vides ; AUCUNE table créée,
-- AUCUNE donnée existante modifiée. Rejouable. À appliquer après v2_18.
--   C1 (R68) : la facture d'un prestataire S'AJOUTE au réel de la ligne de budget (jamais de remplacement) ; report tracé sur la
--        facture (montant, ligne, date, auteur) : jamais deux fois ; « Retirer le report » le soustrait de la même ligne.
--   C2 : un déplacement de tournée et une note de frais ne comptent jamais deux fois : une dépense liée à un déplacement
--        (ndf_depenses.transport_id) exige que le déplacement soit « payé par note de frais » ; le déplacement ne repasse pas
--        « payé par L'ArtBoristerie » tant qu'une dépense y est liée.
--   C3 (F16, décision Q10, CONVENTIONS §6.7) : le changement de mode d'un artiste ne fait suivre que ses dates FUTURES (ou sans jour),
--        non engagées et non réglées à la main ; les dates passées gardent leur mode.
--   C4 (K15, CONVENTIONS §6.12 anomalie 2) : après clôture d'une coproduction, une ligne « Hors calcul » ou « Déjà comptabilisée
--        ailleurs » sans montant peut être notée envoyée / payée : le gel de son montant (cachet × %) est permis, rien d'autre.
--   C5 : montant inconnu ≠ 0 : cachet non renseigné → les lignes calculées sur le cachet (commission, part du partenaire, acompte en %,
--        solde) n'ont PAS de montant (null), au lieu de 0 € (même règle : js/calc.js payAmount, Pennylane).
begin;

-- ───────── C1 : report de la facture d'un prestataire sur une ligne de budget ─────────
alter table public.prestataire_factures add column if not exists reporte_ht numeric(12,2);
alter table public.prestataire_factures add column if not exists reporte_ligne uuid references public.budget_lines(id) on delete set null;
alter table public.prestataire_factures add column if not exists reporte_le timestamptz;
alter table public.prestataire_factures add column if not exists reporte_par text;
alter table public.prestataire_factures add column if not exists reporte_sur_vide boolean;   -- la ligne n'avait aucun réel avant le report

create or replace function public.prestataire_facture_reporter(p_id uuid, p_ligne uuid, p_ajouter boolean) returns numeric
language plpgsql set search_path = public, pg_temp as $$
declare f public.prestataire_factures%rowtype; l public.budget_lines%rowtype; v numeric;
begin
  if not public.is_team() or not public.droit_transversal('financier') then
    raise exception 'Report au budget : réservé à un compte de l''équipe avec l''accès financier' using errcode = '42501'; end if;
  select * into f from public.prestataire_factures where id = p_id for update;
  if f.id is null then raise exception 'Facture introuvable' using errcode = 'P0002'; end if;
  if p_ajouter then
    if f.statut not in ('validee', 'reglee') then raise exception 'Seule une facture validée se reporte au budget' using errcode = 'P0001'; end if;
    if f.montant_ht is null then raise exception 'Montant HT de la facture non indiqué : rien n''est reporté' using errcode = 'P0001'; end if;
    if f.reporte_ligne is not null then raise exception 'Facture déjà reportée sur une ligne : retire d''abord ce report' using errcode = 'P0001'; end if;
    select * into l from public.budget_lines where id = p_ligne for update;
    if l.id is null then raise exception 'Ligne de budget introuvable' using errcode = 'P0002'; end if;
    -- (relecture du 05/12) seulement la ligne à laquelle la facture est rattachée, et jamais une ligne calculée automatiquement
    if f.budget_line_id is distinct from l.id then raise exception 'Report seulement sur la ligne de budget rattachée à la facture' using errcode = 'P0001'; end if;
    if l.auto is not null then raise exception 'Ligne calculée automatiquement : aucun report possible' using errcode = 'P0001'; end if;
    v := round(coalesce(l.amount, 0) + f.montant_ht, 2);
    update public.budget_lines set amount = v where id = l.id;
    perform set_config('matrice.report_fonction', '1', true);
    update public.prestataire_factures set reporte_ht = f.montant_ht, reporte_ligne = l.id, reporte_le = now(), reporte_par = auth.jwt() ->> 'email', reporte_sur_vide = l.amount is null where id = f.id;
    perform set_config('matrice.report_fonction', '0', true);
    return v;
  end if;
  if f.reporte_ligne is null then raise exception 'Aucun report à retirer' using errcode = 'P0001'; end if;
  select * into l from public.budget_lines where id = f.reporte_ligne for update;
  v := case when l.amount is null then null else round(l.amount - f.reporte_ht, 2) end;
  -- la ligne vide avant le report redevient vide (réel inconnu, jamais 0 €) si plus rien n'y a été ajouté
  if l.id is not null then update public.budget_lines set amount = case when f.reporte_sur_vide and v is not null and abs(v) < 0.005 then null else v end where id = l.id; end if;
  perform set_config('matrice.report_fonction', '1', true);
  update public.prestataire_factures set reporte_ht = null, reporte_ligne = null, reporte_le = null, reporte_par = null, reporte_sur_vide = null where id = f.id;
  perform set_config('matrice.report_fonction', '0', true);
  return v;
end $$;
revoke all on function public.prestataire_facture_reporter(uuid, uuid, boolean) from public, anon;
grant execute on function public.prestataire_facture_reporter(uuid, uuid, boolean) to authenticated;

-- la ligne de rattachement ne change plus en silence quand un report existe (sinon le réel resterait sur l'ancienne ligne)
create or replace function public.prestataire_factures_report_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then   -- (relecture du 05/12) une facture reportée ne disparaît pas en laissant son montant dans le réel
    if old.reporte_ligne is not null then raise exception 'Facture reportée au budget : retire d''abord le report' using errcode = 'P0001'; end if;
    return old; end if;
  -- colonnes du report : écrites par la seule fonction prestataire_facture_reporter (variable de transaction posée par elle)
  if coalesce(current_setting('matrice.report_fonction', true), '') <> '1' and current_user in ('authenticated', 'anon')
     and (new.reporte_ht, new.reporte_ligne, new.reporte_le, new.reporte_par, new.reporte_sur_vide) is distinct from (old.reporte_ht, old.reporte_ligne, old.reporte_le, old.reporte_par, old.reporte_sur_vide) then
    raise exception 'Report au budget : passer par « Ajouter au réel » ou « Retirer le report »' using errcode = '42501'; end if;
  if old.reporte_ligne is not null and new.reporte_ligne is not distinct from old.reporte_ligne
     and (new.budget_line_id is distinct from old.budget_line_id or new.montant_ht is distinct from old.montant_ht) then
    raise exception 'Facture reportée au budget : retire d''abord le report (ligne ou montant HT inchangeables)' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.prestataire_factures_report_guard() from public, anon, authenticated;
drop trigger if exists prestataire_factures_report_guard on public.prestataire_factures;
create trigger prestataire_factures_report_guard before update or delete on public.prestataire_factures for each row execute function public.prestataire_factures_report_guard();

-- ───────── C2 : déplacement de tournée ↔ note de frais ─────────
alter table public.ndf_depenses add column if not exists transport_id uuid references public.tournee_transports(id) on delete set null;
create index if not exists ndf_depenses_transport_idx on public.ndf_depenses (transport_id) where transport_id is not null;

create or replace function public.ndf_depenses_transport_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare py text;
begin
  if new.transport_id is null or (tg_op = 'UPDATE' and new.transport_id is not distinct from old.transport_id) then return new; end if;
  select payeur into py from public.tournee_transports where id = new.transport_id;
  if py is distinct from 'note_de_frais' then
    raise exception 'Ce déplacement n''est pas « payé par note de frais » : change d''abord son payeur (sinon il compterait deux fois)' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.ndf_depenses_transport_guard() from public, anon, authenticated;
drop trigger if exists ndf_depenses_transport_guard on public.ndf_depenses;
create trigger ndf_depenses_transport_guard before insert or update on public.ndf_depenses for each row execute function public.ndf_depenses_transport_guard();

create or replace function public.tournee_transports_ndf_guard() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.payeur is distinct from old.payeur and old.payeur = 'note_de_frais'
     and exists (select 1 from public.ndf_depenses d where d.transport_id = new.id and d.statut_ligne <> 'refusee') then
    raise exception 'Une note de frais porte ce déplacement : son payeur reste « note de frais » (sinon il compterait deux fois)' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.tournee_transports_ndf_guard() from public, anon, authenticated;
drop trigger if exists tournee_transports_ndf_guard on public.tournee_transports;
create trigger tournee_transports_ndf_guard before update on public.tournee_transports for each row execute function public.tournee_transports_ndf_guard();

-- ───────── C3 : F16, dates passées : mode conservé ─────────
create or replace function public.project_mode_to_shows() returns trigger
language plpgsql set search_path = public as $function$
begin
  if new.mode is distinct from old.mode then
    -- §6.7 (Q10) : dates FUTURES (ou sans jour) seulement, ni réglées à la main, ni engagées (facture envoyée / comptabilisée)
    update public.shows s set prod_mode = new.mode
     where s.project_id = new.id and not s.prod_mode_manual and not public.show_has_financial_record(s.id)
       and (s.date is null or s.date >= (now() at time zone 'Europe/Paris')::date);
  end if;
  return new;
end $function$;

-- ───────── C4 : K15, paiement d'une ligne hors calcul après clôture ─────────
create or replace function public.result_lock_payments() returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from shows where result_closed_at is not null
                  and id in (case when tg_op <> 'INSERT' then old.show_id end, case when tg_op <> 'DELETE' then new.show_id end)) then
    return coalesce(new, old);
  end if;
  -- v2_19 (K15) : ligne hors du résultat (« Hors calcul », « Déjà comptabilisée ailleurs ») sans montant, émise après la clôture :
  -- seul le gel de son montant calculé est permis (il ne change pas le résultat clôturé)
  if tg_op = 'UPDATE' and old.coprod_role in ('hors_resultat', 'ailleurs') and old.amount is null and new.amount is not null
     and new.amount = round(public.payment_amount_now(old), 2)
     and new.coprod_role is not distinct from old.coprod_role and new.coprod_holder is not distinct from old.coprod_holder
     and new.pct is not distinct from old.pct and new.kind is not distinct from old.kind and new.show_id is not distinct from old.show_id then
    return new;
  end if;
  if (tg_op = 'INSERT' and new.coprod_role is not null) or (tg_op = 'DELETE' and old.coprod_role is not null)
     or (tg_op = 'UPDATE' and (old.coprod_role is not null or new.coprod_role is not null) and (
          new.coprod_role is distinct from old.coprod_role or new.coprod_holder is distinct from old.coprod_holder
       or new.amount is distinct from old.amount or new.pct is distinct from old.pct or new.kind is distinct from old.kind
       or new.show_id is distinct from old.show_id)) then
    raise exception 'Résultat clôturé : les recettes qualifiées de cette date sont verrouillées. Rouvre le résultat (avec un motif) pour les modifier.';
  end if;
  return coalesce(new, old);
end $$;

-- ───────── C5 : cachet inconnu → montant inconnu (jamais 0 €) ─────────
create or replace function public.payment_amount_for(p public.show_payments, p_fee numeric, p_artbo numeric, p_partner numeric, p_mode text)
 returns numeric language plpgsql stable set search_path to 'public'
as $function$
declare done numeric; fixed numeric; fee numeric := coalesce(p_fee, 0); pct_com numeric; base numeric;
begin
  if p.amount is not null then return p.amount; end if;
  if p.kind = 'cnm' then return null; end if;
  -- v2_19 : cachet non renseigné = montant non calculable (null), jamais 0 € (même règle : js/calc.js payAmount)
  if p_fee is null and (p.kind in ('artbo', 'partner', 'solde') or p.pct is not null) then return null; end if;
  if p.kind in ('artbo', 'partner') then
    pct_com := coalesce(p_artbo, public.default_commission_pct(p.show_id, p_mode), 0);
    base := fee + public.corea_share_of(p.show_id);
    if p.kind = 'artbo' then return round(base * coalesce(p.pct, pct_com)) / 100; end if;
    return round(base * pct_com * coalesce(p.pct, p_partner, 0) / 100) / 100;
  end if;
  if p.kind = 'solde' and coalesce(p_mode, 'production') <> 'booking' then
    if exists (select 1 from public.show_payments q where q.show_id = p.show_id and q.kind = 'solde' and q.id <> p.id and q.amount is null and q.hors_calcul is null
               and not public.payment_is_emitted(q) and (coalesce(q.sort, 0) < coalesce(p.sort, 0) or (coalesce(q.sort, 0) = coalesce(p.sort, 0) and q.id::text < p.id::text))) then
      return 0;
    end if;
    select coalesce(sum(case when a.amount is not null then a.amount when a.pct is null then 0 else round(fee * a.pct) / 100 end), 0) into done
      from public.show_payments a where a.show_id = p.show_id and a.kind = 'acompte' and a.id <> p.id and a.hors_calcul is null;
    select coalesce(sum(case when q.amount is not null then q.amount when q.pct is null then 0 else round(fee * q.pct) / 100 end), 0) into fixed
      from public.show_payments q where q.show_id = p.show_id and q.kind = 'solde' and q.id <> p.id and q.hors_calcul is null and (q.amount is not null or public.payment_is_emitted(q));
    return greatest(0, round((fee - done - fixed) * 100) / 100);
  end if;
  if p.pct is null then return null; end if;
  return round(fee * p.pct) / 100;
end $function$;
revoke all on function public.payment_amount_for(public.show_payments, numeric, numeric, numeric, text) from public, anon, service_role;
grant execute on function public.payment_amount_for(public.show_payments, numeric, numeric, numeric, text) to authenticated, service_role;

commit;
-- Retour arrière (sans perte) : project_mode_to_shows et payment_amount_for recréées depuis v1.42 / v1.61.1, result_lock_payments
-- depuis v1.51 ; drop trigger prestataire_factures_report_guard, ndf_depenses_transport_guard, tournee_transports_ndf_guard ;
-- drop function prestataire_facture_reporter ; les colonnes ajoutées restent (vides ou renseignées) tant qu'une suppression n'est
-- pas décidée (CONVENTIONS §7.8). Un report déjà fait au budget se retire par l'application (« Retirer le report ») AVANT tout retour.

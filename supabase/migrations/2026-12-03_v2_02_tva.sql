-- Chantier v2 — 02 : TVA des factures et autoliquidation (cahier des charges du 03/12/2026, §10).
-- Même règle côté application : js/tva-regles.js (tvaLigne) et js/calc.js (vatInfo, payVat, factureTtc) ; test tests/static/tva-regles.mjs.
--
--   show_payments.vat_regime   : null = régime non précisé (taux de la ligne, de la date, d'une règle ou présumé) ;
--                                'autoliquidation' (TVA facturée 0 €, due par le client) ; 'non_soumise'. Distinct d'un taux saisi à 0 %.
--   show_payments.invoiced_ttc / invoiced_ht : montants RÉELLEMENT facturés, relevés dans Pennylane par la synchronisation (service seul) ;
--                                référence du TTC d'une facture émise quand ils sont connus.
--   réglage vat_rules          : règles par parties {regles:[{emetteur, destinataire, nature, regime, taux, note}], historique:[…]}.
--                                Une règle ne change JAMAIS une facture déjà émise (elle n'est qu'une suggestion à qualifier).
--
-- AUCUNE donnée existante modifiée : colonnes ajoutées vides, aucune règle créée, aucune facture corrigée. Les corrections historiques
-- (ex. qualifier « autoliquidation » des commissions à 0 %) sont préparées à part et soumises à l'accord d'Anthony (cahier §10).
-- Rejouable. Fonctions réécrites EN ENTIER (CONVENTIONS §7.5) avec garde sur la version attendue.
-- Retour arrière : voir la fin du fichier.
begin;

alter table public.show_payments add column if not exists vat_regime text;
alter table public.show_payments add column if not exists invoiced_ttc numeric(12,2);
alter table public.show_payments add column if not exists invoiced_ht numeric(12,2);
alter table public.show_payments add column if not exists invoiced_customer_id text;   -- client RÉEL de la facture (identifiant Pennylane), relevé par la synchronisation
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'show_payments_vat_regime_check') then
    alter table public.show_payments add constraint show_payments_vat_regime_check check (vat_regime is null or vat_regime in ('autoliquidation', 'non_soumise'));
  end if;
end $$;
comment on column public.show_payments.vat_regime is 'Régime de TVA de la facture : autoliquidation ou non_soumise ; vide = taux (chantier v2, §10)';
comment on column public.show_payments.invoiced_ttc is 'TTC réellement facturé, relevé dans Pennylane (synchronisation seule) — chantier v2, §10';
comment on column public.show_payments.invoiced_ht is 'HT réellement facturé, relevé dans Pennylane (synchronisation seule) — chantier v2, §10';

-- ─── règle applicable à une ligne (même calcul : js/tva-regles.js regleApplicable, natureDe, emetteurDe, destinataireDe) ──────────
create or replace function public.payment_vat_regle(p public.show_payments) returns jsonb
 language sql stable security definer set search_path = public, pg_temp
as $$
  with ctx as (
    select case when p.kind in ('artbo', 'partner') then 'commission' else 'cachet' end nature,
           case when p.kind = 'partner' then 'partner:' || coalesce(s.partner_id::text, '?') else 'artbo' end emetteur,
           case when p.kind = 'partner' then null when p.kind = 'artbo' then pr.admin_structure_id::text else s.structure_id::text end destinataire
      from (select 1) x left join public.shows s on s.id = p.show_id left join public.projects pr on pr.id = s.project_id),
  regles as (
    select r.value v, r.ordinality o from public.settings st,
      jsonb_array_elements(case jsonb_typeof(st.value) when 'array' then st.value when 'object' then coalesce(st.value -> 'regles', '[]') else '[]' end)
      with ordinality r
     where st.key = 'vat_rules')
  select r.v from regles r, ctx
   where jsonb_typeof(r.v) = 'object' and nullif(btrim(r.v ->> 'emetteur'), '') is not null and nullif(btrim(r.v ->> 'destinataire'), '') is not null
     and coalesce(r.v ->> 'nature', '*') in ('*', 'commission', 'cachet') and r.v ->> 'regime' in ('taux', 'autoliquidation', 'non_soumise')
     and (r.v ->> 'regime' <> 'taux' or ((r.v ->> 'taux') ~ '^\s*[0-9]+([.][0-9]+)?\s*$' and (r.v ->> 'taux')::numeric <= 100))
     and (r.v ->> 'emetteur' = '*' or r.v ->> 'emetteur' = ctx.emetteur)
     and (r.v ->> 'destinataire' = '*' or r.v ->> 'destinataire' = ctx.destinataire)
     and (coalesce(r.v ->> 'nature', '*') = '*' or r.v ->> 'nature' = ctx.nature)
   order by (case when r.v ->> 'destinataire' <> '*' then 4 else 0 end + case when r.v ->> 'emetteur' <> '*' then 2 else 0 end
             + case when coalesce(r.v ->> 'nature', '*') <> '*' then 1 else 0 end) desc, r.o
   limit 1
$$;
revoke all on function public.payment_vat_regle(public.show_payments) from public, anon;
grant execute on function public.payment_vat_regle(public.show_payments) to authenticated, service_role;

-- ─── taux de TVA d'une ligne (même calcul : js/tva-regles.js tvaLigne) ─────────────────────────────────────────────────────────
-- interne (commission de production) 0 ; facture émise avec TTC relevé : taux réel ; régime de la ligne (autoliquidation, non
-- soumise) 0 ; taux de la ligne ; cachet : taux de la date ; règle (facture PAS encore émise seulement) ; sinon 20 % / 5,5 % présumés.
create or replace function public.payment_vat(p public.show_payments) returns numeric
 language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare emise boolean := public.payment_is_emitted(p); ht numeric; s public.shows; r jsonb; t numeric;
begin
  if p.kind = 'artbo' and exists (select 1 from public.shows x where x.id = p.show_id and coalesce(x.prod_mode, 'production') <> 'booking') then return 0; end if;
  -- taux réel : TTC ÷ HT relevés dans Pennylane (HT de la Matrice si le HT relevé manque), arrondi au dixième (relecture B1)
  -- HT relevé à 0 : aucun taux réel calculable, sources suivantes (relecture du 03/12, −100 %)
  ht := case when p.invoiced_ht is not null then p.invoiced_ht else public.payment_amount_now(p) end;
  if emise and p.invoiced_ttc is not null and p.invoiced_ttc >= 0 and coalesce(ht, 0) > 0 then
    t := round((p.invoiced_ttc / ht - 1) * 100, 1); return case when abs(t) < 0.05 then 0 else t end;
  end if;
  if p.vat_regime in ('autoliquidation', 'non_soumise') then return 0; end if;
  if p.vat_rate is not null then return p.vat_rate; end if;
  select * into s from public.shows where id = p.show_id;
  if p.kind not in ('artbo', 'partner') and s.vat_rate is not null then return s.vat_rate; end if;
  if not emise then
    r := public.payment_vat_regle(p);
    if r is not null then return case when r ->> 'regime' = 'taux' then (r ->> 'taux')::numeric else 0 end; end if;
  end if;
  return case when p.kind in ('artbo', 'partner') then 20 else 5.5 end;
end $$;
revoke all on function public.payment_vat(public.show_payments) from public, anon;
grant execute on function public.payment_vat(public.show_payments) to authenticated, service_role;

-- TTC de la facture d'une ligne : TTC relevé dans Pennylane pour une facture émise, sinon HT × (1 + TVA) (même calcul : factureTtc)
create or replace function public.payment_ttc_facture(p public.show_payments) returns numeric
 language sql stable security definer set search_path = public, pg_temp
as $$
  select case when public.payment_is_emitted(p) and p.invoiced_ttc is not null and coalesce(p.invoiced_ht, public.payment_amount_now(p), 0) > 0 then p.invoiced_ttc
              else round(coalesce(public.payment_amount_now(p), 0) * (1 + public.payment_vat(p) / 100), 2) end
$$;
revoke all on function public.payment_ttc_facture(public.show_payments) from public, anon;
grant execute on function public.payment_ttc_facture(public.show_payments) to authenticated, service_role;

-- TVA d'une ligne par son identifiant, pour la fonction serveur Pennylane (création d'une facture de commission) : taux et régime
create or replace function public.payment_vat_of(p_payment uuid) returns jsonb
 language sql stable security definer set search_path = public, pg_temp
as $$
  select jsonb_build_object('taux', public.payment_vat(p),
    'regime', coalesce(p.vat_regime, case when not public.payment_is_emitted(p) and p.vat_rate is null then public.payment_vat_regle(p) ->> 'regime' end, 'taux'))
    from public.show_payments p where p.id = p_payment
$$;
revoke all on function public.payment_vat_of(uuid) from public, anon, authenticated;
grant execute on function public.payment_vat_of(uuid) to service_role;

-- ─── protection : montants facturés relevés par la synchronisation seule ; régime d'une facture émise changé seulement par
--     facture_corriger (transaction « correction_facture »). Même règle : js/calc.js changeBlocked ───────────────────────────────
create or replace function public.show_payments_tva_guard() returns trigger
 language plpgsql set search_path = public, pg_temp
as $$
declare service boolean := coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin', 'service_role');
begin
  if tg_op = 'INSERT' then
    if (new.invoiced_ttc is not null or new.invoiced_ht is not null or new.invoiced_customer_id is not null) and not service then
      raise exception 'Le montant réellement facturé se relève dans Pennylane (synchronisation) : il ne se saisit pas ici.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if (new.invoiced_ttc is distinct from old.invoiced_ttc or new.invoiced_ht is distinct from old.invoiced_ht or new.invoiced_customer_id is distinct from old.invoiced_customer_id) and not service then
    raise exception 'Le montant réellement facturé se relève dans Pennylane (synchronisation) : il ne se saisit pas ici.' using errcode = 'P0001';
  end if;
  if new.vat_regime is distinct from old.vat_regime and public.payment_is_emitted(old)
     and coalesce(current_setting('matrice.regularisation', true), '') <> 'correction_facture' then
    raise exception 'Facture déjà émise : son régime de TVA ne change plus (« Déverrouiller pour corriger », motif obligatoire).' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.show_payments_tva_guard() from public, anon, authenticated;
drop trigger if exists show_payments_tva_guard on public.show_payments;
create trigger show_payments_tva_guard before insert or update on public.show_payments
  for each row execute function public.show_payments_tva_guard();

-- ─── correction d'une facture émise avec son régime de TVA (v1.68 + régime). La version à 5 paramètres reste (même comportement :
--     régime inchangé) ; l'application appelle celle-ci. Journal facture_corrections : régime avant / après. ──────────────────────
create or replace function public.facture_corriger(p_payment uuid, p_amount numeric, p_pct numeric, p_vat numeric, p_motif text, p_regime text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me text := coalesce(auth.jwt() ->> 'email', ''); r public.show_payments; a public.show_payments;
        m text := btrim(coalesce(p_motif, ''), E' \t\r\n'); reg text := nullif(btrim(coalesce(p_regime, '')), '');
begin
  if not public.is_team() then raise exception 'Réservé à l''équipe' using errcode = '42501'; end if;
  if m = '' then raise exception 'Motif obligatoire pour corriger une facture émise' using errcode = '22023'; end if;
  if length(m) > 500 then raise exception 'Motif trop long (500 caractères au plus)' using errcode = '22023'; end if;
  if reg is not null and reg not in ('autoliquidation', 'non_soumise') then raise exception 'Régime de TVA inconnu' using errcode = '22023'; end if;
  select * into r from public.show_payments where id = p_payment for update;
  if not found then raise exception 'Ligne de facturation introuvable' using errcode = 'P0001'; end if;
  if r.hors_calcul is not null then raise exception 'Ligne hors calcul (gardée pour la traçabilité) : elle ne se corrige pas' using errcode = 'P0001'; end if;
  if r.kind = 'artbo' and exists (select 1 from public.shows s where s.id = r.show_id and coalesce(s.prod_mode, 'production') <> 'booking') then
    raise exception 'Commission de production : ce n''est pas une facture, ses règles de versement restent inchangées' using errcode = 'P0001';
  end if;
  if r.kind in ('acompte', 'solde', 'autre') and exists (select 1 from public.shows s where s.id = r.show_id and s.prod_mode = 'booking') then
    raise exception 'Date en booking : les factures d''acompte et de solde sont celles de l''artiste, elles ne se corrigent pas ici' using errcode = 'P0001';
  end if;
  if r.kind not in ('acompte', 'solde', 'autre', 'artbo', 'partner') then raise exception 'Cette ligne ne se corrige pas ici' using errcode = 'P0001'; end if;
  if not public.payment_is_emitted(r) then raise exception 'Facture pas encore émise : elle se modifie directement dans le tableau' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount < 0 or p_amount = 'NaN'::numeric or p_amount >= 100000000 then
    raise exception 'Montant HT à saisir (0 ou plus, moins de 100 millions)' using errcode = '22023'; end if;
  if p_pct is not null and (p_pct < 0 or p_pct > 100 or p_pct = 'NaN'::numeric) then raise exception '%% du cachet entre 0 et 100' using errcode = '22023'; end if;
  if p_vat is not null and (p_vat < 0 or p_vat > 100 or p_vat = 'NaN'::numeric) then raise exception 'TVA entre 0 et 100 %%' using errcode = '22023'; end if;
  if reg is not null and coalesce(p_vat, 0) <> 0 then raise exception 'Autoliquidation ou non soumise : la TVA facturée est de 0 %%' using errcode = '22023'; end if;
  if round(p_amount, 2) is not distinct from r.amount and p_pct is not distinct from r.pct and p_vat is not distinct from r.vat_rate
     and reg is not distinct from r.vat_regime then
    raise exception 'Aucun changement à enregistrer' using errcode = '22023';
  end if;
  perform set_config('matrice.regularisation', 'correction_facture', true);   -- exception de la protection, pour cette transaction
  update public.show_payments set amount = round(p_amount, 2), pct = p_pct, vat_rate = p_vat, vat_regime = reg where id = r.id returning * into a;
  perform set_config('matrice.regularisation', '', true);
  insert into public.facture_corrections (actor, payment_id, show_id, invoice_number, motif, before, after)
  values (nullif(me, ''), r.id, r.show_id, r.invoice_number, m,
          jsonb_build_object('amount', r.amount, 'pct', r.pct, 'vat_rate', r.vat_rate, 'vat_regime', r.vat_regime),
          jsonb_build_object('amount', a.amount, 'pct', a.pct, 'vat_rate', a.vat_rate, 'vat_regime', a.vat_regime));
  return jsonb_build_object('ok', true, 'row', to_jsonb(a));
end $$;
revoke all on function public.facture_corriger(uuid, numeric, numeric, numeric, text, text) from public, anon;
grant execute on function public.facture_corriger(uuid, numeric, numeric, numeric, text, text) to authenticated;

-- ─── reglement_couverture : réécrite en entier (texte v1.71) ; TVA = payment_vat, TTC facture = payment_ttc_facture ──────────
do $m$ begin
  if position('v1.71 (L2b) : avoirs d''une facture remplacée exclus' in pg_get_functiondef('public.reglement_couverture(public.show_payments)'::regprocedure)) = 0
     or (position('coalesce(p.vat_rate, case when p.kind in' in pg_get_functiondef('public.reglement_couverture(public.show_payments)'::regprocedure)) = 0
         and position('v2_02 (§10)' in pg_get_functiondef('public.reglement_couverture(public.show_payments)'::regprocedure)) = 0) then
    raise exception 'v2_02 : reglement_couverture n''est pas la version v1.71 attendue : migration arrêtée, rien n''est appliqué';
  end if;
end $m$;
-- couverture d'une ligne par ses mouvements enregistrés (TTC) : net facturé (TTC facture − TTC avoirs rattachés), encaissé net
-- (encaissements − remboursements faits, non annulés), date du dernier encaissement. Même calcul : js/calc.js factureNetTtc / encaisseTtc
-- v1.71 (L2b) : avoirs d'une facture remplacée par une réémission exclus
-- v2_02 (§10) : TVA de la ligne par payment_vat (régime, règle, référence Pennylane) ; TTC de la facture relevé s'il est connu
create or replace function public.reglement_couverture(p public.show_payments, out net numeric, out enc numeric, out dernier date, out nb int)
 language plpgsql stable security definer set search_path = public, pg_temp
as $$
-- v1.71 (L2b) : avoirs d'une facture remplacée exclus
-- v2_02 (§10) : TVA par payment_vat, TTC de la facture par payment_ttc_facture
declare vat numeric := public.payment_vat(p);
begin
  net := greatest(0, public.payment_ttc_facture(p)
    - coalesce((select sum(coalesce(a.amount_ttc, round(a.amount_ht * (1 + vat / 100), 2))) from public.pennylane_avoirs a
                 where a.payment_id = p.id and a.etat = 'rattache' and a.gone_at is null and not a.facture_remplacee), 0));
  select coalesce(sum(case when x.sens = 'encaissement' then x.montant_ttc else -x.montant_ttc end), 0),
         max(x.date) filter (where x.sens = 'encaissement'), count(*) filter (where x.sens = 'encaissement')
    into enc, dernier, nb from public.reglements x where x.payment_id = p.id and x.etat = 'fait' and x.annule_at is null;
end $$;
revoke all on function public.reglement_couverture(public.show_payments) from public, anon, authenticated;

-- ─── annulation_tva : TVA d'une ligne de cession = payment_vat (même règle que reglement_couverture et js/calc.js payVat) ────
create or replace function public.annulation_tva(p public.show_payments) returns numeric
 language sql stable security definer set search_path = public, pg_temp
as $$ select public.payment_vat(p) $$;
revoke all on function public.annulation_tva(public.show_payments) from public, anon, authenticated;

-- ─── annulation_suivi : réécrite en entier (texte v1.74) ; commission en booking : TVA = payment_vat (et non 20 % présumés) ;
--     paiement historique d'une cession au TTC réellement facturé (payment_ttc_facture, même règle : js/calc.js mouvementsOf) ─────
do $m$ begin
  if position('c_tva := coalesce(c.vat_rate, 20);' in pg_get_functiondef('public.annulation_suivi(uuid)'::regprocedure)) = 0
     and position('v2_02 (§10)' in pg_get_functiondef('public.annulation_suivi(uuid)'::regprocedure)) = 0 then
    raise exception 'v2_02 : annulation_suivi n''est pas la version v1.74 attendue : migration arrêtée, rien n''est appliqué';
  end if;
end $m$;
create or replace function public.annulation_suivi(p_show uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, pg_temp
as $$
-- v1.74 (L5, L6, L8) : commission (cible = 0 si non due, montant retenu si maintenue ; production : versé moins restitué, booking :
-- facturé net et encaissé), coréalisation et coproduction comme une cession (montant dû d'après l'origine ; ni solde, ni partage,
-- ni reversement), booking (commission seule, sans avenant) ; l'indemnité (L6) est une ligne de la date, comptée comme les autres
-- v2_02 (§10) : TVA de la commission par payment_vat ; paiement historique au TTC réellement facturé (payment_ttc_facture)
declare a public.annulations; s public.shows; p public.show_payments; c public.show_payments;
        tva numeric; uni boolean := true; brut numeric := 0; avo numeric := 0; enc_ht numeric := 0; enc_ttc numeric := 0; remb_fait numeric := 0;
        remb_afaire numeric := 0; emise boolean := false; m numeric; du numeric; du_ttc numeric; net numeric; arat int;
        r_fact numeric; r_avoir numeric; att_ht numeric; att_ttc numeric; remb_ht numeric; remb_ttc numeric;
        bl jsonb := '[]'::jsonb; dispense boolean; tol constant numeric := 0.01;
        com jsonb; cible numeric; c_net numeric; c_enc numeric; c_verse numeric; c_rest numeric; c_tva numeric; booking boolean;
begin
  select * into a from public.annulations x where x.show_id = p_show and x.retablie_at is null;
  if not found then return null; end if;
  select * into s from public.shows where id = p_show;
  booking := a.regime = 'booking';
  -- commission L'ArtBo (L5) : jamais en coproduction
  select * into c from public.show_payments x where x.show_id = p_show and x.hors_calcul is null and x.kind = 'artbo' order by x.sort nulls last, x.id limit 1;
  if found and a.regime <> 'coprod' then
    cible := case a.commission when 'non_due' then 0 when 'maintenue' then a.commission_retenue_ht end;
    if booking then
      c_tva := public.payment_vat(c);
      c_net := case when public.payment_is_emitted(c) then greatest(0, round(coalesce(public.payment_amount_now(c), 0)
                 - least(public.avoir_couvert(c.id), greatest(0, coalesce(public.payment_amount_now(c), 0))), 2)) else 0 end;
      c_enc := round(coalesce((select sum(round((case when r.sens = 'remboursement' then -1 else 1 end) * r.montant_ttc / (1 + c_tva / 100), 2))
                                 from public.reglements r where r.payment_id = c.id and r.etat = 'fait' and r.annule_at is null), 0)
        + case when c.paid_at is not null and not exists (select 1 from public.reglements r where r.payment_id = c.id and r.etat = 'fait'
                 and r.annule_at is null and r.sens = 'encaissement') then coalesce(public.payment_amount_now(c), 0) else 0 end, 2);
    else
      c_verse := round(coalesce((select sum(t.amount) from public.commission_transfers t where t.payment_id = c.id), 0)
        + case when c.paid_at is not null and not exists (select 1 from public.commission_transfers t where t.payment_id = c.id)
               then coalesce(public.payment_amount_now(c), 0) else 0 end, 2);
      -- restitutions enregistrées (non annulées) : réduisent l'écart, le versement d'origine reste
      c_rest := round(coalesce((select sum(r.montant) from public.commission_restitutions r where r.payment_id = c.id and r.annule_at is null), 0), 2);
      c_verse := round(c_verse - c_rest, 2);
    end if;
    com := jsonb_build_object('statut', a.commission, 'cible', cible, 'facture_net_ht', c_net, 'encaisse_ht', c_enc, 'verse', c_verse, 'restitue', c_rest);
    if cible is null or (booking and (abs(cible - c_net) > tol or abs(cible - c_enc) > tol)) or (not booking and abs(cible - c_verse) > tol) then
      bl := bl || jsonb_build_object('code', 'commission');
    end if;
  end if;
  if booking then
    return jsonb_build_object('cession', false, 'regime', a.regime, 'commission', com, 'blocages', bl, 'pret', jsonb_array_length(bl) = 0);
  end if;
  if a.montant_du_ht is null then
    return jsonb_build_object('cession', false, 'regime', a.regime, 'pret', false, 'blocages', bl || jsonb_build_object('code', 'regime'));
  end if;
  tva := coalesce(s.vat_rate, 5.5); du := a.montant_du_ht; du_ttc := round(du * (1 + tva / 100), 2);
  for p in select * from public.show_payments x where x.show_id = p_show and x.hors_calcul is null and x.kind in ('acompte', 'solde', 'autre') loop
    if public.annulation_tva(p) <> tva then uni := false; end if;
    if public.payment_is_emitted(p) then
      emise := true; m := greatest(0, coalesce(public.payment_amount_now(p), 0));
      brut := brut + m; avo := avo + least(public.avoir_couvert(p.id), m);
    end if;
    enc_ht := enc_ht + public.annulation_encaisse_ht(p);
    -- encaissé net TTC : mouvements faits (± remboursements faits), sinon paiement historique au TTC de la facture (même règle : mouvementsOf)
    enc_ttc := enc_ttc + coalesce((select sum(case when r.sens = 'encaissement' then r.montant_ttc else -r.montant_ttc end) from public.reglements r
                                    where r.payment_id = p.id and r.etat = 'fait' and r.annule_at is null), 0)
      + case when p.paid_at is not null and not exists (select 1 from public.reglements r where r.payment_id = p.id and r.etat = 'fait' and r.annule_at is null
               and r.sens = 'encaissement') then public.payment_ttc_facture(p) else 0 end;
    remb_fait := remb_fait + coalesce((select sum(r.montant_ttc) from public.reglements r where r.payment_id = p.id and r.sens = 'remboursement'
                                        and r.etat = 'fait' and r.annule_at is null), 0);
    remb_afaire := remb_afaire + coalesce((select sum(r.montant_ttc) from public.reglements r where r.payment_id = p.id and r.sens = 'remboursement'
                                          and r.etat = 'a_faire' and r.annule_at is null), 0);
  end loop;
  brut := round(brut, 2); avo := round(avo, 2); net := round(brut - avo, 2); enc_ht := round(enc_ht, 2); enc_ttc := round(enc_ttc, 2);
  r_fact := greatest(0, round(du - net, 2)); r_avoir := greatest(0, round(net - du, 2));
  att_ht := greatest(0, round(du - enc_ht, 2)); remb_ht := greatest(0, round(enc_ht - du, 2));
  att_ttc := case when uni then greatest(0, round(du_ttc - enc_ttc, 2)) end; remb_ttc := case when uni then greatest(0, round(enc_ttc - du_ttc, 2)) end;
  if r_fact > tol then bl := bl || jsonb_build_object('code', 'facturation'); end if;
  if r_avoir > tol then bl := bl || jsonb_build_object('code', 'avoir'); end if;
  if coalesce(att_ttc, att_ht) > tol then bl := bl || jsonb_build_object('code', 'encaissement'); end if;
  if coalesce(remb_ttc, remb_ht) > tol then bl := bl || jsonb_build_object('code', 'remboursement'); end if;
  select count(*) into arat from public.pennylane_avoirs x where x.show_id = p_show and x.etat = 'a_rattacher' and x.gone_at is null;
  if arat > 0 then bl := bl || jsonb_build_object('code', 'a_rattacher'); end if;
  dispense := du <= tol and not emise;
  if not dispense and not (a.avenant_signe and nullif(btrim(a.avenant_lien), '') is not null) then bl := bl || jsonb_build_object('code', 'avenant'); end if;
  return jsonb_build_object('cession', true, 'regime', a.regime, 'du', du, 'du_ttc', case when uni then du_ttc end, 'tva_uniforme', uni, 'facture_brut_ht', brut, 'avoirs_ht', avo,
    'facture_net_ht', net, 'encaisse_ht', enc_ht, 'encaisse_ttc', enc_ttc, 'rembourse_ttc', round(remb_fait, 2), 'remboursement_a_faire_ttc', round(remb_afaire, 2),
    'reste_facturer_ht', r_fact, 'avoir_reste_ht', r_avoir, 'attendu_ht', att_ht, 'attendu_ttc', att_ttc, 'rembourser_ht', remb_ht, 'rembourser_ttc', remb_ttc,
    'avoirs_a_rattacher', arat, 'avenant_dispense', dispense, 'indemnite_ht', a.indemnite_ht, 'commission', com, 'blocages', bl, 'pret', jsonb_array_length(bl) = 0);
end $$;
-- interne (clôture, réouverture, rappels) : l'application calcule de son côté
revoke all on function public.annulation_suivi(uuid) from public, anon, authenticated;

commit;

-- Retour arrière (aucune donnée existante touchée) :
--   recréer reglement_couverture (texte v1.71), annulation_tva (v1.72) et annulation_suivi (v1.74) depuis leurs migrations ;
--   drop trigger show_payments_tva_guard on public.show_payments ; drop function public.show_payments_tva_guard() ;
--   drop function public.facture_corriger(uuid, numeric, numeric, numeric, text, text) ; drop function public.payment_ttc_facture(public.show_payments) ;
--   drop function public.payment_vat_of(uuid) ; drop function public.payment_vat(public.show_payments) ; drop function public.payment_vat_regle(public.show_payments) ;
--   les colonnes vat_regime, invoiced_ttc, invoiced_ht peuvent rester (vides) ; leur retrait se décide à part (CONVENTIONS §7.8).

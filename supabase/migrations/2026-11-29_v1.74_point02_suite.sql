-- v1.74 — suite du point 02 : lots L5 (commissions), L6 (indemnité), L7 (report), L8 (coproduction, coréalisation), L9 (avenant
-- d'annulation généré). Décisions d'Anthony du 28/11/2026 et du 29/11/2026 (0 h 32, puis 11 h 40) — CONVENTIONS §6.28 à §6.32.
--  Décisions du 29/11/2026, 11 h 40 : commission saisie librement (montant HT convenu, sans proposition) ; TVA de
--  l'indemnité au cas par cas ; indemnité comprise dans le total ; report par « Reporter la date… » (plusieurs jours : début et fin
--  décalés d'autant) ; coréalisation / coproduction sans solde, partage ni reversement ; restitution de commission enregistrée à la main.
--  L5. Commission d'une date annulée : « à revoir », « non due » ou « maintenue » (montant HT retenu) par « Commission… »
--      (annulation_commission, motif obligatoire). La ligne de commission non figée (production : aucun versement ; booking : facture
--      non émise) prend le montant retenu (0 = « ne doit plus être émise ») ; montant d'origine gardé dans la fiche (commission_ligne).
--      Suivi : production = versé à L'ArtBo face au montant retenu (reste à verser / trop-versé à restituer) ; booking = facture de
--      commission nette d'avoirs et encaissement face au montant retenu. La clôture exige un écart nul (1 centime).
--      Booking : le dossier se clôture sur la seule commission (pas d'avenant demandé : L'ArtBo n'est pas partie au contrat).
--      Production : « Enregistrer une restitution » (commission_restitution) note un trop-versé déjà rendu au compte de l'artiste
--      (montant, date, compte, référence) ; le versement d'origine reste ; une restitution partielle laisse l'écart ouvert.
--  L6. Indemnité convenue : ligne distincte « Indemnité d'annulation » (kind autre), comprise dans le montant total dû ; sa TVA est
--      choisie à chaque fois (traitement fiscal à trancher par Anthony) ; les lignes de cession portent montant dû − indemnité.
--  L7. « Reporter la date » (show_reporter) : même fiche, nouvelle date, motif, avenant de report (lien, ajoutable plus tard) ;
--      acompte inchangé ; le solde et les boucles suivent la nouvelle date ; date sur plusieurs jours : fin décalée d'autant ;
--      historique dans show_reports. Date confirmée ENGAGÉE : son jour ne change que par « Reporter la date » (garde shows_report_guard).
--  L8. Coréalisation et coproduction : billets remboursés ; ni solde à facturer, ni partage de résultat, ni reversement. Montant dû
--      d'après l'origine (annulation_du_auto) : nous annulons → 0 (acompte encaissé remboursé) ; l'organisateur annule → acompte facturé
--      gardé ; décision commune ou autre → montant saisi. Suivi des avoirs et remboursements de la L4, comme une cession.
--  L9. Avenant d'annulation généré depuis le modèle de Réglages › Contrats (même script Google que les contrats, sans changement) ;
--      document gardé sur la fiche (annulation_avenant_doc) ; « Avenant signé » reste à cocher avec le lien du document signé.
-- Aucun avoir, aucun remboursement, aucun document Pennylane créé. Aucune donnée existante modifiée (colonnes ajoutées vides).
-- Nouvelles tables : show_reports (journal des reports), commission_restitutions (restitutions de commission). Fonction serveur
-- backup-export : ajouter ces deux tables (à redéployer APRÈS la migration).
-- Retour arrière : réappliquer les fonctions v1.72 / v1.73 réécrites ici (show_annuler, annulation_corriger, annulation_retablir,
-- annulation_relance_impaye, annulation_depasse, annulation_appliquer, annulation_suivi, annulation_motifs, reminder_candidates) ;
-- drop des fonctions et déclencheurs v1.74 ; colonnes et table gardées.
begin;

-- gardes : v1.73 en place ; corps de production attendus (ou déjà la v1.74), sinon arrêt sans rien appliquer
do $g$
declare f record; b text;
begin
  if to_regprocedure('public.annulation_cloturer(uuid)') is null then
    raise exception 'v1.74 : la v1.73 (suivi des régularisations) n''est pas en place : migration arrêtée, rien n''est appliqué'; end if;
  for f in select * from (values
      ('public.show_annuler(uuid, numeric, text, date, text, text, text, text)', '51797c05a10bfbddc9ed63d1ab039f52'),
      ('public.annulation_corriger(uuid, numeric, text, date, text, text, text, text, text)', '8748a42c57e0e0f49a04ae4356cfe6cc'),
      ('public.annulation_retablir(uuid, text)', 'b6af847d0c5cda8e1c4b9c8ba182efcb'),
      ('public.annulation_relance_impaye(uuid)', '4b63e5ecd988ece4f553b50ec831e0ca'),
      ('public.annulation_depasse(uuid)', '6d37f1b4186f1be890694505f6d9956c'),
      ('public.annulation_appliquer(uuid, numeric)', '627c9d9d1a088a6962295a9c86bd1fb8'),
      ('public.annulation_suivi(uuid)', 'b2f431a3aae0bc516c3ce463c48069ec'),
      ('public.annulation_motifs(jsonb)', '64987de45d141f99ceeb61891ffb596e'),
      ('public.reminder_candidates(uuid, boolean)', 'd2ab10c31d77e1c3441434a4c1e595d9')) v(sig, h) loop
    b := (select prosrc from pg_proc where oid = f.sig::regprocedure);
    if md5(b) <> f.h and position('v1.74 (' in b) = 0 then
      raise exception 'v1.74 : % n''est pas la version attendue (empreinte %) : migration arrêtée, rien n''est appliqué', f.sig, md5(b);
    end if;
  end loop;
end $g$;

-- ─── fiche d'annulation : commission (L5), indemnité (L6), coréalisation avec montant (L8), avenant généré (L9) ──────────────
alter table public.annulations add column if not exists commission_retenue_ht numeric(12,2);
alter table public.annulations add column if not exists commission_ligne jsonb;
alter table public.annulations add column if not exists indemnite_ht numeric(12,2);
alter table public.annulations add column if not exists indemnite_tva numeric(5,2);
alter table public.annulations add column if not exists indemnite_payment_id uuid references public.show_payments(id) on delete set null;
alter table public.annulations add column if not exists avenant_doc_id text;
alter table public.annulations add column if not exists avenant_doc_at timestamptz;
alter table public.annulations drop constraint if exists annulations_commission_check;
alter table public.annulations add constraint annulations_commission_check check (commission in ('a_revoir', 'non_due', 'maintenue'));
alter table public.annulations drop constraint if exists annulations_commission_retenue;
alter table public.annulations add constraint annulations_commission_retenue check ((commission = 'maintenue') = (commission_retenue_ht is not null)
  and (commission_retenue_ht is null or (commission_retenue_ht > 0 and commission_retenue_ht < 100000000)));
alter table public.annulations drop constraint if exists annulations_montant;
-- coréalisation, coproduction : montant dû d'après l'origine (ou saisi) ; fiche d'avant la v1.74 : sans montant, à compléter par
-- « Corriger l'annulation » (suivi : « montant dû à saisir »)
alter table public.annulations add constraint annulations_montant check ((regime <> 'cession' or montant_du_ht is not null)
  and (regime in ('cession', 'corea', 'coprod') or montant_du_ht is null));
alter table public.annulations drop constraint if exists annulations_indemnite;
alter table public.annulations add constraint annulations_indemnite check ((indemnite_ht is null) = (indemnite_tva is null)
  and (indemnite_ht is null or (regime in ('cession', 'corea', 'coprod') and indemnite_ht > 0 and indemnite_ht <= montant_du_ht))
  and (indemnite_tva is null or (indemnite_tva >= 0 and indemnite_tva <= 100)));
comment on column public.annulations.commission_retenue_ht is 'v1.74 (L5) : commission L''ArtBo maintenue après annulation (HT) ; vide si à revoir ou non due';
comment on column public.annulations.commission_ligne is 'v1.74 (L5) : état d''origine de la ligne de commission fixée par « Commission… » (montant, montant du moment, nouveau, état)';
comment on column public.annulations.indemnite_ht is 'v1.74 (L6) : indemnité convenue, comprise dans le montant total dû, facturée sur sa propre ligne (indemnite_payment_id)';
comment on column public.annulations.indemnite_tva is 'v1.74 (L6) : TVA de l''indemnité, choisie à chaque fois (traitement fiscal à trancher)';
comment on column public.annulations.avenant_doc_id is 'v1.74 (L9) : Google Doc de l''avenant d''annulation généré (modèle de Réglages › Contrats)';
alter table public.annulations_journal drop constraint if exists annulations_journal_action_check;
alter table public.annulations_journal add constraint annulations_journal_action_check
  check (action in ('annuler', 'corriger', 'retablir', 'avenant', 'cloturer', 'rouvrir', 'commission', 'indemnite', 'avenant_genere'));

-- ─── réécritures (corps v1.72 / v1.73 repris à l'identique, puis modifiés) ──────────────────────────────────────────────────
create or replace function public.show_annuler(p_show uuid, p_montant numeric, p_motif text, p_decide_le date, p_justificatif text default null,
  p_origine text default null, p_commission text default 'a_revoir', p_origine_precision text default null)
 returns public.annulations
 language plpgsql security definer set search_path = public, pg_temp
as $$
declare s public.shows; reg text; a public.annulations; m text := nullif(btrim(p_motif), ''); j text := nullif(btrim(p_justificatif), ''); res jsonb;
        op text := nullif(btrim(p_origine_precision), '');
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if m is null or length(m) > 1000 then raise exception 'Motif obligatoire (1 000 caractères au plus)'; end if;
  if p_origine is null or p_origine not in ('artiste', 'organisateur', 'commun', 'autre') then raise exception 'Indique qui est à l''origine de l''annulation (artiste, organisateur, décision commune ou autre)'; end if;
  if coalesce(p_commission, '') not in ('a_revoir', 'non_due') then raise exception 'Commission : « à revoir » ou « non due »'; end if;
  if length(op) > 500 then raise exception 'Précision sur l''origine : 500 caractères au plus'; end if;
  if p_decide_le is null then raise exception 'Date de la décision obligatoire'; end if;
  if length(j) > 1000 then raise exception 'Justificatif : 1 000 caractères au plus'; end if;
  select * into s from public.shows where id = p_show for update;
  if not found then raise exception 'Date introuvable'; end if;
  if s.status in ('Annulée', 'Sans Suite') then raise exception 'Date déjà en « % »', s.status; end if;
  if s.archived_at is not null then raise exception 'Date archivée : restaure-la d''abord'; end if;
  if exists (select 1 from public.annulations x where x.show_id = s.id and x.retablie_at is null) then raise exception 'Cette date a déjà une fiche d''annulation'; end if;
  if not public.show_engagee(s.id) then raise exception 'Date non engagée : elle passe en « Annulée » directement, sans fiche'; end if;
  reg := public.annulation_regime(s);
  -- v1.74 (L8, décision d'Anthony du 29/11/2026, 11 h 40) : coréalisation et coproduction — billets remboursés ; ni solde à facturer, ni
  -- partage de résultat, ni reversement. Nous annulons (origine « artiste ») : montant dû 0 (acompte encaissé remboursé) ; l'organisateur
  -- annule : acompte facturé gardé (montant dû = acompte facturé net) ; décision commune ou autre : montant saisi.
  -- Même calcul : js/annulation-regles.js montantDuAuto
  if reg in ('corea', 'coprod') and public.annulation_du_auto(p_show, p_origine) is not null then
    if p_montant is not null and abs(p_montant - public.annulation_du_auto(p_show, p_origine)) > 0.005 then
      raise exception 'Montant dû calculé d''après l''origine de l''annulation (% € HT) : ne le saisis pas', public.annulation_du_auto(p_show, p_origine); end if;
    p_montant := public.annulation_du_auto(p_show, p_origine);
  end if;
  if reg in ('cession', 'corea', 'coprod') and (p_montant is null or p_montant = 'NaN'::numeric or p_montant < 0 or p_montant >= 100000000) then
    raise exception 'Montant total dû après annulation à saisir (HT, acompte compris ; 0 = sans frais)'; end if;
  if reg not in ('cession', 'corea', 'coprod') and p_montant is not null then raise exception 'Pas de montant à saisir pour cette date (calcul hors de ce lot)'; end if;
  insert into public.annulations (show_id, regime, montant_du_ht, motif, origine, origine_precision, commission, decide_le, justificatif, statut_avant, initial, created_by)
  values (s.id, reg, case when reg in ('cession', 'corea', 'coprod') then round(p_montant, 2) end, m, p_origine, op, p_commission, p_decide_le, j, s.status, public.annulation_copie(s.id), auth.jwt() ->> 'email')
  returning * into a;
  perform set_config('matrice.annulation', 'on', true);
  if reg in ('cession', 'corea', 'coprod') then res := public.annulation_appliquer(s.id, a.montant_du_ht); end if;
  update public.shows set status = 'Annulée' where id = s.id;
  perform set_config('matrice.annulation', '', true);
  update public.annulations set lignes = coalesce(res -> 'plan', '[]'::jsonb), empreinte = public.annulation_empreinte(s.id) where id = a.id returning * into a;
  insert into public.annulations_journal (annulation_id, show_id, action, avant, apres, motif, auteur)
  values (a.id, s.id, 'annuler', jsonb_build_object('status', s.status), jsonb_build_object('status', 'Annulée', 'montant_du_ht', a.montant_du_ht,
    'origine', a.origine, 'origine_precision', a.origine_precision, 'commission', a.commission, 'decide_le', a.decide_le, 'justificatif', a.justificatif, 'lignes', a.lignes), m, auth.jwt() ->> 'email');
  return a;
end $$;

create or replace function public.annulation_corriger(p_id uuid, p_montant numeric, p_motif text, p_decide_le date, p_justificatif text, p_motif_correction text,
  p_origine text default null, p_commission text default null, p_origine_precision text default null)
 returns public.annulations
 language plpgsql security definer set search_path = public, pg_temp
as $$
declare a public.annulations; n public.annulations; m text := nullif(btrim(p_motif), ''); mc text := nullif(btrim(p_motif_correction), '');
        j text := nullif(btrim(p_justificatif), ''); res jsonb; gardees jsonb; op text := nullif(btrim(p_origine_precision), '');
begin
  -- v1.73 (L4) : vérification de la clôture à la fin (annulation_verifier_cloture)
  -- v1.74 (L5, L6, L8) : coréalisation et coproduction avec montant dû ; l'indemnité garde sa ligne (montant de cession = montant dû − indemnité) ;
  -- la commission ne change que par « Commission… » (annulation_commission)
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  -- v1.72.3 : origine et commission corrigibles (vides = inchangées) ; précision : remplacée telle que saisie
  if p_origine is not null and p_origine not in ('artiste', 'organisateur', 'commun', 'autre') then raise exception 'Indique qui est à l''origine de l''annulation (artiste, organisateur, décision commune ou autre)'; end if;
  if length(op) > 500 then raise exception 'Précision sur l''origine : 500 caractères au plus'; end if;
  if mc is null or length(mc) > 1000 then raise exception 'Motif de la correction obligatoire (1 000 caractères au plus)'; end if;
  if m is null or length(m) > 1000 then raise exception 'Motif obligatoire (1 000 caractères au plus)'; end if;
  if p_decide_le is null then raise exception 'Date de la décision obligatoire'; end if;
  if length(j) > 1000 then raise exception 'Justificatif : 1 000 caractères au plus'; end if;
  select * into a from public.annulations where id = p_id and retablie_at is null for update;
  if not found then raise exception 'Fiche d''annulation introuvable ou rétablie'; end if;
  perform 1 from public.shows where id = a.show_id for update;
  if p_commission is not null and p_commission is distinct from a.commission then
    raise exception 'La commission se change par « Commission… » (fiche d''annulation)'; end if;
  -- v1.74 (L8, décision d'Anthony du 29/11/2026, 11 h 40) : coréalisation et coproduction — billets remboursés ; ni solde à facturer, ni
  -- partage de résultat, ni reversement. Nous annulons (origine « artiste ») : montant dû 0 (acompte encaissé remboursé) ; l'organisateur
  -- annule : acompte facturé gardé (montant dû = acompte facturé net) ; décision commune ou autre : montant saisi.
  -- Même calcul : js/annulation-regles.js montantDuAuto
  if a.regime in ('corea', 'coprod') and public.annulation_du_auto(a.show_id, coalesce(p_origine, a.origine)) is not null then
    if p_montant is not null and abs(p_montant - public.annulation_du_auto(a.show_id, coalesce(p_origine, a.origine))) > 0.005 then
      raise exception 'Montant dû calculé d''après l''origine de l''annulation (% € HT) : ne le saisis pas', public.annulation_du_auto(a.show_id, coalesce(p_origine, a.origine)); end if;
    p_montant := public.annulation_du_auto(a.show_id, coalesce(p_origine, a.origine));
  end if;
  if a.regime in ('cession', 'corea', 'coprod') and (p_montant is null or p_montant = 'NaN'::numeric or p_montant < 0 or p_montant >= 100000000) then
    raise exception 'Montant total dû après annulation à saisir (HT, acompte compris ; 0 = sans frais)'; end if;
  if a.regime not in ('cession', 'corea', 'coprod') and p_montant is not null then raise exception 'Pas de montant à saisir pour cette date (calcul hors de ce lot)'; end if;
  if a.indemnite_ht is not null and p_montant < a.indemnite_ht - 0.005 then
    raise exception 'Le montant total dû comprend l''indemnité (% € HT) : il ne peut pas être plus petit (retire d''abord l''indemnité)', a.indemnite_ht; end if;
  perform set_config('matrice.annulation', 'on', true);
  if a.regime in ('cession', 'corea', 'coprod') then
    -- lignes émises depuis l'annulation : gardées telles quelles (leur plan d'origine reste dans la fiche) ; les autres sont recalculées
    select coalesce(jsonb_agg(e), '[]'::jsonb) into gardees from jsonb_array_elements(a.lignes) e
     where exists (select 1 from public.show_payments x where x.id = (e ->> 'payment_id')::uuid and public.payment_is_emitted(x));
    perform public.annulation_defaire(a);
    res := public.annulation_appliquer(a.show_id, round(p_montant - coalesce(a.indemnite_ht, 0), 2));
  end if;
  perform set_config('matrice.annulation', '', true);
  update public.annulations set montant_du_ht = case when a.regime in ('cession', 'corea', 'coprod') then round(p_montant, 2) end, motif = m, decide_le = p_decide_le, justificatif = j,
    origine = coalesce(p_origine, a.origine), commission = coalesce(p_commission, a.commission), origine_precision = case when p_origine is null then a.origine_precision else op end,
    lignes = case when a.regime in ('cession', 'corea', 'coprod') then gardees || coalesce(res -> 'plan', '[]'::jsonb) else a.lignes end,
    corrige_at = now(), corrige_par = auth.jwt() ->> 'email'
   where id = a.id returning * into n;
  update public.annulations set empreinte = public.annulation_empreinte(a.show_id) where id = a.id returning * into n;
  insert into public.annulations_journal (annulation_id, show_id, action, avant, apres, motif, auteur)
  values (a.id, a.show_id, 'corriger', jsonb_build_object('montant_du_ht', a.montant_du_ht, 'motif', a.motif, 'origine', a.origine, 'origine_precision', a.origine_precision,
      'commission', a.commission, 'decide_le', a.decide_le, 'justificatif', a.justificatif, 'lignes', a.lignes),
    jsonb_build_object('montant_du_ht', n.montant_du_ht, 'motif', n.motif, 'origine', n.origine, 'origine_precision', n.origine_precision,
      'commission', n.commission, 'decide_le', n.decide_le, 'justificatif', n.justificatif, 'lignes', n.lignes), mc, auth.jwt() ->> 'email');
  -- v1.73 (L4) : dossier régularisé dont la correction fait réapparaître un reste → rouvert (cause dans l'historique)
  perform public.annulation_verifier_cloture(a.show_id, 'Annulation corrigée');
  select * into n from public.annulations where id = a.id;
  return n;
end $$;

create or replace function public.annulation_retablir(p_id uuid, p_motif text) returns public.annulations
 language plpgsql security definer set search_path = public, pg_temp
as $$
declare a public.annulations; n public.annulations; m text := nullif(btrim(p_motif), '');
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if m is null or length(m) > 1000 then raise exception 'Motif obligatoire (1 000 caractères au plus)'; end if;
  select * into a from public.annulations where id = p_id and retablie_at is null for update;
  if not found then raise exception 'Fiche d''annulation introuvable ou déjà rétablie'; end if;
  perform 1 from public.shows where id = a.show_id for update;
  if public.annulation_empreinte(a.show_id) is distinct from a.empreinte then
    raise exception 'Une facture, un avoir, un paiement ou un remboursement a été ajouté ou modifié depuis l''annulation : la date reste à régulariser (rien n''est rétabli)';
  end if;
  perform set_config('matrice.annulation', 'on', true);
  perform public.annulation_defaire(a);
  -- v1.74 (L5) : restitution de commission enregistrée depuis l'annulation (mouvement réel) → pas de rétablissement (§6.27)
  if exists (select 1 from public.commission_restitutions r where r.show_id = a.show_id and r.annule_at is null) then
    raise exception 'Une restitution de commission est enregistrée depuis l''annulation : la date ne se rétablit plus (annule d''abord la restitution)'; end if;
  -- v1.74 (L5) : ligne de commission fixée par « Commission… » remise à son montant d'avant ; (L6) indemnité non émise retirée
  if a.commission_ligne is not null then
    update public.show_payments x set amount = case when a.commission_ligne ->> 'amount' is not null then (a.commission_ligne ->> 'amount')::numeric end, annulation = null
     where x.id = (a.commission_ligne ->> 'payment_id')::uuid and x.annulation is not null;
  end if;
  if a.indemnite_payment_id is not null then
    delete from public.show_payments x where x.id = a.indemnite_payment_id and not public.payment_is_emitted(x);
  end if;
  update public.shows set status = a.statut_avant where id = a.show_id;
  update public.annulations set retablie_at = now(), retablie_par = auth.jwt() ->> 'email', retablie_motif = m where id = a.id returning * into n;
  perform set_config('matrice.annulation', '', true);
  insert into public.annulations_journal (annulation_id, show_id, action, avant, apres, motif, auteur)
  values (a.id, a.show_id, 'retablir', jsonb_build_object('status', 'Annulée', 'lignes', a.lignes), jsonb_build_object('status', a.statut_avant), m, auth.jwt() ->> 'email');
  return n;
end $$;

create or replace function public.annulation_relance_impaye(p_show uuid) returns boolean
 language sql stable security definer set search_path = public, pg_temp
as $$
  -- v1.74 (L8) : coréalisation et coproduction comme une cession
  select coalesce((
    select (select coalesce(sum(public.annulation_reste_ht(p)), 0) from public.show_payments p
             where p.show_id = p_show and p.hors_calcul is null and p.kind in ('acompte', 'solde', 'autre') and public.payment_is_emitted(p)
               and p.sent_at is not null and p.paid_at is null and not p.reminders_paused
               and not coalesce(p.amount > 0 and public.avoir_couvert(p.id) > 0 and public.avoir_couvert(p.id) >= p.amount - 0.005, false))
           <= greatest(0, a.montant_du_ht - (select coalesce(sum(public.annulation_encaisse_ht(p)), 0) from public.show_payments p
                                             where p.show_id = p_show and p.hors_calcul is null and p.kind in ('acompte', 'solde', 'autre'))) + 0.01
      from public.annulations a where a.show_id = p_show and a.retablie_at is null and a.regime in ('cession', 'corea', 'coprod')), false)
$$;

create or replace function public.annulation_depasse(p_show uuid) returns boolean
 language sql stable security definer set search_path = public, pg_temp
as $$
  -- v1.74 (L8) : coréalisation et coproduction comme une cession
  select coalesce((
    select (select coalesce(sum(greatest(0, coalesce(public.payment_amount_now(x), 0) - least(public.avoir_couvert(x.id), greatest(0, coalesce(public.payment_amount_now(x), 0))))), 0)
              from public.show_payments x
             where x.show_id = p_show and x.hors_calcul is null and x.kind in ('acompte', 'solde', 'autre') and public.payment_is_emitted(x))
           > a.montant_du_ht + 0.005
      from public.annulations a where a.show_id = p_show and a.retablie_at is null and a.regime in ('cession', 'corea', 'coprod')), false)
$$;

-- ─── L8 : montant dû d'une coréalisation / coproduction annulée, d'après l'origine (même calcul : montantDuAuto) ─────────────
create or replace function public.annulation_du_auto(p_show uuid, p_origine text) returns numeric
 language sql stable security definer set search_path = public, pg_temp
as $$
  -- v1.74 (L8) : nous annulons (artiste) → 0 ; l'organisateur annule → acompte facturé net d'avoirs ; sinon : montant saisi (null)
  select case p_origine when 'artiste' then 0::numeric
    when 'organisateur' then round(coalesce((select sum(greatest(0, coalesce(public.payment_amount_now(x), 0)
      - least(public.avoir_couvert(x.id), greatest(0, coalesce(public.payment_amount_now(x), 0)))))
      from public.show_payments x where x.show_id = p_show and x.hors_calcul is null and x.kind = 'acompte' and public.payment_is_emitted(x)), 0), 2) end
$$;
revoke all on function public.annulation_du_auto(uuid, text) from public, anon, authenticated;

-- ─── suivi des régularisations (même calcul : js/annulation-regles.js suiviRegularisation, suiviCommission) ─────────────────
create or replace function public.annulation_suivi(p_show uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, pg_temp
as $$
-- v1.74 (L5, L6, L8) : commission (cible = 0 si non due, montant retenu si maintenue ; production : versé moins restitué, booking :
-- facturé net et encaissé), coréalisation et coproduction comme une cession (montant dû d'après l'origine ; ni solde, ni partage,
-- ni reversement), booking (commission seule, sans avenant) ; l'indemnité (L6) est une ligne de la date, comptée comme les autres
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
      c_tva := coalesce(c.vat_rate, 20);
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
               and r.sens = 'encaissement') then round(coalesce(public.payment_amount_now(p), 0) * (1 + public.annulation_tva(p) / 100), 2) else 0 end;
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

create or replace function public.annulation_motifs(v jsonb) returns text
 language sql immutable set search_path = public, pg_temp
as $$
  -- v1.74 (L5) : commission à régulariser
  select string_agg(case b ->> 'code' when 'regime' then 'montant dû à saisir'
    when 'facturation' then 'reste à facturer' when 'avoir' then 'avoir à émettre' when 'encaissement' then 'reste à encaisser'
    when 'remboursement' then 'reste à rembourser' when 'a_rattacher' then 'avoir importé à rattacher sur la date'
    when 'avenant' then 'avenant signé à renseigner' when 'commission' then 'commission à revoir ou à régulariser' else b ->> 'code' end, ' ; ')
  from jsonb_array_elements(coalesce(v -> 'blocages', '[]'::jsonb)) b
$$;
revoke all on function public.annulation_motifs(jsonb) from public, anon, authenticated;

-- ─── L5 : commission d'une date annulée (même règle : js/annulation-regles.js suiviCommission) ──────────────────────────────
-- « à revoir », « non due » ou « maintenue » (montant HT retenu) ; motif obligatoire. La ligne de commission NON figée (production :
-- aucun versement ; booking : facture non émise) prend le montant retenu (0 = ne doit plus être émise), montant d'origine gardé dans
-- la fiche ; une ligne figée garde son montant (l'écart reste à régulariser : versement, restitution, avoir, remboursement).
create or replace function public.annulation_commission(p_id uuid, p_statut text, p_retenue numeric, p_motif text) returns public.annulations
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L5)
declare a public.annulations; n public.annulations; c public.show_payments; m text := nullif(btrim(p_motif), ''); plan jsonb; t numeric;
        cid uuid; fige boolean; origine numeric; avant_amount numeric; booking boolean;
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if coalesce(p_statut, '') not in ('a_revoir', 'non_due', 'maintenue') then raise exception 'Commission : « à revoir », « non due » ou « maintenue »'; end if;
  if m is null or length(m) > 1000 then raise exception 'Motif obligatoire (1 000 caractères au plus)'; end if;
  if p_statut = 'maintenue' and (p_retenue is null or p_retenue = 'NaN'::numeric or p_retenue <= 0 or p_retenue >= 100000000) then
    raise exception 'Montant de la commission maintenue à saisir (HT, plus de 0 €)'; end if;
  if p_statut <> 'maintenue' and p_retenue is not null then raise exception 'Pas de montant pour une commission à revoir ou non due'; end if;
  select * into a from public.annulations where id = p_id and retablie_at is null for update;
  if not found then raise exception 'Fiche d''annulation introuvable ou rétablie'; end if;
  if a.regime = 'coprod' then raise exception 'Coproduction : pas de commission L''ArtBo sur cette date'; end if;
  perform 1 from public.shows where id = a.show_id for update;
  booking := a.regime = 'booking';
  perform set_config('matrice.annulation', 'on', true);
  -- ligne fixée par une décision précédente : remise à son montant d'origine si elle n'est pas figée depuis
  if a.commission_ligne is not null then
    update public.show_payments x set amount = case when a.commission_ligne ->> 'amount' is not null then (a.commission_ligne ->> 'amount')::numeric end, annulation = null
     where x.id = (a.commission_ligne ->> 'payment_id')::uuid and x.annulation is not null
       and not (case when booking then public.payment_is_emitted(x)
                     else x.paid_at is not null or exists (select 1 from public.commission_transfers t where t.payment_id = x.id) end);
  end if;
  select * into c from public.show_payments x where x.show_id = a.show_id and x.hors_calcul is null and x.kind = 'artbo' order by x.sort nulls last, x.id limit 1;
  cid := c.id; plan := a.commission_ligne;
  if cid is not null then
    fige := case when booking then public.payment_is_emitted(c)
                 else c.paid_at is not null or exists (select 1 from public.commission_transfers t where t.payment_id = c.id) end;
    if not fige then
      plan := null;
      if p_statut <> 'a_revoir' then
        t := case when p_statut = 'non_due' then 0 else round(p_retenue, 2) end;
        avant_amount := c.amount; origine := round(coalesce(public.payment_amount_now(c), 0), 2);
        plan := jsonb_build_object('payment_id', c.id, 'amount', avant_amount, 'montant_initial', origine, 'nouveau', t,
          'etat', case when t > 0 then 'recalculee' else 'abandonnee' end);
        update public.show_payments set amount = t, annulation = plan ->> 'etat' where id = c.id;
      end if;
    end if;
  end if;
  perform set_config('matrice.annulation', '', true);
  update public.annulations set commission = p_statut, commission_retenue_ht = case when p_statut = 'maintenue' then round(p_retenue, 2) end,
    commission_ligne = plan where id = a.id returning * into n;
  update public.annulations set empreinte = public.annulation_empreinte(a.show_id) where id = a.id returning * into n;
  insert into public.annulations_journal (annulation_id, show_id, action, avant, apres, motif, auteur)
  values (a.id, a.show_id, 'commission', jsonb_build_object('commission', a.commission, 'commission_retenue_ht', a.commission_retenue_ht, 'commission_ligne', a.commission_ligne),
    jsonb_build_object('commission', n.commission, 'commission_retenue_ht', n.commission_retenue_ht, 'commission_ligne', n.commission_ligne), m, auth.jwt() ->> 'email');
  perform public.annulation_verifier_cloture(a.show_id, 'Commission modifiée');
  select * into n from public.annulations where id = a.id;
  return n;
end $$;

-- ─── L6 : indemnité d'annulation, ligne distincte comprise dans le montant total dû ────────────────────────────────────────
-- applique le montant de cession aux lignes NON émises, hors ligne d'indemnité (v1.74) — même calcul : js/annulation-regles.js
-- planAnnulation (appelée avec montant dû − indemnité). Transaction annoncée (matrice.annulation = on).
create or replace function public.annulation_appliquer(p_show uuid, p_du numeric) returns jsonb
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L6) : la ligne d'indemnité (annulations.indemnite_payment_id) n'est ni comptée ni recalculée ici
declare fact numeric; reste numeric; cible uuid; p public.show_payments; init numeric; nouv numeric; plan jsonb := '[]'::jsonb; ind uuid;
begin
  select a.indemnite_payment_id into ind from public.annulations a where a.show_id = p_show and a.retablie_at is null;
  select coalesce(sum(greatest(0, coalesce(public.payment_amount_now(x), 0) - least(public.avoir_couvert(x.id), greatest(0, coalesce(public.payment_amount_now(x), 0))))), 0)
    into fact from public.show_payments x
   where x.show_id = p_show and x.hors_calcul is null and x.kind in ('acompte', 'solde', 'autre') and public.payment_is_emitted(x) and x.id is distinct from ind;
  reste := greatest(0, round(p_du - fact, 2));
  select x.id into cible from public.show_payments x
   where x.show_id = p_show and x.hors_calcul is null and x.kind in ('acompte', 'solde', 'autre') and not public.payment_is_emitted(x) and x.id is distinct from ind
   order by (x.kind = 'solde') desc, x.sort nulls last, x.id limit 1;
  -- montants initiaux lus AVANT toute écriture (le solde calculé dépend des acomptes)
  for p in select * from public.show_payments x where x.show_id = p_show and x.hors_calcul is null and x.kind in ('acompte', 'solde', 'autre')
             and not public.payment_is_emitted(x) and x.id is distinct from ind order by x.sort nulls last, x.id loop
    init := round(coalesce(public.payment_amount_now(p), 0), 2);
    nouv := case when p.id = cible then reste else 0 end;
    plan := plan || jsonb_build_object('payment_id', p.id, 'kind', p.kind, 'label', p.label, 'pct', p.pct, 'amount', p.amount, 'montant_initial', init,
      'nouveau', nouv, 'etat', case when nouv > 0 then 'recalculee' else 'abandonnee' end);
  end loop;
  update public.show_payments x set amount = (e ->> 'nouveau')::numeric, annulation = e ->> 'etat'
    from jsonb_array_elements(plan) e where x.id = (e ->> 'payment_id')::uuid;
  return jsonb_build_object('facture_net', fact, 'reste', reste, 'plan', plan);
end $$;
revoke all on function public.annulation_appliquer(uuid, numeric) from public, anon, authenticated;

-- indemnité : montant HT (vide = aucune), TVA choisie à chaque fois, motif obligatoire ; recalcule les lignes de cession non émises
create or replace function public.annulation_indemnite(p_id uuid, p_ht numeric, p_tva numeric, p_motif text) returns public.annulations
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L6)
declare a public.annulations; n public.annulations; i public.show_payments; m text := nullif(btrim(p_motif), ''); gardees jsonb; res jsonb; iid uuid;
        ht numeric := case when p_ht is null then null else round(p_ht, 2) end;
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if m is null or length(m) > 1000 then raise exception 'Motif obligatoire (1 000 caractères au plus)'; end if;
  select * into a from public.annulations where id = p_id and retablie_at is null for update;
  if not found then raise exception 'Fiche d''annulation introuvable ou rétablie'; end if;
  if a.regime not in ('cession', 'corea', 'coprod') or a.montant_du_ht is null then raise exception 'Indemnité : seulement sur une date avec un montant total dû (cession, coréalisation, coproduction)'; end if;
  perform 1 from public.shows where id = a.show_id for update;
  if ht is not null and (p_ht = 'NaN'::numeric or ht <= 0 or ht >= 100000000) then raise exception 'Montant de l''indemnité : plus de 0 € HT'; end if;
  if ht is not null and ht > a.montant_du_ht + 0.005 then
    raise exception 'L''indemnité fait partie du montant total dû (% € HT) : elle ne peut pas le dépasser (corrige d''abord le montant dû)', a.montant_du_ht; end if;
  if ht is not null and (p_tva is null or p_tva = 'NaN'::numeric or p_tva < 0 or p_tva > 100) then
    raise exception 'TVA de l''indemnité à choisir (traitement fiscal à préciser)'; end if;
  if ht is null and p_tva is not null then raise exception 'Pas de TVA sans indemnité'; end if;
  if a.indemnite_payment_id is not null then select * into i from public.show_payments where id = a.indemnite_payment_id; end if;
  if i.id is not null and public.payment_is_emitted(i) and (ht is distinct from round(coalesce(public.payment_amount_now(i), 0), 2) or p_tva is distinct from i.vat_rate) then
    raise exception 'Facture d''indemnité déjà émise : elle ne se modifie plus (avoir à émettre dans Pennylane, puis corrige l''indemnité)'; end if;
  perform set_config('matrice.annulation', 'on', true);
  select coalesce(jsonb_agg(e), '[]'::jsonb) into gardees from jsonb_array_elements(a.lignes) e
   where exists (select 1 from public.show_payments x where x.id = (e ->> 'payment_id')::uuid and public.payment_is_emitted(x));
  perform public.annulation_defaire(a);
  iid := i.id;
  if ht is null then
    if iid is not null and not public.payment_is_emitted(i) then delete from public.show_payments where id = iid; end if;
    if iid is not null and not public.payment_is_emitted(i) then iid := null; end if;
  elsif iid is not null then
    if not public.payment_is_emitted(i) then update public.show_payments set amount = ht, vat_rate = p_tva, annulation = 'recalculee' where id = iid; end if;
  else
    insert into public.show_payments (show_id, kind, label, amount, vat_rate, sort, annulation)
    values (a.show_id, 'autre', 'Indemnité d''annulation', ht, p_tva, 900, 'recalculee') returning id into iid;
  end if;
  update public.annulations set indemnite_ht = ht, indemnite_tva = case when ht is null then null else p_tva end, indemnite_payment_id = iid where id = a.id;
  res := public.annulation_appliquer(a.show_id, round(a.montant_du_ht - coalesce(ht, 0), 2));
  perform set_config('matrice.annulation', '', true);
  update public.annulations set lignes = gardees || coalesce(res -> 'plan', '[]'::jsonb) where id = a.id;
  update public.annulations set empreinte = public.annulation_empreinte(a.show_id) where id = a.id returning * into n;
  insert into public.annulations_journal (annulation_id, show_id, action, avant, apres, motif, auteur)
  values (a.id, a.show_id, 'indemnite', jsonb_build_object('indemnite_ht', a.indemnite_ht, 'indemnite_tva', a.indemnite_tva, 'lignes', a.lignes),
    jsonb_build_object('indemnite_ht', n.indemnite_ht, 'indemnite_tva', n.indemnite_tva, 'lignes', n.lignes), m, auth.jwt() ->> 'email');
  perform public.annulation_verifier_cloture(a.show_id, 'Indemnité modifiée');
  select * into n from public.annulations where id = a.id;
  return n;
end $$;

-- ─── L7 : report d'une date (décision d'Anthony du 28/11/2026, 14 h 31 ; règle : point-02/L7_report_regle.md) ──────────────
-- Même fiche ; nouvelle date de représentation (plusieurs jours : fin décalée du même nombre de jours, durée gardée — décision du
-- 29/11/2026, 11 h 40) ; avenant de report joint (lien, ajoutable plus tard) ; acompte inchangé (son
-- échéance ne dépend pas du jour du concert) ; seule la date prévue de facturation du solde suit la nouvelle date (J-7, calculée) ;
-- montants et conditions identiques ; aucun avoir, aucun remboursement, aucune réémission. Historique : show_reports.
create table if not exists public.show_reports (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows(id) on delete restrict,
  date_avant date,
  date_apres date not null,
  fin_avant date,   -- date sur plusieurs jours : fin avant / après (décalée du même nombre de jours)
  fin_apres date,
  motif text not null check (btrim(motif) <> '' and length(motif) <= 1000),
  avenant_lien text check (avenant_lien is null or length(avenant_lien) <= 1000),
  avenant_at timestamptz,
  auteur text,
  at timestamptz not null default now()
);
create index if not exists show_reports_show on public.show_reports (show_id, at);
comment on table public.show_reports is 'v1.74 (L7) : historique des reports de dates (date avant / après, motif, avenant de report, auteur) ; jamais supprimé';
alter table public.show_reports enable row level security;
drop policy if exists team_read on public.show_reports;
create policy team_read on public.show_reports for select to authenticated using (public.is_team());
revoke all on public.show_reports from anon;
revoke insert, update, delete, truncate on public.show_reports from authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'show_reports') then
    alter publication supabase_realtime add table public.show_reports;
  end if;
end $$;

-- date confirmée ENGAGÉE (contrat signé, facture émise, encaissement, commission versée, dépense engagée) : son jour ne change que
-- par « Reporter la date » (décision d'Anthony du 29/11/2026, 11 h 40) — même règle : js/report.js (reportRequis)
create or replace function public.shows_report_guard() returns trigger
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L7)
begin
  if new.date is not distinct from old.date or old.date is null or coalesce(current_setting('matrice.report', true), '') = 'on' then return new; end if;
  if old.status in ('Confirmée Salle', 'Confirmée Festival') and public.show_engagee(old.id) then
    raise exception 'Date confirmée engagée : son jour ne change que par « Reporter la date » (nouvelle date, motif, avenant de report)' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.shows_report_guard() from public, anon, authenticated;
drop trigger if exists shows_report_guard on public.shows;
create trigger shows_report_guard before update of date on public.shows for each row execute function public.shows_report_guard();

create or replace function public.show_reporter(p_show uuid, p_date date, p_motif text, p_avenant text default null) returns public.show_reports
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L7)
declare s public.shows; r public.show_reports; m text := nullif(btrim(p_motif), ''); l text := nullif(btrim(p_avenant), '');
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if m is null or length(m) > 1000 then raise exception 'Motif obligatoire (1 000 caractères au plus)'; end if;
  if p_date is null then raise exception 'Nouvelle date de représentation obligatoire'; end if;
  if length(l) > 1000 then raise exception 'Lien de l''avenant : 1 000 caractères au plus'; end if;
  select * into s from public.shows where id = p_show for update;
  if not found then raise exception 'Date introuvable'; end if;
  if s.archived_at is not null then raise exception 'Date archivée : restaure-la d''abord'; end if;
  if s.status not in ('Confirmée Salle', 'Confirmée Festival') then
    raise exception 'Seule une date confirmée se reporte (date annulée : voir sa fiche d''annulation)'; end if;
  if p_date is not distinct from s.date then raise exception 'La nouvelle date est la même que la date actuelle'; end if;
  perform set_config('matrice.report', 'on', true);
  update public.shows set date = p_date, date_end = case when s.date_end is not null and s.date is not null then s.date_end + (p_date - s.date) else s.date_end end
   where id = s.id;
  perform set_config('matrice.report', '', true);
  insert into public.show_reports (show_id, date_avant, date_apres, fin_avant, fin_apres, motif, avenant_lien, avenant_at, auteur)
  values (s.id, s.date, p_date, s.date_end, (select x.date_end from public.shows x where x.id = s.id), m, l, case when l is not null then now() end, auth.jwt() ->> 'email')
  returning * into r;
  return r;
end $$;

-- avenant de report joint plus tard (une seule fois ; un lien déjà donné ne s'écrase pas)
create or replace function public.show_report_avenant(p_report uuid, p_lien text) returns public.show_reports
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L7)
declare r public.show_reports; l text := nullif(btrim(p_lien), '');
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if l is null or length(l) > 1000 then raise exception 'Lien de l''avenant de report obligatoire (1 000 caractères au plus)'; end if;
  select * into r from public.show_reports where id = p_report for update;
  if not found then raise exception 'Report introuvable'; end if;
  if r.avenant_lien is not null then raise exception 'Avenant de report déjà joint à ce report'; end if;
  update public.show_reports set avenant_lien = l, avenant_at = now() where id = r.id returning * into r;
  return r;
end $$;

do $$ declare f text; begin
  foreach f in array array['public.show_reporter(uuid, date, text, text)', 'public.show_report_avenant(uuid, text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ─── L9 : avenant d'annulation généré (modèle de Réglages › Contrats, script Google « contract » inchangé) ────────────────
create or replace function public.annulation_avenant_doc(p_id uuid, p_doc_id text) returns public.annulations
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L9) : garde le Google Doc généré sur la fiche ; un document déjà généré reste dans l'historique (jamais écrasé dans Drive)
declare a public.annulations; n public.annulations; d text := nullif(btrim(p_doc_id), '');
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if d is null or d !~ '^[-_A-Za-z0-9]{20,200}$' then raise exception 'Identifiant du document généré invalide'; end if;
  select * into a from public.annulations where id = p_id and retablie_at is null for update;
  if not found then raise exception 'Fiche d''annulation introuvable ou rétablie'; end if;
  update public.annulations set avenant_doc_id = d, avenant_doc_at = now() where id = a.id returning * into n;
  insert into public.annulations_journal (annulation_id, show_id, action, avant, apres, motif, auteur)
  values (a.id, a.show_id, 'avenant_genere', jsonb_build_object('avenant_doc_id', a.avenant_doc_id), jsonb_build_object('avenant_doc_id', d), null, auth.jwt() ->> 'email');
  return n;
end $$;

do $$ declare f text; begin
  foreach f in array array['public.annulation_commission(uuid, text, numeric, text)', 'public.annulation_indemnite(uuid, numeric, numeric, text)',
    'public.annulation_avenant_doc(uuid, text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ─── L5 : restitution d'une commission versée en trop (production) — décision d'Anthony du 29/11/2026, 11 h 40 ──────────────
-- Action manuelle « Enregistrer une restitution » : mouvement DÉJÀ effectué (montant, date, compte, référence), aucun virement
-- automatique ; le versement d'origine reste (commission_transfers inchangé) ; l'écart restant diminue ; une restitution partielle
-- laisse l'écart ouvert. Une saisie erronée s'annule avec un motif (jamais effacée). Même calcul : js/annulation-regles.js suiviCommission.
create table if not exists public.commission_restitutions (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows(id) on delete restrict,
  payment_id uuid not null references public.show_payments(id) on delete restrict,
  montant numeric(12,2) not null check (montant > 0 and montant < 100000000),
  date date not null,
  compte text not null check (compte in ('compte', 'artbo', 'artiste', 'autre')),   -- mêmes valeurs que reglements.compte (§6.6)
  reference text not null check (btrim(reference) <> '' and length(reference) <= 200),
  auteur text,
  created_at timestamptz not null default now(),
  annule_at timestamptz,
  annule_par text,
  annule_motif text check (annule_motif is null or length(annule_motif) <= 1000),
  check ((annule_at is null) = (annule_motif is null))
);
create index if not exists commission_restitutions_payment on public.commission_restitutions (payment_id);
comment on table public.commission_restitutions is 'v1.74 (L5) : restitutions de commission versée en trop (date annulée, production) ; mouvements déjà faits, jamais effacés';
alter table public.commission_restitutions enable row level security;
drop policy if exists team_read on public.commission_restitutions;
create policy team_read on public.commission_restitutions for select to authenticated using (public.is_team());
revoke all on public.commission_restitutions from anon;
revoke insert, update, delete, truncate on public.commission_restitutions from authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'commission_restitutions') then
    alter publication supabase_realtime add table public.commission_restitutions;
  end if;
end $$;

create or replace function public.commission_restitution(p_show uuid, p_montant numeric, p_date date, p_compte text, p_reference text) returns public.commission_restitutions
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L5)
declare a public.annulations; v jsonb; reste numeric; r public.commission_restitutions; c public.show_payments; ref text := nullif(btrim(p_reference), '');
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if p_montant is null or p_montant = 'NaN'::numeric or p_montant <= 0 or p_montant >= 100000000 then raise exception 'Montant restitué : plus de 0 €'; end if;
  if p_date is null then raise exception 'Date de la restitution obligatoire'; end if;
  if coalesce(p_compte, '') not in ('compte', 'artbo', 'artiste', 'autre') then raise exception 'Compte de départ obligatoire'; end if;
  if ref is null or length(ref) > 200 then raise exception 'Référence du virement obligatoire (200 caractères au plus)'; end if;
  select * into a from public.annulations where show_id = p_show and retablie_at is null for update;
  if not found then raise exception 'Date sans fiche d''annulation : rien à restituer'; end if;
  if a.regime in ('booking', 'coprod') then raise exception 'Restitution : seulement pour une commission versée en production (booking : remboursement de la facture de commission)'; end if;
  select * into c from public.show_payments x where x.show_id = p_show and x.hors_calcul is null and x.kind = 'artbo' order by x.sort nulls last, x.id limit 1;
  if not found then raise exception 'Aucune ligne de commission sur cette date'; end if;
  v := public.annulation_suivi(p_show) -> 'commission';
  if v ->> 'cible' is null then raise exception 'Commission à revoir : décide d''abord « non due » ou « maintenue »'; end if;
  reste := round((v ->> 'verse')::numeric - (v ->> 'cible')::numeric, 2);
  if reste <= 0.005 then raise exception 'Aucun trop-versé à restituer sur cette date'; end if;
  if round(p_montant, 2) > reste + 0.005 then raise exception 'Restitution plus grande que le trop-versé restant (% €)', reste; end if;
  insert into public.commission_restitutions (show_id, payment_id, montant, date, compte, reference, auteur)
  values (p_show, c.id, round(p_montant, 2), p_date, p_compte, ref, auth.jwt() ->> 'email') returning * into r;
  return r;
end $$;

create or replace function public.commission_restitution_annuler(p_id uuid, p_motif text) returns public.commission_restitutions
 language plpgsql security definer set search_path = public, pg_temp
as $$
-- v1.74 (L5) : saisie erronée annulée avec un motif (jamais effacée) ; un dossier régularisé qui retrouve un écart est rouvert
declare r public.commission_restitutions; m text := nullif(btrim(p_motif), '');
begin
  if not public.is_team() then raise exception 'Accès refusé'; end if;
  if m is null or length(m) > 1000 then raise exception 'Motif obligatoire (1 000 caractères au plus)'; end if;
  select * into r from public.commission_restitutions where id = p_id for update;
  if not found then raise exception 'Restitution introuvable'; end if;
  if r.annule_at is not null then raise exception 'Restitution déjà annulée'; end if;
  update public.commission_restitutions set annule_at = now(), annule_par = auth.jwt() ->> 'email', annule_motif = m where id = r.id returning * into r;
  perform public.annulation_verifier_cloture(r.show_id, 'Restitution de commission annulée');
  return r;
end $$;

do $$ declare f text; begin
  foreach f in array array['public.commission_restitution(uuid, numeric, date, text, text)', 'public.commission_restitution_annuler(uuid, text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- reminder_candidates : v1.73 + coréalisation (L8) — v1.74 (L8)
create or replace function public.reminder_candidates(p_show uuid default null, p_all boolean default false)
 returns table (r text, show_id uuid, k text, raw date, w boolean, t text, venue text, proj text, date date, city text, nxt jsonb, reactiv text)
 language sql stable security definer set search_path to 'public'
as $function$
  with s as (
    -- v1.74 (L8) : coréalisation et coproduction annulées (montant dû d'après l'origine) : mêmes rappels qu'une cession
    -- v1.73 (L4) : rappels « Avoir à émettre » et « Remboursement à faire » (annulation_suivi)
    -- v1.72 (L3) : date annulée avec une fiche d'annulation (décisions du 28/11/2026, 12 h 08, 13 h 25 et 14 h 31), cession seulement :
    -- « Facture à faire » dès le jour de l'annulation pour chaque ligne recalculée non émise de montant positif (annulation_facture) ; « Facture à envoyer » tant que le facturé net ne dépasse pas
    -- le montant retenu (envoi_ok, annulation_depasse) ; impayé seulement si le montant réclamé ne dépasse pas ce qui reste dû
    -- (impaye_ok, annulation_relance_impaye) ; rien d'autre (lignes « ne doit plus être émise » exclues : f) — même règle : js/reminders.js
    select an.id is not null annule, (an.id is not null and an.regime in ('cession', 'corea', 'coprod') and public.annulation_relance_impaye(sh.id)) impaye_ok,
      (an.id is not null and an.regime in ('cession', 'corea', 'coprod') and not public.annulation_depasse(sh.id)) envoi_ok,
      an.regime an_regime, (an.created_at at time zone 'Europe/Paris')::date annul_le,   -- v1.72.3 : jour de l'annulation (Paris)
      -- v1.73 (L4) : suivi des régularisations (avoir à émettre, remboursement à faire) — même calcul : js/annulation-regles.js
      case when an.regime in ('cession', 'corea', 'coprod') then public.annulation_suivi(sh.id) end suivi,
      sh.id, sh.date, sh.venue, sh.city, coalesce(sh.prod_mode,'production') mode, coalesce(pr.name,'') proj,
      -- rappels administratifs (étapes, boucles, factures à faire, partenaire) : dates passées de plus de 120 jours exclues ;
      -- factures (à envoyer, impayées) et commission à virer : sans limite de durée (Q13, décision du 27/10)
      (sh.date is null or sh.date >= (now() at time zone 'Europe/Paris')::date - 120) recent,
      sh.reminders_next nxt, to_char(sh.reminders_reactivated_at, 'YYYYMMDDHH24MISS') reactiv,   -- v1.60.3 : relances réactivées
      public.delais_dossier(sh.created_at) cfg,   -- v1.64 délais
      sh.conf_kit_sent, sh.precontract_done, sh.contract_sent, sh.contract_signed, sh.contract_cosigned_sent, sh.boucle_tech, sh.boucle_com,
      a.id a_id,
      (a.sent_at is not null or a.paid_at is not null or nullif(btrim(a.invoice_number), '') is not null or nullif(btrim(a.pennylane_id), '') is not null) a_emis,
      -- v1.61.1 solde prévu : acompte RETIRÉ (0 % ou 0 €, non facturé) — plus dû, plus réclamé (même règle : js/calc.js acompteRetire)
      coalesce(a.amount = 0 or (a.amount is null and a.pct = 0), false) a_retire,
      so.id so_id,
      (so.sent_at is not null or so.paid_at is not null or nullif(btrim(so.invoice_number), '') is not null or nullif(btrim(so.pennylane_id), '') is not null) so_emis,
      c.id c_id, c.label c_label,
      (c.sent_at is not null or c.paid_at is not null or nullif(btrim(c.invoice_number), '') is not null or nullif(btrim(c.pennylane_id), '') is not null) c_emis,
      case when c.id is null then null when c.paid_at is not null and public.commission_transferred(c.id) = 0 then 0
           else greatest(public.commission_total(c) - public.commission_transferred(c.id), 0) end c_reste,
      pt.id pt_id, pt.sent_at pt_sent, pt.paid_at pt_paid, pt.label pt_label,
      -- premier encaissement, même partiel, toutes lignes acompte / solde confondues (Q14)
      -- v1.70 (L2a) : encaissement partiel enregistré (reglements) compris — même règle : js/reminders.js (premierEncaissement)
      least((select min(x.paid_at) from show_payments x where x.show_id = sh.id and x.hors_calcul is null and x.kind in ('acompte', 'solde')),
            (select min(r.date) from reglements r join show_payments x on x.id = r.payment_id where r.show_id = sh.id and x.hors_calcul is null
               and x.kind in ('acompte', 'solde') and r.sens = 'encaissement' and r.etat = 'fait' and r.annule_at is null)) cashed
    from shows sh
    left join projects pr on pr.id = sh.project_id
    left join annulations an on an.show_id = sh.id and an.retablie_at is null
    left join lateral (select * from show_payments x where x.show_id = sh.id and x.hors_calcul is null and x.kind = 'acompte' order by sort limit 1) a on true
    left join lateral (select * from show_payments x where x.show_id = sh.id and x.hors_calcul is null and x.kind = 'solde' order by sort limit 1) so on true
    left join lateral (select * from show_payments x where x.show_id = sh.id and x.hors_calcul is null and x.kind = 'artbo' order by sort limit 1) c on true
    left join lateral (select * from show_payments x where x.show_id = sh.id and x.hors_calcul is null and x.kind = 'partner' order by sort limit 1) pt on true
    where (sh.status in ('Confirmée Salle','Confirmée Festival') or (sh.status = 'Annulée' and an.id is not null))
      and sh.archived_at is null   -- v1.60.3 : une date archivée ne produit aucun rappel (comme dans js/reminders.js)
      and (p_all or sh.reminders_suspended_at is null)   -- v1.60.3 : date restaurée, relances pas encore réactivées (p_all : relances concernées malgré la suspension)
      and (p_show is null or sh.id = p_show)
  ), d as (
    -- délais de la date : on (activée) et n (délai) par règle
    select s.*, (cfg #>> '{precontrat,on}')::boolean on_pc, (cfg #>> '{precontrat,n}')::int n_pc,
      (cfg #>> '{contrat_envoi,on}')::boolean on_ce, (cfg #>> '{contrat_envoi,n}')::int n_ce,
      (cfg #>> '{contrat_signe,on}')::boolean on_cs, (cfg #>> '{contrat_signe,n}')::int n_cs,
      (cfg #>> '{contrat_cosigne,on}')::boolean on_cc, (cfg #>> '{contrat_cosigne,n}')::int n_cc,
      (cfg #>> '{facture_acompte,on}')::boolean on_fa, (cfg #>> '{facture_acompte,n}')::int n_fa,
      (cfg #>> '{solde_envoi,on}')::boolean on_so, (cfg #>> '{solde_envoi,n}')::int n_so,
      (cfg #>> '{booking_commission,on}')::boolean on_bc, (cfg #>> '{booking_commission,n}')::int n_bc,
      (cfg #>> '{facture_envoi,on}')::boolean on_fe, (cfg #>> '{facture_envoi,n}')::int n_fe,
      (cfg #>> '{paiement,on}')::boolean on_pa, (cfg #>> '{paiement,n}')::int n_pa,
      (cfg #>> '{commission,on}')::boolean on_co, (cfg #>> '{commission,n}')::int n_co,
      (cfg #>> '{commission_partenaire,on}')::boolean on_cp, (cfg #>> '{commission_partenaire,n}')::int n_cp,
      (cfg #>> '{boucle_accueil,on}')::boolean on_ba, (cfg #>> '{boucle_accueil,n}')::int n_ba,
      (cfg #>> '{boucle_com,on}')::boolean on_bo, (cfg #>> '{boucle_com,n}')::int n_bo,
      (cfg #>> '{weekend_apres,on}')::boolean wa, (cfg #>> '{weekend_avant,on}')::boolean wb   -- politique des week-ends
    from s
  ), f as (
    -- factures suivies : production = acomptes, soldes, autres lignes ; booking = facture de commission (jamais acompte / solde)
    select x.id, x.show_id, x.kind, x.sent_at, x.paid_at, x.reminded_at, x.reminders_paused, d.date show_date,
      d.on_fe, d.n_fe, d.n_so, d.on_pa, d.n_pa, d.wa,
      concat_ws(' ', nullif(x.label, ''), '(' || nullif(btrim(x.invoice_number), '') || ')') nom,
      (nullif(btrim(x.invoice_number), '') is not null or nullif(btrim(x.pennylane_id), '') is not null) faite,
      coalesce(x.invoiced_on, (x.created_at at time zone 'Europe/Paris')::date) faite_le,
      row_number() over (partition by x.show_id, x.kind order by x.sort, x.id) rn,
      -- v1.69 (L1, point 02) : facture SOLDÉE par ses avoirs Pennylane (montant figé entièrement couvert) : ni « à envoyer » ni
      -- « paiement à vérifier » ; avoir partiel : la facture reste suivie ; sans avoir, ou montant nul / négatif : jamais soldée
      -- (relecture v1.69, B1) — même règle : js/calc.js soldeeParAvoir
      coalesce(x.amount > 0 and public.avoir_couvert(x.id) > 0 and public.avoir_couvert(x.id) >= x.amount - 0.005, false) soldee,
      -- v1.72.3 : ligne recalculée d'une date annulée (cession), encore à émettre avec un montant positif
      (d.an_regime in ('cession', 'corea', 'coprod') and x.annulation = 'recalculee' and not public.payment_is_emitted(x) and coalesce(public.payment_amount_now(x), 0) > 0.005) annul_a_faire,
      d.annul_le
    from show_payments x join d on d.id = x.show_id
    where x.hors_calcul is null and ((d.mode <> 'booking' and x.kind in ('acompte', 'solde', 'autre')) or (d.mode = 'booking' and x.kind = 'artbo'))
      and x.annulation is distinct from 'abandonnee'   -- v1.72 : ligne qui ne doit plus être émise, jamais relancée
  ), cand as (
    -- k : clé anti-doublon sans la règle (…:échéance brute avec les délais PAR DÉFAUT, comme avant v1.64) ; raw : échéance réelle ;
    -- w : échéance après une étape (0 jour compris) décalée au lundi si elle tombe le week-end, selon la politique (wa, décision du
    -- 09/11) ; boucle accueil & technique : vendredi précédent (wb) appliqué ici ; solde : vendredi précédent toujours (v1.60.6)
    select 'precontrat' r, id, id || ':' || (conf_kit_sent + 10) k, conf_kit_sent + n_pc raw, wa w, 'Pré-contrat à compléter' t from d where on_pc and mode <> 'booking' and conf_kit_sent is not null and precontract_done is null and contract_sent is null and (date is null or date >= (now() at time zone 'Europe/Paris')::date)
    union all select 'contrat_envoi', id, id || ':' || (precontract_done + 10), precontract_done + n_ce, wa, 'Contrat à envoyer' from d where on_ce and mode <> 'booking' and precontract_done is not null and contract_sent is null and (date is null or date >= (now() at time zone 'Europe/Paris')::date)
    union all select 'contrat_signe', id, id || ':' || (contract_sent + 10), contract_sent + n_cs, wa, 'Contrat signé à récupérer' from d where on_cs and mode <> 'booking' and contract_sent is not null and contract_signed is null and (date is null or date >= (now() at time zone 'Europe/Paris')::date)
    union all select 'contrat_cosigne', id, id || ':' || (contract_signed + 10), contract_signed + n_cc, wa, 'Contrat co-signé à renvoyer' from d where on_cc and mode <> 'booking' and contract_signed is not null and contract_cosigned_sent is null and (date is null or date >= (now() at time zone 'Europe/Paris')::date)
    -- v1.61.1 solde prévu (décision d'Anthony du 10/11/2026) : l'acompte non facturé reste réclamé même si le solde est déjà facturé
    -- (plus d'acompte « caduc ») ; seul un acompte retiré (0 %) sort de ce rappel
    union all select 'facture_acompte', id, id || ':' || contract_sent, contract_sent + n_fa, wa, 'Facture d’acompte à faire (contrat envoyé)' from d where on_fa and mode <> 'booking' and recent and contract_sent is not null and a_id is not null and not a_emis and not a_retire
    -- solde : jour ouvré le plus proche de J-n en reculant (samedi / dimanche → vendredi)
    union all select 'solde_envoi', id, id || ':' || ((date - 7) - (case extract(isodow from date - 7) when 6 then 1 when 7 then 2 else 0 end)::int),
                     (date - n_so) - (case extract(isodow from date - n_so) when 6 then 1 when 7 then 2 else 0 end)::int, false,
                     'Facture de solde à faire' from d where on_so and mode <> 'booking' and date is not null and so_id is not null and not so_emis and date >= (now() at time zone 'Europe/Paris')::date - 30
    union all select 'booking_commission', id, id || ':' || contract_cosigned_sent, contract_cosigned_sent + n_bc, wa, 'Facture de commission à faire (contrat co-signé)' from d where on_bc and mode = 'booking' and recent and contract_cosigned_sent is not null and c_id is not null and not c_emis
    -- facture faite, pas de date d'envoi : n jours après (3 par défaut), jusqu'à la saisie de la date d'envoi (une clé par facture) ;
    -- facture de SOLDE d'une date qui a un jour de concert : jamais avant le jour du rappel du solde (v1.60.6)
    union all select 'facture_envoi', show_id, show_id || ':' || id || ':' || (faite_le + 3),
                     case when kind = 'solde' and show_date is not null
                          then greatest(faite_le + n_fe, (show_date - n_so) - (case extract(isodow from show_date - n_so) when 6 then 1 when 7 then 2 else 0 end)::int)
                          else faite_le + n_fe end, wa, 'Facture à envoyer : ' || nom from f where on_fe and faite and sent_at is null and paid_at is null and not soldee
    -- v1.72.3 (28/11/2026, 14 h 31) : date annulée — ligne recalculée à émettre, due dès le jour de l'annulation (solde ou non)
    union all select 'annulation_facture', show_id, show_id || ':' || id || ':' || annul_le, annul_le, false,
                     'Facture à faire (date annulée) : ' || nom from f where annul_a_faire
    -- v1.73 (L4, décision 7 du 28/11/2026, 16 h 46) : un rappel par type et par dossier, dû dès l'annulation, avec le montant restant ;
    -- l'avoir rattaché ne solde que le rappel d'avoir ; seul un remboursement FAIT réduit le reste à rembourser ; TTC non établi : « TTC à vérifier »
    union all select 'annulation_avoir', id, id || ':' || annul_le, annul_le, false,
                     'Avoir à émettre (date annulée) : ' || replace(to_char((suivi ->> 'avoir_reste_ht')::numeric, 'FM999999990.00'), '.', ',') || ' € HT'
                from d where suivi is not null and (suivi ->> 'avoir_reste_ht')::numeric > 0.01
    union all select 'annulation_remboursement', id, id || ':' || annul_le, annul_le, false,
                     'Remboursement à faire (date annulée) : ' || case when suivi ->> 'rembourser_ttc' is null then 'TTC à vérifier'
                       else replace(to_char((suivi ->> 'rembourser_ttc')::numeric, 'FM999999990.00'), '.', ',') || ' € TTC' end
                from d where suivi is not null and coalesce((suivi ->> 'rembourser_ttc')::numeric, (suivi ->> 'rembourser_ht')::numeric) > 0.01
    -- facture envoyée impayée : n jours (10 par défaut) après l'envoi ou la dernière relance, sans limite de durée, sauf relances suspendues
    union all select case kind when 'acompte' then 'acompte_paye' when 'solde' then 'solde_paye' when 'artbo' then 'booking_commission_payee' else 'autre_payee' end,
                     show_id, case when rn = 1 and kind <> 'autre' then show_id::text else show_id || ':' || id end || ':' || (greatest(sent_at, reminded_at) + 10),
                     greatest(sent_at, reminded_at) + n_pa, wa,
                     'Paiement à vérifier : ' || nom || case when reminded_at is not null then ' (toujours impayée après relance)' else '' end
                from f where on_pa and sent_at is not null and paid_at is null and not reminders_paused and not soldee
    union all select 'commission', id, id || ':' || (cashed + 10), cashed + n_co, wa, coalesce(c_label,'Commission L’ArtBo') || ' : ' || replace(to_char(c_reste, 'FM999999990.00'), '.', ',') || ' € à te verser'
                     from d where on_co and mode <> 'booking' and cashed is not null and c_id is not null and c_reste > 0.004
    union all select 'commission_partenaire', id, id || ':' || (cashed + 10), cashed + n_cp, wa, 'Facture ' || coalesce(nullif(pt_label, ''),'Commission partenaire') || ' à ' || case when pt_sent is null then 'envoyer' else 'faire payer' end
                     from d where on_cp and mode <> 'booking' and recent and cashed is not null and pt_id is not null and (pt_sent is null or pt_paid is null)
    union all select 'boucle_accueil', id, id || ':' || (date - interval '4 months')::date, case when wb then (date - make_interval(months => n_ba))::date - (case extract(isodow from (date - make_interval(months => n_ba))::date) when 6 then 1 when 7 then 2 else 0 end)::int
                     else (date - make_interval(months => n_ba))::date end, false, 'Boucle accueil & technique à envoyer (J-' || n_ba || ' mois)' from d where on_ba and mode <> 'booking' and date is not null and boucle_tech is null and (date is null or date >= (now() at time zone 'Europe/Paris')::date)
    union all select 'boucle_com', id, id || ':' || contract_cosigned_sent, contract_cosigned_sent + n_bo, wa, 'Boucle communication à envoyer' from d where on_bo and mode <> 'booking' and contract_cosigned_sent is not null and boucle_com is null and (date is null or date >= (now() at time zone 'Europe/Paris')::date)
  )
  select c.r, c.id, c.k, c.raw, c.w, c.t, s.venue, s.proj, s.date, s.city, s.nxt, s.reactiv from cand c join s on s.id = c.id
   where not s.annule or (s.impaye_ok and c.r in ('acompte_paye', 'solde_paye', 'autre_payee'))
      or (s.envoi_ok and c.r = 'facture_envoi') or c.r in ('annulation_facture', 'annulation_avoir', 'annulation_remboursement')
$function$;

commit;

-- Chantier v2 — 02 (TVA, §10) : essais de la migration sur la base locale jetable. Données FICTIVES. Usage : tests/outils/tva-pg.sh
-- Chaque essai écrit « NOTICE: OK … » ; le premier écart arrête tout (exception).
\set ON_ERROR_STOP 1
insert into public.structures (id, name) values ('00000000-0000-0000-0000-0000000000a1', 'Structure espagnole fictive'),
  ('00000000-0000-0000-0000-0000000000a2', 'Salle fictive'), ('00000000-0000-0000-0000-0000000000a3', 'Structure française fictive');
insert into public.partners (id, name) values ('00000000-0000-0000-0000-0000000000f1', 'Partenaire fictif');
insert into public.projects (id, name, admin_structure_id) values ('00000000-0000-0000-0000-0000000000b1', 'Artiste fictif', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', 'Autre artiste fictif', '00000000-0000-0000-0000-0000000000a3');
insert into public.shows (id, project_id, structure_id, partner_id, prod_mode, fee_ht) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f1', 'booking', 3800),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2', null, 'booking', 1000),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', null, 'production', 2000);
-- d1 : commission émise sans TVA notée (cas F-AB-…, 570 € HT) ; d2 : commission pas encore émise ; d3 : part du partenaire ;
-- d4 : commission d'un autre artiste ; d5 : solde de production émis (cachet, TVA de la date absente)
insert into public.show_payments (id, show_id, kind, amount, invoice_number, sent_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'artbo', 570, 'F-FICTIF-1', '2025-11-30'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000c1', 'artbo', 300, null, null),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c1', 'partner', 100, null, null),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000c2', 'artbo', 150, null, null),
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000c3', 'solde', 1000, 'F-FICTIF-2', '2025-12-01');
create temp table v(k text primary key, n numeric);
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $$;
create or replace function pg_temp.tva(x uuid) returns numeric language sql as $$ select public.payment_vat(p) from public.show_payments p where p.id = x $$;
create or replace function pg_temp.ttcf(x uuid) returns numeric language sql as $$ select public.payment_ttc_facture(p) from public.show_payments p where p.id = x $$;

-- 1. sans règle : comportement d'avant (20 % présumés sur les commissions, 5,5 % sur les cachets)
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d1') = 20 and pg_temp.tva('00000000-0000-0000-0000-0000000000d5') = 5.5, 'sans règle : 20 % / 5,5 % présumés (inchangé)');
select pg_temp.ok(pg_temp.ttcf('00000000-0000-0000-0000-0000000000d1') = 684, 'sans référence Pennylane : 570 € HT → 684 € TTC calculés (l''écart du cahier)');
-- 2. règles par parties
insert into public.settings values ('vat_rules', '{"regles":[
  {"emetteur":"artbo","destinataire":"00000000-0000-0000-0000-0000000000a1","nature":"*","regime":"autoliquidation"},
  {"emetteur":"partner:00000000-0000-0000-0000-0000000000f1","destinataire":"*","nature":"commission","regime":"taux","taux":20},
  {"emetteur":"*","destinataire":"*","nature":"cachet","regime":"taux","taux":"abc"}]}');
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d2') = 0, 'règle : commission L''ArtBo → structure espagnole, pas encore émise : autoliquidation (0 %)');
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d3') = 20, 'règle : part du partenaire, même artiste : 20 % (deux traitements pour un même artiste)');
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d4') = 20, 'autre artiste (autre destinataire) : aucune règle, 20 % présumés');
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d1') = 20, 'facture DÉJÀ émise : la règle ne change pas son montant (suggestion seulement)');
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d5') = 5.5, 'règle invalide (taux illisible) ignorée');
-- 3. montant réellement facturé : relevé par le service seul
set request.jwt.claims = '{"email":"equipe@exemple.invalid","role":"authenticated"}'; set role authenticated;
do $$ begin update public.show_payments set invoiced_ttc = 570, invoiced_ht = 570 where id = '00000000-0000-0000-0000-0000000000d1';
  raise exception 'ÉCHEC : TTC facturé saisi par un compte de l''équipe' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK TTC réellement facturé refusé à un compte de l''équipe (%)', sqlerrm; end $$;
reset role; set request.jwt.claims = '{"role":"service_role"}'; set role service_role;
update public.show_payments set invoiced_ttc = 570, invoiced_ht = 570 where id = '00000000-0000-0000-0000-0000000000d1';
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d1') = 0 and pg_temp.ttcf('00000000-0000-0000-0000-0000000000d1') = 570, 'référence Pennylane 570 € TTC : TVA 0 %, TTC 570 € (et non 684 €)');
select pg_temp.ok((public.reglement_couverture(p)).net = 570, 'reste à percevoir : net facturé 570 € TTC') from public.show_payments p where p.id = '00000000-0000-0000-0000-0000000000d1';
-- 4. régime d'une facture émise : seulement par la correction (motif, journal)
set request.jwt.claims = '{"email":"equipe@exemple.invalid","role":"authenticated"}'; set role authenticated;
do $$ begin update public.show_payments set vat_regime = 'autoliquidation' where id = '00000000-0000-0000-0000-0000000000d1';
  raise exception 'ÉCHEC : régime d''une facture émise changé sans correction' using errcode = 'Z9999';
exception when sqlstate 'P0001' then raise notice 'OK régime d''une facture émise : changement direct refusé'; end $$;
do $$ begin perform public.facture_corriger('00000000-0000-0000-0000-0000000000d1', 570, null, 20, 'essai', 'autoliquidation');
  raise exception 'ÉCHEC : autoliquidation avec 20 %%' using errcode = 'Z9999';
exception when sqlstate '22023' then raise notice 'OK autoliquidation avec un taux non nul refusée'; end $$;
select pg_temp.ok((public.facture_corriger('00000000-0000-0000-0000-0000000000d1', 570, null, null, 'Facture F-FICTIF-1 en autoliquidation', 'autoliquidation')) ->> 'ok' = 'true', 'correction : régime autoliquidation enregistré');
select pg_temp.ok((select after ->> 'vat_regime' = 'autoliquidation' and before ->> 'vat_regime' is null from public.facture_corrections where payment_id = '00000000-0000-0000-0000-0000000000d1'), 'journal des corrections : régime avant / après');
update public.show_payments set vat_regime = 'non_soumise' where id = '00000000-0000-0000-0000-0000000000d2';
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d2') = 0, 'facture pas encore émise : régime modifiable directement');
do $$ begin update public.show_payments set vat_regime = 'exoneree' where id = '00000000-0000-0000-0000-0000000000d2';
  raise exception 'ÉCHEC : régime inconnu accepté' using errcode = 'Z9999';
exception when check_violation then raise notice 'OK régime inconnu refusé'; end $$;
-- 4 bis. relecture B1 : taux réel sur le HT RELEVÉ (1 266 € TTC pour 1 200 € HT relevés, ligne Matrice à 1 000 €) → 5,5 %
reset role; set request.jwt.claims = '{"role":"service_role"}'; set role service_role;
insert into public.show_payments (id, show_id, kind, amount, invoice_number, invoiced_ttc, invoiced_ht) values
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000c3', 'autre', 1000, 'F-FICTIF-3', 1266, 1200);
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d6') = 5.5 and pg_temp.ttcf('00000000-0000-0000-0000-0000000000d6') = 1266, 'taux réel sur le HT relevé : 5,5 % (et non 26,6 %), TTC 1 266 €');
insert into public.show_payments (id, show_id, kind, amount, invoice_number, invoiced_ttc, invoiced_ht) values
  ('00000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000c3', 'autre', 1000, 'F-FICTIF-4', 0, 0);
select pg_temp.ok(pg_temp.tva('00000000-0000-0000-0000-0000000000d7') = 5.5, 'facture à 0 € HT relevée : aucun taux réel (jamais −100 %)');
-- 5. annulation d'une date en booking : encaissé HT de la commission en autoliquidation (570 TTC = 570 HT, et non 475)
reset role; reset request.jwt.claims;
insert into public.reglements (payment_id, sens, etat, montant_ttc, date) values ('00000000-0000-0000-0000-0000000000d1', 'encaissement', 'fait', 570, '2025-12-20');
insert into public.annulations (show_id, regime, commission, commission_retenue_ht) values ('00000000-0000-0000-0000-0000000000c1', 'booking', 'maintenue', 570);
select pg_temp.ok((public.annulation_suivi('00000000-0000-0000-0000-0000000000c1') -> 'commission' ->> 'encaisse_ht')::numeric = 570, 'annulation (booking) : encaissé 570 € HT, commission soldée');
select pg_temp.ok(jsonb_array_length(public.annulation_suivi('00000000-0000-0000-0000-0000000000c1') -> 'blocages') = 0, 'annulation (booking) : aucun blocage « commission »');
select 'BILAN v2_02 : tous les essais sont passés';

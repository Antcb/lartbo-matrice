-- Essai LOCAL de la migration v1.74 (base PostgreSQL jetable, jamais Supabase), à lancer dans la MÊME session psql juste après les
-- essais v1.70, v1.71, v1.72 et v1.73 (fonctions pg_temp.ok, date_fictive, lignes_fictives, suivi, codes, rappels déjà en place).
-- Données FICTIVES (« Lune Ardente », Nantes, cession 4 000 € HT, TVA 5,5 %, commission 15 %). Contrôle : gardes d'empreinte ;
-- migration rejouable ; L5 commission (maintenue, non due, figée, booking jusqu'à la clôture, rétablir) ; L6 indemnité (ligne
-- distincte, TVA choisie, recalcul, retrait, refus) ; L5 restitution (partielle, refus, annulation) ; L7 report (garde, report,
-- plusieurs jours, avenant, refus, rappel du solde) ; L8 coréalisation et coproduction (montant dû d'après l'origine : nous annulons,
-- l'organisateur annule, décision commune) ; L9 document d'avenant ; droits.
\set ON_ERROR_STOP 1
set request.jwt.claims = '{"email":"equipe@exemple.test"}';
-- colonne de production absente de la base d'essai (structure seulement ; production : v1.51)
alter table public.shows add column if not exists date_end date;

-- ═══ gardes ═══
create table pg_temp.dep_v173 as select pg_get_functiondef('public.annulation_depasse(uuid)'::regprocedure) d;
create or replace function public.annulation_depasse(p_show uuid) returns boolean language sql stable as $$ select false $$;
\set ON_ERROR_STOP 0
\echo (erreurs attendues ci-dessous : garde de la v1.74, puis transaction annulée)
\i supabase/migrations/2026-11-29_v1.74_point02_suite.sql
\set ON_ERROR_STOP 1
select pg_temp.ok(to_regprocedure('public.annulation_commission(uuid, text, numeric, text)') is null, 'garde : annulation_depasse inattendue → migration arrêtée, rien appliqué');
do $$ begin execute (select d from pg_temp.dep_v173); end $$;
select pg_temp.ok(md5((select prosrc from pg_proc where oid = 'public.annulation_depasse(uuid)'::regprocedure)) = '6d37f1b4186f1be890694505f6d9956c', 'annulation_depasse v1.72 remise');
\i supabase/migrations/2026-11-29_v1.74_point02_suite.sql
\i supabase/migrations/2026-11-29_v1.74_point02_suite.sql
select pg_temp.ok((select count(*) from pg_proc where prosrc like '%v1.74 (%') = 18, 'migration appliquée deux fois (rejouable) : 18 fonctions v1.74');

create or replace function pg_temp.sid(n text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000' || n)::uuid $$;
create or replace function pg_temp.annul(n text) returns uuid language sql as $$ select id from public.annulations where show_id = pg_temp.sid(n) and retablie_at is null $$;
create or replace function pg_temp.ligne(n text, k text) returns public.show_payments language sql as $$
  select * from public.show_payments where show_id = pg_temp.sid(n) and kind = k order by sort, id limit 1 $$;

-- ═══ L5 : commission — production (cession) ═══
select pg_temp.date_fictive(pg_temp.sid('d3001'), 'L5 maintenue'); select pg_temp.lignes_fictives(pg_temp.sid('d3001'), 'p1');
select public.show_annuler(pg_temp.sid('d3001'), 2000, 'Organisateur : 50 %', current_date, null, 'organisateur', 'a_revoir');
select pg_temp.ok(position('commission' in pg_temp.codes('d3001')) > 0, 'P1 : commission « à revoir » → bloque');
do $$ begin
  begin perform public.annulation_commission(pg_temp.annul('d3001'), 'maintenue', null, 'x'); raise exception 'sans montant accepté';
  exception when others then if sqlerrm not like 'Montant de la commission maintenue%' then raise; end if; end;
  begin perform public.annulation_commission(pg_temp.annul('d3001'), 'maintenue', 300, '  '); raise exception 'sans motif accepté';
  exception when others then if sqlerrm not like 'Motif obligatoire%' then raise; end if; end;
  begin perform public.annulation_commission(pg_temp.annul('d3001'), 'non_due', 10, 'x'); raise exception 'montant non dû accepté';
  exception when others then if sqlerrm not like 'Pas de montant%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'P1 : refus — maintenue sans montant, motif vide, montant pour « non due »');
select public.annulation_commission(pg_temp.annul('d3001'), 'maintenue', 300, 'Avenant : commission sur 2 000 €');
select pg_temp.ok((pg_temp.ligne('d3001', 'artbo')).amount = 300 and (pg_temp.ligne('d3001', 'artbo')).annulation = 'recalculee', 'P1 : ligne de commission non versée → 300 € (recalculée)');
select pg_temp.ok((select commission_ligne ->> 'montant_initial' = '600.00' and commission_retenue_ht = 300 from public.annulations where id = pg_temp.annul('d3001')), 'P1 : montant d''origine (600 €) gardé dans la fiche');
select pg_temp.ok(position('commission' in pg_temp.codes('d3001')) > 0 and (pg_temp.suivi('d3001') #>> '{commission,verse}')::numeric = 0, 'P1 : rien versé → bloque');
insert into public.commission_transfers (payment_id, amount, transferred_at) values ((pg_temp.ligne('d3001', 'artbo')).id, 300, current_date);
select pg_temp.ok(position('commission' in pg_temp.codes('d3001')) = 0, 'P1 : 300 € versés = montant retenu → ne bloque plus');
select public.annulation_commission(pg_temp.annul('d3001'), 'non_due', null, 'Finalement non due');
select pg_temp.ok((pg_temp.ligne('d3001', 'artbo')).amount = 300 and position('commission' in pg_temp.codes('d3001')) > 0, 'P1 : ligne figée (versement) gardée ; non due → trop-versé à restituer, bloque');
select pg_temp.ok((select count(*) = 2 from public.annulations_journal where annulation_id = pg_temp.annul('d3001') and action = 'commission'), 'P1 : deux décisions dans l''historique');
-- L5 : restitution du trop-versé (300 €), déjà faite, enregistrée à la main
do $$ begin
  begin perform public.commission_restitution(pg_temp.sid('d3001'), 400, current_date, 'artbo', 'VIR-R1'); raise exception 'restitution > trop-versé acceptée';
  exception when others then if sqlerrm not like 'Restitution plus grande que le trop-versé restant%' then raise; end if; end;
  begin perform public.commission_restitution(pg_temp.sid('d3001'), 100, current_date, 'artbo', ' '); raise exception 'sans référence acceptée';
  exception when others then if sqlerrm not like 'Référence du virement obligatoire%' then raise; end if; end;
  begin perform public.commission_restitution(pg_temp.sid('d3001'), 100, current_date, null, 'VIR-R1'); raise exception 'sans compte acceptée';
  exception when others then if sqlerrm not like 'Compte de départ obligatoire%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'R5 : refus — restitution au-delà du trop-versé, sans référence, sans compte');
select public.commission_restitution(pg_temp.sid('d3001'), 100, current_date, 'artbo', 'VIR-R1');
select pg_temp.ok(position('commission' in pg_temp.codes('d3001')) > 0 and (pg_temp.suivi('d3001') #>> '{commission,restitue}')::numeric = 100
  and (select sum(amount) = 300 from public.commission_transfers where payment_id = (pg_temp.ligne('d3001', 'artbo')).id), 'R5 : restitution partielle (100 €) → écart ouvert, versement d''origine gardé');
select public.commission_restitution_annuler((select id from public.commission_restitutions where reference = 'VIR-R1'), 'Saisie en double');
select pg_temp.ok((pg_temp.suivi('d3001') #>> '{commission,restitue}')::numeric = 0, 'R5 : restitution annulée (gardée, motif) → plus comptée');
select public.commission_restitution(pg_temp.sid('d3001'), 300, current_date, 'artbo', 'VIR-R2');
select pg_temp.ok(position('commission' in pg_temp.codes('d3001')) = 0, 'R5 : 300 € restitués → commission réglée');
do $$ begin
  begin perform public.commission_restitution(pg_temp.sid('d3001'), 1, current_date, 'artbo', 'VIR-R3'); raise exception 'restitution sans trop-versé acceptée';
  exception when others then if sqlerrm not like 'Aucun trop-versé à restituer%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'R5 : plus de trop-versé → restitution refusée');
do $$ begin
  begin perform public.annulation_retablir(pg_temp.annul('d3001'), 'Essai'); raise exception 'rétablissement accepté après restitution';
  exception when others then if sqlerrm not like 'Une restitution de commission est enregistrée depuis l''annulation%' then raise; end if; end;
end $$;
select pg_temp.ok((select status = 'Annulée' from public.shows where id = pg_temp.sid('d3001')), 'R5 : restitution enregistrée → « Rétablir la date » refusé (relecture B1)');
select pg_temp.ok(not has_table_privilege('authenticated', 'public.commission_restitutions', 'truncate') and not has_table_privilege('authenticated', 'public.show_reports', 'truncate'),
  'droits : pas de TRUNCATE sur les nouvelles tables');

select pg_temp.date_fictive(pg_temp.sid('d3002'), 'L5 non due'); select pg_temp.lignes_fictives(pg_temp.sid('d3002'), 'p2');
select public.show_annuler(pg_temp.sid('d3002'), 1200, 'Acompte gardé', current_date, null, 'organisateur', 'a_revoir');
select public.annulation_commission(pg_temp.annul('d3002'), 'non_due', null, 'Accord : pas de commission');
select pg_temp.ok((pg_temp.ligne('d3002', 'artbo')).amount = 0 and (pg_temp.ligne('d3002', 'artbo')).annulation = 'abandonnee' and position('commission' in pg_temp.codes('d3002')) = 0,
  'P2 : non due, rien versé → ligne « ne doit plus être émise », ne bloque pas');
do $$ begin
  begin update public.show_payments set paid_at = current_date where id = (pg_temp.ligne('d3002', 'artbo')).id; raise exception 'versement accepté';
  exception when others then if sqlerrm not like 'Cette ligne ne doit plus être émise%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'P2 : commission non due : versement refusé par la base');
select public.annulation_retablir(pg_temp.annul('d3002'), 'Erreur de saisie');
select pg_temp.ok((pg_temp.ligne('d3002', 'artbo')).amount is null and (pg_temp.ligne('d3002', 'artbo')).annulation is null, 'P2 : rétablir remet la commission d''origine');

-- ═══ L5 : commission — booking : facture de commission jusqu'à la clôture (sans avenant) ═══
select pg_temp.date_fictive(pg_temp.sid('d3003'), 'L5 booking', 'booking');
insert into public.show_payments (id, show_id, kind, label, amount, sort) values (md5('b3c')::uuid, pg_temp.sid('d3003'), 'artbo', 'Facture commission (artiste)', 600, 1);
select public.show_annuler(pg_temp.sid('d3003'), null, 'Festival annulé', current_date, null, 'organisateur', 'a_revoir');
select pg_temp.ok((pg_temp.suivi('d3003') ->> 'pret')::boolean = false and pg_temp.codes('d3003') = 'commission', 'B : commission à revoir → seul blocage (pas d''avenant en booking)');
select public.annulation_commission(pg_temp.annul('d3003'), 'maintenue', 400, 'Indemnité perçue par l''artiste : commission 400 €');
select pg_temp.ok((pg_temp.ligne('d3003', 'artbo')).amount = 400 and pg_temp.codes('d3003') = 'commission', 'B : facture de commission non émise → 400 € à émettre, bloque');
update public.show_payments set invoice_number = 'F-X-B3' where id = md5('b3c')::uuid;
select pg_temp.ok(pg_temp.codes('d3003') = 'commission' and (pg_temp.suivi('d3003') #>> '{commission,facture_net_ht}')::numeric = 400, 'B : facture émise (400 €), pas encore encaissée → bloque');
update public.show_payments set paid_at = current_date where id = md5('b3c')::uuid;
select pg_temp.ok((pg_temp.suivi('d3003') ->> 'pret')::boolean, 'B : facture encaissée = commission retenue → prêt à clôturer');
select public.annulation_cloturer(pg_temp.annul('d3003'));
select pg_temp.ok((select cloture_at is not null from public.annulations where id = pg_temp.annul('d3003')), 'B : dossier booking régularisé');
do $$ begin
  begin perform public.annulation_commission(pg_temp.annul('d3003'), 'non_due', null, 'x');
  exception when others then raise; end;
end $$;
select pg_temp.ok((select cloture_at is null and reouvert_cause like 'Commission modifiée%' from public.annulations where id = pg_temp.annul('d3003')), 'B : commission devenue non due (facture émise) → dossier rouvert, cause dans l''historique');

-- ═══ L6 : indemnité ═══
select pg_temp.date_fictive(pg_temp.sid('d3004'), 'L6 indemnité'); select pg_temp.lignes_fictives(pg_temp.sid('d3004'), 'p4');
select public.show_annuler(pg_temp.sid('d3004'), 2000, 'Avenant : 1 500 € + 500 € d''indemnité', current_date, null, 'organisateur', 'non_due');
do $$ begin
  begin perform public.annulation_indemnite(pg_temp.annul('d3004'), 2500, 0, 'x'); raise exception 'indemnité > montant dû acceptée';
  exception when others then if sqlerrm not like 'L''indemnité fait partie du montant total dû%' then raise; end if; end;
  begin perform public.annulation_indemnite(pg_temp.annul('d3004'), 500, null, 'x'); raise exception 'indemnité sans TVA acceptée';
  exception when others then if sqlerrm not like 'TVA de l''indemnité à choisir%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'I : refus — indemnité au-delà du montant dû, TVA non choisie');
select public.annulation_indemnite(pg_temp.annul('d3004'), 500, 0, 'Indemnité convenue');
select pg_temp.ok((select count(*) = 1 from public.show_payments where show_id = pg_temp.sid('d3004') and label = 'Indemnité d''annulation' and amount = 500 and vat_rate = 0 and annulation = 'recalculee'),
  'I : ligne distincte « Indemnité d''annulation » 500 € HT, TVA choisie (0 %)');
select pg_temp.ok((pg_temp.ligne('d3004', 'solde')).amount = 300, 'I : solde = 2 000 − 500 − 1 200 facturés = 300 €');
select pg_temp.ok((select count(*) = 2 from public.reminder_candidates(pg_temp.sid('d3004')) where r = 'annulation_facture'), 'I : deux « Facture à faire » (solde, indemnité)');
select pg_temp.ok((pg_temp.suivi('d3004') ->> 'reste_facturer_ht')::numeric = 800 and (pg_temp.suivi('d3004') ->> 'tva_uniforme')::boolean = false, 'I : reste à facturer 800 € ; TVA mixte → TTC à vérifier');
select public.annulation_indemnite(pg_temp.annul('d3004'), 600, 20, 'Indemnité revue');
select pg_temp.ok((pg_temp.ligne('d3004', 'solde')).amount = 200 and (select amount = 600 and vat_rate = 20 from public.show_payments where id = (select indemnite_payment_id from public.annulations where id = pg_temp.annul('d3004'))),
  'I : indemnité 600 € (TVA 20 %) → solde 200 €');
do $$ begin
  begin perform public.annulation_corriger(pg_temp.annul('d3004'), 500, 'x', current_date, null, 'baisse', null, null, null); raise exception 'montant dû < indemnité accepté';
  exception when others then if sqlerrm not like 'Le montant total dû comprend l''indemnité%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'I : correction sous l''indemnité refusée');
select public.annulation_corriger(pg_temp.annul('d3004'), 2400, 'Avenant revu', current_date, null, 'Montant revu', null, null, null);
select pg_temp.ok((pg_temp.ligne('d3004', 'solde')).amount = 600, 'I : correction : solde = 2 400 − 600 − 1 200 = 600 €, indemnité gardée');
select public.annulation_indemnite(pg_temp.annul('d3004'), null, null, 'Pas d''indemnité finalement');
select pg_temp.ok((select count(*) = 0 from public.show_payments where show_id = pg_temp.sid('d3004') and label = 'Indemnité d''annulation') and (pg_temp.ligne('d3004', 'solde')).amount = 1200,
  'I : indemnité retirée (ligne supprimée), solde = 1 200 €');
select public.annulation_indemnite(pg_temp.annul('d3004'), 500, 0, 'Indemnité');
select public.annulation_retablir(pg_temp.annul('d3004'), 'Erreur');
select pg_temp.ok((select count(*) = 0 from public.show_payments where show_id = pg_temp.sid('d3004') and label = 'Indemnité d''annulation') and (pg_temp.ligne('d3004', 'solde')).amount is null,
  'I : rétablir retire l''indemnité non émise et remet le solde');

-- ═══ L8 : coréalisation et coproduction — montant dû d'après l'origine (ni solde, ni partage, ni reversement) ═══
-- l'organisateur annule : acompte facturé (1 200 €) gardé, solde « ne doit plus être émis »
select pg_temp.date_fictive(pg_temp.sid('d3005'), 'L8 coréalisation', 'production', 'Co-Réalisation'); select pg_temp.lignes_fictives(pg_temp.sid('d3005'), 'p5');
do $$ begin
  begin perform public.show_annuler(pg_temp.sid('d3005'), 1500, 'x', current_date, null, 'organisateur'); raise exception 'montant saisi accepté';
  exception when others then if sqlerrm not like 'Montant dû calculé d''après l''origine%' then raise; end if; end;
end $$;
select public.show_annuler(pg_temp.sid('d3005'), null, 'L''organisateur annule', current_date, null, 'organisateur', 'a_revoir');
select pg_temp.ok((select regime = 'corea' and montant_du_ht = 1200 from public.annulations where id = pg_temp.annul('d3005')) and (pg_temp.suivi('d3005') ->> 'cession')::boolean
  and (pg_temp.ligne('d3005', 'solde')).annulation = 'abandonnee' and (pg_temp.suivi('d3005') ->> 'reste_facturer_ht')::numeric = 0,
  'C : l''organisateur annule → acompte gardé (1 200 €), aucun solde, montant saisi refusé');
-- nous annulons (coproduction) : montant dû 0, acompte encaissé à rembourser (avoir et remboursement, suivi L4)
select pg_temp.date_fictive(pg_temp.sid('d3006'), 'L8 coproduction', 'production', 'Co-Production'); select pg_temp.lignes_fictives(pg_temp.sid('d3006'), 'p6');
select public.show_annuler(pg_temp.sid('d3006'), null, 'Nous annulons', current_date, null, 'artiste');
select pg_temp.ok((select regime = 'coprod' and montant_du_ht = 0 from public.annulations where id = pg_temp.annul('d3006'))
  and pg_temp.codes('d3006') like '%avoir%' and pg_temp.codes('d3006') like '%remboursement%' and pg_temp.codes('d3006') not like '%resultat%',
  'K : nous annulons → 0 € dû ; avoir et remboursement de l''acompte ; aucun résultat ni reversement attendu');
select pg_temp.ok((pg_temp.suivi('d3006') ->> 'rembourser_ttc')::numeric = 1266, 'K : acompte encaissé à rembourser 1 266 € TTC');
-- décision commune : montant saisi obligatoire
select pg_temp.date_fictive(pg_temp.sid('d3009'), 'L8 commun', 'production', 'Co-Réalisation'); select pg_temp.lignes_fictives(pg_temp.sid('d3009'), 'p9');
do $$ begin
  begin perform public.show_annuler(pg_temp.sid('d3009'), null, 'x', current_date, null, 'commun'); raise exception 'sans montant accepté';
  exception when others then if sqlerrm not like 'Montant total dû après annulation à saisir%' then raise; end if; end;
end $$;
select public.show_annuler(pg_temp.sid('d3009'), 600, 'Accord commun', current_date, null, 'commun');
select pg_temp.ok((select montant_du_ht = 600 from public.annulations where id = pg_temp.annul('d3009')) and (pg_temp.suivi('d3009') ->> 'avoir_reste_ht')::numeric = 600,
  'C : décision commune → montant saisi (600 €) ; avoir de 600 € sur l''acompte');
-- correction : l'origine passe à « organisateur » → montant recalculé (acompte gardé)
select public.annulation_corriger(pg_temp.annul('d3009'), null, 'Accord commun', current_date, null, 'Origine revue', 'organisateur', null, null);
select pg_temp.ok((select montant_du_ht = 1200 from public.annulations where id = pg_temp.annul('d3009')), 'C : correction de l''origine → montant recalculé (1 200 €)');
do $$ begin
  begin perform public.annulation_commission(pg_temp.annul('d3006'), 'non_due', null, 'x'); raise exception 'commission acceptée en coproduction';
  exception when others then if sqlerrm not like 'Coproduction%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'K : pas de commission en coproduction');

-- ═══ L7 : report ═══
select pg_temp.date_fictive(pg_temp.sid('d3007'), 'L7 report'); select pg_temp.lignes_fictives(pg_temp.sid('d3007'), 'p7');
update public.shows set date_end = date + 2 where id = pg_temp.sid('d3007');   -- trois jours
create table pg_temp.solde_avant as select raw from public.reminder_candidates(pg_temp.sid('d3007'), true) where r = 'solde_envoi';
do $$ begin
  begin update public.shows set date = current_date + 120 where id = pg_temp.sid('d3007'); raise exception 'changement direct accepté';
  exception when others then if sqlerrm not like 'Date confirmée engagée%' then raise; end if; end;
  begin perform public.show_reporter(pg_temp.sid('d3007'), current_date + 120, ' '); raise exception 'report sans motif accepté';
  exception when others then if sqlerrm not like 'Motif obligatoire%' then raise; end if; end;
  begin perform public.show_reporter(pg_temp.sid('d3007'), current_date + 90, 'x'); raise exception 'même date acceptée';
  exception when others then if sqlerrm not like 'La nouvelle date est la même%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'R : refus — changement direct d''une date engagée, motif vide, même date');
select public.show_reporter(pg_temp.sid('d3007'), current_date + 120, 'Salle en travaux : report au printemps');
select pg_temp.ok((select date = current_date + 120 from public.shows where id = pg_temp.sid('d3007'))
  and (select date_avant = current_date + 90 and date_apres = current_date + 120 and avenant_lien is null from public.show_reports where show_id = pg_temp.sid('d3007')),
  'R : date reportée, historique (avant / après), avenant à joindre');
select pg_temp.ok((select date_end = current_date + 122 from public.shows where id = pg_temp.sid('d3007'))
  and (select fin_avant = current_date + 92 and fin_apres = current_date + 122 from public.show_reports where show_id = pg_temp.sid('d3007')),
  'R : plusieurs jours → fin décalée d''autant (durée gardée), historique de la fin');
select pg_temp.ok((select amount = 1200 and invoice_number = 'F-X-p7-A' and paid_at = current_date - 50 from public.show_payments where id = md5('p7a')::uuid), 'R : acompte inchangé (facture et paiement)');
select pg_temp.ok((select raw = (select raw from pg_temp.solde_avant) + 30 from public.reminder_candidates(pg_temp.sid('d3007'), true) where r = 'solde_envoi')
  or (select raw > (select raw from pg_temp.solde_avant) from public.reminder_candidates(pg_temp.sid('d3007'), true) where r = 'solde_envoi'), 'R : rappel du solde décalé avec la nouvelle date');
select public.show_report_avenant((select id from public.show_reports where show_id = pg_temp.sid('d3007')), 'https://exemple.test/avenant-report');
do $$ begin
  begin perform public.show_report_avenant((select id from public.show_reports where show_id = pg_temp.sid('d3007')), 'https://exemple.test/autre'); raise exception 'avenant écrasé';
  exception when others then if sqlerrm not like 'Avenant de report déjà joint%' then raise; end if; end;
  begin perform public.show_reporter(pg_temp.sid('d3001'), current_date + 200, 'x'); raise exception 'report d''une date annulée accepté';
  exception when others then if sqlerrm not like 'Seule une date confirmée%' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'R : avenant joint une fois, jamais écrasé ; date annulée : pas de report');
select pg_temp.date_fictive(pg_temp.sid('d3008'), 'L7 non engagée');
update public.shows set contract_signed = null where id = pg_temp.sid('d3008');
update public.shows set date = current_date + 100 where id = pg_temp.sid('d3008');
select pg_temp.ok((select date = current_date + 100 from public.shows where id = pg_temp.sid('d3008')), 'R : date non engagée : changement direct permis');

-- ═══ L9 : avenant généré ═══
do $$ begin
  begin perform public.annulation_avenant_doc(pg_temp.annul('d3001'), 'pas un id'); raise exception 'id invalide accepté';
  exception when others then if sqlerrm not like 'Identifiant du document généré invalide%' then raise; end if; end;
end $$;
select public.annulation_avenant_doc(pg_temp.annul('d3001'), '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789');
select pg_temp.ok((select avenant_doc_id = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789' and avenant_doc_at is not null and not avenant_signe from public.annulations where id = pg_temp.annul('d3001'))
  and exists (select 1 from public.annulations_journal where annulation_id = pg_temp.annul('d3001') and action = 'avenant_genere'), 'G : document d''avenant gardé (non signé), historique');

-- ═══ droits ═══
select pg_temp.ok(not has_function_privilege('anon', 'public.annulation_commission(uuid, text, numeric, text)', 'execute')
  and not has_function_privilege('anon', 'public.annulation_indemnite(uuid, numeric, numeric, text)', 'execute')
  and not has_function_privilege('anon', 'public.show_reporter(uuid, date, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.annulation_avenant_doc(uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.show_reporter(uuid, date, text, text)', 'execute')
  and not has_table_privilege('authenticated', 'public.show_reports', 'insert'), 'droits : équipe seulement, journal des reports en lecture');
set request.jwt.claims = '{}';
do $$ begin
  begin perform public.show_reporter(pg_temp.sid('d3007'), current_date + 150, 'x'); raise exception 'hors équipe accepté';
  exception when others then if sqlerrm <> 'Accès refusé' then raise; end if; end;
end $$;
select pg_temp.ok(true, 'droits : hors équipe refusé');
set request.jwt.claims = '{"email":"equipe@exemple.test"}';

\echo ESSAI v1.74 : tout est conforme

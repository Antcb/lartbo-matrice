-- Chantier v2 — 03 (§38) : essais de la règle de rattachement. Données FICTIVES (artistes « Alpha » et « Bêta », même salle).
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $$;
insert into structures values ('00000000-0000-0000-0000-00000000000a', 'Salle commune fictive');
insert into projects values ('00000000-0000-0000-0000-0000000000a1', 'Alpha'), ('00000000-0000-0000-0000-0000000000b1', 'Bêta');
-- suivi d'Alpha CONFIRMÉ (date), suivi de Bêta OUVERT, même salle
insert into prospects (id, structure_id, project_id, status, mail_thread_id) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'Confirmed', null),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000b1', 'Interest', 'fil-beta');
insert into contacts values ('00000000-0000-0000-0000-0000000000c1', 'regie@salle.exemple.invalid', null);
insert into contact_structures values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a');
-- t1 : boucle « Confirmation » d'Alpha envoyée à la régie de la salle (nouveau fil, aucune référence)
-- t2 : réponse dans le fil de prospection de Bêta ; t3 : réponse (References) à un message de t2 ; t4 : déjà rattachée à la main
insert into mail_threads (id, gmail_thread_id, participants, subject) values
  ('00000000-0000-0000-0000-0000000000d1', 'fil-alpha-conf', '{regie@salle.exemple.invalid}', 'Confirmation Alpha'),
  ('00000000-0000-0000-0000-0000000000d2', 'fil-beta', '{regie@salle.exemple.invalid}', 'Bêta'),
  ('00000000-0000-0000-0000-0000000000d3', 'fil-autre', '{regie@salle.exemple.invalid}', 'Re: Bêta');
insert into mail_threads (id, gmail_thread_id, participants, link_status, link_reason, prospect_id) values
  ('00000000-0000-0000-0000-0000000000d4', 'fil-main', '{regie@salle.exemple.invalid}', 'manuel', 'Rattaché à la main', '00000000-0000-0000-0000-0000000000a2');
insert into mail_messages (thread_id, rfc_message_id, ref_ids) values
  ('00000000-0000-0000-0000-0000000000d2', '<m2@exemple.invalid>', '{}'), ('00000000-0000-0000-0000-0000000000d3', '<m3@exemple.invalid>', '{<m2@exemple.invalid>}');
select public.mail_link_thread('00000000-0000-0000-0000-0000000000d1');
select pg_temp.ok((select link_status = 'a_rattacher' and prospect_id is null and suggested_prospect_id = '00000000-0000-0000-0000-0000000000b2' from mail_threads where id = '00000000-0000-0000-0000-0000000000d1'),
  'boucle de confirmation d''Alpha : PAS rattachée au suivi de Bêta (seule une suggestion, à valider)');
select pg_temp.ok((select link_reason like 'Suggestion à valider%' from mail_threads where id = '00000000-0000-0000-0000-0000000000d1'), 'raison affichée : suggestion à valider');
select public.mail_link_thread('00000000-0000-0000-0000-0000000000d2');
select pg_temp.ok((select link_status = 'auto' and prospect_id = '00000000-0000-0000-0000-0000000000b2' from mail_threads where id = '00000000-0000-0000-0000-0000000000d2'), 'fil de prospection de Bêta : rattaché automatiquement (identité)');
select public.mail_link_thread('00000000-0000-0000-0000-0000000000d3');
select pg_temp.ok((select link_status = 'auto' and prospect_id = '00000000-0000-0000-0000-0000000000b2' from mail_threads where id = '00000000-0000-0000-0000-0000000000d3'), 'réponse à un message rattaché : rattachée automatiquement (relances suspendues comme avant)');
select public.mail_link_thread('00000000-0000-0000-0000-0000000000d4');
select pg_temp.ok((select link_status = 'manuel' and prospect_id = '00000000-0000-0000-0000-0000000000a2' from mail_threads where id = '00000000-0000-0000-0000-0000000000d4'), 'rattachement existant (à la main) inchangé');
select 'BILAN v2_03 : tous les essais sont passés';

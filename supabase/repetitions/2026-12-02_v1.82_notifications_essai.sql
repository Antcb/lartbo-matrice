-- v1.82 — essais de la migration des notifications personnalisables sur la BASE LOCALE JETABLE (voir …_base_locale.sql).
-- Données FICTIVES. S'arrête à la 1re erreur. :sortie = fichier JSON (notifications lues par chaque compte + ses préférences),
-- vérifié ensuite avec la règle de l'application (tests/outils/notifications-pg.sh → js/notif-categories.js).
\set ON_ERROR_STOP 1
create or replace function pg_temp.comme(email text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', case when email is null then '' else json_build_object('email', email)::text end, false); end $$;
create or replace function pg_temp.refuse(q text, motif text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'OK refusé (%) : %', motif, sqlerrm; return; end;
  raise exception 'ÉCHEC : accepté alors qu’il devait être refusé (%)', motif;
end $$;
create or replace function pg_temp.ok(c boolean, motif text) returns void language plpgsql as $$
begin if not c then raise exception 'ÉCHEC : %', motif; end if; raise notice 'OK : %', motif; end $$;

-- 0. Rien de modifié : notifications intactes, aucune préférence (= tout reçu, comme avant)
select pg_temp.ok((select count(*) = 1 from notifications), 'notification existante intacte');
select pg_temp.ok((select count(*) = 0 from user_preferences), 'aucune préférence au départ');

-- 1. Chacun règle SES préférences ; instant posé par le serveur
set role authenticated;
select pg_temp.comme('Anthony@LartBoristerie.com');
insert into user_preferences (email, notif_off) values ('anthony@lartboristerie.com', '{"reponses_mails": "1999-01-01T00:00:00Z"}')
  on conflict (email) do update set notif_off = excluded.notif_off;
select pg_temp.ok((select (notif_off ->> 'reponses_mails')::timestamptz > now() - interval '1 minute' from user_preferences), 'instant de désactivation posé par le serveur (valeur du client ignorée)');
create temp table depuis as select notif_off ->> 'reponses_mails' v from user_preferences;
grant select on depuis to authenticated;
select pg_sleep(0.05);
-- même catégorie renvoyée (autre case cochée ou décochée) : instant d'origine gardé
insert into user_preferences (email, notif_off) values ('anthony@lartboristerie.com', '{"reponses_mails": "x", "formulaires": "x"}')
  on conflict (email) do update set notif_off = excluded.notif_off;
select pg_temp.ok((select notif_off ->> 'reponses_mails' = (select v from depuis) and notif_off ? 'formulaires' from user_preferences), 'catégorie déjà désactivée : instant d’origine gardé');
update user_preferences set notif_off = notif_off - 'formulaires';
select pg_temp.ok((select not (notif_off ? 'formulaires') from user_preferences), 'catégorie réactivée');
select pg_temp.refuse($q$insert into user_preferences (email, notif_off) values ('production@lartboristerie.com', '{}')$q$, 'écrire la préférence d’un autre compte');
select pg_temp.refuse($q$update user_preferences set notif_off = '{"alertes": "x"}'$q$, 'désactiver les alertes indispensables');
select pg_temp.refuse($q$update user_preferences set notif_off = '{"sauvegarde": "x"}'$q$, 'désactiver la sauvegarde (type)');
select pg_temp.refuse($q$update user_preferences set notif_off = '{"inconnue": "x"}'$q$, 'catégorie inconnue');
select pg_temp.refuse($q$update user_preferences set notif_off = '["reponses_mails"]'$q$, 'préférences d’une autre forme');
select pg_temp.refuse($q$update user_preferences set email = 'production@lartboristerie.com'$q$, 'changer le compte d’une préférence');
select pg_temp.refuse($q$delete from user_preferences$q$, 'supprimer (aucun droit depuis l’application)');
select pg_temp.comme('production@lartboristerie.com');
select pg_temp.ok((select count(*) = 0 from user_preferences), 'l’autre compte ne lit pas les préférences d’Anthony');
update user_preferences set notif_off = '{}';   -- aucune ligne visible : sans effet
insert into user_preferences (email, notif_off) values ('production@lartboristerie.com', '{"contrats_signer": "x"}');
select pg_temp.comme('dehors@example.com');
select pg_temp.ok((select count(*) = 0 from user_preferences), 'hors équipe : rien lu');
select pg_temp.refuse($q$insert into user_preferences (email, notif_off) values ('dehors@example.com', '{}')$q$, 'hors équipe : rien écrit');
reset role;
set role anon;
select pg_temp.refuse($q$select * from user_preferences$q$, 'anonyme : aucun accès');
reset role;
select pg_temp.ok((select count(*) = 2 and bool_and(created_at is not null) from user_preferences), 'deux lignes, une par compte');

-- 2. Événement de réponse REJOUÉ avec la vraie fonction mail_suspend (après les désactivations)
select pg_sleep(0.05);
insert into mail_messages (id, thread_id, mailbox, direction, from_addr, subject, sent_at)
  values ('00000000-0000-0000-0000-0000000000d1', gen_random_uuid(), 'anthony', 'in', 'prog@salle-fictive.example', 'Re: Proposition (fictif)', now());
select pg_temp.ok(mail_suspend('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1') = 2, 'réponse : 2 relances suspendues (automatisme métier inchangé)');
select pg_temp.ok((select count(*) = 2 from tasks where status = 'Cancelled'), 'tâches de relance annulées');
select pg_temp.ok(exists (select 1 from mail_messages where id = '00000000-0000-0000-0000-0000000000d1'), 'le mail reste dans la messagerie');
select pg_temp.ok((select count(*) = 1 from notifications where dedupe_key = 'mail-reponse:00000000-0000-0000-0000-0000000000d1'), 'notification « Réponse reçue » créée (commune, comme avant)');
-- autres événements : contrats et alerte indispensable
insert into notifications (kind, title, dedupe_key) values
  ('contrat_signe', 'Contrat signé à récupérer — Salle Fictive', 'contrat_signe:x'), ('contrat_envoi', 'Contrat à envoyer — Salle Fictive', 'contrat_envoi:x'),
  ('contrat_cosigne', 'Contrat co-signé à renvoyer — Salle Fictive', 'contrat_cosigne:x'), ('precontrat', 'Pré-contrat à compléter — Salle Fictive', 'precontrat:x'),
  ('sauvegarde', 'Sauvegarde complète : échec', 'sauvegarde:echec:1');

-- 2 bis. Réactivation (décision du 02/12/2026, 17 h 48) et « Relances à vérifier » coupée par les DEUX comptes
select pg_sleep(0.05);
set role authenticated;
select pg_temp.comme('anthony@lartboristerie.com');
update user_preferences set notif_off = '{"relances_prospection": "x"}';   -- réactive « Réponses aux mails », coupe les relances
select pg_temp.ok((select jsonb_array_length(notif_coupures -> 'reponses_mails') = 1 and notif_coupures #>> '{reponses_mails,0,0}' = (select v from depuis)
  and not (notif_off ? 'reponses_mails') and notif_off ? 'relances_prospection' from user_preferences), 'réactivation : coupure terminée gardée par le serveur [début, fin]');
update user_preferences set notif_coupures = '{}', notif_off = notif_off;
select pg_temp.ok((select jsonb_array_length(notif_coupures -> 'reponses_mails') = 1 from user_preferences), 'coupures envoyées par le client : ignorées');
select pg_temp.comme('production@lartboristerie.com');
update user_preferences set notif_off = notif_off || '{"relances_prospection": "x"}';
reset role;
select pg_sleep(0.05);
insert into notifications (kind, title, dedupe_key) values
  ('suivi', 'Réponse reçue — Après réactivation', 'mail-reponse:apres'),
  ('suivi', 'Relances à vérifier — Salle Fictive', 'mail-relances:00000000-0000-0000-0000-0000000000d1:00000000-0000-0000-0000-0000000000b1');

-- 3. Ce que chaque compte lit (nouvelle session = rechargement / autre appareil) : notifications communes + SES préférences
set role authenticated;
create temp table lu (compte text, prefs jsonb, notifs jsonb);
grant all on lu to authenticated;
select pg_temp.comme('anthony@lartboristerie.com');
insert into lu select 'anthony', (select jsonb_build_object('off', notif_off, 'coupures', notif_coupures) from user_preferences), (select jsonb_agg(jsonb_build_object('kind', kind, 'dedupe_key', dedupe_key, 'title', title, 'created_at', created_at)) from notifications);
select pg_temp.comme('production@lartboristerie.com');
insert into lu select 'production', (select jsonb_build_object('off', notif_off, 'coupures', notif_coupures) from user_preferences), (select jsonb_agg(jsonb_build_object('kind', kind, 'dedupe_key', dedupe_key, 'title', title, 'created_at', created_at)) from notifications);
reset role;
select pg_temp.ok((select count(*) = 2 and bool_and(jsonb_array_length(notifs) = 9) from lu), 'chaque compte lit les 9 notifications communes');
\o :sortie
select jsonb_object_agg(compte, jsonb_build_object('prefs', prefs, 'notifs', notifs)) from lu;
\o
\echo 'BILAN v1.82 : essais SQL passés (préférences, droits, événement de réponse rejoué)'

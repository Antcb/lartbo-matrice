-- v1.81 — essais de la migration sur la BASE LOCALE JETABLE (voir …_base_locale.sql). Données FICTIVES. S'arrête à la 1re erreur.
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

-- 1. Champs génériques : présents, nettoyés à l'écriture (minuscules, espaces, invisibles), aucune donnée existante modifiée
select pg_temp.ok((select generic_email is null and generic_phone is null from structures where id = '00000000-0000-0000-0000-00000000a001'), 'structure existante intacte (champs génériques vides)');
update structures set generic_email = '  Contact@Salle-Fictive.EXAMPLE ', generic_phone = ' 05 55 00 00 00​' where id = '00000000-0000-0000-0000-00000000a001';
select pg_temp.ok((select generic_email = 'contact@salle-fictive.example' and generic_phone = '05 55 00 00 00' from structures where id = '00000000-0000-0000-0000-00000000a001'), 'e-mail et téléphone génériques nettoyés');

-- 2. Liste des personnes autorisées
select pg_temp.ok((select value = '["anthony@lartboristerie.com"]'::jsonb from settings where key = 'import_masse_emails'), 'liste créée avec anthony@ seul');
set role authenticated;
select pg_temp.comme('anthony@lartboristerie.com');
select pg_temp.ok(import_masse_ok(), 'personne autorisée : import_masse_ok = vrai');
select pg_temp.comme('collegue@example.com');
select pg_temp.ok(not import_masse_ok(), 'équipe non autorisée : import_masse_ok = faux');
select pg_temp.ok(exists (select 1 from settings where key = 'import_masse_emails'), 'équipe non autorisée : lit la liste');
select pg_temp.refuse($q$update settings set value = '["collegue@example.com","anthony@lartboristerie.com"]' where key = 'import_masse_emails'$q$, 'collègue non autorisée : s’ajoute');
select pg_temp.refuse($q$insert into settings (key, value) values ('import_masse_emails', '["collegue@example.com"]') on conflict (key) do update set value = excluded.value$q$, 'collègue non autorisée : upsert');
select pg_temp.refuse($q$delete from settings where key = 'import_masse_emails'$q$, 'collègue : supprime la liste');
select pg_temp.comme('Anthony@Lartboristerie.com');
select pg_temp.refuse($q$update settings set value = '["collegue@example.com"]' where key = 'import_masse_emails'$q$, 'autorisé : se retire lui-même');
select pg_temp.refuse($q$update settings set value = '"anthony@lartboristerie.com"' where key = 'import_masse_emails'$q$, 'valeur qui n’est pas une liste');
select pg_temp.refuse($q$update settings set value = '["anthony@lartboristerie.com", 3]' where key = 'import_masse_emails'$q$, 'élément qui n’est pas une adresse');
select pg_temp.refuse($q$update settings set key = 'autre_nom' where key = 'import_masse_emails'$q$, 'renommer la liste');
select pg_temp.refuse($q$delete from settings where key = 'import_masse_emails'$q$, 'autorisé : supprime la liste');
-- comme les Réglages de l'application : « insérer ou mettre à jour » (upsert)
insert into settings (key, value) values ('import_masse_emails', '["anthony@lartboristerie.com","collegue@example.com"]') on conflict (key) do update set value = excluded.value;
select pg_temp.ok((select value ? 'collegue@example.com' from settings where key = 'import_masse_emails'), 'autorisé : ajoute une collègue (upsert des Réglages)');
select pg_temp.comme('collegue@example.com');
select pg_temp.ok(import_masse_ok(), 'collègue ajoutée : autorisée');
update settings set value = '["collegue@example.com","anthony@lartboristerie.com"]' where key = 'import_masse_emails';
select pg_temp.comme('anthony@lartboristerie.com');
update settings set value = '["anthony@lartboristerie.com"]' where key = 'import_masse_emails';
select pg_temp.comme('collegue@example.com');
select pg_temp.ok(not import_masse_ok(), 'collègue retirée : plus autorisée');
-- les autres réglages restent modifiables comme avant
update settings set value = '"y"' where key = 'autre_reglage';
select pg_temp.ok((select value = '"y"' from settings where key = 'autre_reglage'), 'autre réglage : modifiable comme avant');
reset role;
set role anon;
select pg_temp.comme(null);
update settings set value = '[]' where key = 'import_masse_emails';   -- anon : aucune règle d'accès, rien n'est touché
reset role;
select pg_temp.ok((select value = '["anthony@lartboristerie.com"]'::jsonb from settings where key = 'import_masse_emails'), 'anon : liste intacte');

-- 3. Lots
set role authenticated;
select pg_temp.comme('anthony@lartboristerie.com');
insert into import_lots (id, fichier, mode) values ('00000000-0000-0000-0000-0000000000f1', 'essai.xlsx', 'completer');
select pg_temp.ok((select auteur = 'anthony@lartboristerie.com' and statut = 'en cours' from import_lots where id = '00000000-0000-0000-0000-0000000000f1'), 'lot créé par la personne autorisée, auteur posé par la base');
update import_lots set statut = 'terminé', bilan = '{"crees":3}' where id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.refuse($q$insert into import_lots (fichier, mode, auteur) values ('x', 'completer', 'collegue@example.com')$q$, 'lot au nom d’un autre');
select pg_temp.refuse($q$insert into import_lots (fichier, mode) values ('x', 'autre')$q$, 'mode inconnu');
select pg_temp.refuse($q$delete from import_lots where id = '00000000-0000-0000-0000-0000000000f1'$q$, 'suppression d’un lot');
select pg_temp.ok(exists (select 1 from import_lots where id = '00000000-0000-0000-0000-0000000000f1'), 'aucune suppression d’un lot (historique)');
select pg_temp.comme('collegue@example.com');
select pg_temp.ok((select count(*) = 1 from import_lots), 'équipe non autorisée : lit les lots');
select pg_temp.refuse($q$insert into import_lots (fichier, mode) values ('x', 'completer')$q$, 'équipe non autorisée : crée un lot');
update import_lots set statut = 'interrompu';
select pg_temp.ok((select statut = 'terminé' from import_lots where id = '00000000-0000-0000-0000-0000000000f1'), 'équipe non autorisée : ne modifie pas un lot');
select pg_temp.comme('dehors@example.com');
select pg_temp.ok((select count(*) = 0 from import_lots), 'hors équipe : ne lit rien');
reset role;
set role anon;
select pg_temp.refuse($q$select count(*) from import_lots$q$, 'anon : aucun droit sur les lots');
reset role;
-- liste absente (supprimée par la base) : l'application ne peut pas la recréer, même par upsert
delete from settings where key = 'import_masse_emails';
set role authenticated;
select pg_temp.comme('anthony@lartboristerie.com');
select pg_temp.ok(not import_masse_ok(), 'liste absente : plus personne n’est autorisé (fermé par défaut)');
select pg_temp.refuse($q$insert into settings (key, value) values ('import_masse_emails', '["anthony@lartboristerie.com"]') on conflict (key) do update set value = excluded.value$q$, 'recréer la liste depuis l’application');
reset role;
-- (02/12) réf. de transfert des structures : colonne et index présents
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'structures' and column_name = 'transfert_ref') then raise exception 'ÉCHEC : structures.transfert_ref absente'; end if;
  if not exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'structures_transfert_ref_idx') then raise exception 'ÉCHEC : index structures_transfert_ref_idx absent'; end if;
end $$;
select 'BILAN v1.81 : tous les essais sont passés' as bilan;

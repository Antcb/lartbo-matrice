-- Chantier v2 — 17 : messagerie IMAP, compléments (cahier des charges du 03/12/2026, R33, R36, R37, R39 ; 04/12/2026).
--   mail_threads.imap_messages : index des messages d'une conversation IMAP (dossier, UID, validité, Message-ID, date) pour relire leur
--                                contenu sur le serveur à l'ouverture (aucun corps de mail copié dans la base) ;
--   mail_brouillons            : envoi programmé (comptes IMAP / SMTP) — heure d'envoi, état, compte ; envoyé par la fonction mail-imap,
--                                appelée chaque minute par la tâche planifiée (secret serveur « mail_envoi_hook ») ;
--   mail_comptes.dossiers.suivis : dossiers personnalisés synchronisés (réglage par compte, aucune colonne nouvelle).
-- Colonnes ajoutées vides, fonctions nouvelles ; AUCUNE donnée existante modifiée ; aucune table créée. Rejouable.
begin;
alter table public.mail_threads add column if not exists imap_messages jsonb not null default '[]'::jsonb;
alter table public.mail_brouillons add column if not exists compte_id uuid references public.mail_comptes(id) on delete set null;
alter table public.mail_brouillons add column if not exists envoyer_le timestamptz;
alter table public.mail_brouillons add column if not exists envoi_etat text;
alter table public.mail_brouillons add column if not exists envoi_erreur text;
alter table public.mail_brouillons add column if not exists envoye_le timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mail_brouillons_envoi_etat') then
    alter table public.mail_brouillons add constraint mail_brouillons_envoi_etat check (envoi_etat is null or envoi_etat in ('programme', 'envoi', 'envoye', 'annule', 'erreur'));
  end if;
end $$;
create index if not exists mail_brouillons_programmes on public.mail_brouillons (envoyer_le) where envoi_etat = 'programme';

-- Envoi programmé, côté équipe : seulement « programme » (dans le futur, compte IMAP auquel la personne a accès) et « annule » (avant
-- l'heure) ; « envoi », « envoye », « erreur » sont posés par la fonction serveur seule (rôle service). Un envoi parti ne change plus.
create or replace function public.mail_brouillons_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare equipe boolean := current_user in ('authenticated', 'anon');   -- rôle de la requête (la fonction n'est pas « security definer »)
begin
  if equipe and tg_op = 'UPDATE' and new.version <= old.version then   -- serveur (rôle service) : met à jour l'état d'envoi sans version
    raise exception 'Brouillon modifié ailleurs entre-temps (version %)', old.version using errcode = '40001'; end if;
  if equipe then
    if tg_op = 'UPDATE' and old.envoi_etat in ('envoi', 'envoye') then raise exception 'Mail déjà parti : il ne se modifie plus'; end if;
    if new.envoi_etat in ('envoi', 'envoye', 'erreur') and (tg_op = 'INSERT' or new.envoi_etat is distinct from old.envoi_etat) then
      raise exception 'État d''envoi réservé au serveur'; end if;
    if new.envoi_etat = 'programme' then
      if new.envoyer_le is null or new.envoyer_le <= now() + interval '1 minute' then raise exception 'Heure d''envoi programmé : au moins une minute dans le futur'; end if;
      if new.compte_id is null or not public.mail_compte_acces('compte:' || new.compte_id) then raise exception 'Envoi programmé : compte de messagerie non autorisé'; end if;
    end if;
    if tg_op = 'UPDATE' and new.envoi_etat = 'annule' and old.envoi_etat = 'programme' and old.envoyer_le <= now() then
      raise exception 'Trop tard : l''envoi est en cours'; end if;
  end if;
  new.updated_at := now(); return new;
end $$;
revoke all on function public.mail_brouillons_guard() from public, anon, authenticated;
drop trigger if exists mail_brouillons_guard on public.mail_brouillons;
create trigger mail_brouillons_guard before insert or update on public.mail_brouillons for each row execute function public.mail_brouillons_guard();

-- Prise atomique des envois dus (aucun envoi en double même si deux appels se croisent) : appelée par la fonction serveur (rôle service)
create or replace function public.mail_envois_dus(p_max int default 20) returns setof public.mail_brouillons
language sql security definer set search_path = public, pg_temp as $$
  update public.mail_brouillons b set envoi_etat = 'envoi'
   where b.id in (select id from public.mail_brouillons where envoi_etat = 'programme' and envoyer_le <= now() order by envoyer_le limit greatest(1, least(p_max, 50)) for update skip locked)
  returning b.*
$$;
revoke all on function public.mail_envois_dus(int) from public, anon, authenticated;

-- Tâche planifiée : chaque minute, s'il y a un envoi dû (même modèle que cal_sync_tick, v1.62)
create or replace function public.mail_envois_tick() returns void language plpgsql security definer set search_path = public as $$
declare u text := (select url from private.sync_urls where key = 'mail-imap'); sec text := (select value from private.import_secrets where key = 'mail_envoi_hook');
begin
  if u is null or u !~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/mail-imap$' or coalesce(sec, '') = '' then return; end if;
  if not exists (select 1 from public.mail_brouillons where envoi_etat = 'programme' and envoyer_le <= now()) then return; end if;
  perform net.http_post(url := u, headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', sec),
    body := jsonb_build_object('action', 'envoyer_programmes'), timeout_milliseconds := 120000);
end $$;
revoke all on function public.mail_envois_tick() from public, anon, authenticated;
do $$ declare n int; begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute 'select count(*) from cron.job where jobname = $1' into n using 'mail-envois';
    if n = 0 then execute 'select cron.schedule($1, $2, $3)' using 'mail-envois', '* * * * *', 'select public.mail_envois_tick()'; end if;
  end if;
end $$;
commit;
-- Retour arrière : select cron.unschedule('mail-envois') ; drop function mail_envois_tick(), mail_envois_dus(int) ; garde de v2_12 recréée
-- (avant update seulement) ; colonnes ajoutées laissées vides (suppression seulement après export et validation, CONVENTIONS §7.8).

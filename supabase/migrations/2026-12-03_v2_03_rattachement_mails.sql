-- Chantier v2 — 03 : rattachement des conversations aux suivis (cahier des charges du 03/12/2026, §38, POINT IMPÉRATIF).
-- Constat : une boucle « Confirmation » d'un artiste rattachée au suivi d'un autre artiste. Cause : la règle 4 de mail_link_thread
-- (v1.61) rattachait AUTOMATIQUEMENT une conversation au seul suivi OUVERT de la structure de ses destinataires ; le suivi de la date
-- confirmée étant clos, celui d'un autre artiste de la même salle était choisi.
-- Nouvelle règle générale : rattachement automatique seulement par IDENTITÉ de la conversation (fil de prospection envoyé depuis
-- L'ArtBotrice, réponse à un message déjà rattaché ou déposé dans un suivi) ; une correspondance d'adresse (comme d'artiste, de lieu
-- ou d'objet) ne donne plus qu'une SUGGESTION à valider (mail_threads.suggested_*), jamais un rattachement.
-- Inchangé : conversations déjà rattachées (auto ou manuel) — aucune n'est modifiée (92 rattachements par adresse en production au
-- 03/12/2026, dont 4 douteux : liste présentée à Anthony, aucune correction en lot) ; suspension des relances (mail_suspend) pour
-- les conversations rattachées par identité, comme avant.
-- Même règle côté application : js/mailbox.js (suggestion, « Valider la suggestion »). Rejouable. Retour arrière en fin de fichier.
begin;

alter table public.mail_threads add column if not exists suggested_prospect_id uuid references public.prospects(id) on delete set null;
alter table public.mail_threads add column if not exists suggested_structure_id uuid references public.structures(id) on delete set null;
comment on column public.mail_threads.suggested_prospect_id is 'Suivi SUGGÉRÉ par les adresses (jamais rattaché sans validation) — chantier v2, §38';
comment on column public.mail_threads.suggested_structure_id is 'Structure SUGGÉRÉE par les adresses — chantier v2, §38';

do $m$ begin
  if position('Contact connu d''''une seule structure et d''''un seul suivi ouvert' in pg_get_functiondef('public.mail_link_thread(uuid)'::regprocedure)) = 0
     and position('v2_03 (§38)' in pg_get_functiondef('public.mail_link_thread(uuid)'::regprocedure)) = 0 then
    raise exception 'v2_03 : mail_link_thread n''est pas la version v1.61 attendue : migration arrêtée, rien n''est appliqué';
  end if;
end $m$;

-- ── Rattachement d'une conversation (règles d'Anthony du 06/11 et du 08/11/2026 ; v2_03 (§38) : la règle 4 ne rattache plus) ──
-- 1. déjà rattachée (auto ou manuel) : rien ne change, elle garde son suivi ;
-- 2. fil de prospection envoyé depuis L'ArtBotrice (prospects.mail_thread_id) : ce suivi s'il est seul (plusieurs : choix demandé) ;
-- 3. conversation connue : un message répond (In-Reply-To / References) à un message d'une conversation déjà rattachée ou d'un mail
--    joint à un suivi (clé « msgid:<Message-ID> ») : ce suivi s'il est seul (plusieurs : choix demandé) ;
-- 4. sinon, adresses EXACTES des participants comparées aux adresses des contacts : une seule structure et un seul suivi ouvert →
--    SUGGESTION seulement (« À rattacher », suivi suggéré à valider) ; tout le reste → « À rattacher », avec la raison.
create or replace function public.mail_link_thread(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t mail_threads%rowtype; n_contacts int; n_struct int; st uuid; n_suivis int; su uuid; reason text; n int; pid uuid; refs text[];
begin
  select * into t from mail_threads where id = p_thread for update;
  if not found or t.link_status in ('auto', 'manuel') then return; end if;
  -- 2. fil de prospection
  select count(*), min(id::text)::uuid into n, pid from prospects where mail_thread_id = t.gmail_thread_id;
  if n = 1 then
    update mail_threads m set prospect_id = p.id, structure_id = p.structure_id, project_id = coalesce(m.project_id, p.project_id, p.project_ids[1]),
      link_status = 'auto', link_reason = 'Fil de prospection envoyé depuis L''ArtBotrice', suggested_prospect_id = null, suggested_structure_id = null
      from prospects p where p.id = pid and m.id = p_thread;
    return;
  elsif n > 1 then
    update mail_threads set link_status = 'a_rattacher', link_reason = 'Plusieurs suivis partagent ce fil de prospection : à choisir' where id = p_thread;
    return;
  end if;
  -- 3. conversation connue par les identifiants de messages
  select coalesce(array_agg(distinct r), '{}') into refs from mail_messages mm, unnest(mm.ref_ids) r where mm.thread_id = p_thread;
  if cardinality(refs) > 0 then
    with known as (
      select y.prospect_id from mail_messages x join mail_threads y on y.id = x.thread_id
        where x.rfc_message_id = any(refs) and y.id <> p_thread and y.prospect_id is not null and y.link_status in ('auto', 'manuel')
      union
      select l.prospect_id from prospect_logs l where l.import_key = any(array(select 'msgid:' || r from unnest(refs) r))
    )
    select count(distinct prospect_id), min(prospect_id::text)::uuid into n, pid from known;
    if n = 1 then
      update mail_threads m set prospect_id = p.id, structure_id = p.structure_id, project_id = coalesce(m.project_id, p.project_id, p.project_ids[1]),
        link_status = 'auto', link_reason = 'Réponse à une conversation déjà rattachée à ce suivi', suggested_prospect_id = null, suggested_structure_id = null
        from prospects p where p.id = pid and m.id = p_thread;
      return;
    elsif n > 1 then
      update mail_threads set link_status = 'a_rattacher', link_reason = 'Répond à des conversations de plusieurs suivis : à choisir' where id = p_thread;
      return;
    end if;
  end if;
  -- 4. adresses exactes : suggestion seulement — v2_03 (§38)
  with addr as (select distinct lower(btrim(a)) a from unnest(t.participants) a where btrim(a) <> ''),
       ct as (select distinct c.id from contacts c join addr on addr.a in (lower(btrim(c.email)), lower(btrim(c.email_2))))
  select (select count(*) from ct),
         (select count(distinct cs.structure_id) from contact_structures cs where cs.contact_id in (select id from ct)),
         (select min(cs.structure_id::text)::uuid from contact_structures cs where cs.contact_id in (select id from ct))
    into n_contacts, n_struct, st;
  if n_contacts = 0 then reason := 'Contact inconnu : aucun contact n''a ces adresses';
  elsif n_struct = 0 then reason := 'Contact connu, rattaché à aucune structure';
  elsif n_struct > 1 then reason := 'Plusieurs structures possibles pour ces adresses : à choisir';
  else
    select count(*), min(id::text)::uuid into n_suivis, su from prospects where structure_id = st and coalesce(status, '') not in ('Closed', 'Confirmed');
    if n_suivis > 1 then reason := 'Plusieurs suivis ouverts pour cette structure : à choisir';
    elsif n_suivis = 0 then reason := 'Aucun suivi ouvert pour cette structure : à choisir ou à créer';
    else
      update mail_threads set suggested_structure_id = st, suggested_prospect_id = su, link_status = 'a_rattacher',
        link_reason = 'Suggestion à valider : contact connu d''une seule structure et d''un seul suivi ouvert (jamais rattaché sans validation)'
        where id = p_thread;
      return;
    end if;
  end if;
  update mail_threads set link_status = 'a_rattacher', link_reason = reason, suggested_structure_id = case when n_struct = 1 then st end, suggested_prospect_id = null
    where id = p_thread;
end $$;
revoke all on function public.mail_link_thread(uuid) from public, anon, authenticated;
grant execute on function public.mail_link_thread(uuid) to service_role;

commit;

-- Retour arrière : recréer mail_link_thread depuis supabase/migrations/2026-11-06_v1.61_messagerie.sql (règle 4 automatique) ;
-- les colonnes suggested_* peuvent rester (vides) ; leur retrait se décide à part (CONVENTIONS §7.8).

-- §8 des consignes du 05/12/2026 — correction CONTRÔLÉE et RÉVERSIBLE des conversations rattachées au mauvais suivi.
-- ⚠ NE PAS EXÉCUTER sans l'accord explicite d'Anthony, conversation par conversation (liste et cibles : document privé
--   chantier-v2/A5_rattachements_douteux_PRIVE.md, projet claude.ai — jamais dans ce dépôt public). Aucune table créée (pas même
--   temporaire) : la liste est écrite dans le « values » ci-dessous ; l'état AVANT est rendu par l'étape 1 et gardé dans le document privé.
-- Effets, pour chaque conversation (thread_id) et sa cible (prospect cible, ou NULL = « à rattacher ») :
--   a. ses entrées de journal (prospect_logs des messages de la conversation, rangées dans l'ancien suivi) passent dans le suivi cible ;
--      sans cible, elles sont seulement MASQUÉES dans l'ancien suivi (hidden = true : rien n'est effacé) ;
--   b. la conversation est rattachée au suivi cible, ou remise « à rattacher » avec le motif ;
--   c. rien d'autre : statuts des suivis, relances annulées, tâches — listés pour décision, jamais modifiés ici.
-- Retour arrière : 2026-12-05_rattachements_retour.sql, avec l'état AVANT de l'étape 1. Essai : tests/outils/rattachements-correction-pg.sh

-- ÉTAPE 1 (lecture seule) : état AVANT, à copier dans le document privé
with params(thread_id, cible) as (values
  -- ('00000000-0000-0000-0000-000000000000'::uuid, null::uuid)   ← une ligne par conversation validée par Anthony
  (null::uuid, null::uuid))
select mt.id thread_id, mt.prospect_id ancien_suivi, mt.link_status, mt.link_reason,
  (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'prospect_id', l.prospect_id, 'hidden', l.hidden)), '[]'::jsonb)
     from public.prospect_logs l where l.prospect_id = mt.prospect_id and l.gmail_message_id in (select mm.gmail_message_id from public.mail_messages mm where mm.thread_id = mt.id)) journal
from params p join public.mail_threads mt on mt.id = p.thread_id;

-- ÉTAPE 2 (écriture, une transaction) : correction
begin;
with params(thread_id, cible) as (values
  (null::uuid, null::uuid)),
lignes as (
  select p.thread_id, p.cible, mt.prospect_id ancien from params p join public.mail_threads mt on mt.id = p.thread_id
  where mt.prospect_id is not null and mt.prospect_id is distinct from p.cible),
journal as (
  update public.prospect_logs l set prospect_id = coalesce(x.cible, l.prospect_id), hidden = case when x.cible is null then true else l.hidden end
  from lignes x where l.prospect_id = x.ancien and l.gmail_message_id in (select mm.gmail_message_id from public.mail_messages mm where mm.thread_id = x.thread_id)
  returning l.id)
update public.mail_threads mt set prospect_id = x.cible,
  link_status = case when x.cible is null then 'a_rattacher' else 'manuel' end,
  link_reason = 'Correction contrôlée du ' || to_char(now() at time zone 'Europe/Paris', 'DD/MM/YYYY') || ' (rattachée par erreur à un autre suivi) — '
    || (select count(*) from journal) || ' entrée(s) de journal traitée(s) en tout'
from lignes x where mt.id = x.thread_id;
-- contrôle avant validation : relire l'état (étape 1) ; puis « commit » seulement si tout est conforme, sinon « rollback »
-- commit;

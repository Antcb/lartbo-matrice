-- Retour arrière de 2026-12-05_rattachements_correction.sql : remet chaque conversation et ses entrées de journal EXACTEMENT dans
-- l'état AVANT relevé à l'étape 1 (copié dans le document privé). Aucune table créée. ⚠ Sur accord d'Anthony seulement.
begin;
with avant(etat) as (values
  -- ('{"thread_id": "…", "ancien_suivi": "…", "link_status": "auto", "link_reason": "…", "journal": [{"id": "…", "prospect_id": "…", "hidden": false}]}'::jsonb)
  (null::jsonb)),
fils as (select (etat ->> 'thread_id')::uuid thread_id, (etat ->> 'ancien_suivi')::uuid ancien, etat ->> 'link_status' ls, etat ->> 'link_reason' lr, etat -> 'journal' j from avant where etat is not null),
journal as (
  update public.prospect_logs l set prospect_id = (e ->> 'prospect_id')::uuid, hidden = (e ->> 'hidden')::boolean
  from fils f, jsonb_array_elements(f.j) e where l.id = (e ->> 'id')::uuid returning l.id)
update public.mail_threads mt set prospect_id = f.ancien, link_status = f.ls, link_reason = f.lr
from fils f where mt.id = f.thread_id and (select count(*) from journal) >= 0;
-- commit;

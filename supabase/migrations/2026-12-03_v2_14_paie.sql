-- Chantier v2 — 14 : embauches et paie (cahier des charges du 03/12/2026, §76 à §81). Règles : js/paie-regles.js ; écran : js/paie.js.
-- Colonnes AJOUTÉES aux lignes de salaire (budget_lines, catégorie Staff) — aucune donnée existante modifiée :
--   paie_type (cachet, horaire, journalière…), paie_unites × paie_taux = brut (aucun barème social inventé), remuneration_brute (saisie
--   directe), paie_statut (suivi : à embaucher → … → payée), paie_suivi (historique des changements de statut, posé par le serveur).
-- Coût employeur prévisionnel = forecast (inchangé) ; définitif = amount (saisi ou importé). Frais d'émission des bulletins : règle v1.67.
begin;
alter table public.budget_lines add column if not exists paie_type text check (paie_type is null or paie_type in ('cachet', 'horaire', 'journaliere', 'mensuelle', 'prime', 'heures_sup', 'indemnite', 'repetition', 'voyage', 'autre'));
alter table public.budget_lines add column if not exists paie_unites numeric(10,2);
alter table public.budget_lines add column if not exists paie_taux numeric(12,2);
alter table public.budget_lines add column if not exists remuneration_brute numeric(12,2);
alter table public.budget_lines add column if not exists paie_statut text check (paie_statut is null or paie_statut in ('a_embaucher', 'embauche', 'contrat_envoye', 'contrat_signe', 'paie_validee', 'payee'));
alter table public.budget_lines add column if not exists paie_suivi jsonb not null default '[]'::jsonb;
create or replace function public.budget_lines_paie_suivi() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.paie_statut is distinct from old.paie_statut then
    new.paie_suivi := coalesce(old.paie_suivi, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('at', now(), 'par', auth.jwt() ->> 'email', 'statut', new.paie_statut));
  else new.paie_suivi := old.paie_suivi; end if;
  return new;
end $$;
revoke all on function public.budget_lines_paie_suivi() from public, anon, authenticated;
drop trigger if exists budget_lines_paie_suivi on public.budget_lines;
create trigger budget_lines_paie_suivi before update on public.budget_lines for each row execute function public.budget_lines_paie_suivi();
commit;

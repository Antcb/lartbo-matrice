-- Chantier v2 — 01 : lieux (cahier des charges du 03/12/2026, §8 et §40).
--   structure_events.postal_code : code postal propre d'une salle / d'un festival (affiché dans « Lieu du concert », repris sur la date).
--   structure_events.configuration et shows.configuration : intérieur, plein air ou mixte ; vide = non renseigné. Une représentation
--   sans configuration reprend celle de son lieu quand il est uniquement intérieur ou uniquement en plein air (calcul de l'application,
--   rien n'est écrit) ; lieu mixte : à préciser sur la date.
-- Colonnes ajoutées vides : AUCUNE donnée existante modifiée, aucun remplissage rétroactif (§40 : « aucune obligation »). Rejouable.
begin;
alter table public.structure_events add column if not exists postal_code text;
alter table public.structure_events add column if not exists configuration text;
alter table public.shows add column if not exists configuration text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'structure_events_configuration_check') then
    alter table public.structure_events add constraint structure_events_configuration_check check (configuration is null or configuration in ('interieur', 'plein_air', 'mixte'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shows_configuration_check') then
    alter table public.shows add constraint shows_configuration_check check (configuration is null or configuration in ('interieur', 'plein_air', 'mixte'));
  end if;
end $$;
comment on column public.structure_events.postal_code is 'Code postal propre de la salle / du festival (chantier v2)';
comment on column public.structure_events.configuration is 'interieur, plein_air ou mixte ; vide = non renseigné (chantier v2, §40)';
comment on column public.shows.configuration is 'Configuration de la représentation ; vide = celle du lieu s’il est uniquement intérieur ou en plein air (chantier v2, §40)';
commit;

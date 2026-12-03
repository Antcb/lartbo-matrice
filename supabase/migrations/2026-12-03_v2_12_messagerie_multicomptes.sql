-- Chantier v2 — 12 : messagerie multicomptes (cahier des charges du 03/12/2026, §30 à §39). Règles : js/messagerie-multi.js ;
-- connecteur IMAP / SMTP (OVH et fournisseurs standards) : fonction mail-imap ; Gmail : script existant (boîte anthony@, inchangée).
--   mail_comptes        : comptes de messagerie (Gmail par script, IMAP/SMTP), personnels ou partagés, identités d'expédition et signatures ;
--                         le mot de passe d'un compte IMAP n'est JAMAIS dans cette table : coffre private.import_secrets (« mail_compte:<id> »),
--                         écrit par la fonction serveur seulement ;
--   mail_threads.mailbox : « compte:<id> » pour un compte ajouté (la boîte anthony@ et sa règle de titulaire ne changent pas) ;
--   mail_rattachements  : un même message / une même conversation rattaché(e) à plusieurs suivis, structures, projets, dates (§38) ;
--   mail_brouillons     : brouillons enregistrés côté serveur (reprise sur un autre appareil), personnels.
-- Confidentialité (§31) : une conversation d'un compte personnel non rattachée n'est visible que de son titulaire ; une conversation
-- rattachée à une fiche est visible des personnes qui ont droit à cette fiche (profils v2_10). Rejouable ; aucune donnée existante modifiée.
begin;
create table if not exists public.mail_comptes (
  id uuid primary key default gen_random_uuid(), org_id uuid not null default public.org_courante() references public.organisations(id),
  titulaire text not null check (titulaire = lower(titulaire)),           -- compte de l'équipe propriétaire
  partage_avec text[] not null default '{}',                               -- boîte partagée : adresses de l'équipe qui y ont accès
  fournisseur text not null check (fournisseur in ('gmail_script', 'imap', 'microsoft')),
  adresse text not null, nom text,
  imap jsonb not null default '{}'::jsonb,                                  -- {hote, port, securite: 'ssl'|'starttls', utilisateur}
  smtp jsonb not null default '{}'::jsonb,                                  -- {hote, port, securite, utilisateur}
  identites jsonb not null default '[]'::jsonb check (jsonb_typeof(identites) = 'array'),   -- [{adresse, nom, signature_html, defaut}]
  dossiers jsonb not null default '{}'::jsonb,                              -- rôles des dossiers du fournisseur {inbox, sent, drafts, archive, junk, trash}
  actif boolean not null default true, dernier_passage timestamptz, derniere_erreur text, uid_validity jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), unique (titulaire, adresse)
);
create table if not exists public.mail_rattachements (
  id uuid primary key default gen_random_uuid(), org_id uuid not null default public.org_courante() references public.organisations(id),
  thread_id uuid not null references public.mail_threads(id) on delete cascade, message_id text,   -- Message-ID (vide = toute la conversation)
  prospect_id uuid references public.prospects(id) on delete cascade, structure_id uuid references public.structures(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade, show_id uuid references public.shows(id) on delete cascade,
  origine text not null default 'manuel' check (origine in ('manuel', 'identite', 'suggestion_validee', 'reprise')),
  created_by text, created_at timestamptz not null default now(),
  check (num_nonnulls(prospect_id, structure_id, project_id, show_id) = 1)
);
create unique index if not exists mail_rattachements_uniq on public.mail_rattachements (thread_id, coalesce(message_id, ''), coalesce(prospect_id, structure_id, project_id, show_id));
create table if not exists public.mail_brouillons (
  id uuid primary key default gen_random_uuid(), org_id uuid not null default public.org_courante() references public.organisations(id),
  proprietaire text not null default lower(coalesce(auth.jwt() ->> 'email', '')), cle text not null,
  contenu jsonb not null, version int not null default 1, updated_at timestamptz not null default now(), unique (proprietaire, cle)
);
-- accès à une boîte ajoutée : titulaire ou personne avec qui elle est partagée
create or replace function public.mail_compte_acces(p_mailbox text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_team() and p_mailbox like 'compte:%' and exists (select 1 from public.mail_comptes c where 'compte:' || c.id = p_mailbox and c.actif
    and (c.titulaire = lower(auth.jwt() ->> 'email') or lower(auth.jwt() ->> 'email') = any(c.partage_avec)))
$$;
-- conversation rattachée à une fiche que la personne a le droit de consulter (profils v2_10 : droit + projets autorisés)
create or replace function public.mail_rattache_visible(p_thread uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_team() and exists (select 1 from public.mail_rattachements r left join public.prospects p on p.id = r.prospect_id
    left join public.shows s on s.id = r.show_id where r.thread_id = p_thread
      and case when r.prospect_id is not null or r.show_id is not null then public.droit('booking', 'consultation') and public.projet_autorise(coalesce(s.project_id, null))
               when r.structure_id is not null then public.droit('contacts', 'consultation') else public.droit('projets', 'consultation') and public.projet_autorise(r.project_id) end)
$$;
-- (relecture) titulaire d'une conversation : boîte anthony@ (règle v1.60.4 inchangée) ou compte ajouté dont on est titulaire / partagé.
-- Seul le titulaire rattache une conversation ; un rattachement donne la LECTURE, jamais la modification ni la suppression.
create or replace function public.mail_thread_titulaire(p_thread uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return exists (select 1 from public.mail_threads t where t.id = p_thread and (public.is_mailbox_owner(t.mailbox) or public.mail_compte_acces(t.mailbox))); end $$;
revoke all on function public.mail_compte_acces(text), public.mail_rattache_visible(uuid), public.mail_thread_titulaire(uuid) from public, anon;
grant execute on function public.mail_compte_acces(text), public.mail_rattache_visible(uuid), public.mail_thread_titulaire(uuid) to authenticated;
drop policy if exists mail_comptes_acces on public.mail_threads; drop policy if exists mail_rattache_lecture on public.mail_threads;
create policy mail_comptes_acces on public.mail_threads for all to authenticated using (public.mail_compte_acces(mailbox)) with check (public.mail_compte_acces(mailbox));
create policy mail_rattache_lecture on public.mail_threads for select to authenticated using (public.mail_rattache_visible(id));
alter table public.mail_comptes enable row level security; alter table public.mail_rattachements enable row level security; alter table public.mail_brouillons enable row level security;
drop policy if exists acces on public.mail_comptes; drop policy if exists ecriture on public.mail_comptes;
create policy acces on public.mail_comptes for select to authenticated using (public.is_team() and (titulaire = lower(auth.jwt() ->> 'email') or lower(auth.jwt() ->> 'email') = any(partage_avec)));
create policy ecriture on public.mail_comptes for all to authenticated using (public.is_team() and titulaire = lower(auth.jwt() ->> 'email')) with check (public.is_team() and titulaire = lower(auth.jwt() ->> 'email'));
drop policy if exists team_all on public.mail_rattachements; drop policy if exists lecture on public.mail_rattachements; drop policy if exists titulaire on public.mail_rattachements;
create policy lecture on public.mail_rattachements for select to authenticated using (public.is_team() and (public.mail_thread_titulaire(thread_id) or public.mail_rattache_visible(thread_id)));
create policy titulaire on public.mail_rattachements for all to authenticated using (public.is_team() and public.mail_thread_titulaire(thread_id))
  with check (public.is_team() and public.mail_thread_titulaire(thread_id));
drop policy if exists proprietaire on public.mail_brouillons;
create policy proprietaire on public.mail_brouillons for all to authenticated using (public.is_team() and proprietaire = lower(auth.jwt() ->> 'email')) with check (public.is_team() and proprietaire = lower(auth.jwt() ->> 'email'));
revoke all on public.mail_comptes, public.mail_rattachements, public.mail_brouillons from anon;
revoke truncate on public.mail_comptes, public.mail_rattachements, public.mail_brouillons from authenticated;
-- préférences individuelles de la messagerie (ordre des messages, colonnes masquées) — §35
alter table public.user_preferences add column if not exists messagerie jsonb not null default '{}'::jsonb;
-- brouillon : jamais écrasé par une version plus ancienne (reprise multi-appareils, §39) — version croissante exigée
create or replace function public.mail_brouillons_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.version <= old.version then raise exception 'Brouillon modifié ailleurs entre-temps (version %)', old.version using errcode = '40001'; end if;
  new.updated_at := now(); return new;
end $$;
revoke all on function public.mail_brouillons_guard() from public, anon, authenticated;
drop trigger if exists mail_brouillons_guard on public.mail_brouillons;
create trigger mail_brouillons_guard before update on public.mail_brouillons for each row execute function public.mail_brouillons_guard();
-- reprise des rattachements existants (une ligne par conversation déjà rattachée) : AUCUNE modification des conversations ; à faire au
-- déploiement après présentation (§38 « ne corrige pas massivement ») — requête préparée, non exécutée :
--   insert into public.mail_rattachements (thread_id, prospect_id, origine) select id, prospect_id, 'reprise' from public.mail_threads where prospect_id is not null on conflict do nothing;
commit;
-- Retour arrière : drop des trois tables, des deux fonctions et de la règle mail_comptes_acces (les règles de la boîte anthony@ ne changent pas).

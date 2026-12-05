#!/usr/bin/env bash
# Chantier v2 — §18 : essai de restauration d'une sauvegarde (format du dépôt de sauvegarde : donnees/<table>.json) dans une base
# LOCALE JETABLE, avec tools/restaurer_sauvegarde.py. Données FICTIVES ; refus vérifié d'une adresse de production.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2restau_$$; DIR=$(mktemp -d)
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
sudo -u postgres psql -X -q -d "$DB" <<'SQL'
create table public.projects (id uuid primary key, name text);
create table public.shows (id uuid primary key, project_id uuid references public.projects(id), venue text, fee_ht numeric, production jsonb);
create or replace function public.bloque() returns trigger language plpgsql as $f$ begin raise exception 'déclencheur actif pendant la restauration'; end $f$;
create trigger bloque before insert on public.shows for each row execute function public.bloque();
SQL
cat > "$DIR/shows.json" <<'J'
[
{"id": "00000000-0000-0000-0000-0000000000c1", "project_id": "00000000-0000-0000-0000-0000000000b1", "venue": "Salle Exemple", "fee_ht": 3000, "production": {"invitations": 4}},
{"id": "00000000-0000-0000-0000-0000000000c2", "project_id": "00000000-0000-0000-0000-0000000000b1", "venue": "Festival $restau$ Fictif", "fee_ht": null, "production": null}
]
J
cat > "$DIR/projects.json" <<'J'
[
{"id": "00000000-0000-0000-0000-0000000000b1", "name": "Artiste fictif"}
]
J
python3 tools/restaurer_sauvegarde.py "$DIR" sudo -u postgres psql -d "$DB"
test "$(sudo -u postgres psql -X -t -A -d "$DB" -c "select production->>'invitations' from shows where venue = 'Salle Exemple'")" = "4" && echo "OK contenu restauré à l'identique (JSON compris)"
if python3 tools/restaurer_sauvegarde.py "$DIR" psql "postgresql://x@db.ypvvjoqhzddzbmerypdc.supabase.co/postgres" 2>/dev/null; then echo "ÉCHEC : production acceptée"; exit 1; else echo "OK adresse de production refusée"; fi
if PGHOST=db.ypvvjoqhzddzbmerypdc.supabase.co python3 tools/restaurer_sauvegarde.py "$DIR" psql 2>/dev/null; then echo "ÉCHEC : production désignée par PGHOST acceptée"; exit 1; else echo "OK production désignée par l'environnement refusée"; fi
if PGHOST=db.autre-projet.supabase.co python3 tools/restaurer_sauvegarde.py "$DIR" psql 2>/dev/null; then echo "ÉCHEC : base hébergée acceptée sans accord"; exit 1; else echo "OK base hébergée refusée sans accord explicite"; fi
echo "BILAN restauration : tous les essais sont passés"

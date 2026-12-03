#!/usr/bin/env bash
# Chantier v2 — 02 (TVA, §10) : répétition de la migration sur une base PostgreSQL LOCALE JETABLE (jamais la production) :
# base fictive, migration appliquée DEUX fois (rejouable), essais SQL. Usage (racine du dépôt, PostgreSQL 16 démarré) : bash tests/outils/tva-pg.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2tva_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL -f supabase/repetitions/2026-12-03_v2_02_tva_base_locale.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_02_tva.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_02_tva.sql
sudo -u postgres $PSQL -t -A -f supabase/repetitions/2026-12-03_v2_02_tva_essai.sql 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'

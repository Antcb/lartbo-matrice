#!/usr/bin/env bash
# Chantier v2 — 03 (§38) : la règle v1.61 puis la migration v2_03 (deux fois) sur une base PostgreSQL LOCALE JETABLE, puis essais.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2mail_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL -f supabase/repetitions/2026-12-03_v2_03_rattachement_mails_base_locale.sql
# fonction d'avant : texte de la migration v1.61 (bloc « create or replace function public.mail_link_thread » … « end $$; »)
awk '/^create or replace function public.mail_link_thread/{f=1} f{print} f&&/^end \$\$;/{exit}' supabase/migrations/2026-11-06_v1.61_messagerie.sql | sudo -u postgres $PSQL
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_03_rattachement_mails.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_03_rattachement_mails.sql
sudo -u postgres $PSQL -t -A -f supabase/repetitions/2026-12-03_v2_03_rattachement_mails_essai.sql 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'

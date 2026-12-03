#!/usr/bin/env bash
# Chantier v2 — 06 (§83) : base de la v1.82 + migration v1.82, puis migration v2_06 DEUX fois sur une base PostgreSQL LOCALE JETABLE ; essais.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essaiv2notif_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT
sudo -u postgres $PSQL -f supabase/repetitions/2026-12-02_v1.82_notifications_base_locale.sql >/dev/null
sudo -u postgres $PSQL -c "create or replace function auth.role() returns text language sql stable as \$f\$ select auth.jwt() ->> 'role' \$f\$; grant execute on function auth.role() to authenticated;" >/dev/null
sudo -u postgres $PSQL -f supabase/migrations/2026-12-02_v1.82_notifications_preferences.sql >/dev/null
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_06_notifications_canaux.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-03_v2_06_notifications_canaux.sql 2>&1 | grep -v "already exists" || true
sudo -u postgres $PSQL -t -A <<'SQL' 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /' | grep -v '^$'
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $f$ begin
  if c is not true then raise exception 'ÉCHEC : %', m; end if; raise notice 'OK %', m; end $f$;
set request.jwt.claims = '{"email":"anthony@lartboristerie.com","role":"authenticated"}'; set role authenticated;
insert into user_preferences (email, notif_canaux, notif_recap) values ('anthony@lartboristerie.com', '{"reponses_mails":"mail","alertes":"matrice"}', '{"frequence":"hebdo","heure":"9","jour":"5"}');
select pg_temp.ok((select notif_canaux ->> 'reponses_mails' = 'mail' from user_preferences), 'canal et fréquence enregistrés pour son compte');
do $f$ begin update user_preferences set notif_canaux = '{"alertes":"aucune"}'; raise exception 'ÉCHEC : alerte sans canal' using errcode = 'Z9999';
exception when raise_exception then raise notice 'OK alerte indispensable : jamais sans canal (« aucune » refusé)'; end $f$;
do $f$ begin update user_preferences set notif_recap = '{"frequence":"quotidien","heure":"25"}'; raise exception 'ÉCHEC : heure 25' using errcode = 'Z9999';
exception when raise_exception then raise notice 'OK heure illisible refusée'; end $f$;
do $f$ begin update user_preferences set notif_dernier_recap = now(); raise exception 'ÉCHEC : date de récapitulatif écrite par le compte' using errcode = 'Z9999';
exception when raise_exception then raise notice 'OK date du dernier récapitulatif : script seulement'; end $f$;
update user_preferences set notif_off = '{"reponses_mails":"x"}';
select pg_temp.ok((select notif_off ? 'reponses_mails' and notif_canaux ->> 'reponses_mails' = 'mail' from user_preferences), 'désactivation v1.82 inchangée (« aucune »), canal gardé pour la réactivation');
reset role; set request.jwt.claims = '{"role":"service_role"}';
update user_preferences set notif_dernier_recap = now();
select pg_temp.ok((select notif_dernier_recap is not null from user_preferences), 'script (service) : date du dernier récapitulatif écrite');
select 'BILAN v2_06 : tous les essais sont passés';
SQL

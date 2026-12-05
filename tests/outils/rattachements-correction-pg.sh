#!/usr/bin/env bash
# §8 (05/12/2026) : correction contrôlée des rattachements puis retour arrière, sur une base LOCALE JETABLE (données fictives) :
# l'état après retour doit être IDENTIQUE à l'état de départ. Usage (racine du dépôt, PostgreSQL 16 démarré) : bash tests/outils/rattachements-correction-pg.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essairatt_$$; PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"; T=$(mktemp -d); chmod 755 $T
sudo -u postgres createdb "$DB"; trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true; rm -rf $T' EXIT
sudo -u postgres $PSQL <<'SQL'
create table public.prospects (id uuid primary key, name text);
create table public.mail_threads (id uuid primary key, prospect_id uuid, link_status text, link_reason text);
create table public.mail_messages (thread_id uuid, gmail_message_id text);
create table public.prospect_logs (id uuid primary key, prospect_id uuid, gmail_message_id text, hidden boolean default false);
insert into prospects values ('00000000-0000-0000-0000-0000000000a1', 'Suivi Koza (mauvais)'), ('00000000-0000-0000-0000-0000000000a2', 'Suivi Locos (bon)');
insert into mail_threads values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'auto', 'Contact connu'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a1', 'auto', 'Contact connu'), ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a1', 'auto', 'non concerné');
insert into mail_messages values ('00000000-0000-0000-0000-0000000000f1', 'g1'), ('00000000-0000-0000-0000-0000000000f1', 'g2'), ('00000000-0000-0000-0000-0000000000f2', 'g3'), ('00000000-0000-0000-0000-0000000000f3', 'g4');
insert into prospect_logs values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'g1', false), ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', 'g2', false),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a1', 'g3', false), ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000a1', 'g4', false);
SQL
etat(){ sudo -u postgres $PSQL -t -A -c "select string_agg(x, ' | ' order by x) from (select id||':'||coalesce(prospect_id::text,'-')||':'||link_status||':'||link_reason x from mail_threads union all select id||':'||prospect_id||':'||hidden from prospect_logs) y"; }
AVANT=$(etat)
VALS="('00000000-0000-0000-0000-0000000000f1'::uuid, '00000000-0000-0000-0000-0000000000a2'::uuid), ('00000000-0000-0000-0000-0000000000f2'::uuid, null::uuid)"
sed "s#(null::uuid, null::uuid))#$VALS)#; s#^-- commit;#commit;#" supabase/operations/2026-12-05_rattachements_correction.sql > $T/c.sql; chmod 644 $T/c.sql
# étape 1 : état avant (JSON par conversation) gardé pour le retour
sudo -u postgres $PSQL -t -A -f $T/c.sql > $T/sortie.txt
python3 - "$T" <<'PY'
import sys, json
T = sys.argv[1]; lignes = [l for l in open(T + '/sortie.txt').read().splitlines() if l.count('|') >= 4]
etats = []
for l in lignes:
    tid, ancien, ls, lr, j = l.split('|', 4)
    etats.append(json.dumps({'thread_id': tid, 'ancien_suivi': ancien, 'link_status': ls, 'link_reason': lr, 'journal': json.loads(j)}, ensure_ascii=False))
vals = ', '.join("('" + e.replace("'", "''") + "'::jsonb)" for e in etats)
r = open('supabase/operations/2026-12-05_rattachements_retour.sql').read().replace('(null::jsonb))', vals + ')').replace('\n-- commit;', '\ncommit;')
open(T + '/r.sql', 'w').write(r)
import os; os.chmod(T + '/r.sql', 0o644)
print(f'  état avant relevé : {len(etats)} conversation(s)')
PY
APRES=$(etat)
ok(){ if [ "$1" = "$2" ]; then echo "  ✓ $3"; else echo "  ✗ $3 : $1 ≠ $2"; exit 1; fi; }
ok "$(sudo -u postgres $PSQL -t -A -c "select prospect_id from mail_threads where id = '00000000-0000-0000-0000-0000000000f1'")" "00000000-0000-0000-0000-0000000000a2" "R8-1 : conversation rattachée au bon suivi"
ok "$(sudo -u postgres $PSQL -t -A -c "select string_agg(prospect_id::text, ',') from prospect_logs where gmail_message_id in ('g1','g2')")" "00000000-0000-0000-0000-0000000000a2,00000000-0000-0000-0000-0000000000a2" "R8-2 : ses 2 entrées de journal suivent"
ok "$(sudo -u postgres $PSQL -t -A -c "select coalesce(prospect_id::text,'-')||':'||link_status from mail_threads where id = '00000000-0000-0000-0000-0000000000f2'")" "-:a_rattacher" "R8-3 : sans bon suivi : « à rattacher »"
ok "$(sudo -u postgres $PSQL -t -A -c "select hidden from prospect_logs where gmail_message_id = 'g3'")" "t" "R8-4 : son entrée de journal masquée (jamais effacée)"
ok "$(sudo -u postgres $PSQL -t -A -c "select prospect_id||':'||hidden from prospect_logs where gmail_message_id = 'g4'")" "00000000-0000-0000-0000-0000000000a1:false" "R8-5 : conversation non listée : intacte"
sudo -u postgres $PSQL -f $T/r.sql >/dev/null
ok "$(etat)" "$AVANT" "R8-6 : retour arrière : état IDENTIQUE au départ"
[ "$APRES" != "$AVANT" ] && echo "  ✓ R8-7 : la correction avait bien changé l’état"
echo "Rattachements : correction et retour arrière essayés (base locale jetable)."

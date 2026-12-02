#!/usr/bin/env bash
# v1.82 — répétition de la migration des notifications personnalisables sur une base PostgreSQL LOCALE JETABLE (jamais la production) :
# base fictive, migration appliquée DEUX fois (rejouable), essais SQL (droits, instant serveur, événement de réponse rejoué avec la vraie
# fonction mail_suspend), puis ce que chaque compte lit passé à la règle de l'application (js/notif-categories.js).
# Usage (depuis la racine du dépôt, PostgreSQL 16 démarré, utilisateur postgres) : bash tests/outils/notifications-pg.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=essai182_$$; OUT=$(mktemp); PSQL="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true
sudo -u postgres createdb "$DB"
trap 'sudo -u postgres dropdb --if-exists "$DB" >/dev/null 2>&1 || true; rm -f "$OUT"' EXIT
chmod 666 "$OUT"
sudo -u postgres $PSQL -f supabase/repetitions/2026-12-02_v1.82_notifications_base_locale.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-02_v1.82_notifications_preferences.sql
sudo -u postgres $PSQL -f supabase/migrations/2026-12-02_v1.82_notifications_preferences.sql
sudo -u postgres $PSQL -t -A -v sortie="$OUT" -f supabase/repetitions/2026-12-02_v1.82_notifications_essai.sql 2>&1 | grep -E '^(psql:|NOTICE:  OK|BILAN)' | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
node --input-type=module -e "
import { readFileSync } from 'node:fs';
const C = await import('data:text/javascript;base64,' + Buffer.from(readFileSync('js/notif-categories.js', 'utf8')).toString('base64'));
const lu = JSON.parse(readFileSync('$OUT', 'utf8').trim());
const vues = c => lu[c].notifs.filter(n => !C.estMasquee(n, lu[c].prefs?.off, lu[c].prefs?.coupures)).map(n => n.title).sort();
const a = vues('anthony'), p = vues('production'), pb = [];
const doit = (c, m) => { if (!c) pb.push(m); else console.log('  OK : ' + m); };
doit(!a.includes('Réponse reçue — Salle Fictive'), 'Anthony (Réponses aux mails coupé) : nouvelle réponse retirée');
doit(a.includes('Réponse reçue — Salle Ancienne'), 'Anthony : réponse déjà reçue avant la désactivation gardée');
doit(p.includes('Réponse reçue — Salle Fictive'), 'Production : réponse reçue');
doit(!p.includes('Contrat signé à récupérer — Salle Fictive'), 'Production (Contrats à signer coupé) : « signé à récupérer » retiré');
doit(['Contrat à envoyer — Salle Fictive', 'Contrat co-signé à renvoyer — Salle Fictive', 'Pré-contrat à compléter — Salle Fictive'].every(t => p.includes(t)), 'Production : à envoyer et à confirmer reçus');
doit(a.includes('Contrat signé à récupérer — Salle Fictive'), 'Anthony : « signé à récupérer » reçu (préférence de Production sans effet sur lui)');
doit(a.includes('Sauvegarde complète : échec') && p.includes('Sauvegarde complète : échec'), 'alerte indispensable reçue par les deux');
doit(a.includes('Réponse reçue — Après réactivation') && !a.includes('Réponse reçue — Salle Fictive') && a.includes('Réponse reçue — Salle Ancienne'), 'Anthony après réactivation : avant et après reçues, « pendant » ne revient pas');
doit(!a.includes('Relances à vérifier — Salle Fictive') && !p.includes('Relances à vérifier — Salle Fictive'), 'Relances à vérifier coupée par les deux comptes : silencieuse pour les deux');
if (pb.length) { console.error('ÉCHEC : ' + pb.join(' ; ')); process.exit(1); }
console.log('BILAN v1.82 : règle de l’application appliquée aux lectures des deux comptes — tous les essais sont passés');
"

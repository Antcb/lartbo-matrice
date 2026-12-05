#!/usr/bin/env bash
# §7 des consignes du 05/12/2026 — messagerie : fonction mail-imap essayée contre un VRAI serveur IMAP (Dovecot, local, TLS) et un faux
# serveur SMTP (TLS implicite, enregistre les messages), avec un faux Supabase local. Aucun compte réel, aucune donnée réelle.
# Parcours exigé : mail reçu sur la boîte « Pyrprod » → Répondre → expéditeur « L'ArtBoristerie » (autre compte) → pièce jointe →
# continuité du fil (In-Reply-To / References), copie dans « Envoyés » ; plus : transfert avec pièces d'origine, pièce téléchargée,
# brouillon serveur remplacé, dossier accentué (UTF-7), déplacement, recherche accentuée, droit refusé.
# Prérequis : dovecot-imapd (environnement d'essai seulement), Deno (scratchpad), Node. Usage : bash tests/outils/messagerie-imap-reel.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
R=$(mktemp -d /tmp/essai-imap-XXXX); S=${SCRATCH:-/tmp/claude-0/-home-claude/1351045f-548f-5f26-bfcb-5b1dcec05609/scratchpad}
DENO=${DENO:-$S/denobin/node_modules/@deno/linux-x64-glibc/deno}
id dovetest >/dev/null 2>&1 || useradd -r -M -s /usr/sbin/nologin dovetest
mkdir -p $R/run $R/mail && chown -R dovetest:dovetest $R/mail && chmod 755 $R
# autorité d'essai + certificat du serveur (localhost) signé par elle ; la fonction fait confiance à l'autorité (DENO_CERT)
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=Autorite essai MATRICE" -keyout $R/ca.key -out $R/ca.pem 2>/dev/null
openssl req -newkey rsa:2048 -nodes -subj "/CN=localhost" -keyout $R/key.pem -out $R/srv.csr 2>/dev/null
printf 'subjectAltName=DNS:localhost,IP:127.0.0.1\nbasicConstraints=CA:FALSE\n' > $R/ext.cnf
openssl x509 -req -in $R/srv.csr -CA $R/ca.pem -CAkey $R/ca.key -CAcreateserial -days 2 -extfile $R/ext.cnf -out $R/cert.pem 2>/dev/null
cat > $R/users <<EOF
pyrprod@essai.invalid:{PLAIN}secret-essai::::::
artbo@essai.invalid:{PLAIN}secret-essai::::::
EOF
cat > $R/dovecot.conf <<EOF
protocols = imap
listen = 127.0.0.1
base_dir = $R/run
state_dir = $R/run
log_path = $R/dovecot.log
ssl = required
ssl_cert = <$R/cert.pem
ssl_key = <$R/key.pem
service imap-login {
  inet_listener imap {
    port = 0
  }
  inet_listener imaps {
    port = 9993
    ssl = yes
  }
  chroot =
}
service anvil {
  chroot =
}
passdb {
  driver = passwd-file
  args = scheme=PLAIN username_format=%u $R/users
}
userdb {
  driver = static
  args = uid=dovetest gid=dovetest home=$R/mail/%u
}
mail_location = maildir:~/Maildir
namespace inbox {
  inbox = yes
  separator = /
  mailbox Sent {
    special_use = \Sent
    auto = create
  }
  mailbox Drafts {
    special_use = \Drafts
    auto = create
  }
  mailbox Trash {
    special_use = \Trash
    auto = create
  }
}
EOF
dovecot -c $R/dovecot.conf
trap 'doveadm -c $R/dovecot.conf stop >/dev/null 2>&1 || true; kill $(jobs -p) >/dev/null 2>&1 || true; rm -rf $R' EXIT
# le mail REÇU sur la boîte Pyrprod (avec une pièce jointe) : distribué directement dans sa boîte de réception
PDF64=$(printf '%%PDF-1.4 contrat fictif\n' | base64 -w0)
printf 'From: Organisateur <orga@festival.invalid>\r\nTo: pyrprod@essai.invalid\r\nSubject: =?UTF-8?B?Q29udHJhdCDDiXTDqSAyMDI3?=\r\nDate: Fri, 04 Dec 2026 10:00:00 +0100\r\nMessage-ID: <orig-1@festival.invalid>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="xx"\r\n\r\n--xx\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nBonjour, voici le contrat pour l’été.\r\n--xx\r\nContent-Type: application/pdf; name="contrat.pdf"\r\nContent-Disposition: attachment; filename="contrat.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n%s\r\n--xx--\r\n' "$PDF64" \
  | doveadm -c $R/dovecot.conf save -u pyrprod@essai.invalid
# faux services
DEVIS64=$(printf 'devis fictif L ArtBoristerie' | base64 -w0)
cat > $R/etat.json <<EOF
{"tables": {"mail_comptes": [
  {"id": "c-pyr", "fournisseur": "imap", "actif": true, "titulaire": "anthony@essai.invalid", "adresse": "pyrprod@essai.invalid", "nom": "Pyrprod",
   "imap": {"hote": "localhost", "port": 9993}, "smtp": {"hote": "localhost", "port": 9465}, "dossiers": {"sent": "Sent", "drafts": "Drafts"}, "identites": []},
  {"id": "c-art", "fournisseur": "imap", "actif": true, "titulaire": "anthony@essai.invalid", "adresse": "artbo@essai.invalid", "nom": "L'ArtBoristerie",
   "imap": {"hote": "localhost", "port": 9993}, "smtp": {"hote": "localhost", "port": 9465}, "dossiers": {"sent": "Sent", "drafts": "Drafts"}, "identites": [{"adresse": "artbo@essai.invalid", "nom": "L’ArtBoristerie Productions"}]}],
  "mail_threads": []},
 "secrets": {"mail_compte:c-pyr": "secret-essai", "mail_compte:c-art": "secret-essai"},
 "droits": {"sansdroit@essai.invalid": false},
 "stockage": {"suivi/mails/messagerie/devis.pdf": "$DEVIS64"},
 "stockage_refus": {"anthony@essai.invalid": ["suivi/interdit.pdf"]}}
EOF
node tests/outils/faux-supabase.mjs 54329 $R/etat.json > $R/sb.log 2>&1 &
node tests/outils/faux-smtp.mjs 9465 $R/cert.pem $R/key.pem $R/smtp.json > $R/smtp.log 2>&1 &
sleep 1
SUPABASE_URL=http://127.0.0.1:54329 SUPABASE_ANON_KEY=anon SUPABASE_SERVICE_ROLE_KEY=service DENO_CERT=$R/ca.pem DENO_DIR=$S/denocache \
  $DENO run --allow-net --allow-env --allow-read supabase/functions/mail-imap/index.ts > $R/fn.log 2>&1 &
for i in $(seq 1 60); do curl -s -o /dev/null http://127.0.0.1:8000 -X POST -d '{}' && break; sleep 1; done
R=$R node tests/outils/messagerie-imap-parcours.mjs || { echo "--- fonction"; tail -20 $R/fn.log; echo "--- dovecot"; tail -10 $R/dovecot.log; echo "--- supabase"; tail -5 $R/sb.log; exit 1; }
echo "Messagerie IMAP réelle (Dovecot local) : parcours terminé."

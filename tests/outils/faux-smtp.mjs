// Faux serveur SMTP LOCAL (TLS implicite, comme le port 465 d'OVH) : accepte AUTH LOGIN, enregistre chaque message reçu (enveloppe et
// contenu brut) dans un fichier JSON ; ne distribue rien. Usage : node tests/outils/faux-smtp.mjs <port> <cert> <clé> <fichier-sortie>
import tls from 'node:tls';
import { readFileSync, writeFileSync } from 'node:fs';
const [port, cert, key, sortie] = [Number(process.argv[2]), process.argv[3], process.argv[4], process.argv[5]];
const recus = []; writeFileSync(sortie, '[]');
tls.createServer({ cert: readFileSync(cert), key: readFileSync(key) }, s => {
  let tampon = '', data = false, msg = { from: null, rcpt: [], user: null, data: '' }, etape = '';
  const dire = l => s.write(l + '\r\n');
  dire('220 faux-smtp ESMTP');
  s.on('data', c => { tampon += c.toString('latin1');
    for (;;) {
      if (data) { const i = tampon.indexOf('\r\n.\r\n'); if (i < 0) return; msg.data = tampon.slice(0, i).replace(/\r\n\.\./g, '\r\n.'); tampon = tampon.slice(i + 5); data = false;
        recus.push(msg); writeFileSync(sortie, JSON.stringify(recus)); msg = { from: null, rcpt: [], user: msg.user, data: '' }; dire('250 OK reçu'); continue; }
      const i = tampon.indexOf('\r\n'); if (i < 0) return; const l = tampon.slice(0, i); tampon = tampon.slice(i + 2);
      if (etape === 'user') { msg.user = Buffer.from(l, 'base64').toString(); etape = 'pass'; dire('334 UGFzc3dvcmQ6'); continue; }
      if (etape === 'pass') { etape = ''; dire(Buffer.from(l, 'base64').toString() === 'secret-essai' ? '235 OK' : '535 refusé'); continue; }
      if (/^EHLO/i.test(l)) dire('250-faux-smtp\r\n250 AUTH LOGIN');
      else if (/^AUTH LOGIN/i.test(l)) { etape = 'user'; dire('334 VXNlcm5hbWU6'); }
      else if (/^MAIL FROM:<(.*)>$/i.test(l)) { msg.from = l.match(/<(.*)>/)[1]; dire('250 OK'); }
      else if (/^RCPT TO:<(.*)>$/i.test(l)) { msg.rcpt.push(l.match(/<(.*)>/)[1]); dire('250 OK'); }
      else if (/^DATA/i.test(l)) { data = true; dire('354 suite'); }
      else if (/^QUIT/i.test(l)) { dire('221 au revoir'); s.end(); }
      else dire('500 commande inconnue');
    } });
}).listen(port, '127.0.0.1', () => console.log('faux smtp prêt', port));

/**
 * L'ArtBoristerie — script Google du compte production@ (Drive + Gmail).
 *
 * 1. Dossiers de production : appelé par Supabase quand une date passe en
 *    "Confirmée Salle" ou "Confirmée Festival". Crée :
 *      <Artiste> / 032_Production / <Année> / MM-DD • Ville • Salle (79)
 *    en copiant le dossier modèle (L'ARTBO TEMPLATES), puis enregistre l'ID sur la date.
 * 2. Brouillons Gmail : le site envoie le mail préparé (action "draft").
 * 3. Chaque matin (déclencheur dailyJob) : brouillons des boucles à envoyer
 *    + récap des notifications par mail à Anthony et Chloé, un mail par compte selon ses préférences (v1.82) ;
 *    + (chantier v2) canaux (MATRICE / mail / les deux) et fréquence par compte : déclencheur horaire recapJob à créer.
 * 4. "contract" / "contract_pdf" : contrat rempli depuis le modèle Google Docs, puis PDF.
 * 5. Salariés : "rh_folders" (dossier « NOM Prénom » de chaque salarié), "rh_file_docs" (range
 *    les pièces reçues, renommées « RIB - NOM Prénom », « BDS-NOM Prénom AAAA-MM-JJ »…).
 * 6. "rename_audit" / "rename_apply" : liste dans un Google Sheet les dossiers de dates et contrats
 *    mal nommés avec le nom proposé, puis renomme seulement les lignes cochées.
 * 7. "link_folders" : rattache les dossiers de dates déjà existants ;
 *    "folder_path" : chemin du dossier (pour le Finder).
 * 8. "file_piece" : range une pièce du budget dans 02_Finance du dossier de la date (doublons signalés).
 *    "file_invoice" : range une facture de vente Pennylane (compta « D - Factures de ventes / AAAA-MM » + 02_Finance de la date).
 * 9. "prospect_mail" / "prospect_reply" / "prospect_status" : prospection envoyée depuis production@ (Chloé).
 *    Nécessite le service « Gmail API » (Services › + › Gmail API) pour les relances dans le même fil.
 * 10. "move_items" : déplace des fichiers / dossiers (rangement du dossier LARTBOTRICE) sans changer leur ID.
 * 12. "artist_folder" : dossier d'un nouvel artiste (copie du « Modèle dossier artiste » de LARTBOTRICE), enregistré sur le projet.
 * 11. "save_urls" : enregistre dans un dossier Drive des fichiers publics (copie du code depuis GitHub), en remplaçant l'ancienne version.
 *
 * Le lien se fait par ID : le dossier peut ensuite être renommé ou déplacé
 * librement sans rien casser.
 *
 * Propriétés du script (Paramètres du projet > Propriétés du script) :
 *   SUPABASE_URL          https://xxxx.supabase.co
 *   SUPABASE_SERVICE_KEY  clé service_role du projet (secrète)
 *   WEBHOOK_SECRET        même valeur que settings.drive_webhook_secret
 *   TEMPLATE_FOLDER_ID    1LjcPIKo3zsOejsj8Dm1_nigbwPFg8QTU
 *   ARTISTS_ROOT_ID       1jcudFeSxND8_NuriMUOpUdOAybTd5e0l  (dossier qui contient "The Locos", etc.)
 *   PRODUCTION_FOLDER     032_Production
 */

/** Version du code (renvoyée par « Tester le script » dans Réglages › Google, pour vérifier le redéploiement) */
var SCRIPT_VERSION = 'v1.82.0';

function props_() {
  return PropertiesService.getScriptProperties().getProperties();
}

function doPost(e) {
  var out;
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var p = props_();
    if (!body.secret || body.secret !== p.WEBHOOK_SECRET) {
      return json_({ ok: false, error: 'Code secret du script incorrect (Réglages › Google)' });
    }
    var action = body.action || 'create_folder';
    if (action === 'create_folder') out = createShowFolder_(body.show_id, !!body.force);
    else if (action === 'draft') out = createDraft_(body);
    else if (action === 'gmail_attachments') out = gmailAttachments_(body.query);
    else if (action === 'mail_by_msgid') out = mailByMsgId_(body.message_id);   // v1.60.4 : lecture seule
    else if (action === 'thread_by_msgid') out = threadByMsgId_(body.message_id, body.want);   // v1.60.7 : conversation, lecture seule
    else if (action === 'link_folders') out = { ok: true, linked: linkExistingFolders() };
    else if (action === 'folder_path') out = { ok: true, path: folderPath_(body.folder_id) };
    else if (action === 'contract') out = createContract_(body);
    else if (action === 'contract_pdf') out = contractPdf_(body.doc_id);
    else if (action === 'rh_folders') out = rhFolders_();
    else if (action === 'rh_sheet') out = rhSheet_(body);
    else if (action === 'rh_file_docs') out = { ok: true, filed: rhFileDocs_() };
    else if (action === 'rename_audit') out = renameAudit();
    else if (action === 'rename_apply') out = renameApply();
    else if (action === 'file_piece') out = filePiece_(body);
    else if (action === 'file_invoice') out = fileInvoice_(body);
    else if (action === 'prospect_mail') out = pMail_(body);
    else if (action === 'prospect_reply') out = pReply_(body);
    else if (action === 'prospect_status') out = pStatus_(body.thread_id);
    else if (action === 'move_items') out = moveItems_(body.items);
    else if (action === 'save_urls') out = saveUrls_(body.folder_id, body.files);
    else if (action === 'artist_folder') out = createArtistFolder_(body.project_id);
    else if (action === 'artist_file_docs') out = { ok: true, filed: artistFileDocs_(body.project_id) };
    else if (action === 'ping') out = { ok: true, account: Session.getEffectiveUser().getEmail(), version: SCRIPT_VERSION };
    else out = { ok: false, error: 'Action inconnue : ' + action };
  } catch (err) {
    out = { ok: false, error: String(err) };
  }
  return json_(out);
}

// ─────────────── Gmail ───────────────

/** Police par défaut des mails (Réglages › Modèles de mail) : le texte est enveloppé une seule fois */
function mailWrap_(html) {
  html = String(html || '');
  if (html.indexOf('data-mail-root') >= 0) return html;
  var font = setting_('mail_font') || "'Helvetica Neue', Helvetica, Arial, sans-serif", size = Number(setting_('mail_font_size')) || 14;
  return '<div data-mail-root="1" style="font-family:' + String(font).replace(/"/g, "'") + ';font-size:' + size + 'px;color:#000000">' + html + '</div>';
}

/** Brouillon dans la boîte production@. body : {to, cc, subject, html, attachments:[id Drive]} */
function createDraft_(body) {
  // Pièces jointes : fichiers Drive ({id} ou identifiant) ou fichiers déposés dans la Matrice ({path} du stockage « suivi »)
  var p = props_();
  var files = (body.attachments || []).map(function (a) {
    try {
      if (typeof a === 'string') return DriveApp.getFileById(a).getBlob();
      if (a.id) return DriveApp.getFileById(a.id).getBlob();
      // pièce jointe d'un mail reçu dans Gmail (sans passer par l'ordinateur)
      if (a.gmail) return GmailApp.getMessageById(a.gmail).getAttachments({ includeInlineImages: false })[a.idx || 0].copyBlob();
      if (a.path) {
        var res = UrlFetchApp.fetch(p.SUPABASE_URL + '/storage/v1/object/suivi/' + a.path.split('/').map(encodeURIComponent).join('/'),
          { headers: authHeaders_({}), muteHttpExceptions: true });
        if (res.getResponseCode() >= 300) return null;
        return res.getBlob().setName(a.name || a.path.split('/').pop());
      }
    } catch (e) { Logger.log('Pièce jointe : ' + e); }
    return null;
  });
  // envoi direct : on n'envoie pas un mail auquel il manque une pièce jointe (brouillon : on garde celles qui sont lisibles)
  var missing = (body.attachments || []).filter(function (a, i) { return !files[i]; }).map(function (a) { return (a && a.name) || 'pièce jointe'; });
  if (body.send && missing.length) throw new Error('Mail non envoyé : pièce(s) jointe(s) introuvable(s) : ' + missing.join(', '));
  files = files.filter(Boolean);
  // brouillon en MIME UTF-8 (API Gmail) : GmailApp.createDraft abîme les émojis
  // send: true → envoyé tout de suite (confirmation, boucles), sinon brouillon
  var out = pMime_({ to: body.to, cc: body.cc, subject: body.subject, html: mailWrap_(body.html), attachments: files, fromName: "L'ArtBoristerie Productions", send: !!body.send });
  out.ok = true;
  return out;
}

/** Pièces jointes des mails Gmail (production@) qui correspondent à la recherche, du plus récent au plus ancien */
function gmailAttachments_(query) {
  var q = String(query || '').trim();
  var threads = GmailApp.search((q ? q + ' ' : '') + 'has:attachment', 0, 15), out = [];
  threads.forEach(function (t) {
    t.getMessages().forEach(function (m) {
      m.getAttachments({ includeInlineImages: false }).forEach(function (a, i) {
        out.push({ msg: m.getId(), idx: i, name: a.getName(), size: a.getSize(), subject: m.getSubject(), from: m.getFrom(), date: m.getDate().toISOString() });
      });
    });
  });
  out.sort(function (a, b) { return b.date < a.date ? -1 : 1; });
  return { ok: true, attachments: out.slice(0, 60) };
}

// ─────────────── Message retrouvé par son Message-ID (v1.60.4) ───────────────
/**
 * Message glissé depuis Apple Mail (lien « message:%3C<Message-ID>%3E ») : retrouve CE message dans cette boîte, en LECTURE SEULE.
 * Identifiant refusé s'il n'a pas la forme stricte « <local@domaine> » (même expression que js/eml.js MSGID_RE) ; une seule
 * recherche, « rfc822msgid: » suivi de l'identifiant validé (jamais de recherche libre) ; exactement UN message dont l'en-tête
 * Message-ID est identique, brouillons exclus ; renvoie seulement son objet, son expéditeur, sa date et son contenu brut (.eml,
 * 20 Mo au plus). Aucune modification : ni « lu », ni libellé, ni déplacement (méthodes de lecture seulement, contrôlé par
 * tests/static/message-id.mjs). Même fonction, au caractère près, dans apps-script/Code.gs et apps-script/Prospection.gs.
 */
var MSGID_RE_ = /^<[\w!#$%&'*+\/=?^`~.-]{1,200}@[\w.-]{1,200}>$/;
var MSGID_MAX_ = 250;
var MSG_RAW_MAX_ = 20 * 1024 * 1024;
function mailByMsgId_(id) {
  id = typeof id === 'string' ? id : '';
  if (!id || id.length > MSGID_MAX_ || !MSGID_RE_.test(id)) return { ok: false, error: 'Identifiant de message refusé : forme attendue <identifiant@domaine>.' };
  var found = [];
  GmailApp.search('rfc822msgid:' + id.slice(1, -1), 0, 10).forEach(function (t) {
    t.getMessages().forEach(function (m) {
      var h = String(m.getHeader('Message-ID') || m.getHeader('Message-Id') || '').trim();
      if (!m.isDraft() && h === id) found.push(m);
    });
  });
  if (!found.length) return { ok: true, found: false };
  if (found.length > 1) return { ok: false, error: 'Plusieurs messages de cette boîte portent cet identifiant : rattachement impossible par ce chemin.' };
  var m = found[0], raw = String(m.getRawContent() || '');
  if (raw.length > MSG_RAW_MAX_) return { ok: false, error: 'Message trop lourd pour être joint (' + Math.round(raw.length / 104857.6) / 10 + ' Mo, 20 Mo au plus).' };
  return { ok: true, found: true, message: { message_id: id, subject: m.getSubject(), from: m.getFrom(), date: m.getDate().toISOString(), size: raw.length, raw: raw } };
}
/**
 * (v1.60.7, décision d'Anthony du 09/11/2026) CONVERSATION entière du message glissé, en LECTURE SEULE : même recherche exacte que
 * mailByMsgId_ (rfc822msgid: + identifiant validé, en-tête Message-ID identique, brouillons exclus), puis la conversation Gmail de
 * ce message (son identifiant de conversation, jamais une ressemblance d'objet) : ses messages, reçus et envoyés, brouillons exclus,
 * dans l'ordre chronologique, THREAD_MAX_ au plus (les plus récents, et toujours le message glissé ; « total » = nombre réel). Sans « want » : description seulement (identifiant Gmail,
 * Message-ID, objet, expéditeur, destinataires, copies, date, nombre de pièces jointes). Avec « want » (identifiants Gmail de CETTE conversation) : contenu
 * brut (.eml) de ces messages en plus, 20 Mo au plus par appel ; ceux qui n'entrent pas sont rendus dans « rest » (passe suivante),
 * un message seul de plus de 20 Mo est signalé « too_big ». Aucune modification (ni « lu », ni libellé, ni déplacement).
 */
var THREAD_MAX_ = 100;
var GMAIL_ID_RE_ = /^[0-9a-f]{6,32}$/;
function threadByMsgId_(id, want) {
  id = typeof id === 'string' ? id : '';
  if (!id || id.length > MSGID_MAX_ || !MSGID_RE_.test(id)) return { ok: false, error: 'Identifiant de message refusé : forme attendue <identifiant@domaine>.' };
  var found = [];
  GmailApp.search('rfc822msgid:' + id.slice(1, -1), 0, 10).forEach(function (t) {
    t.getMessages().forEach(function (m) {
      var h = String(m.getHeader('Message-ID') || m.getHeader('Message-Id') || '').trim();
      if (!m.isDraft() && h === id) found.push(m);
    });
  });
  if (!found.length) return { ok: true, found: false };
  var thread = found[0].getThread(), threadId = thread.getId();
  for (var i = 1; i < found.length; i++) {
    if (found[i].getThread().getId() !== threadId) return { ok: false, error: 'Plusieurs conversations de cette boîte portent cet identifiant : import impossible par ce chemin.' };
  }
  var all = thread.getMessages().filter(function (m) { return !m.isDraft(); });
  all.sort(function (a, b) { return a.getDate().getTime() - b.getDate().getTime(); });
  // (relecture de 0e9d3cc, B1) conversation trop longue : les THREAD_MAX_ - 1 plus récents ET toujours le message glissé lui-même
  var total = all.length, truncated = total > THREAD_MAX_, dropped = found[0].getId();
  if (truncated) {
    var keep = all.slice(total - THREAD_MAX_);
    if (!keep.some(function (m) { return m.getId() === dropped; })) {
      keep = all.filter(function (m) { return m.getId() === dropped; }).concat(all.slice(total - (THREAD_MAX_ - 1)));
    }
    all = keep;
  }
  var wanted = Array.isArray(want) ? want.filter(function (w) { return typeof w === 'string' && GMAIL_ID_RE_.test(w); }).slice(0, THREAD_MAX_) : null;
  var budget = MSG_RAW_MAX_, rest = [], given = 0;
  var messages = all.map(function (m) {
    var gid = m.getId();
    var meta = { gmail_id: gid, message_id: String(m.getHeader('Message-ID') || m.getHeader('Message-Id') || '').trim(), subject: m.getSubject(),
      from: m.getFrom(), to: m.getTo(), cc: m.getCc(), date: m.getDate().toISOString(), att: m.getAttachments({ includeInlineImages: false }).length };
    if (wanted && wanted.indexOf(gid) >= 0) {
      var raw = String(m.getRawContent() || '');
      if (raw.length > MSG_RAW_MAX_) meta.too_big = Math.round(raw.length / 104857.6) / 10;
      else if (given > 0 && raw.length > budget) rest.push(gid);
      else { meta.raw = raw; budget -= raw.length; given++; }
    }
    return meta;
  });
  return { ok: true, found: true, thread_id: threadId, truncated: truncated, total: total, messages: messages, rest: rest };
}
// ─────────────── fin : Message-ID ───────────────

/** Version texte du mail (délivrabilité, lot V1.52) : mêmes liens que le HTML (« texte (adresse) »), listes, paragraphes, entités */
function plain_(html) {
  return String(html || '')
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(title|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<a\s[^>]*?\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi, function (m, q, href, txt) {
      var t = txt.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim(), h = href.replace(/&amp;/g, '&').replace(/^mailto:/i, '');
      return !h ? t : !t || t === h ? h : t + ' (' + h + ')';   // lien sans adresse : le texte seul
    })
    .replace(/<\/li>/gi, '').replace(/<li[^>]*>/gi, '\n- ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|tr|h[1-6]|blockquote|table|ul|ol)>/gi, '\n').replace(/<\/t[dh]>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, function (m, n) { return cp_(Number(n), m); })
    .replace(/&#x([0-9a-f]+);/gi, function (m, n) { return cp_(parseInt(n, 16), m); })
    .replace(/&eacute;/g, 'é').replace(/&egrave;/g, 'è').replace(/&agrave;/g, 'à').replace(/&ccedil;/g, 'ç').replace(/&rsquo;/g, '’').replace(/&euro;/g, '€').replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Caractère d'une entité numérique ; code invalide : l'entité reste telle quelle (jamais d'erreur qui bloquerait l'envoi) */
function cp_(n, raw) { return n > 0 && n <= 0x10FFFF ? String.fromCodePoint(n) : raw; }

/** Balises {{…}} remplies avec mail_vars() ; une balise vide reste visible en jaune */
function fill_(text, vars, html) {
  return String(text || '').replace(/\{\{(\w+)\}\}/g, function (m, k) {
    var v = vars[k];
    if (v === null || v === undefined || v === '') return html ? '<span style="background:#FFE9A8">[' + k + ' à compléter]</span>' : '[' + k + ' à compléter]';
    v = String(v);
    return html ? v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : v;
  });
}

/** Le modèle s'applique-t-il à cette date ? (mêmes règles que la Matrice : salle, festival, co-réalisation, cession) */
function applies_(rule, s) {
  var r = { all: true, salle: /Salle/.test(s.status || ''), festival: /Festival/.test(s.status || ''),
    cr: s.contract_type === 'Co-Réalisation', cession: s.contract_type === 'Cession' }[rule || 'all'];
  return r === undefined ? true : r;
}

/** Meilleur modèle, comme le choix proposé dans la Matrice : celui de l'artiste avant le générique, celui dont la règle correspond avant « toutes les dates » */
/** Artistes d'un modèle de mail (aucun = tous) */
function tplIds_(t) { return (t.project_ids && t.project_ids.length) ? t.project_ids : (t.project_id ? [t.project_id] : []); }

function pickTemplate_(show, kind) {
  var list = (sb_('GET', 'mail_templates?kind=eq.' + kind + '&select=*') || [])
    .filter(function (t) { var ids = tplIds_(t); return !ids.length || ids.indexOf(show.project_id) >= 0; });
  var score = function (t) { return (tplIds_(t).indexOf(show.project_id) >= 0 ? 10 : 0) + (!applies_(t.applies_to, show) ? -20 : (t.applies_to && t.applies_to !== 'all' ? 5 : 0)); };
  list.sort(function (a, b) { return score(b) - score(a) || String(a.name || '').localeCompare(String(b.name || '')); });
  return list[0] || null;
}

/**
 * Déclencheur quotidien (à créer une fois : Déclencheurs › dailyJob › tous les jours 7h-8h).
 * - prépare le brouillon des boucles qui arrivent à échéance (une seule fois par date)
 * - envoie le récap des nouvelles notifications à l'équipe
 */
function dailyJob() {
  try { rhFileDocs_(); } catch (err) { Logger.log('Pièces salariés : ' + err); }
  try { artistFileDocs_(); } catch (err) { Logger.log('Fichiers artistes : ' + err); }
  // notifications retirées (date archivée / restaurée, Matrice v1.60.3) : ni brouillon ni récap. Repli sur la lecture d'avant
  // SEULEMENT si la colonne withdrawn_at n'existe pas encore (migration v1.60.3 pas appliquée : erreur Postgres 42703) ; toute autre
  // erreur arrête proprement le récap du jour (relecture v1.60.3), pour ne jamais renvoyer des notifications retirées
  var notifs;
  try { notifs = sb_('GET', 'notifications?emailed_at=is.null&withdrawn_at=is.null&select=*&order=created_at.asc') || []; }
  catch (e) {
    if (!/42703/.test(String(e)) || !/withdrawn_at/.test(String(e))) throw new Error('Récap quotidien non envoyé : lecture des notifications impossible (' + e + ')');
    notifs = sb_('GET', 'notifications?emailed_at=is.null&select=*&order=created_at.asc') || [];
  }
  var KIND = { boucle_accueil: 'boucle_tech', boucle_com: 'boucle_com' };
  var drafted = [];   // [{ n: notification source, txt }] : brouillon préparé quelles que soient les préférences (automatisme métier)
  notifs.forEach(function (n) {
    var kind = KIND[n.kind];
    if (!kind || !n.show_id) return;
    try {
      var show = sb_('GET', 'shows?id=eq.' + n.show_id + '&select=id,project_id,venue,status,contract_type,mail_log,conf_contact_id')[0];
      if (!show || (show.mail_log && show.mail_log[kind])) return;
      var tpl = pickTemplate_(show, kind);
      if (!tpl) return;
      var vars = sb_('POST', 'rpc/mail_vars', { p_show: show.id, p_contact: show.conf_contact_id });
      var out = createDraft_({ to: vars.contact_email || '', cc: tpl.cc, subject: fill_(tpl.subject, vars, false),
        html: fill_(tpl.html, vars, true), attachments: tpl.attachments || [] });
      var log = show.mail_log || {};
      log[kind] = { at: new Date().toISOString(), to: vars.contact_email || '', draft: true, auto: true };
      sb_('PATCH', 'shows?id=eq.' + show.id, { mail_log: log });
      drafted.push({ n: n, txt: n.title + ' → brouillon prêt : ' + out.url });
    } catch (err) { drafted.push({ n: n, txt: n.title + ' → brouillon impossible : ' + err }); }
  });
  if (!notifs.length) return;
  // (Matrice v1.82, Priorité 15) un récapitulatif PAR COMPTE, selon ses préférences (catégories désactivées depuis un instant :
  // notifications plus récentes retirées de SON mail) ; préférences illisibles ou table absente : tout est envoyé (comme avant)
  var prefs = notifPrefs_();
  // (chantier v2, §83) comptes configurés (app_users) ; un compte qui a choisi sa fréquence reçoit son récapitulatif par recapJob
  // (passage horaire) ; ici : les autres, au passage du matin, comme avant — seulement les catégories qu'il reçoit PAR MAIL
  destinataires_(prefs).forEach(function (dest) {
    var pr = prefs[dest] || {};
    if (recapDe_(pr.recap).explicite) return;
    var liste = notifs.filter(function (n) { return parMail_(notifCategorieTous_(n), pr.canaux, notifMasquee_(n, pr.off, pr.coupures)); });
    if (!liste.length) return;
    var brouillons = drafted.filter(function (d) { return !notifMasquee_(d.n, pr.off, pr.coupures); }).map(function (d) { return d.txt; });
    envoyerRecap_(dest, liste, brouillons);
  });
  var ids = notifs.map(function (n) { return n.id; });
  sb_('PATCH', 'notifications?id=in.(' + ids.join(',') + ')', { emailed_at: new Date().toISOString() });
}

// ─────────────── Notifications personnalisables (Matrice v1.82, Priorité 15) ───────────────
// MÊME règle que js/notif-categories.js (NOTIF_CATEGORIES : types → catégorie, catégories désactivables) et que la migration v1.82
// (notif_categories_desactivables) : comparées par tests/static/notif-categories.mjs. Type inconnu ou alerte indispensable : jamais retiré.
var RECAP_DESTINATAIRES_ = ['anthony@lartboristerie.com', 'production@lartboristerie.com'];   // destinataires d'avant la v2 (repli)

// ─────────────── Canaux et fréquences par compte (chantier v2, §82–§83) ───────────────
// MÊME règle que js/notif-canaux.js (canalDe, parMail, recapDe, recapDu, notifsDuRecap) : comparées par tests/static/notif-canaux.mjs.
var CANAUX_ = ['les_deux', 'matrice', 'mail'], FREQUENCES_ = ['quotidien', 'hebdo', 'immediat'], HEURE_DEFAUT_ = 7;
function canalDe_(canaux, cat) { var c = canaux && typeof canaux === 'object' ? canaux[cat] : null; return CANAUX_.indexOf(c) >= 0 ? c : 'les_deux'; }
function parMail_(cat, canaux, masquee) { return !masquee && canalDe_(canaux, cat) !== 'matrice'; }
function recapDe_(r) {
  var ok = !!r && typeof r === 'object' && FREQUENCES_.indexOf(r.frequence) >= 0;
  var h = ok && /^\d{1,2}$/.test(String(r.heure)) && Number(r.heure) <= 23 ? Number(r.heure) : HEURE_DEFAUT_;
  var j = ok && /^[1-7]$/.test(String(r.jour)) ? Number(r.jour) : 1;
  return { frequence: ok ? r.frequence : 'quotidien', heure: h, jour: j, explicite: ok };
}
function recapDu_(r, maintenant, dernier) {
  var x = recapDe_(r), d = dernier ? Date.parse(dernier) : NaN, now = Date.parse(maintenant.iso);
  var depuis = isNaN(d) ? Infinity : (now - d) / 36e5;
  if (x.frequence === 'immediat') return true;
  if (maintenant.heure !== x.heure) return false;
  if (x.frequence === 'quotidien') return depuis > 20;
  return maintenant.jour === x.jour && depuis > 6 * 24;
}
function notifsDuRecap_(notifs, pr) {
  var d = pr.dernier ? Date.parse(pr.dernier) : NaN;
  return (notifs || []).filter(function (n) {
    return !n.withdrawn_at && (isNaN(d) ? !n.emailed_at : Date.parse(n.created_at) > d)
      && parMail_(notifCategorieTous_(n), pr.canaux, notifMasquee_(n, pr.off, pr.coupures));
  });
}
/** Catégorie d'une notification, alertes indispensables comprises (canal choisi) ; inconnue : 'autres' (toujours par les deux canaux) */
function notifCategorieTous_(n) {
  var c = notifCategorie_(n); if (c) return c;
  return ['sauvegarde', 'date_archivee_facture'].indexOf(String(n && n.kind || '')) >= 0 ? 'alertes' : 'autres';
}
/** Comptes configurés : comptes de l'équipe (app_users) qui ont réglé leurs notifications, plus les destinataires d'avant la v2 ;
 *  lecture impossible : destinataires d'avant (jamais personne d'autre) */
function destinataires_(prefs) {
  var equipe = [];
  try { equipe = (sb_('GET', 'app_users?select=email') || []).map(function (u) { return String(u.email || '').toLowerCase(); }); } catch (e) { return RECAP_DESTINATAIRES_.slice(); }
  var out = RECAP_DESTINATAIRES_.filter(function (a) { return equipe.indexOf(a) >= 0 || !equipe.length; });
  Object.keys(prefs || {}).forEach(function (a) { if (equipe.indexOf(a) >= 0 && out.indexOf(a) < 0 && recapDe_(prefs[a].recap).explicite) out.push(a); });
  return out;
}
function envoyerRecap_(dest, liste, brouillons) {
  var site = setting_('site_url') || 'https://antcb.github.io/lartbo-matrice/';
  var rows = liste.map(function (n) {
    return '<li><b>' + esc_(n.title) + '</b>' + (n.body ? '<br><span style="color:#5B677D">' + esc_(n.body) + '</span>' : '') + '</li>';
  }).join('');
  var html = '<div style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#16213A">'
    + '<p>Bonjour,</p><p>' + liste.length + ' nouveauté' + (liste.length > 1 ? 's' : '') + ' dans la Matrice :</p><ul>' + rows + '</ul>'
    + (brouillons && brouillons.length ? '<p><b>Brouillons préparés dans Gmail (production@) :</b><br>' + brouillons.map(esc_).join('<br>') + '</p>' : '')
    + '<p><a href="' + site + '" style="color:#283C63;font-weight:bold">Ouvrir la Matrice</a></p></div>';
  GmailApp.sendEmail(dest,
    'Matrice · ' + liste.length + ' rappel' + (liste.length > 1 ? 's' : '') + ' du ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM'),
    plain_(html), { htmlBody: html, name: 'Matrice L\'ArtBoristerie' });
}
/**
 * (chantier v2, §83) Déclencheur HORAIRE à créer une fois (Déclencheurs › recapJob › toutes les heures) : récapitulatif des comptes
 * qui ont choisi leur fréquence (immédiat, quotidien à l'heure choisie, hebdomadaire au jour et à l'heure choisis). Chaque compte a sa
 * date de dernier récapitulatif (user_preferences.notif_dernier_recap, écrite ici) : aucune notification envoyée deux fois ni perdue.
 * N'écrit jamais emailed_at (réservé au passage du matin) ; ne prépare aucun brouillon (dailyJob s'en charge).
 */
function recapJob(e) {   // e : évènement du déclencheur (ignoré) ; une chaîne ISO seulement dans les essais
  var prefs = notifPrefs_(), comptes = destinataires_(prefs).filter(function (a) { return prefs[a] && recapDe_(prefs[a].recap).explicite; });
  if (!comptes.length) return;
  var now = typeof e === 'string' ? new Date(e) : new Date(), maintenant = { iso: now.toISOString(), heure: Number(Utilities.formatDate(now, 'Europe/Paris', 'H')), jour: Number(Utilities.formatDate(now, 'Europe/Paris', 'u')) };
  var depuis = new Date(now.getTime() - 31 * 864e5).toISOString();
  var notifs = sb_('GET', 'notifications?withdrawn_at=is.null&created_at=gte.' + encodeURIComponent(depuis) + '&select=*&order=created_at.asc') || [];
  comptes.forEach(function (dest) {
    var pr = prefs[dest];
    if (!recapDu_(pr.recap, maintenant, pr.dernier)) return;
    var liste = notifsDuRecap_(notifs, pr);
    if (liste.length) envoyerRecap_(dest, liste, []);
    sb_('PATCH', 'user_preferences?email=eq.' + encodeURIComponent(dest), { notif_dernier_recap: maintenant.iso });
  });
}
var NOTIF_CATS_ = {
  contrats_confirmer: ['precontrat'],
  contrats_envoyer: ['contrat_envoi', 'contrat_cosigne'],
  contrats_signer: ['contrat_signe'],
  relances_prospection: ['suivi:mail-relances:'],
  reponses_mails: ['suivi:mail-reponse:', 'suivi:mail-auto:'],
  echeances_fin: ['facture_acompte', 'solde_envoi', 'facture_envoi', 'booking_commission', 'acompte_paye', 'solde_paye', 'autre_payee',
    'booking_commission_payee', 'commission', 'commission_partenaire', 'annulation_facture', 'annulation_avoir', 'annulation_remboursement'],
  rappels_production: ['boucle_accueil', 'boucle_com'],
  formulaires: ['fiche', 'artiste', 'rh'],
  echeances_admin: ['ata_echeance'],
  tournees: ['tournee_publication', 'tournee_annonce', 'tournee_depart'],
  disponibilites: ['dispo_reponse', 'dispo_indispo'],
  invitations: ['guest_demande'],
  notes_frais: ['ndf_soumise', 'ndf_a_corriger', 'ndf_validee', 'ndf_refusee', 'ndf_remboursee', 'ndf_partiellement_remboursee'],
  validations: ['espace_modif', 'prestataire_facture', 'confirmation_a_finaliser']
};

/** Catégorie DÉSACTIVABLE d'une notification ({kind, dedupe_key}), ou '' (indispensable, inconnue : toujours envoyée) */
function notifCategorie_(n) {
  var kind = String(n && n.kind || ''), cle = String(n && n.dedupe_key || '');
  for (var c in NOTIF_CATS_) {
    for (var i = 0; i < NOTIF_CATS_[c].length; i++) {
      var t = NOTIF_CATS_[c][i], j = t.indexOf(':');
      if (j < 0 ? kind === t : (kind === t.slice(0, j) && cle.indexOf(t.slice(j + 1)) === 0)) return c;
    }
  }
  return '';
}

/** Notification retirée du récapitulatif de ce compte : créée pendant une coupure de sa catégorie (en cours : off ; terminée : coupures,
 *  décision d'Anthony du 02/12/2026, 17 h 48 : ce qui est arrivé pendant la coupure ne revient pas après la réactivation) */
function notifMasquee_(n, off, coupures) {
  var c = notifCategorie_(n);
  if (!c) return false;
  var depuis = off && typeof off[c] === 'string' ? Date.parse(off[c]) : NaN;
  var passees = (coupures && Array.isArray(coupures[c]) ? coupures[c] : []).filter(function (x) {
    return Array.isArray(x) && x.length === 2 && typeof x[0] === 'string' && typeof x[1] === 'string' && !isNaN(Date.parse(x[0])) && !isNaN(Date.parse(x[1]));
  });
  if (isNaN(depuis) && !passees.length) return false;
  var cree = Date.parse(n.created_at || '');
  if (isNaN(cree)) return !isNaN(depuis);
  if (!isNaN(depuis) && cree >= depuis) return true;
  return passees.some(function (x) { return cree >= Date.parse(x[0]) && cree < Date.parse(x[1]); });
}

/** Préférences de tous les comptes : { adresse: { off, coupures } } ; table absente (migration v1.82 pas appliquée) ou erreur : {} (tout envoyé) */
function notifPrefs_() {
  var out = {};
  try {
    var lu;
    try { lu = sb_('GET', 'user_preferences?select=email,notif_off,notif_coupures,notif_canaux,notif_recap,notif_dernier_recap') || []; }
    catch (e2) { lu = sb_('GET', 'user_preferences?select=email,notif_off,notif_coupures') || []; }   // migration v2_06 pas encore appliquée
    lu.forEach(function (p) {
      if (p && p.email) out[String(p.email).toLowerCase()] = {
        off: p.notif_off && typeof p.notif_off === 'object' ? p.notif_off : {},
        coupures: p.notif_coupures && typeof p.notif_coupures === 'object' ? p.notif_coupures : {},
        canaux: p.notif_canaux && typeof p.notif_canaux === 'object' ? p.notif_canaux : {},
        recap: p.notif_recap && typeof p.notif_recap === 'object' ? p.notif_recap : null,
        dernier: p.notif_dernier_recap || null };
    });
  } catch (e) { Logger.log('Préférences de notifications illisibles, récapitulatif complet : ' + e); }
  return out;
}

function esc_(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function setting_(key) { var r = sb_('GET', 'settings?key=eq.' + key + '&select=value')[0]; return r ? r.value : null; }

// ─────────────── Contrats ───────────────

/**
 * Copie le modèle dans le dossier de la date (sous-dossier « 01_Legal » s'il existe),
 * remplace les passages « XXX » (seq, dans l'ordre) puis les balises <<…>> (tags),
 * et surligne en jaune ce qui reste à compléter.
 */
function createContract_(b) {
  var tpl = DriveApp.getFileById(b.template_id);
  if (tpl.getMimeType() !== MimeType.GOOGLE_DOCS) {
    throw new Error('Le modèle de contrat doit être un Google Doc (ouvrir le .docx › Fichier › Enregistrer au format Google Docs), puis coller ce nouveau lien dans Réglages › Contrats.');
  }
  var folder = DriveApp.getFolderById(b.folder_id);
  var legal = null, it = folder.getFolders();
  while (it.hasNext()) { var f = it.next(); if (/^01[_ ]/.test(f.getName())) { legal = f; break; } }
  var copy = tpl.makeCopy(b.name, legal || folder);
  var doc = DocumentApp.openById(copy.getId());
  var parts = [doc.getBody(), doc.getHeader(), doc.getFooter()].filter(Boolean);
  (b.seq || []).forEach(function (s) {
    var i = 0;
    parts.forEach(function (p) { i = replaceSeq_(p, s.find, s.values, i); });
  });
  Object.keys(b.tags || {}).forEach(function (k) {
    var v = b.tags[k];
    if (v === null || v === undefined || v === '') return;   // balise vide : laissée visible
    parts.forEach(function (p) { replaceSeq_(p, '<<' + k + '>>', [String(v)], 0, true); });
  });
  parts.forEach(function (p) {
    highlight_(p, '<<[^>]*>>');
    highlight_(p, 'X{2,4}');
  });
  doc.saveAndClose();
  return { ok: true, doc_id: copy.getId() };
}

function escRe_(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/**
 * Remplace chaque occurrence du texte par values[i], values[i+1]… (repeat : toujours values[0]).
 * La recherche repart du début après chaque remplacement : les valeurs ne contiennent jamais le texte cherché.
 */
function replaceSeq_(container, find, values, start, repeat) {
  var i = start || 0, re = escRe_(find), r = container.findText(re), guard = 0;
  while (r && guard++ < 200) {
    if (!repeat && i >= values.length) break;
    var v = repeat ? values[0] : values[i++];
    if (v && String(v).indexOf(find) >= 0) break;
    var t = r.getElement().asText(), a = r.getStartOffset(), z = r.getEndOffsetInclusive();
    if (v) { if (z + 1 >= t.getText().length) t.appendText(v); else t.insertText(z + 1, v); }   // insérer après puis supprimer : garde la mise en forme
    t.deleteText(a, z);
    r = container.findText(re);
  }
  return i;
}

function highlight_(container, re) {
  var r = container.findText(re);
  while (r) {
    r.getElement().asText().setBackgroundColor(r.getStartOffset(), r.getEndOffsetInclusive(), '#FFE9A8');
    r = container.findText(re, r);
  }
}

/** PDF du contrat, à côté du Google Doc (même nom) */
function contractPdf_(docId) {
  var file = DriveApp.getFileById(docId);
  var parent = file.getParents().next();
  var old = parent.getFilesByName(file.getName() + '.pdf');
  while (old.hasNext()) old.next().setTrashed(true);
  var pdf = parent.createFile(file.getAs(MimeType.PDF).setName(file.getName() + '.pdf'));
  return { ok: true, pdf_id: pdf.getId() };
}

// ─────────────── Salariés ───────────────

var RH_LABELS = { rib: 'RIB', carte_vitale: 'Carte vitale', cni: 'CNI', passeport: 'Passeport', photo: 'Photo d\'identité',
  permis: 'Permis de conduire', carte_grise: 'Carte grise', bds: 'BDS', ndf: 'NDF', autre: 'Document' };

function rhName_(e) { return [String(e.last_name || '').toUpperCase(), e.first_name || ''].join(' ').trim(); }
function rhNorm_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }

function rhRoot_() {
  var id = setting_('employees_folder_id');
  if (!id) throw new Error('Dossier Drive des salariés non renseigné (Réglages)');
  return DriveApp.getFolderById(id);
}

/** Dossier « NOM Prénom » de chaque salarié : rattaché s'il existe déjà, créé sinon */
function rhFolders_() {
  var root = rhRoot_(), byName = {}, it = root.getFolders();
  while (it.hasNext()) { var f = it.next(); byName[rhNorm_(f.getName())] = f; }
  var list = sb_('GET', 'employees?drive_folder_id=is.null&select=id,last_name,first_name') || [];
  var created = 0, linked = 0;
  list.forEach(function (e) {
    var name = rhName_(e); if (!name) return;
    var f = byName[rhNorm_(name)];
    if (f) linked++; else { f = root.createFolder(name); created++; }
    sb_('PATCH', 'employees?id=eq.' + e.id, { drive_folder_id: f.getId() });
  });
  return { ok: true, created: created, linked: linked };
}

/** Fiche RH (Google Sheet) du salarié à partir du modèle « Fiche RH 2026 », balises <<…>> remplies */
function rhSheet_(b) {
  var tpl = setting_('rh_sheet_template') || '1T3T1gwquWRLsruEeUA0xDn6yt-HRIwqozs6NU5lMp_o';
  var e = sb_('GET', 'employees?id=eq.' + b.employee_id + '&select=id,last_name,first_name,drive_folder_id')[0];
  if (!e.drive_folder_id) { rhFolders_(); e = sb_('GET', 'employees?id=eq.' + b.employee_id + '&select=id,last_name,first_name,drive_folder_id')[0]; }
  var folder = DriveApp.getFolderById(e.drive_folder_id);
  var old = folder.getFilesByName(b.name);
  while (old.hasNext()) old.next().setTrashed(true);
  var copy = DriveApp.getFileById(tpl).makeCopy(b.name, folder);
  var ss = SpreadsheetApp.openById(copy.getId());
  ss.getSheets().forEach(function (sh) {
    Object.keys(b.values || {}).forEach(function (k) { sh.createTextFinder('<<' + k + '>>').matchCase(false).replaceAllWith(String(b.values[k] || '')); });
    sh.createTextFinder('<<[^>]*>>').useRegularExpression(true).replaceAllWith('');
  });
  return { ok: true, url: ss.getUrl() };
}

/**
 * Dossier compta d'un bulletin de paie ou d'une note de frais :
 *   01_Finance - L'ArtBoristerie / 2025:2026 (exercice du 1er octobre au 30 septembre) /
 *     E - Sociale / AAAA-MM                      (bulletin de paie, mois du travail)
 *     B - Notes de Frais / AAAA-MM / NOM Prénom  (note de frais, dossier type copié depuis le modèle « NOM Prénom »)
 */
/** Dossier de l'exercice (octobre → septembre) d'un mois AAAA-MM, créé depuis « Template 20XX:20XX » s'il manque */
function financeYear_(ym) {
  var root = DriveApp.getFolderById(setting_('finance_folder_id') || '1EoWoCI8NdJ0TKUjpF8N35_gSKAYJsK_3');
  if (!/^\d{4}-\d{2}$/.test(ym)) throw new Error('date du document inconnue');
  var y = Number(ym.slice(0, 4)), start = Number(ym.slice(5, 7)) >= 10 ? y : y - 1;
  var year = childFolder_(root, start + ':' + (start + 1), false) || childFolder_(root, start + '/' + (start + 1), false);
  if (!year) {
    // nouvel exercice (octobre → septembre) : copie de « Template 20XX:20XX » s'il existe
    year = root.createFolder(start + ':' + (start + 1));
    var tpl = childFolder_(root, 'Template 20XX:20XX', false) || childFolder_(root, 'Template 20XX/20XX', false);
    if (tpl) copyContents_(tpl, year);
  }
  return year;
}

function financeFolder_(d, e) {
  var ym = String(d.when || d.at || '').slice(0, 7);
  var year = financeYear_(ym);
  if (d.kind === 'bds') return childFolder_(childFolder_(year, 'E - Sociale', true), ym, true);
  var month = childFolder_(childFolder_(year, 'B - Notes de Frais', true), ym, true);
  var name = rhName_(e), mine = childFolder_(month, name, false);
  if (mine) return mine;
  mine = month.createFolder(name);
  copyContents_(DriveApp.getFolderById(setting_('ndf_template_folder_id') || '1IXC0mGW8C4NQNphzPHXhTfg5JcCICnHA'), mine);
  // le modèle « NDF-YYYY-MM NOM Prénom.xlsx » prend le bon nom
  var files = mine.getFiles();
  while (files.hasNext()) { var f = files.next(); f.setName(f.getName().replace('YYYY-MM', ym).replace('NOM Prénom', name)); }
  return mine;
}

/** Range dans le Drive les pièces en attente (stockage temporaire « rh »), puis les supprime du stockage */
function rhFileDocs_() {
  var p = props_(), filed = 0;
  var list = sb_('GET', 'employees?select=id,last_name,first_name,drive_folder_id,docs') || [];
  list.forEach(function (e) {
    var docs = e.docs || [];
    docs.forEach(function (d) {
      if (!d.path || d.file_id) return;
      if (!e.drive_folder_id) { rhFolders_(); e.drive_folder_id = sb_('GET', 'employees?id=eq.' + e.id + '&select=drive_folder_id')[0].drive_folder_id; }
      // Bulletins de paie et notes de frais : dans leurs dossiers à part (Réglages › Google)
      // Bulletins de paie et notes de frais : dans la compta (01_Finance), pas dans le dossier du salarié
      var folder;
      try { folder = (d.kind === 'bds' || d.kind === 'ndf') ? financeFolder_(d, e) : DriveApp.getFolderById(e.drive_folder_id); }
      catch (err) { Logger.log('Rangement impossible (' + d.kind + ') : ' + err); return; }
      var url = p.SUPABASE_URL + '/storage/v1/object/rh/' + d.path.split('/').map(encodeURIComponent).join('/');
      var res = UrlFetchApp.fetch(url, { headers: authHeaders_({}), muteHttpExceptions: true });
      if (res.getResponseCode() >= 300) { Logger.log('Pièce introuvable : ' + d.path); return; }
      var ext = (String(d.name || d.path).match(/\.(\w{1,5})$/) || ['', 'pdf'])[1].toLowerCase();
      var base = d.target || ((RH_LABELS[d.kind] || 'Document') + ' - ' + rhName_(e)), name = base + '.' + ext, n = 1;
      while (folder.getFilesByName(name).hasNext()) name = base + ' (' + (++n) + ').' + ext;
      var file = folder.createFile(res.getBlob().setName(name));
      // on enregistre d'abord le lien vers la copie Drive ; la pièce d'origine n'est supprimée qu'ensuite
      var oldPath = d.path;
      d.file_id = file.getId(); d.drive_name = name; d.path = null;
      try { sb_('PATCH', 'employees?id=eq.' + e.id, { docs: docs }); }
      catch (err) {
        file.setTrashed(true); d.file_id = null; d.drive_name = null; d.path = oldPath;
        Logger.log('Pièce non rangée (enregistrement impossible, réessai au prochain passage) : ' + err); return;
      }
      UrlFetchApp.fetch(url, { method: 'delete', headers: authHeaders_({}), muteHttpExceptions: true });
      filed++;
    });
  });
  return filed;
}

// ─────────────── Fiche artiste : fichiers envoyés par l'artiste → son dossier Drive ───────────────

/** Sous-dossier de rangement de chaque type de fichier (même liste que js/artist-fields.js) */
var ARTIST_DOC_PATHS = {
  photos: ['033_Promotion', 'Visuals'], photo_square: ['033_Promotion', 'Visuals'], photo_portrait: ['033_Promotion', 'Visuals'], photo_landscape: ['033_Promotion', 'Visuals'],
  logos: ['033_Promotion', 'Logos'],
  tech_rider: ['030_Reference', 'Technical'], stage_plot: ['030_Reference', 'Technical'], hosp_rider: ['030_Reference', 'Technical'],
  press_kit: ['033_Promotion', 'Content Text'], audio: ['033_Promotion', 'Audio']
};
var ARTIST_DOC_NAMES = { photos: 'Photo', photo_square: 'Photo carrée', photo_portrait: 'Photo 300x400', photo_landscape: 'Photo 400x300', logos: 'Logo', tech_rider: 'Fiche technique', stage_plot: 'Plan de scène', hosp_rider: 'Fiche accueil', press_kit: 'Dossier de presse', audio: '' };

/** Range les fichiers en attente (d'un artiste, ou de tous) puis les retire du stockage temporaire */
function artistFileDocs_(projectId) {
  var p = props_(), filed = 0;
  var list = sb_('GET', 'projects?select=id,name,drive_artist_folder_id,artist_docs' + (projectId ? '&id=eq.' + projectId : '')) || [];
  list.forEach(function (pr) {
    var docs = pr.artist_docs || [];
    if (!docs.some(function (d) { return d.path && !d.file_id; })) return;
    var base;
    try { base = artistFolder_(pr, p); } catch (e) { base = DriveApp.getFolderById(createArtistFolder_(pr.id).folder_id); }
    var artist = String(pr.name || '').replace(/\s*•.*$/, '').trim();
    docs.forEach(function (d) {
      if (!d.path || d.file_id) return;
      // réservé d'abord (deux rangements en même temps ne traitent jamais le même fichier)
      if (!sb_('POST', 'rpc/artist_doc_claim', { p_project: pr.id, p_path: d.path })) return;
      var folder = base;
      (ARTIST_DOC_PATHS[d.kind] || ['033_Promotion']).forEach(function (n) { folder = childFolder_(folder, n, true); });
      var url = p.SUPABASE_URL + '/storage/v1/object/artiste/' + d.path.split('/').map(encodeURIComponent).join('/');
      var res = UrlFetchApp.fetch(url, { headers: authHeaders_({}), muteHttpExceptions: true });
      if (res.getResponseCode() >= 300) { Logger.log('Fichier artiste introuvable : ' + d.path); return; }
      // nom : « Fiche technique - Artiste.pdf » ; photos et titres gardent leur nom d'origine
      var orig = String(d.name || d.path.split('/').pop()), ext = (orig.match(/\.(\w{1,5})$/) || ['', ''])[1];
      var label = ARTIST_DOC_NAMES[d.kind];
      var stem = (d.kind === 'photos' || d.kind === 'audio' || !label) ? orig.replace(/\.(\w{1,5})$/, '') : label + ' - ' + artist;
      var name = stem + (ext ? '.' + ext : ''), n = 1;
      while (folder.getFilesByName(name).hasNext()) name = stem + ' (' + (++n) + ')' + (ext ? '.' + ext : '');
      var file = folder.createFile(res.getBlob().setName(name));
      // seule la ligne de ce fichier est mise à jour (un envoi de l'artiste pendant ce temps est gardé)
      try { sb_('POST', 'rpc/artist_doc_filed', { p_project: pr.id, p_path: d.path, p_file_id: file.getId(), p_name: name }); }
      catch (err) { file.setTrashed(true); Logger.log('Fichier artiste non rangé (réessai au prochain passage) : ' + err); return; }
      UrlFetchApp.fetch(url, { method: 'delete', headers: authHeaders_({}), muteHttpExceptions: true });
      filed++;
    });
  });
  return filed;
}

// ─────────────── Pièces du budget → dossier Drive de la date ───────────────

/**
 * Range une pièce (facture, bulletin, note de frais) dans « 02_Finance » du dossier de la date.
 * Si le même fichier y est déjà (même contenu ou même nom), rien n'est ajouté : on renvoie le doublon
 * et la Matrice demande quoi faire (decision : replace = remplacer l'ancien, skip = garder l'ancien, keep_both).
 */
function filePiece_(b) {
  if (!b.folder_id) throw new Error('La date n’a pas encore de dossier Drive');
  var root = DriveApp.getFolderById(b.folder_id);
  var folder = childFolder_(root, '02_Finance', false) || childFolder_(root, 'Finance', false) || childFolder_(root, '02_Finance', true);
  var blob = UrlFetchApp.fetch(b.url).getBlob();
  var name = String(b.name || blob.getName() || 'piece.pdf').replace(/[\\/:*?"<>|]+/g, '-');
  var bytes = blob.getBytes(), hash = digest_(bytes), dup = null;
  // doublon : même contenu (dans 02_Finance ou à la racine du dossier de la date), ou même nom
  [folder, root].forEach(function (f) {
    var it = f.getFiles();
    while (!dup && it.hasNext()) {
      var x = it.next();
      if (x.isTrashed()) continue;
      if (x.getName() === name || (x.getSize() === bytes.length && digest_(x.getBlob().getBytes()) === hash)) dup = x;
    }
  });
  if (dup && !b.decision) return { ok: true, duplicate: { id: dup.getId(), name: dup.getName(), url: dup.getUrl(), same: digest_(dup.getBlob().getBytes()) === hash } };
  if (dup && b.decision === 'skip') return { ok: true, skipped: true, file_id: dup.getId(), url: dup.getUrl(), name: dup.getName() };
  if (dup && b.decision === 'keep_both') {
    var base = name.replace(/(\.\w{1,5})$/, ''), ext = (name.match(/\.\w{1,5}$/) || [''])[0], n = 1;
    while (folder.getFilesByName(name).hasNext()) name = base + ' (' + (++n) + ')' + ext;
  }
  var file = folder.createFile(blob.setName(name));
  // l'ancien fichier part à la corbeille seulement une fois le nouveau bien enregistré
  if (dup && b.decision === 'replace') dup.setTrashed(true);
  return { ok: true, file_id: file.getId(), url: file.getUrl(), name: name, replaced: dup && b.decision === 'replace' ? dup.getName() : null };
}

/**
 * Facture de vente Pennylane reconnue par la synchronisation : rangée
 *   1. dans la compta : 01_Finance / <exercice> / D - Factures de ventes / AAAA-MM (mois de la facture),
 *   2. dans 02_Finance du dossier de la date (si la date a un dossier).
 * Nom : « F-AB-2026-10-105 KOLYBREE Acompte.pdf ». Une facture déjà présente (même numéro en début de nom) n'est pas ajoutée.
 * b = { number, name, url (PDF public Pennylane), date (AAAA-MM-JJ), folder_id (dossier de la date, facultatif) }
 */
function fileInvoice_(b) {
  if (!b.number || !b.url) throw new Error('Facture incomplète');
  var name = String(b.name || b.number).replace(/[\\/:*?"<>|]+/g, '-');
  if (!/\.pdf$/i.test(name)) name += '.pdf';
  var targets = [], blob = null, out = { ok: true, files: [] };
  var sales = childFolder_(childFolder_(financeYear_(String(b.date || '').slice(0, 7)), 'D - Factures de ventes', true), String(b.date).slice(0, 7), true);
  targets.push({ where: 'compta', folder: sales, look: [sales] });
  if (b.folder_id) {
    try {
      var root = DriveApp.getFolderById(b.folder_id);
      var fin = childFolder_(root, '02_Finance', false) || childFolder_(root, 'Finance', false) || childFolder_(root, '02_Finance', true);
      targets.push({ where: 'date', folder: fin, look: [fin, root] });
    } catch (e) { out.date_error = String(e); }
  }
  var re = new RegExp('^' + String(b.number).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![0-9])', 'i');
  targets.forEach(function (t) {
    var found = null;
    t.look.forEach(function (f) {
      var it = f.getFiles();
      while (!found && it.hasNext()) { var x = it.next(); if (!x.isTrashed() && re.test(x.getName())) found = x; }
    });
    if (found) { out.files.push({ where: t.where, id: found.getId(), name: found.getName(), existed: true }); return; }
    if (!blob) {
      var res = UrlFetchApp.fetch(b.url, { muteHttpExceptions: true, followRedirects: true });
      if (res.getResponseCode() >= 300) throw new Error('PDF Pennylane introuvable (' + res.getResponseCode() + ')');
      blob = res.getBlob();
    }
    var file = t.folder.createFile(blob.copyBlob().setName(name).setContentType('application/pdf'));
    out.files.push({ where: t.where, id: file.getId(), name: name, existed: false });
  });
  return out;
}

function digest_(bytes) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, bytes));
}

// ─────────────── Drive ───────────────

/** Chemin lisible du dossier (« Mon Drive/…/10-17 • Ville • Salle (33) ») pour le Finder */
function folderPath_(id) {
  var f = DriveApp.getFolderById(id), parts = [];
  for (var i = 0; i < 20 && f; i++) {
    parts.unshift(f.getName());
    var it = f.getParents();
    f = it.hasNext() ? it.next() : null;
  }
  if (parts[0] === 'Mon Drive' || parts[0] === 'My Drive') parts.shift();
  return parts.join('/');
}

/** Point d'entrée manuel pour tester depuis l'éditeur Apps Script. */
function testCreate() {
  var showId = 'COLLER_ICI_UN_ID_DE_DATE';
  Logger.log(JSON.stringify(createShowFolder_(showId, false)));
}

function createShowFolder_(showId, force) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var show = sb_('GET', 'shows?id=eq.' + showId +
      '&select=id,venue,date,city,department,postal_code,venue_is_structure,drive_folder_id,project:projects(id,name,drive_artist_folder_id),structure:structures(postal_code,department_code,city)')[0];
    if (!show) throw new Error('Date introuvable : ' + showId);

    // Déjà créé et toujours présent → on ne refait rien
    if (show.drive_folder_id) {
      try {
        var existing = DriveApp.getFolderById(show.drive_folder_id);
        if (!existing.isTrashed()) return { ok: true, folder_id: show.drive_folder_id, existed: true };
      } catch (ignore) { /* dossier supprimé → on recrée */ }
      if (!force) return { ok: true, folder_id: show.drive_folder_id, existed: true };
    }

    if (!show.project) throw new Error('Aucun projet/artiste rattaché à la date');
    if (!show.date) throw new Error('La date n\'a pas de jour renseigné');

    var p = props_();
    var artist = artistFolder_(show.project, p);
    var prod = childFolder_(artist, p.PRODUCTION_FOLDER || '032_Production', true);
    var year = childFolder_(prod, show.date.substring(0, 4), true);

    var name = folderName_(show);
    var template = DriveApp.getFolderById(p.TEMPLATE_FOLDER_ID);
    var folder = year.createFolder(name);
    copyContents_(template, folder);

    sb_('PATCH', 'shows?id=eq.' + show.id, {
      drive_folder_id: folder.getId(),
      drive_folder_error: null
    });
    return { ok: true, folder_id: folder.getId(), name: name };
  } catch (err) {
    try { sb_('PATCH', 'shows?id=eq.' + showId, { drive_folder_error: String(err).substring(0, 500) }); } catch (ignore) {}
    return { ok: false, error: String(err) };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Département pour les noms : 2 premiers chiffres du code postal (79200 → 79 ; Corse 2A / 2B ; outre-mer 971…),
 * sinon le département de la date (pays à l'étranger : CH, BE…).
 */
function dept_(show) {
  // Même source de lieu que l'adresse (décisions d'Anthony du 07/11/2026 ; = venueSource dans js/fiche-fields.js et lieu_departement en SQL) :
  // 1. le département de la date ; 2. le code postal de la date ; 3. la structure SEULEMENT si elle est confirmée comme lieu de
  // représentation (venue_is_structure) — jamais le siège d'un organisateur non confirmé (3AG à Clermont, RPO à Grenoble…)
  var d = String(show.department || '').trim();
  if (d) return /^\d$/.test(d) ? '0' + d : (/^\d{5}$/.test(d) ? cpDept_(d) : d.toUpperCase());
  var own = cpDept_(show.postal_code);
  if (own) return own;
  if (!show.venue_is_structure) return '';
  var st = show.structure || {}, sd = String(st.department_code || '').trim();
  return sd ? (/^\d$/.test(sd) ? '0' + sd : sd.toUpperCase()) : (cpDept_(st.postal_code) || '');
}

function cpDept_(cp) {
  cp = String(cp || '').replace(/\s/g, '');
  if (!/^\d{5}$/.test(cp)) return '';
  if (/^9[78]/.test(cp)) return cp.slice(0, 3);
  if (/^20/.test(cp)) return Number(cp) < 20200 ? '2A' : '2B';
  return cp.slice(0, 2);
}

/** MM-DD • Ville • Salle (79) — nomenclature L'ArtBo du dossier d'une date. */
function folderName_(show) {
  var d = show.date.split('-'); // YYYY-MM-DD
  var venue = String(show.venue || '').replace(/\*\*/g, '').replace(/\s*•\s*[A-Z\/]{1,5}(\s*\([^)]*\))?\s*$/, '').trim();
  var dp = dept_(show);
  return d[1] + '-' + d[2] + ' • ' + (show.city || '').trim() + ' • ' + venue + (dp ? ' (' + dp + ')' : '');
}

function artistFolder_(project, p) {
  if (project.drive_artist_folder_id) {
    try { return DriveApp.getFolderById(project.drive_artist_folder_id); } catch (ignore) {}
  }
  var root = DriveApp.getFolderById(p.ARTISTS_ROOT_ID);
  // Dossier « Nom de l'artiste » (le nom du projet peut avoir un suffixe « • TL »)
  var folder = childFolder_(root, project.name, false) || childFolder_(root, project.name.replace(/\s*•.*$/, '').trim(), false);
  if (!folder) throw new Error('Dossier artiste "' + project.name + '" introuvable dans le dossier racine');
  // On mémorise l'ID pour ne plus dépendre du nom
  sb_('PATCH', 'projects?id=eq.' + project.id, { drive_artist_folder_id: folder.getId() });
  return folder;
}

/** Dossier Drive d'un artiste : retrouvé s'il existe déjà (même nom), sinon créé à partir du modèle, puis lié au projet */
/**
 * Dossier Drive d'un nouvel artiste : copie du « Modèle dossier artiste » dans le dossier des artistes.
 * Toute l'arborescence est créée d'abord (rapide), puis les fichiers. Le dossier est relié au projet dès sa création.
 * Si le temps manque (Google coupe un appel au bout de 6 min), on s'arrête proprement à ~4 min avec done:false :
 * la Matrice rappelle aussitôt et la copie reprend là où elle en était (rien n'est copié deux fois).
 * Un dossier du même nom déjà présent mais non relié est complété seulement s'il ne contient que des éléments du modèle
 * (copie interrompue) ; un vrai dossier d'artiste existant est juste relié, sans y toucher.
 */
function createArtistFolder_(projectId) {
  var p = props_();
  var project = sb_('GET', 'projects?id=eq.' + projectId + '&select=id,name,drive_artist_folder_id')[0];
  if (!project) throw new Error('Projet introuvable');
  var tpl = DriveApp.getFolderById(setting_('artist_template_folder_id') || '1zkLE9As6YpsFbYHtpkpDBmNt2ooW-K7s');
  var sp = PropertiesService.getScriptProperties(), key = 'artist_copy_' + project.id;
  var folder = null, created = false, resume = !!sp.getProperty(key);
  if (project.drive_artist_folder_id) {
    try { folder = DriveApp.getFolderById(project.drive_artist_folder_id); if (folder.isTrashed()) folder = null; } catch (ignore) { folder = null; }
  }
  if (!folder) {
    var root = DriveApp.getFolderById(p.ARTISTS_ROOT_ID), name = project.name.replace(/\s*•.*$/, '').trim();
    folder = childFolder_(root, project.name, false) || childFolder_(root, name, false);
    if (folder) resume = resume || onlyTemplateItems_(folder, tpl);   // copie interrompue : on la termine
    else { folder = root.createFolder(name); created = true; resume = true; }
    sb_('PATCH', 'projects?id=eq.' + project.id, { drive_artist_folder_id: folder.getId() });
  }
  if (!resume) return { ok: true, folder_id: folder.getId(), created: false, done: true, url: folder.getUrl() };
  sp.setProperty(key, 'en cours');
  var done = copyContents_(tpl, folder, Date.now() + 240000);
  if (done) sp.deleteProperty(key);
  return { ok: true, folder_id: folder.getId(), created: created, done: done, url: folder.getUrl() };
}

/** Le dossier ne contient que des dossiers / fichiers portant un nom du modèle (ou rien) : c'est une copie du modèle */
function onlyTemplateItems_(folder, tpl) {
  var names = {}, it = tpl.getFolders();
  while (it.hasNext()) names[it.next().getName()] = true;
  it = tpl.getFiles(); while (it.hasNext()) names[it.next().getName()] = true;
  var mine = folder.getFolders();
  while (mine.hasNext()) { var f = mine.next(); if (!f.isTrashed() && !names[f.getName()]) return false; }
  mine = folder.getFiles();
  while (mine.hasNext()) { var x = mine.next(); if (!x.isTrashed() && !names[x.getName()]) return false; }
  return true;
}

function childFolder_(parent, name, createIfMissing) {
  var it = parent.getFoldersByName(name);
  while (it.hasNext()) {
    var f = it.next();
    if (!f.isTrashed()) return f;
  }
  return createIfMissing ? parent.createFolder(name) : null;
}

/**
 * Copie le contenu d'un dossier modèle dans dest : d'abord toute l'arborescence, ensuite les fichiers.
 * Sans ce qui est à la corbeille ; un dossier ou un fichier déjà présent (même nom) n'est pas recopié (reprise possible).
 * Un dossier d'année du modèle (ex. « 2026 » dans 032_Production) prend l'année en cours.
 * deadline (ms) facultatif : renvoie false si le temps est écoulé avant la fin (à relancer), true si tout est copié.
 */
function copyContents_(src, dest, deadline) {
  var end = deadline || Infinity;
  return copyTree_(src, dest, false, end) && copyTree_(src, dest, true, end);
}
function copyTree_(src, dest, withFiles, end) {
  if (Date.now() > end) return false;
  if (withFiles) {
    var files = src.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      if (f.isTrashed() || dest.getFilesByName(f.getName()).hasNext()) continue;
      if (Date.now() > end) return false;
      f.makeCopy(f.getName(), dest);
    }
  }
  var folders = src.getFolders(), year = String(new Date().getFullYear());
  while (folders.hasNext()) {
    var sub = folders.next();
    if (sub.isTrashed()) continue;
    var name = /^20\d\d$/.test(sub.getName()) ? year : sub.getName();
    if (!copyTree_(sub, childFolder_(dest, name, true), withFiles, end)) return false;
  }
  return true;
}

/** Clé secrète Supabase : ancienne clé « service_role » (eyJ…) ou nouvelle clé secrète (sb_secret_…) */
function authHeaders_(extra) {
  var key = props_().SUPABASE_SERVICE_KEY, h = { apikey: key };
  if (/^eyJ/.test(key)) h.Authorization = 'Bearer ' + key;
  Object.keys(extra || {}).forEach(function (k) { h[k] = extra[k]; });
  return h;
}

function sb_(method, path, payload) {
  var p = props_();
  var opts = {
    method: method,
    muteHttpExceptions: true,
    headers: authHeaders_({ Prefer: 'return=representation' }),
    contentType: 'application/json'
  };
  if (payload) opts.payload = JSON.stringify(payload);
  var res = UrlFetchApp.fetch(p.SUPABASE_URL + '/rest/v1/' + path, opts);
  if (res.getResponseCode() >= 300) {
    throw new Error('Supabase ' + res.getResponseCode() + ' : ' + res.getContentText());
  }
  var txt = res.getContentText();
  return txt ? JSON.parse(txt) : null;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Parcourt <Artiste>/032_Production/<Année>/ et rattache chaque dossier
 * "MM-DD • …" (ou "MM_DD • …") à la date du même projet et du même jour.
 * Lancé depuis Réglages › Google › « Rattacher les dossiers Drive existants ».
 */
/**
 * Plusieurs dates le même jour pour un artiste (une confirmée + des pistes sans suite) : on prend la confirmée,
 * sinon la seule encore en cours ; les dates « Sans Suite » / « Annulée » ne récupèrent un dossier que si elles sont seules.
 * Si le choix reste ambigu, on ne rattache rien (mieux vaut rien que la mauvaise date).
 */
function pickShow_(list) {
  if (list.length <= 1) return list[0] || null;
  var rank = function (s) { var st = String(s.status || ''); return /^Confirm/.test(st) ? 0 : (st === 'Annulée' || st === 'Sans Suite') ? 2 : 1; };
  var best = Math.min.apply(null, list.map(rank));
  var top = list.filter(function (s) { return rank(s) === best; });
  return top.length === 1 && best < 2 ? top[0] : null;
}

function linkExistingFolders() {
  var p = props_();
  var projects = sb_('GET', 'projects?select=id,name,drive_artist_folder_id');
  var shows = sb_('GET', 'shows?select=id,project_id,date,status,drive_folder_id&date=not.is.null');
  var linked = 0;
  projects.forEach(function (proj) {
    var artist;
    try { artist = artistFolder_(proj, p); } catch (e) { return; }
    var prod = childFolder_(artist, p.PRODUCTION_FOLDER || '032_Production', false);
    if (!prod) return;
    var years = prod.getFolders();
    while (years.hasNext()) {
      var y = years.next();
      if (!/^\d{4}$/.test(y.getName())) continue;
      var folders = y.getFolders();
      while (folders.hasNext()) {
        var f = folders.next();
        var m = f.getName().match(/^(\d{2})[-_](\d{2})/);   // « 10-17 • … » (ou « 10_17 • … »)
        if (!m) continue;
        var date = y.getName() + '-' + m[1] + '-' + m[2];
        if (shows.some(function (s) { return s.drive_folder_id === f.getId(); })) continue;   // déjà rattaché
        var show = pickShow_(shows.filter(function (s) { return s.project_id === proj.id && s.date === date; }));
        if (show && !show.drive_folder_id) {
          sb_('PATCH', 'shows?id=eq.' + show.id, { drive_folder_id: f.getId() });
          show.drive_folder_id = f.getId();
          linked++;
        }
      }
    }
  });
  Logger.log(linked + ' dossiers rattachés');
  return linked;
}

// ─────────────── Renommage des dossiers et contrats existants ───────────────

var SKIP_ARTIST_FOLDERS = ['pyrprod', 'fiches techniques', 'contrats a traiter', 'drive'];

/** Contrat : « Artiste • AAAA-MM-JJ • Ville (79) • Salle • CC » (CR pour une co-réalisation) */
function contractName_(show, artist) {
  var venue = String(show.venue || '').replace(/\*\*/g, '').replace(/\s*•\s*[A-Z\/]{1,5}(\s*\([^)]*\))?\s*$/, '').trim();
  var dp = dept_(show);
  return [artist, show.date, (show.city || '').trim() + (dp ? ' (' + dp + ')' : ''), venue, show.contract_type === 'Co-Réalisation' ? 'CR' : 'CC'].join(' • ');
}

/**
 * Parcourt <Artiste>/032_Production/<Année>/<dossiers de dates> et propose les bons noms dans un Google Sheet.
 * Rien n'est renommé : toutes les propositions arrivent DÉCOCHÉES (décision d'Anthony du 07/11/2026) ; on coche une à une celles
 * à appliquer (ancien nom → nouveau nom), puis on lance renameApply. Les contrats sont listés pour information et ne sont JAMAIS renommés.
 */
function renameAudit() {
  var p = props_();
  var shows = sb_('GET', 'shows?select=id,project_id,date,status,venue,city,department,postal_code,venue_is_structure,contract_type,drive_folder_id,structure:structures(postal_code,department_code,city)&date=not.is.null') || [];
  var projects = sb_('GET', 'projects?select=id,name,drive_artist_folder_id') || [];
  var rows = [['Appliquer', 'Type', 'Artiste', 'Dossier', 'Ancien nom (actuel, inchangé tant que la case n’est pas cochée)', 'Nouveau nom proposé', 'ID']];
  var root = DriveApp.getFolderById(p.ARTISTS_ROOT_ID), artists = root.getFolders();
  while (artists.hasNext()) {
    var af = artists.next(), aname = af.getName();
    if (SKIP_ARTIST_FOLDERS.indexOf(rhNorm_(aname)) >= 0) continue;
    var proj = projects.filter(function (x) { return x.drive_artist_folder_id === af.getId() || rhNorm_(x.name.replace(/\s*•.*$/, '')) === rhNorm_(aname); })[0];
    var prod = childFolder_(af, p.PRODUCTION_FOLDER || '032_Production', false);
    if (!prod) continue;
    var years = prod.getFolders();
    while (years.hasNext()) {
      var y = years.next(); if (!/^\d{4}$/.test(y.getName())) continue;
      var dates = y.getFolders();
      while (dates.hasNext()) {
        var df = dates.next(), m = df.getName().match(/^(\d{2})[-_ .](\d{2})/);
        var show = shows.filter(function (s) { return s.drive_folder_id === df.getId(); })[0]
          || (m && proj ? pickShow_(shows.filter(function (s) { return s.project_id === proj.id && s.date === y.getName() + '-' + m[1] + '-' + m[2]; })) : null);
        if (!show) { rows.push([false, 'Dossier (date inconnue)', aname, y.getName(), df.getName(), '', df.getId()]); continue; }
        var want = folderName_(show);
        if (!sameName_(want, df.getName())) rows.push([false, 'Dossier de date', aname, y.getName(), df.getName(), want, df.getId()]);
        auditContracts_(df, show, proj ? proj.name.replace(/\s*•.*$/, '').trim() : aname, rows, aname, y.getName() + '/' + want);
      }
    }
  }
  var ss = SpreadsheetApp.create('Matrice • Renommages proposés ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd HH:mm'));
  var sh = ss.getSheets()[0];
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  if (rows.length > 1) sh.getRange(2, 1, rows.length - 1, 1).insertCheckboxes();
  sh.setFrozenRows(1); sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold'); sh.autoResizeColumns(2, 5);
  PropertiesService.getScriptProperties().setProperty('RENAME_SHEET_ID', ss.getId());
  // rangé directement dans « - Temp » (Réglages › Google › Dossier temporaire)
  try { DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(setting_('temp_folder_id') || '1icxpOARizOC3mr8pA3e3ICrE0TFEKyTz')); } catch (err) {}
  // visible aussi depuis le compte d'Anthony, et lien gardé dans Réglages › Google
  try { ss.addEditor('anthony@lartboristerie.com'); } catch (err) {}
  try { sb_('PATCH', 'settings?key=eq.rename_sheet_url', { value: ss.getUrl() }); } catch (err) {}
  return { ok: true, url: ss.getUrl(), count: rows.length - 1 };
}

/** Même nom à l'apostrophe, la casse, les espaces ou les accents près : on ne propose pas de renommer pour si peu */
function sameName_(a, b) {
  var n = function (x) { return rhNorm_(String(x).replace(/[’‘`´]/g, "'").replace(/\s*•\s*/g, ' • ')); };
  return n(a) === n(b);
}

function auditContracts_(folder, show, artist, rows, aname, where) {
  var stack = [folder], found = [];
  while (stack.length) {
    var f = stack.pop(), subs = f.getFolders();
    while (subs.hasNext()) stack.push(subs.next());
    var files = f.getFiles();
    while (files.hasNext()) {
      var file = files.next(), name = file.getName();
      // seulement les vrais contrats de cession / co-réalisation : pas les avenants, contrats techniques, fiches,
      // pré-contrats, contrats de location, ni les fichiers qui ne sont pas des documents (.numbers, images…)
      if (!/contrat/i.test(name) || /avenant|technique|fiche|engagement|rider|pr[ée][\s_-]?contrat|location/i.test(name)) continue;
      var ext = (name.match(/\.(pdf|docx?|odt)$/i) || ['', ''])[1];
      if (!ext) continue;
      // signé par l'organisateur → « • Signed » ; signé par les deux parties → « • Co-signed »
      var signed = /co[\s_-]?sign|contre[\s_-]?sign|cosign/i.test(name) ? ' • Co-signed' : /sign/i.test(name) ? ' • Signed' : '';
      var ver = (name.replace(/\.[^.]+$/, '').match(/[\s_-]v(\d+)\b/i) || [])[1];
      found.push({ file: file, name: name, ext: ext.toLowerCase(), signed: signed, ver: ver ? Number(ver) : 1, created: file.getDateCreated().getTime() });
    }
  }
  // Plusieurs versions non signées du même contrat : « • V1 », « • V2 »… pour ne pas avoir deux fichiers au même nom
  var base = contractName_(show, artist);
  var groups = {};
  found.forEach(function (c) { var k = c.signed + '|' + c.ext; (groups[k] = groups[k] || []).push(c); });
  Object.keys(groups).forEach(function (k) {
    var g = groups[k].sort(function (a, b) { return a.ver - b.ver || a.created - b.created; });
    g.forEach(function (c, i) {
      var want = base + c.signed + (g.length > 1 ? ' • V' + (i + 1) : '') + '.' + c.ext;
      if (!sameName_(want, c.name)) rows.push([false, 'Contrat' + (c.signed ? ' signé' : '') + ' (information seulement : jamais renommé)', aname, where, c.name, want, c.file.getId()]);
    });
  });
}

/** Renomme les lignes cochées du dernier Google Sheet créé par renameAudit */
function renameApply() {
  var id = PropertiesService.getScriptProperties().getProperty('RENAME_SHEET_ID');
  if (!id) throw new Error('Lance d’abord la vérification des noms');
  var sh = SpreadsheetApp.openById(id).getSheets()[0], data = sh.getDataRange().getValues(), done = 0;
  // Tableau créé par une version antérieure (cases cochées d'office) : refusé, relancer « Vérifier les noms »
  if (!/^Ancien nom/.test(String(data[0] && data[0][4] || ''))) throw new Error('Tableau de renommage d’une ancienne version : relance « Vérifier les noms » avant d’appliquer');
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    if (r[0] !== true || !r[5] || !r[6]) continue;
    // Contrats (émis ou signés) : jamais renommés par cet outil (décision d'Anthony du 07/11/2026)
    if (/^Contrat/.test(r[1])) { sh.getRange(i + 1, 1).setValue(false); continue; }
    try {
      (/^Dossier/.test(r[1]) ? DriveApp.getFolderById(r[6]) : DriveApp.getFileById(r[6])).setName(r[5]);
      sh.getRange(i + 1, 1).setValue(false); sh.getRange(i + 1, 2).setValue(r[1] + ' ✔ renommé'); done++;
    } catch (err) { sh.getRange(i + 1, 2).setValue(r[1] + ' ✖ ' + err); }
  }
  return { ok: true, renamed: done };
}

// ─────────────── Prospection depuis production@ (même fonctionnement que le script Prospection d'anthony@) ───────────────

/** Pièces jointes : fichiers Drive {id} ou fichiers de la Matrice {url (lien temporaire), name} */
function pBlobs_(list) {
  return (list || []).map(function (f) {
    try {
      if (f.id) return DriveApp.getFileById(f.id).getBlob();
      if (f.url) return UrlFetchApp.fetch(f.url).getBlob().setName(f.name || 'piece-jointe');
    } catch (err) { Logger.log('Pièce jointe : ' + err); }
    return null;
  }).filter(Boolean);
}

/** Encodage MIME (Gmail API) : tout le texte en UTF-8, pour garder les accents et les émojis */
function pB64_(bytes) { return Utilities.base64Encode(bytes).replace(/(.{76})/g, '$1\r\n'); }
function pEnc_(s) { return '=?UTF-8?B?' + Utilities.base64Encode(String(s || ''), Utilities.Charset.UTF_8) + '?='; }
function pUtf8_(s) { return Utilities.newBlob('').setDataFromString(String(s || ''), 'UTF-8').getBytes(); }

/**
 * Brouillon Gmail construit à la main (MIME UTF-8) puis envoyé si demandé.
 * GmailApp.createDraft abîme les émojis : on passe par l'API Gmail (service « Gmail API » du script).
 * o : { to, cc, subject, html, attachments: [blobs], threadId, inReplyTo, references, fromName, send }
 */
function pMime_(o) {
  if (typeof Gmail === 'undefined') throw new Error('Active « Gmail API » dans le script Google (Services › + › Gmail API), puis redéploie');
  var me = Session.getEffectiveUser().getEmail();
  var mixed = 'mix' + Date.now(), alt = 'alt' + Date.now();
  var L = [];
  if (o.fromName) L.push('From: ' + pEnc_(o.fromName) + ' <' + me + '>');
  L.push('To: ' + (o.to || ''));
  if (o.cc) L.push('Cc: ' + o.cc);
  L.push('Subject: ' + pEnc_(o.subject || ''));
  if (o.inReplyTo) L.push('In-Reply-To: ' + o.inReplyTo, 'References: ' + (o.references || o.inReplyTo));
  L.push('MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="' + mixed + '"', '',
    '--' + mixed, 'Content-Type: multipart/alternative; boundary="' + alt + '"', '',
    '--' + alt, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', pB64_(pUtf8_(plain_(o.html))),
    '--' + alt, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', pB64_(pUtf8_(o.html || '')),
    '--' + alt + '--');
  (o.attachments || []).forEach(function (f) {
    L.push('--' + mixed, 'Content-Type: ' + (f.getContentType() || 'application/octet-stream') + '; name="' + pEnc_(f.getName()) + '"',
      'Content-Disposition: attachment; filename="' + pEnc_(f.getName()) + '"', 'Content-Transfer-Encoding: base64', '', pB64_(f.getBytes()));
  });
  L.push('--' + mixed + '--');
  var message = { raw: Utilities.base64EncodeWebSafe(Utilities.newBlob(L.join('\r\n')).getBytes()) };
  if (o.threadId) message.threadId = o.threadId;
  var draft = Gmail.Users.Drafts.create({ message: message }, 'me');
  if (o.send) {
    var sent = Gmail.Users.Drafts.send({ id: draft.id }, 'me');
    return { sent: true, thread_id: sent.threadId, message_id: sent.id, sent_at: new Date().toISOString() };
  }
  return { sent: false, draft_id: draft.id, thread_id: draft.message.threadId, message_id: draft.message.id,
    url: 'https://mail.google.com/mail/u/0/#drafts?compose=' + draft.message.id };
}

/** Nouveau mail de prospection : brouillon, ou envoi direct (send: true) */
function pMail_(b) {
  var out = pMime_({ to: b.to, cc: b.cc, subject: b.subject, html: b.html, attachments: pBlobs_(b.attachments),
    fromName: b.from_name || "L'ArtBoristerie Productions", send: !!b.send });
  out.ok = true;
  return out;
}

/** Relance : réponse dans le fil du mail de prospection (l'historique reste en dessous), brouillon ou envoi direct */
function pReply_(b) {
  var thread = GmailApp.getThreadById(b.thread_id);
  if (!thread) throw new Error('Mail de prospection introuvable dans Gmail (supprimé ?)');
  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  var msgs = thread.getMessages().filter(function (m) { return !m.isDraft(); });
  if (!msgs.length) throw new Error('Le mail de prospection n’a pas encore été envoyé (il est toujours en brouillon)');
  var last = msgs[msgs.length - 1];
  var fromMe = last.getFrom().toLowerCase().indexOf(me) >= 0;
  var to = b.to || (fromMe ? last.getTo() : last.getFrom());
  var subject = thread.getFirstMessageSubject();
  if (!/^re\s*:/i.test(subject)) subject = 'Re: ' + subject;
  var msgId = last.getHeader('Message-ID'), refs = ((last.getHeader('References') || '') + ' ' + msgId).trim();
  // le texte de la relance, puis l'historique cité (comme Gmail)
  var quoted = '<br><div class="gmail_quote"><div>Le ' + Utilities.formatDate(last.getDate(), 'Europe/Paris', "dd/MM/yyyy 'à' HH:mm") + ', '
    + last.getFrom().replace(/</g, '&lt;').replace(/>/g, '&gt;') + ' a écrit :</div><blockquote style="margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex">'
    + last.getBody() + '</blockquote></div>';
  var out = pMime_({ to: to, cc: b.cc, subject: subject, html: (b.html || '') + quoted, attachments: pBlobs_(b.attachments),
    threadId: b.thread_id, inReplyTo: msgId, references: refs, fromName: b.from_name || "L'ArtBoristerie Productions", send: !!b.send });
  out.ok = true; out.to = to; out.thread_id = out.thread_id || b.thread_id;
  if (!out.sent) out.url = 'https://mail.google.com/mail/u/0/#drafts';
  return out;
}

/** Le brouillon est-il parti ? L'organisateur a-t-il répondu ? */
function pStatus_(threadId) {
  var thread = GmailApp.getThreadById(threadId);
  if (!thread) return { ok: true, missing: true };
  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  var sent = [], reply = null;
  thread.getMessages().forEach(function (m) {
    if (m.isDraft()) return;
    var mine = m.getFrom().toLowerCase().indexOf(me) >= 0;
    if (mine) sent.push(m.getDate().toISOString());
    else reply = m.getDate().toISOString();
  });
  return { ok: true, sent: sent, reply_at: reply };
}

/** Déplace des fichiers ou dossiers : [{ id, to, name? }] ; l'ID ne change pas, donc les liens de la Matrice restent bons */
function moveItems_(items) {
  var done = [], errors = [];
  (items || []).forEach(function (it) {
    try {
      var dest = DriveApp.getFolderById(it.to), item;
      try { item = DriveApp.getFolderById(it.id); } catch (e) { item = DriveApp.getFileById(it.id); }
      item.moveTo(dest);
      if (it.name) item.setName(it.name);
      done.push(it.id);
    } catch (err) { errors.push(it.id + ' : ' + err); }
  });
  return { ok: true, moved: done.length, errors: errors };
}

/** Copie des fichiers publics (code sur GitHub) dans un dossier : [{ url, name }] ; l'ancienne version du même nom part à la corbeille */
function saveUrls_(folderId, files) {
  var folder = DriveApp.getFolderById(folderId), saved = [];
  (files || []).forEach(function (f) {
    var blob = UrlFetchApp.fetch(f.url, { followRedirects: true }).getBlob().setName(f.name);
    var olds = [], it = folder.getFilesByName(f.name);
    while (it.hasNext()) olds.push(it.next());
    var created = folder.createFile(blob);          // le nouveau d'abord, l'ancien ensuite
    olds.forEach(function (o) { o.setTrashed(true); });
    saved.push(created.getId());
  });
  return { ok: true, saved: saved.length };
}

/**
 * MATRICE — ÉCRITURE des dates Option / Confirmé dans les agendas Google des artistes (chantier v2, §20 à §22). Compte production@.
 * Projet Apps Script DISTINCT et NOUVEAU (le script de lecture « calendrier » reste en lecture seule et n'est pas modifié).
 * Accès demandé : calendar.events (créer / modifier / supprimer des événements) — jamais la liste ni les réglages des agendas.
 * N'agit QUE sur les événements portant la marque privée matrice=1 (posée à la création) : un événement créé par l'artiste ou un autre
 * service n'est jamais lu en détail, modifié ni supprimé. Aucun invité, aucun rappel : sendUpdates = 'none' (aucune notification).
 *
 * Installation (après accord d'Anthony, A25) : nouveau projet Apps Script sur production@, coller ce fichier et appsscript.json,
 * Services › « Google Calendar API », Propriétés du script : SECRET_AGENDA_ECRITURE = secret dédié (coffre « agenda_ecriture_secret »),
 * Déployer › Application Web (exécuter en tant que Moi, accès Tout le monde) → adresse …/exec à ranger dans private.sync_urls
 * (clé « agenda_ecriture »). Les artistes doivent avoir donné à production@ le droit « Modifier les événements » sur leur agenda.
 *
 * Appelé uniquement par la fonction serveur « agenda-ecrire » :
 *   { action: 'lister', calendar_id, time_min, time_max } → événements MATRICE de la fenêtre (marque privée matrice=1)
 *   { action: 'appliquer', calendar_id, creer:[{evenement}], modifier:[{event_id, evenement}], supprimer:[{event_id}] }
 *   { action: 'ping' }
 */
var SCRIPT_VERSION = 'v1.91.0';
function doPost(e) {
  var out;
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var secret = PropertiesService.getScriptProperties().getProperty('SECRET_AGENDA_ECRITURE') || '';
    if (!secret || body.secret !== secret) return json_({ ok: false, error: 'Code secret du script d’écriture des agendas incorrect' });
    if (body.action === 'ping') out = { ok: true, version: SCRIPT_VERSION };
    else if (body.action === 'lister') out = lister_(String(body.calendar_id || ''), body.time_min, body.time_max);
    else if (body.action === 'appliquer') out = appliquer_(String(body.calendar_id || ''), body);
    else out = { ok: false, error: 'Action inconnue : script d’écriture des agendas pas à jour' };
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return json_(out);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function marque_(ev) { var p = ev && ev.extendedProperties && ev.extendedProperties.private; return !!p && p.matrice === '1' && !!p.matrice_show_id; }
/** A32 (04/12/2026) : agenda partagé entre projets — un événement marqué d'un AUTRE projet n'est jamais modifié ni supprimé */
function autreProjet_(ev, projet) { var p = ev && ev.extendedProperties && ev.extendedProperties.private; return !!projet && !!p && !!p.matrice_project_id && p.matrice_project_id !== projet; }
function lister_(id, tmin, tmax) {
  var out = [], token;
  do {
    var r = Calendar.Events.list(id, { privateExtendedProperty: 'matrice=1', singleEvents: true, showDeleted: false, timeMin: tmin, timeMax: tmax, maxResults: 2500, pageToken: token });
    (r.items || []).forEach(function (ev) { if (marque_(ev)) out.push({ id: ev.id, summary: ev.summary, start: ev.start, end: ev.end, colorId: ev.colorId, status: ev.status, extendedProperties: ev.extendedProperties }); });
    token = r.nextPageToken;
  } while (token);
  return { ok: true, events: out };
}
/** chaque opération est contrôlée : on ne modifie ni ne supprime un événement sans la marque MATRICE ; erreurs rendues une par une */
function appliquer_(id, b) {
  var res = { ok: true, crees: [], modifies: [], supprimes: [], erreurs: [] };
  (b.creer || []).forEach(function (c) {
    try { if (!marque_(c.evenement)) throw new Error('marque MATRICE absente'); var ev = Calendar.Events.insert(c.evenement, id, { sendUpdates: 'none' }); res.crees.push({ show_id: c.show_id, event_id: ev.id }); }
    catch (err) { res.erreurs.push({ show_id: c.show_id, error: String(err && err.message || err) }); }
  });
  (b.modifier || []).forEach(function (m) {
    try { var cur = Calendar.Events.get(id, m.event_id); if (!marque_(cur)) throw new Error('événement non créé par MATRICE : laissé intact');
      if (autreProjet_(cur, b.projet)) throw new Error('événement d’un autre projet : laissé intact');
      Calendar.Events.patch(m.evenement, id, m.event_id, { sendUpdates: 'none' }); res.modifies.push({ show_id: m.show_id, event_id: m.event_id }); }
    catch (err) { res.erreurs.push({ show_id: m.show_id, error: String(err && err.message || err) }); }
  });
  (b.supprimer || []).forEach(function (s) {
    try { var cur = Calendar.Events.get(id, s.event_id); if (!marque_(cur)) throw new Error('événement non créé par MATRICE : laissé intact');
      if (autreProjet_(cur, b.projet)) throw new Error('événement d’un autre projet : laissé intact');
      Calendar.Events.remove(id, s.event_id, { sendUpdates: 'none' }); res.supprimes.push({ show_id: s.show_id, event_id: s.event_id }); }
    catch (err) { var code = String(err && err.message || err); if (/404|410|deleted/i.test(code)) res.supprimes.push({ show_id: s.show_id, event_id: s.event_id }); else res.erreurs.push({ show_id: s.show_id, error: code }); }
  });
  return res;
}

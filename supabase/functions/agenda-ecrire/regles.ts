// Écriture des dates dans les agendas Google des artistes (chantier v2, §20 à §22) — règles sans réseau ni base, testées par
// tests/static/agenda-ecriture.mjs. Seule source de la règle : l'application affiche l'aperçu calculé ici (fonction agenda-ecrire).
//  - statuts écrits : Option (Festival, Salle) et Confirmé (Festival, Salle) SEULEMENT ; « Option Artiste » seulement si le réglage
//    agenda_option_artiste le demande (A24) ; jamais Intérêt, Confirmée Artiste, Sans Suite, Annulée, ni une date archivée ;
//  - journée entière (même si l'horaire est connu), titre « Option — Lieu — Ville » ; couleur Google la plus proche de celle de MATRICE ;
//  - aucune information financière, contractuelle ou personnelle ; aucun rappel, aucun invité (aucune notification) ;
//  - un événement MATRICE porte la marque privée matrice_show_id : seuls ces événements sont créés, modifiés, déplacés ou supprimés ;
//    les autres restent intacts ; un événement MATRICE supprimé dans Google alors que la date doit y être est recréé ; doublons supprimés.
//  - (A32, 04/12/2026) agenda partagé entre plusieurs projets : chaque événement porte aussi matrice_project_id ; une synchronisation ne
//    voit, ne modifie et ne supprime QUE les événements de son propre projet (un ancien événement sans cette marque : seulement si sa
//    date appartient au projet ou lui a déjà été liée).

export const STATUTS: Record<string, string> = { 'Option Festival': 'Option', 'Option Salle': 'Option', 'Confirmée Festival': 'Confirmé', 'Confirmée Salle': 'Confirmé' };
export const COULEURS_MATRICE: Record<string, string> = { 'Option Festival': '#4A86D4', 'Confirmée Festival': '#173E7A', 'Option Salle': '#5DBB6E', 'Confirmée Salle': '#1D6B3A', 'Option Artiste': '#9EA4AD' };
// palette des événements de Google Agenda (identifiants 1 à 11, API colors.get)
export const PALETTE_GOOGLE: Record<string, string> = { '1': '#a4bdfc', '2': '#7ae7bf', '3': '#dbadff', '4': '#ff887c', '5': '#fbd75b', '6': '#ffb878',
  '7': '#46d6db', '8': '#e1e1e1', '9': '#5484ed', '10': '#51b749', '11': '#dc2127' };
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function couleurProche(hex: string | undefined): string | null {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const c = rgb(hex); let best = '', d = Infinity;
  for (const [id, h] of Object.entries(PALETTE_GOOGLE)) { const x = rgb(h), e = (x[0] - c[0]) ** 2 + (x[1] - c[1]) ** 2 + (x[2] - c[2]) ** 2; if (e < d) { d = e; best = id; } }
  return best;
}
export type Show = { id: string; status?: string | null; date?: string | null; date_end?: string | null; venue?: string | null; city?: string | null; archived_at?: string | null };
export type Cfg = { option_artiste?: boolean };
export const libelleStatut = (st: string | null | undefined, cfg: Cfg = {}) => STATUTS[st || ''] || (cfg.option_artiste && st === 'Option Artiste' ? 'Option' : null);
const lendemain = (d: string) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const net = (s: string | null | undefined) => String(s ?? '').replace(/\*\*/g, '').replace(/\s*•\s*[A-Z/]{1,5}\s*$/, '').replace(/\s+/g, ' ').trim();

/** Événement voulu pour une date (null : ne doit pas apparaître dans l'agenda) */
export function evenementVoulu(s: Show, cfg: Cfg = {}, projet?: string) {
  const lib = libelleStatut(s.status, cfg);
  if (!lib || !s.date || s.archived_at) return null;
  const lieu = net(s.venue), ville = net(s.city);
  const summary = [lib, lieu || 'Lieu à préciser', ...(ville && ville.toLowerCase() !== lieu.toLowerCase() ? [ville] : [])].join(' — ');
  return { summary, start: { date: s.date }, end: { date: lendemain(s.date_end && s.date_end > s.date ? s.date_end : s.date) },
    colorId: couleurProche(COULEURS_MATRICE[s.status || '']) || undefined, transparency: 'transparent', visibility: 'default',
    description: 'Date gérée par MATRICE (L’ArtBoristerie) : toute modification se fait dans MATRICE.',
    reminders: { useDefault: false, overrides: [] }, extendedProperties: { private: { matrice: '1', matrice_show_id: s.id, ...(projet ? { matrice_project_id: projet } : {}) } } };
}
export const signature = (e: ReturnType<typeof evenementVoulu>) => e ? [e.summary, e.start.date, e.end.date, e.colorId || ''].join('|') : '';

export type Lien = { show_id: string; event_id: string; signature?: string | null };
export type GEvent = { id: string; summary?: string; start?: { date?: string }; end?: { date?: string }; colorId?: string; status?: string; extendedProperties?: { private?: Record<string, string> } };
/** Plan de synchronisation d'un agenda : shows = dates du projet ; liens = événements déjà créés ; google = événements MATRICE présents
 *  (marque matrice=1) — aucune autre entrée n'est jamais touchée. */
export function plan(shows: Show[], liens: Lien[], google: GEvent[], cfg: Cfg = {}, projet?: string) {
  // A32 : événements d'un autre projet (agenda partagé) écartés AVANT tout calcul : jamais modifiés ni supprimés
  const connus = new Set([...shows.map(s => s.id), ...liens.map(l => l.show_id)]);
  google = google.filter(g => { const p = g.extendedProperties?.private || {}; return p.matrice_project_id ? !projet || p.matrice_project_id === projet : !projet || connus.has(p.matrice_show_id || ''); });
  const out = { creer: [] as any[], modifier: [] as any[], supprimer: [] as any[], recreer: [] as any[], inchanges: 0 };
  const parShow = new Map<string, GEvent[]>();
  for (const g of google) { if (g.status === 'cancelled') continue; const k = g.extendedProperties?.private?.matrice_show_id; if (!k || g.extendedProperties?.private?.matrice !== '1') continue; (parShow.get(k) || parShow.set(k, []).get(k)!).push(g); }
  const voulus = new Map(shows.map(s => [s.id, evenementVoulu(s, cfg, projet)]));
  for (const [id, ev] of voulus) {
    const presents = parShow.get(id) || [], lien = liens.find(l => l.show_id === id);
    if (!ev) { for (const g of presents) out.supprimer.push({ show_id: id, event_id: g.id, motif: 'statut exclu, date annulée ou archivée' }); continue; }
    const garde = presents.find(g => g.id === lien?.event_id) || presents[0];
    for (const g of presents) if (g !== garde) out.supprimer.push({ show_id: id, event_id: g.id, motif: 'doublon' });
    if (!garde) { (lien ? out.recreer : out.creer).push({ show_id: id, evenement: ev, signature: signature(ev) }); continue; }
    const actuel = [garde.summary || '', garde.start?.date || '', garde.end?.date || '', garde.colorId || ''].join('|');
    if (actuel !== signature(ev)) out.modifier.push({ show_id: id, event_id: garde.id, evenement: ev, signature: signature(ev), avant: actuel, deplace: garde.start?.date !== ev.start.date });
    else out.inchanges++;
  }
  // événements MATRICE d'une date supprimée de MATRICE (absente de la liste) : supprimés
  for (const [id, gs] of parShow) if (!voulus.has(id)) for (const g of gs) out.supprimer.push({ show_id: id, event_id: g.id, motif: 'date supprimée de MATRICE' });
  return out;
}

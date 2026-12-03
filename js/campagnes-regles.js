/**
 * 📣 Campagnes Brevo — chantier v2, §41 à §47 (module pur : tests/static/campagnes-regles.mjs). Écran : js/campagnes.js ;
 * fonction serveur brevo-campagnes (Brevo reste le SEUL moteur de diffusion ; aucune diffusion par MATRICE).
 *  - sélection des destinataires depuis le répertoire : fonctions, types (étiquettes) de structures, localisation, jauges, configuration
 *    des lieux, projets, statuts de suivi, sélection manuelle ; inclusion / exclusion ; UNE adresse = UN envoi ; exclusions expliquées ;
 *    un contact sans adresse, hors prospection ou exclu à la main n'est jamais retenu (règles déjà décidées) ; les désabonnements
 *    sont appliqués par Brevo lui-même (contact « blacklisté » jamais servi) et décomptés par la fonction serveur ;
 *  - éditeur par blocs (texte, image, bouton, colonnes, séparateur, logo, réseaux sociaux, variables) pour les NOUVELLES lettres ;
 *    un modèle Brevo existant n'est jamais converti ni écrasé : il est copié tel quel dans la campagne (templateId) et se modifie dans
 *    l'éditeur de Brevo (aucune intégration officielle de cet éditeur dans une autre application) ou en HTML sur une COPIE.
 */
const low = s => String(s || '').trim().toLowerCase();
const MAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

/** Destinataires d'une sélection. crit = {fonctions, tags, departements, regions, jaugeMin, jaugeMax, configurations, projets, statutsSuivi,
 *  inclure:[contact_id], exclure:[contact_id], exclureTags} ; d = {contacts, structures, liens, prospects, salles}. */
export function destinataires(crit = {}, d = {}){
  const parStruct = new Map((d.structures || []).map(s => [s.id, s])), liens = d.liens || [], exclus = [], vus = new Map(), retenus = [];
  const sallesDe = sid => (d.salles || []).filter(e => e.structure_id === sid);
  const structOk = s => !!s && !s.inactive_at
    && (!(crit.tags || []).length || (s.tags || []).some(t => crit.tags.includes(t)))
    && !(crit.exclureTags || []).some(t => (s.tags || []).includes(t))
    && (!(crit.departements || []).length || crit.departements.includes(s.department_code))
    && (!(crit.regions || []).length || crit.regions.includes(s.region))
    && (crit.jaugeMin == null || Math.max(Number(s.capacity_1) || 0, ...sallesDe(s.id).map(e => Number(e.capacity) || 0)) >= crit.jaugeMin)
    && (crit.jaugeMax == null || Math.max(Number(s.capacity_1) || 0, ...sallesDe(s.id).map(e => Number(e.capacity) || 0)) <= crit.jaugeMax)
    && (!(crit.configurations || []).length || sallesDe(s.id).some(e => crit.configurations.includes(e.configuration)))
    && (!(crit.projets || []).length && !(crit.statutsSuivi || []).length || (d.prospects || []).some(p => p.structure_id === s.id
      && (!(crit.projets || []).length || (p.project_ids || [p.project_id]).some(x => crit.projets.includes(x))) && (!(crit.statutsSuivi || []).length || crit.statutsSuivi.includes(p.status))));
  const filtreStructure = ['tags', 'departements', 'regions', 'configurations', 'projets', 'statutsSuivi'].some(k => (crit[k] || []).length) || crit.jaugeMin != null || crit.jaugeMax != null;
  for (const c of d.contacts || []){
    const manuel = (crit.inclure || []).includes(c.id);
    const why = (crit.exclure || []).includes(c.id) ? 'exclu de cette sélection'
      : c.hors_prospection_at || c.prospection_exclue_at ? 'hors prospection' : null;
    const ls = liens.filter(l => l.contact_id === c.id), structs = ls.map(l => parStruct.get(l.structure_id)).filter(Boolean);
    const fonctionOk = !(crit.fonctions || []).length || [...(c.roles || []), ...ls.map(l => l.role).filter(Boolean)].some(r => crit.fonctions.includes(r));
    const structureOk = !filtreStructure || structs.some(structOk);
    if (!manuel && !(fonctionOk && structureOk)) continue;
    const mails = [c.email, c.email_2].map(low).filter(Boolean);
    if (why){ exclus.push({contact_id: c.id, motif: why}); continue; }
    if (!mails.length){ exclus.push({contact_id: c.id, motif: 'aucune adresse'}); continue; }
    const m = mails.find(x => MAIL.test(x)); if (!m){ exclus.push({contact_id: c.id, motif: 'adresse invalide'}); continue; }
    if (vus.has(m)){ exclus.push({contact_id: c.id, motif: 'même adresse qu’un autre contact (un seul envoi)'}); continue; }
    vus.set(m, c.id); retenus.push({contact_id: c.id, email: m, prenom: c.first_name || '', nom: c.last_name || ''});
  }
  const motifs = {}; for (const e of exclus) motifs[e.motif] = (motifs[e.motif] || 0) + 1;
  return {retenus, exclus, motifs, total: retenus.length};
}

/* ───────── éditeur par blocs (nouvelles lettres) : HTML en tableaux, compatible avec les messageries ───────── */
export const BLOCS = [['texte', 'Texte'], ['image', 'Image'], ['bouton', 'Bouton'], ['colonnes', 'Deux colonnes'], ['separateur', 'Séparateur'], ['logo', 'Logo'], ['reseaux', 'Réseaux sociaux']];
const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const lien = u => /^(https?:|mailto:|\{\{)/i.test(String(u || '')) ? String(u) : 'https://' + String(u || '').replace(/^\/+/, '');
/** Variables Brevo : {{ contact.PRENOM }} — seuls les noms en majuscules, chiffres et _ sont admis */
export const variable = nom => /^[A-Z0-9_]+$/.test(nom) ? `{{ contact.${nom} }}` : '';
export function blocHTML(b){
  switch (b.type){
    case 'texte': return `<tr><td style="padding:12px 24px;font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16213A">${b.html || ''}</td></tr>`;
    case 'image': return `<tr><td style="padding:12px 24px" align="center">${b.lien ? `<a href="${e(lien(b.lien))}">` : ''}<img src="${e(b.src)}" alt="${e(b.alt || '')}" width="552" style="display:block;max-width:100%;height:auto;border:0">${b.lien ? '</a>' : ''}</td></tr>`;
    case 'logo': return `<tr><td style="padding:16px 24px" align="center"><img src="${e(b.src)}" alt="${e(b.alt || 'Logo')}" width="${Number(b.largeur) || 180}" style="display:block;height:auto;border:0"></td></tr>`;
    case 'bouton': return `<tr><td style="padding:16px 24px" align="center"><a href="${e(lien(b.lien))}" style="display:inline-block;background:${/^#[0-9a-f]{6}$/i.test(b.couleur || '') ? b.couleur : '#283C63'};color:#FFFFFF;font-family:Arial,sans-serif;font-size:15px;text-decoration:none;padding:12px 24px;border-radius:6px">${e(b.texte || 'En savoir plus')}</a></td></tr>`;
    case 'separateur': return '<tr><td style="padding:8px 24px"><hr style="border:0;border-top:1px solid #DCE1E8;margin:0"></td></tr>';
    case 'colonnes': return `<tr><td style="padding:12px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="50%" valign="top" style="padding-right:8px;font-family:Arial,sans-serif;font-size:14px;color:#16213A">${b.gauche || ''}</td><td width="50%" valign="top" style="padding-left:8px;font-family:Arial,sans-serif;font-size:14px;color:#16213A">${b.droite || ''}</td></tr></table></td></tr>`;
    case 'reseaux': return `<tr><td style="padding:12px 24px;font-family:Arial,sans-serif;font-size:13px" align="center">${(b.liens || []).filter(x => x.url).map(x => `<a href="${e(lien(x.url))}" style="color:#283C63;margin:0 8px">${e(x.nom)}</a>`).join(' ')}</td></tr>`;
    default: return '';
  }
}
export const lettreHTML = blocs => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#EEF1F5"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF1F5"><tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF">${(blocs || []).map(blocHTML).join('')}</table></td></tr></table></body></html>`;
export const deplacer = (blocs, i, sens) => { const a = [...blocs], j = i + sens; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; };

/** Statuts Brevo des campagnes et actions permises (envoi : seulement après validation, jamais en mode essai) */
export const STATUTS_CAMPAGNE = {draft: 'Brouillon', queued: 'Programmée', suspended: 'Suspendue', in_process: 'En cours d’envoi', sent: 'Envoyée', archive: 'Archivée'};
export const actionsPermises = (statut, {essai = false} = {}) => ({modifier: ['draft', 'suspended'].includes(statut), programmer: ['draft', 'suspended'].includes(statut),
  annuler: statut === 'queued', test: ['draft', 'suspended', 'queued'].includes(statut), envoyer: ['draft', 'suspended'].includes(statut) && !essai, dupliquer: true});
/** Indicateurs d'une campagne (globalStats Brevo) */
export function indicateurs(s = {}){
  const envoyes = Number(s.sent) || 0, delivres = Number(s.delivered) || 0, pct = (n, d) => d ? Math.round(n / d * 1000) / 10 : null;
  return {envoyes, delivres, delivrabilite: pct(delivres, envoyes), ouvertures: Number(s.uniqueViews) || 0, tauxOuverture: pct(Number(s.uniqueViews) || 0, delivres),
    clics: Number(s.uniqueClicks) || 0, tauxClic: pct(Number(s.uniqueClicks) || 0, delivres), desabonnements: Number(s.unsubscriptions) || 0,
    erreurs: (Number(s.hardBounces) || 0) + (Number(s.softBounces) || 0), plaintes: Number(s.complaints) || 0};
}

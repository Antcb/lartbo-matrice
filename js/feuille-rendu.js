/**
 * 🗺️ Rendu d'une feuille de route (Tour Management, chantier v2 §52, §61) : même présentation dans l'application (aperçu,
 * impression) et sur la page de consultation route.html. Module sans dépendance à l'application (utilisable hors connexion).
 */
import { CHAMBRES, MOMENTS, PRISES, labelDe } from './tournees-regles.js';
import { esc, eur2, fmtShort } from './utils.js';

/** Rendu HTML d'une feuille de route (aperçu, impression, page publique : même présentation) */
export function feuilleHTML(f){
  const li = (k, v) => v ? `<li><b>${esc(k)}</b> ${esc(v)}</li>` : '';
  return `<h2 class="m0">${esc(f.tournee || '')} · ${esc(f.pour || '')}</h2>${(f.jours || []).map(j => `<article class="fdr-jour" data-fdr-date="${j.date}"><h3>${esc(fmtShort(j.date))}${j.titre ? ' · ' + esc(j.titre) : ''}</h3>
    ${j.concert ? `<p class="m0">${esc(j.concert.artiste || '')} · ${esc(j.concert.salle || '')}${j.concert.ville ? ' (' + esc(j.concert.ville) + ')' : ''}</p>` : ''}
    ${j.lieu ? `<p class="m0">${esc(j.lieu.nom || '')}${j.lieu.adresse ? ' · ' + esc(j.lieu.adresse) : ''}${j.lieu.liens ? ` · <a href="${esc(j.lieu.liens.apple)}" target="_blank" rel="noopener">Plans</a> · <a href="${esc(j.lieu.liens.google)}" target="_blank" rel="noopener">Google Maps</a> · <a href="${esc(j.lieu.liens.waze)}" target="_blank" rel="noopener">Waze</a>` : ''}</p>` : ''}
    ${j.planning?.length ? `<table class="fdr-planning"><tbody>${j.planning.map(e => `<tr><td class="nowrap">${esc(e.debut)}${e.fin ? '–' + esc(e.fin) : ''}${e.tz ? ' ' + esc(e.tz) : ''}</td><td><b>${esc(e.nom)}</b>${e.lieu ? ' · ' + esc(e.lieu) : ''}${e.consignes ? `<br><span class="small">${esc(e.consignes)}</span>` : ''}${e.contacts?.length ? `<br><span class="small">Contacts : ${e.contacts.map(c => `${esc(c.nom)}${c.fonction ? ' (' + esc(c.fonction) + ')' : ''}${c.telephone ? ` <a href="tel:${esc(c.telephone)}">${esc(c.telephone)}</a>` : ''}`).join(' · ')}</span>` : ''}${e.documents?.length ? `<br><span class="small">Documents : ${esc(e.documents.join(', '))}</span>` : ''}</td></tr>`).join('')}</tbody></table>` : ''}
    ${j.transports?.length ? `<h4>Transports</h4><ul>${j.transports.map(x => `<li>${esc(x.heure_depart)} ${esc(x.depart || '')} → ${esc(x.heure_arrivee || '')} ${esc(x.arrivee || '')}${x.etapes?.length ? ' · via ' + esc(x.etapes.map(e => e.lieu + (e.heure ? ' (' + e.heure + ')' : '')).join(', ')) : ''}${x.reference ? ' · ' + esc(x.reference) : ''}${x.chauffeur ? ' · chauffeur ' + esc(x.chauffeur) : ''}${x.passagers?.length ? ' · ' + esc(x.passagers.join(', ')) : ''}${x.cout != null ? ' · ' + esc(eur2(x.cout)) : ''}</li>`).join('')}</ul>` : ''}
    ${j.acces ? `<h4>Stationnement et livraison</h4><p>${esc(j.acces)}</p>` : ''}${j.technique ? `<h4>Technique</h4><p>${esc(j.technique)}</p>` : ''}
    ${j.repas?.length ? `<h4>Repas</h4><ul>${j.repas.map(r => `<li>${esc(labelDe(MOMENTS, r.moment))} : ${esc(labelDe(PRISES, r.prise))}${r.personne ? ' · ' + esc(r.personne) : ''}${r.montant != null ? ' · ' + esc(eur2(r.montant)) : ''}</li>`).join('')}</ul>` : ''}
    ${j.hebergement?.length ? `<h4>Hébergement</h4><ul>${j.hebergement.map(h => `<li><b>${esc(h.nom)}</b>${h.adresse ? ' · ' + esc(h.adresse) : ''}${h.telephone ? ' · ' + esc(h.telephone) : ''}${h.chambres?.length ? ' · ' + esc(h.chambres.map(c => `${labelDe(CHAMBRES, c.type)}${c.numero ? ' n° ' + c.numero : ''} : ${c.occupants.join(', ')}`).join(' ; ')) : ''}<ul>${li('Petit-déjeuner', h.petit_dejeuner)}${li('Parking', h.parking)}${li('Infos', h.infos)}${li('Documents', h.documents?.join(', '))}</ul></li>`).join('')}</ul>` : ''}
    ${j.contacts_locaux?.length ? `<h4>Contacts sur place</h4><ul>${j.contacts_locaux.map(c => `<li>${esc(c.nom)}${c.fonction ? ' (' + esc(c.fonction) + ')' : ''} ${c.telephone ? `<a href="tel:${esc(c.telephone)}">${esc(c.telephone)}</a>` : ''}</li>`).join('')}</ul>` : ''}
    ${j.documents?.length ? `<h4>Documents utiles</h4><ul>${j.documents.map(d => `<li>${esc(d)}</li>`).join('')}</ul><p class="small">Documents disponibles auprès de la production.</p>` : ''}
    ${j.consignes ? `<h4>Consignes</h4><p>${esc(j.consignes)}</p>` : ''}${j.suivant ? `<p class="small">Ensuite : ${esc(fmtShort(j.suivant.date))} · ${esc(j.suivant.lieu || '')}${j.suivant.ville ? ' (' + esc(j.suivant.ville) + ')' : ''}</p>` : ''}
    ${j.finances ? `<p class="small">Cachet HT : ${esc(eur2(j.finances.cachet_ht))} · ${esc(j.finances.contrat || '')}</p>` : ''}</article>`).join('')}
    ${f.equipe?.length ? `<h3>Équipe</h3><ul>${f.equipe.map(m => `<li>${esc(m.nom)} — ${esc(m.fonctions.join(', '))} ${m.telephone ? `<a href="tel:${esc(m.telephone)}">${esc(m.telephone)}</a>` : ''}</li>`).join('')}</ul>` : ''}`;
}

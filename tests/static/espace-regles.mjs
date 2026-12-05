// Chantier v2, §64 à §68 : espaces individuels (js/espace-regles.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => 'data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/' + f, import.meta.url), 'utf8')
  .replace("from './tournees-regles.js'", `from '${'data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/tournees-regles.js', import.meta.url), 'utf8')).toString('base64')}'`)).toString('base64');
const E = await import(src('espace-regles.js'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const d = E.droitsCompte({postes: ['musicien']});
eq([d.feuilles, d.confirmees, d.options, d.interets, d.ndf, d.factures], [true, true, false, false, false, false], 'défaut prudent : ni intérêts, ni options, ni notes de frais');
eq(E.droitsCompte({postes: ['musicien']}, {musicien: {options: true}}).options, true, 'droits configurés par Anthony (Réglages)');
eq(E.droitsCompte({postes: ['musicien']}, {musicien: {options: true}}).feuilles, false, 'configuration du poste : remplace le défaut');
eq(E.droitsCompte({postes: ['musicien'], droits: {ajouts: ['ndf'], retraits: ['admin']}}).ndf, true, 'ajout individuel');
eq(E.droitsCompte({postes: ['musicien'], droits: {retraits: ['admin']}}).admin, false, 'retrait individuel');
eq(E.droitsCompte({postes: ['musicien', 'prestataire']}).factures, true, 'plusieurs postes : union');
const shows = [{id: 'a', status: 'Intérêt Salle'}, {id: 'b', status: 'Option Festival'}, {id: 'c', status: 'Confirmée Salle'}, {id: 'e', status: 'Confirmée Festival'}, {id: 'f', status: 'Annulée'}];
eq(E.datesVisibles(shows, d, new Set(['c'])).map(s => s.id), ['c'], 'dates concernées seulement, confirmées seulement');
eq(E.datesVisibles(shows, {...d, toutes_dates: true, options: true}).map(s => s.id), ['b', 'c', 'e'], 'toutes les dates, options comprises ; jamais une date annulée');
eq(E.conflitsDispo([{etat: 'indisponible', du: '2027-03-10', au: '2027-03-15', note: 'congés'}], [{date: '2027-03-13', quoi: 'Salle Exemple'}, {date: '2027-03-20'}]),
  [{date: '2027-03-13', quoi: 'Salle Exemple', note: 'congés'}], 'conflit signalé, rien de modifié');
eq([E.traitementModif('iban'), E.traitementModif('phone'), E.traitementModif('ssn')], ['a_valider', 'appliquee', 'a_valider'], 'modifications sensibles à valider');
eq(E.CHAMPS_MODIFIABLES.includes('payroll_id'), false, 'matricule de paie : tenu par l’équipe');
eq([E.transitionFacture('transmise', 'validee'), E.transitionFacture('refusee', 'reglee'), E.transitionFacture('validee', 'reglee')], [true, false, true], 'facture de prestataire');
eq(E.droitsCompte({postes: ['poste_inconnu']}).feuilles && !E.droitsCompte({postes: ['poste_inconnu']}).factures, true, 'poste inconnu : défaut prudent, comme la base');
// §6 risque 1 (05/12/2026) : la facture de prestataire S'AJOUTE au réel de la ligne (avant : 300 → 450, remplacé)
eq(E.reportAjoute(300, 450), 750, 'C1-1 : réel 300 € + facture 450 € HT = 750 € (avant v2_19 : 450 €, la pièce existante perdue)');
eq(E.reportAjoute(null, 450), 450, 'C1-2 : réel inconnu : la facture seule');
eq(E.reportAjoute(120.1, 0.2), 120.3, 'C1-3 : au centime');
eq(E.reportAjoute(300, null), 300, 'C1-4 : HT inconnu : rien ajouté, jamais 0 € inventé');
console.log(`espace-regles : ${n}/${n} essais passés`);

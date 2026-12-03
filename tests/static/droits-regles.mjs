// Chantier v2, §16–§17 : profils et droits, historique (js/droits-regles.js). Données FICTIVES.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const R = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../../js/droits-regles.js', import.meta.url), 'utf8')).toString('base64'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const P = k => R.PROFILS_TYPES.find(p => p.cle === k);
eq(R.peut(R.droitsEffectifs(null), 'salaries', 'suppression'), true, 'sans profil : tous les droits (aucune coupure)');
const b = R.droitsEffectifs(P('booking'));
eq([R.peut(b, 'booking', 'creation'), R.peut(b, 'booking', 'suppression'), R.peut(b, 'production'), R.peut(b, 'production', 'modification'), b.financier], [true, false, true, false, false], 'profil Booking');
eq(R.peut(R.droitsEffectifs(P('booking'), {ajouts: {booking: ['suppression']}}), 'booking', 'suppression'), true, 'ajout individuel');
eq(R.peut(R.droitsEffectifs(P('booking'), {retraits: {booking: ['consultation']}}), 'booking', 'creation'), false, 'sans consultation : aucune action');
eq(R.droitsEffectifs(P('production'), {financier: false}).financier, false, 'accès financier retiré');
eq(R.droitsEffectifs(P('artiste'), {projets: ['art-a']}).projets, ['art-a'], 'projets autorisés');
eq([R.vueVisible(R.droitsEffectifs(P('technicien')), 'tournees'), R.vueVisible(R.droitsEffectifs(P('technicien')), 'employees')], [true, false], 'onglets visibles selon les droits');
eq(R.peut(R.droitsEffectifs(P('consultation')), 'contacts', 'modification'), false, 'consultation seule');
eq(R.changements({fee_ht: 3000, venue: 'Salle', updated_at: 1}, {fee_ht: 3200, venue: 'Salle', updated_at: 2}), [{champ: 'fee_ht', avant: 3000, apres: 3200}], 'historique : champs modifiés seulement');
eq(R.changements({iban: 'FR76'}, {iban: 'FR77'}), [{champ: 'iban', avant: '•••', apres: '•••'}], 'valeur secrète masquée');
// (relecture B9) fonctions serveur qui agissent avec la clé de service : droits du profil vérifiés (même fonction SQL droit)
for (const [f, mod] of [['pennylane', 'finances'], ['brevo-campagnes', 'communication'], ['agenda-ecrire', 'projets'], ['espace-inviter', 'espaces'], ['lire-piece', 'production']]){
  const src = readFileSync(new URL(`../../supabase/functions/${f}/index.ts`, import.meta.url), 'utf8');
  eq([/const peut = async/.test(src), src.includes(`p_module: '${mod}'`)], [true, true], `${f} : droit « ${mod} » vérifié par la fonction serveur`);
}
console.log(`droits-regles : ${n}/${n} essais passés`);

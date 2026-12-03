-- Chantier v2 (A1 / A2, décision d'Anthony du 03/12/2026) : « toutes les factures émises par L'ArtBoristerie à Ricardo Delgado de la
-- Obra sont en autoliquidation ». À APPLIQUER SEULEMENT après le feu vert de mise en production (après la migration v2_02).
-- Effet : RÈGLE GÉNÉRALE pour les factures PAS ENCORE émises (émetteur L'ArtBoristerie → structure administrative qui représente
-- Ricardo Delgado de la Obra). AUCUNE facture émise n'est modifiée : sur une facture émise, la règle n'est qu'une suggestion,
-- confirmée par le client RÉEL relevé dans Pennylane (invoiced_customer_id = structures.pennylane_id), puis qualifiée une par une
-- par « Déverrouiller pour corriger » (motif) après validation.
-- Destinataire : structure 96a98454-82ad-45c0-b849-ffd8bea7db9d (« The Locos », Espagne), structure administrative du projet The Locos.
-- ⚠ À confirmer par Anthony : cette fiche ne porte ni nom légal ni n° de TVA intracommunautaire (champ admin vide) ; l'autoliquidation
--   d'une prestation intracommunautaire suppose le n° de TVA du client sur la facture.
begin;
insert into public.settings (key, value) values ('vat_rules', jsonb_build_object('regles', jsonb_build_array(jsonb_build_object(
  'emetteur', 'artbo', 'destinataire', '96a98454-82ad-45c0-b849-ffd8bea7db9d', 'nature', '*', 'regime', 'autoliquidation',
  'note', 'Factures de L''ArtBoristerie à Ricardo Delgado de la Obra (décision du 03/12/2026)')), 'historique', '[]'::jsonb))
on conflict (key) do nothing;   -- règles déjà créées depuis l'application : rien n'est écrasé (ajouter la règle depuis Réglages)
commit;

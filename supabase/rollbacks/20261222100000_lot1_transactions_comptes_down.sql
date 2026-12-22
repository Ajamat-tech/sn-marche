-- Retour arrière A5 : retire uniquement les deux fonctions transactionnelles.
-- Aucune table ni donnée n'est supprimée.

begin;

drop function if exists public.supprimer_compte_partenaire(uuid, text);
drop function if exists public.creer_organisation_proprietaire(text, text, text, text, text, text, text, text, jsonb, text, text, text, text);

commit;

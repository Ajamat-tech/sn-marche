-- Phase 2 : renommage de la plateforme en SN Marché.
-- La boutique historique `maison-casa` conserve son identifiant technique.
update public.plateforme_configuration
set nom_plateforme = 'SN Marché', updated_at = now()
where id = 1;

alter table public.plateforme_configuration
  alter column nom_plateforme set default 'SN Marché'::text;

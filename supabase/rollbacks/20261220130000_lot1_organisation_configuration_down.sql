-- Rollback de 20261220130000_lot1_organisation_configuration.sql.
-- Supprime la table et les éventuelles valeurs de configuration.
begin;

drop table if exists public.organisation_configuration;

commit;

-- Rollback complet de 20261206000000_lot1_baseline_schema.sql.
-- À n'exécuter que sur une base créée par cette baseline ou après sauvegarde :
-- supprime tous les objets du schéma public (y compris les objets créés par les
-- migrations suivantes). Les schémas auth et storage ne sont pas modifiés.
begin;

drop schema public cascade;
create schema public;

grant usage on schema public to anon, authenticated, service_role;

alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public grant all on tables to postgres;
alter default privileges for role postgres in schema public grant all on sequences to postgres;
alter default privileges for role postgres in schema public grant execute on functions to postgres;
alter default privileges for role postgres in schema public grant all on tables to service_role;
alter default privileges for role postgres in schema public grant all on sequences to service_role;
alter default privileges for role postgres in schema public grant execute on functions to service_role;

commit;

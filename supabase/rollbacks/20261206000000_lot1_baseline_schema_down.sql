-- Rollback complet de 20261206000000_lot1_baseline_schema.sql.
-- À n'exécuter que sur une base créée par cette baseline ou après sauvegarde :
-- supprime tous les objets du schéma public (y compris les objets créés par les
-- migrations suivantes). Les schémas auth et storage ne sont pas modifiés.
-- Garde : refuse si public contient des objets, sauf autorisation explicite par
-- app.rollback_baseline=autorise. Ce verrou est une sécurité anti-erreur, pas une
-- frontière de privilèges : un rôle autorisé à exécuter ce script peut le contourner.
-- Contournement documenté : PGOPTIONS='-c app.rollback_baseline=autorise' psql ...
begin;

do $garde$
begin
  if current_setting('app.rollback_baseline', true) = 'autorise' then
    raise notice 'ROLLBACK_BASELINE_AUTORISE: app.rollback_baseline=autorise';
    return;
  end if;

  if exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
  ) or exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  ) or exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
  ) then
    raise exception 'ROLLBACK_BASELINE_REFUSE: le schéma public contient des objets ; sauvegarder puis confirmer avec PGOPTIONS=''-c app.rollback_baseline=autorise''';
  end if;
end
$garde$;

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

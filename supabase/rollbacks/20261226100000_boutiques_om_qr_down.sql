-- Rollback de 20261226100000_boutiques_om_qr.sql.
-- Retire la colonne : noter d'abord les QR codes enregistrés. Les fichiers du stockage ne sont pas supprimés.
begin;

drop index if exists public.boutiques_om_qr_unique;
alter table public.boutiques drop constraint if exists boutiques_om_qr_ck;
alter table public.boutiques drop column if exists om_qr_path;

commit;

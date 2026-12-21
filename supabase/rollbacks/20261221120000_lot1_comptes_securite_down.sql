-- Rollback de 20261221120000_lot1_comptes_securite.sql.
-- Supprime le trigger, sa fonction et les colonnes de sécurité des comptes.
begin;

drop trigger if exists trg_comptes_securite on public.comptes;
drop function if exists public.comptes_securite();
alter table public.comptes drop column if exists token_version;
alter table public.comptes drop column if exists pin_a_changer;

commit;

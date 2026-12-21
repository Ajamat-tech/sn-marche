-- Rollback de 20261220120000_lot1_journal_organisation.sql.
-- La colonne organisation_id et son index sont supprimés ; le trigger append-only
-- journal_no_update n'est pas modifié. La reprise des valeurs est perdue.
begin;

drop index if exists public.journal_organisation_idx;
alter table public.journal drop column if exists organisation_id;

commit;

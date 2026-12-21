-- Lot 1 étape 3 — D10 : journal par organisation.
-- Le trigger append-only journal_no_update est désactivé uniquement le temps de la
-- reprise des lignes existantes, puis réactivé dans la même transaction.
-- Retour arrière : supabase/rollbacks/20261220120000_lot1_journal_organisation_down.sql

begin;

do $do$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'journal'
      and column_name = 'organisation_id'
  ) then
    alter table public.journal add column organisation_id uuid;
  end if;
end
$do$;

do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'journal_no_update'
      and tgrelid = 'public.journal'::regclass
      and not tgisinternal
  ) then
    raise exception 'JOURNAL_TRIGGER_MISSING: journal_no_update introuvable';
  end if;
end
$do$;

alter table public.journal disable trigger journal_no_update;

update public.journal j
set organisation_id = b.organisation_id
from public.boutiques b
where j.boutique_id = b.id
  and j.organisation_id is null;

alter table public.journal enable trigger journal_no_update;

create index if not exists journal_organisation_idx
  on public.journal (organisation_id, created_at desc);

commit;

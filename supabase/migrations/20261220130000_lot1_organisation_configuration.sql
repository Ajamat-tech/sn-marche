-- Lot 1 étape 3 — configuration clé/valeur par organisation.
-- Aucune ligne n'est insérée : une clé absente signifie que le module est actif ;
-- une clé n'existe que pour désactiver explicitement un module (`{"actif": false}`) ;
-- `{"actif": true}` équivaut à son absence.
-- Retour arrière : supabase/rollbacks/20261220130000_lot1_organisation_configuration_down.sql

begin;

create table if not exists public.organisation_configuration (
    organisation_id uuid not null,
    cle text not null,
    valeur jsonb not null,
    created_at timestamp with time zone default now() not null,
    updated_at timestamp with time zone default now() not null
);

do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'organisation_configuration_pkey'
      and conrelid = 'public.organisation_configuration'::regclass
  ) then
    alter table public.organisation_configuration
      add constraint organisation_configuration_pkey
      primary key (organisation_id, cle);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'organisation_configuration_organisation_id_fkey'
      and conrelid = 'public.organisation_configuration'::regclass
  ) then
    alter table public.organisation_configuration
      add constraint organisation_configuration_organisation_id_fkey
      foreign key (organisation_id) references public.organisations(id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'organisation_configuration_cle_check'
      and conrelid = 'public.organisation_configuration'::regclass
  ) then
    alter table public.organisation_configuration
      add constraint organisation_configuration_cle_check
      check (char_length(cle) >= 1 and char_length(cle) <= 100);
  end if;
end
$do$;

alter table public.organisation_configuration enable row level security;

revoke all on public.organisation_configuration from public, anon, authenticated;
grant all on public.organisation_configuration to service_role;

commit;

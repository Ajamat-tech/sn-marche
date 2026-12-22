-- Lot 1 étape 3 — D1/D2 : identité partenaire par compte et rôles cibles.
-- La table est vide avant migration (D2) : le renommage de user_id vers compte_id
-- ne perd aucune donnée et la clé étrangère est repointée vers comptes(id).
-- Retour arrière : supabase/rollbacks/20261220110000_lot1_membres_organisation_down.sql

begin;

do $do$
begin
  if exists (select 1 from public.membres_organisation) then
    raise exception 'MEMBRES_ORGANISATION_NON_VIDE: migration D1/D2 attend une table vide';
  end if;
end
$do$;

do $do$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'membres_organisation'
      and column_name = 'user_id'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'membres_organisation'
      and column_name = 'compte_id'
  ) then
    alter table public.membres_organisation rename column user_id to compte_id;
  elsif not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'membres_organisation'
      and column_name = 'compte_id'
  ) then
    alter table public.membres_organisation add column compte_id uuid;
  end if;
end
$do$;

alter table public.membres_organisation alter column compte_id set not null;

alter table public.membres_organisation drop constraint if exists membres_organisation_user_id_fkey;
alter table public.membres_organisation drop constraint if exists membres_organisation_organisation_id_user_id_key;
alter table public.membres_organisation drop constraint if exists membres_organisation_role_check;

do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'membres_organisation_compte_id_fkey'
      and conrelid = 'public.membres_organisation'::regclass
  ) then
    alter table public.membres_organisation
      add constraint membres_organisation_compte_id_fkey
      foreign key (compte_id) references public.comptes(id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'membres_organisation_organisation_id_compte_id_key'
      and conrelid = 'public.membres_organisation'::regclass
  ) then
    alter table public.membres_organisation
      add constraint membres_organisation_organisation_id_compte_id_key
      unique (organisation_id, compte_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'membres_organisation_role_check'
      and conrelid = 'public.membres_organisation'::regclass
  ) then
    alter table public.membres_organisation
      add constraint membres_organisation_role_check
      check (role = any (array[
        'proprietaire'::text,
        'responsable'::text,
        'acquisition'::text,
        'catalogue'::text,
        'relation'::text,
        'logistique'::text,
        'finance'::text,
        'lecture'::text
      ]));
  end if;
end
$do$;

create index if not exists membres_organisation_compte_idx
  on public.membres_organisation (compte_id);

alter table public.membres_organisation enable row level security;

revoke all on public.membres_organisation from public, anon, authenticated;
grant all on public.membres_organisation to service_role;

commit;

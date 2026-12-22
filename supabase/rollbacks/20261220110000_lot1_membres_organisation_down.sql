-- Rollback de 20261220110000_lot1_membres_organisation.sql.
-- À exécuter uniquement si la table est vide : les identités compte_id ne sont pas
-- convertibles automatiquement en auth.users et aucune correspondance n'est créée (D1).
begin;

do $do$
begin
  if exists (select 1 from public.membres_organisation) then
    raise exception 'MEMBRES_ORGANISATION_NON_VIDE: rollback impossible sans conversion explicite';
  end if;
end
$do$;

drop index if exists public.membres_organisation_compte_idx;

alter table public.membres_organisation drop constraint if exists membres_organisation_compte_id_fkey;
alter table public.membres_organisation drop constraint if exists membres_organisation_organisation_id_compte_id_key;
alter table public.membres_organisation drop constraint if exists membres_organisation_role_check;

alter table public.membres_organisation rename column compte_id to user_id;

alter table public.membres_organisation
  add constraint membres_organisation_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.membres_organisation
  add constraint membres_organisation_organisation_id_user_id_key
  unique (organisation_id, user_id);
alter table public.membres_organisation
  add constraint membres_organisation_role_check
  check (role = any (array[
    'proprietaire'::text,
    'gerant'::text,
    'operateur'::text,
    'stock_manager'::text,
    'support'::text,
    'logistique'::text,
    'superviseur'::text,
    'comptable'::text
  ]));

commit;

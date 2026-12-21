-- Lot 1 étape 4 — sécurité des comptes partenaires.
-- Ajoute le changement de PIN obligatoire et la révocation des jetons par version.
-- Retour arrière : supabase/rollbacks/20261221120000_lot1_comptes_securite_down.sql

begin;

alter table public.comptes
  add column if not exists pin_a_changer boolean not null default false;

alter table public.comptes
  add column if not exists token_version integer not null default 0;

create or replace function public.comptes_securite()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
begin
  if tg_op = 'INSERT' then
    if new.role = 'partner' then
      new.pin_a_changer := true;
    end if;
    return new;
  end if;

  if (new.pin_hash is distinct from old.pin_hash)
     or (old.actif is true and new.actif is false) then
    new.token_version := greatest(coalesce(new.token_version, old.token_version), old.token_version + 1);
  end if;

  return new;
end;
$function$;

revoke all on function public.comptes_securite() from public, anon, authenticated;
grant execute on function public.comptes_securite() to service_role;

do $do$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgname = 'trg_comptes_securite'
      and tgrelid = 'public.comptes'::regclass
      and not tgisinternal
  ) then
    create trigger trg_comptes_securite
      before insert or update on public.comptes
      for each row execute function public.comptes_securite();
  end if;
end
$do$;

commit;

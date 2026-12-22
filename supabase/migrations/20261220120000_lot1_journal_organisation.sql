-- Lot 1 étape 3 — D10 : journal par organisation.
-- Le trigger append-only journal_no_update est désactivé uniquement le temps de la
-- reprise des lignes existantes, puis réactivé dans la même transaction. Des
-- contrôles avant/après et une trace idempotente sont enregistrés.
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

create temp table journal_organisation_avant on commit drop as
select
  count(*)::bigint as lignes,
  count(*) filter (where j.organisation_id is not null)::bigint as rattachees,
  count(*) filter (where j.organisation_id is null and b.organisation_id is not null)::bigint as a_rattacher,
  0::bigint as modifiees,
  md5(coalesce(string_agg(md5((to_jsonb(j) - 'organisation_id')::text), '' order by j.id), '')) as empreinte
from public.journal j
left join public.boutiques b on b.id = j.boutique_id;

do $do$
declare
  v_modifiees bigint;
begin
  alter table public.journal disable trigger journal_no_update;

  update public.journal j
  set organisation_id = b.organisation_id
  from public.boutiques b
  where j.boutique_id = b.id
    and j.organisation_id is null;

  get diagnostics v_modifiees = row_count;

  alter table public.journal enable trigger journal_no_update;

  update journal_organisation_avant
  set modifiees = v_modifiees;
end
$do$;

do $do$
declare
  a record;
  v_lignes bigint;
  v_rattachees bigint;
  v_restantes bigint;
  v_empreinte text;
  v_trigger_actif boolean;
begin
  select * into strict a from journal_organisation_avant;

  select
    count(*),
    count(*) filter (where j.organisation_id is not null),
    md5(coalesce(string_agg(md5((to_jsonb(j) - 'organisation_id')::text), '' order by j.id), ''))
  into v_lignes, v_rattachees, v_empreinte
  from public.journal j;

  select count(*)
  into v_restantes
  from public.journal j
  join public.boutiques b on b.id = j.boutique_id
  where j.organisation_id is null
    and b.organisation_id is not null;

  select exists (
    select 1
    from pg_trigger
    where tgname = 'journal_no_update'
      and tgrelid = 'public.journal'::regclass
      and not tgisinternal
      and tgenabled <> 'D'
  ) into v_trigger_actif;

  if not v_trigger_actif then
    raise exception 'JOURNAL_CONTROLE_ECHEC: trigger journal_no_update inactif après reprise';
  end if;
  if v_lignes <> a.lignes then
    raise exception 'JOURNAL_CONTROLE_ECHEC: % lignes après reprise au lieu de %', v_lignes, a.lignes;
  end if;
  if v_empreinte <> a.empreinte then
    raise exception 'JOURNAL_CONTROLE_ECHEC: empreinte des lignes hors organisation_id modifiée';
  end if;
  if a.modifiees <> a.a_rattacher then
    raise exception 'JOURNAL_CONTROLE_ECHEC: % lignes reprises au lieu de % attendues', a.modifiees, a.a_rattacher;
  end if;
  if v_rattachees <> a.rattachees + a.modifiees then
    raise exception 'JOURNAL_CONTROLE_ECHEC: % lignes rattachées après reprise au lieu de %', v_rattachees, a.rattachees + a.modifiees;
  end if;
  if v_restantes <> 0 then
    raise exception 'JOURNAL_CONTROLE_ECHEC: % lignes rattachables restent sans organisation_id', v_restantes;
  end if;
end
$do$;

create index if not exists journal_organisation_idx
  on public.journal (organisation_id, created_at desc);

do $do$
declare
  a record;
  v_rattachees bigint;
begin
  select * into strict a from journal_organisation_avant;

  select count(*) filter (where organisation_id is not null)
  into v_rattachees
  from public.journal;

  if not exists (
    select 1
    from public.journal
    where action = 'migration.journal_organisation'
      and ressource = 'journal'
      and ressource_id = '20261220120000'
  ) then
    insert into public.journal (
      acteur_id, acteur_nom, acteur_role, action, ressource, ressource_id, avant, apres
    ) values (
      'migration:20261220120000',
      'Migration D10',
      'service_role',
      'migration.journal_organisation',
      'journal',
      '20261220120000',
      jsonb_build_object(
        'lignes', a.lignes,
        'rattachees', a.rattachees,
        'a_rattacher', a.a_rattacher,
        'empreinte_hors_organisation_id', a.empreinte
      ),
      jsonb_build_object(
        'lignes', a.lignes,
        'rattachees', v_rattachees,
        'modifiees', a.modifiees,
        'empreinte_hors_organisation_id', a.empreinte
      )
    );
  end if;
end
$do$;

commit;

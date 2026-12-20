-- Lot 1, étape 0 : socle multi-boutiques.
-- Migration additive et idempotente : reproduit l'état actuel de organisations,
-- membres_organisation, partenaires, plans_boutiques et de boutiques.organisation_id.
-- Aucune donnée existante n'est supprimée ni modifiée.
-- La contrainte de rôle de membres_organisation est volontairement conservée telle quelle :
-- sa réconciliation avec les 8 rôles de permissions.ts appartient à l'étape 3.

create table if not exists public.organisations (
  id uuid not null default gen_random_uuid(),
  nom text not null,
  type text not null,
  statut text not null default 'en_attente',
  telephone text,
  email text,
  adresse text,
  ville text,
  pays text not null default 'SN',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organisations_pkey primary key (id),
  constraint organisations_type_check check (type in ('partenaire', 'interne')),
  constraint organisations_statut_check check (statut in ('en_attente', 'actif', 'suspendu', 'refuse', 'archive'))
);

create table if not exists public.plans_boutiques (
  code text not null,
  nom text not null,
  commission_pct numeric(5,2) not null,
  abonnement_mensuel_xof integer not null default 0,
  devise text not null default 'XOF',
  fonctionnalites jsonb not null default '{}'::jsonb,
  actif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plans_boutiques_pkey primary key (code),
  constraint plans_boutiques_code_check check (code in ('starter', 'business', 'premium')),
  constraint plans_boutiques_commission_pct_check check (commission_pct >= 0 and commission_pct <= 100),
  constraint plans_boutiques_abonnement_mensuel_xof_check check (abonnement_mensuel_xof >= 0),
  constraint plans_boutiques_devise_check check (devise = 'XOF')
);

create table if not exists public.partenaires (
  organisation_id uuid not null,
  type_activite text,
  numero_identification text,
  commission_pct numeric(5,2) not null default 0,
  delai_preparation_minutes integer not null default 30,
  validation_at timestamptz,
  notes_internes text,
  constraint partenaires_pkey primary key (organisation_id),
  constraint partenaires_organisation_id_fkey foreign key (organisation_id) references public.organisations(id) on delete cascade,
  constraint partenaires_commission_pct_check check (commission_pct >= 0 and commission_pct <= 100),
  constraint partenaires_delai_preparation_minutes_check check (delai_preparation_minutes >= 0)
);

create table if not exists public.membres_organisation (
  id uuid not null default gen_random_uuid(),
  organisation_id uuid not null,
  user_id uuid not null,
  role text not null,
  actif boolean not null default true,
  created_at timestamptz not null default now(),
  constraint membres_organisation_pkey primary key (id),
  constraint membres_organisation_organisation_id_user_id_key unique (organisation_id, user_id),
  constraint membres_organisation_role_check check (role in ('proprietaire', 'gerant', 'operateur', 'stock_manager', 'support', 'logistique', 'superviseur', 'comptable')),
  constraint membres_organisation_organisation_id_fkey foreign key (organisation_id) references public.organisations(id) on delete cascade,
  constraint membres_organisation_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

do $$
begin
  if to_regclass('public.boutiques') is null then
    raise notice 'public.boutiques absente : boutiques.organisation_id non ajoutée';
    return;
  end if;

  alter table public.boutiques add column if not exists organisation_id uuid;

  if exists (select 1 from public.boutiques where organisation_id is null) then
    raise exception 'boutiques.organisation_id contient des valeurs nulles';
  end if;

  alter table public.boutiques alter column organisation_id set not null;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.boutiques'::regclass
      and conname = 'boutiques_organisation_id_fkey'
  ) then
    alter table public.boutiques
      add constraint boutiques_organisation_id_fkey
      foreign key (organisation_id) references public.organisations(id);
  end if;

  create index if not exists boutiques_organisation_idx
    on public.boutiques (organisation_id);
end $$;

alter table public.organisations enable row level security;
alter table public.plans_boutiques enable row level security;
alter table public.partenaires enable row level security;
alter table public.membres_organisation enable row level security;

revoke all on public.organisations from public, anon, authenticated;
revoke all on public.plans_boutiques from public, anon, authenticated;
revoke all on public.partenaires from public, anon, authenticated;
revoke all on public.membres_organisation from public, anon, authenticated;

grant all on public.organisations to service_role;
grant all on public.plans_boutiques to service_role;
grant all on public.partenaires to service_role;
grant all on public.membres_organisation to service_role;

-- Retour arrière (uniquement si ces objets ont été créés par cette migration et
-- qu'aucune donnée métier ne doit être conservée ; sur la base live, la migration est un no-op) :
--   drop index if exists public.boutiques_organisation_idx;
--   alter table public.boutiques drop constraint if exists boutiques_organisation_id_fkey;
--   alter table public.boutiques drop column if exists organisation_id;
--   drop table if exists public.membres_organisation;
--   drop table if exists public.partenaires;
--   drop table if exists public.plans_boutiques;
--   drop table if exists public.organisations;

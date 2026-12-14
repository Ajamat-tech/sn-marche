-- Équipe : rôle d'équipe sur les comptes admin + demandes d'accès (permissions ponctuelles ou temporaires).
-- Les comptes admin existants (equipe_role nul) restent « propriétaire » : aucun accès perdu.
alter table public.comptes add column if not exists equipe_role text;
alter table public.comptes drop constraint if exists comptes_equipe_role_check;
alter table public.comptes add constraint comptes_equipe_role_check
  check (equipe_role is null or equipe_role in ('proprietaire','responsable','acquisition','catalogue','relation','logistique','finance','lecture'));

create table if not exists public.demandes_acces (
  id uuid primary key default gen_random_uuid(),
  compte_id uuid not null references public.comptes(id) on delete cascade,
  compte_nom text not null,
  role_equipe text not null,
  permission text not null,
  motif text not null check (char_length(motif) between 5 and 400),
  statut text not null default 'en_attente' check (statut in ('en_attente','accordee','refusee','expiree','annulee')),
  duree text check (duree in ('une_fois','24h','7j')),
  reponse text,
  decide_par text,
  decide_le timestamptz,
  expire_le timestamptz,
  usages_restants integer,
  created_at timestamptz not null default now()
);
create index if not exists demandes_acces_compte_idx on public.demandes_acces (compte_id, statut);
create index if not exists demandes_acces_statut_idx on public.demandes_acces (statut, created_at desc);
-- Une seule demande en attente par personne et par permission.
create unique index if not exists demandes_acces_unique_attente on public.demandes_acces (compte_id, permission) where statut = 'en_attente';

alter table public.demandes_acces enable row level security;
revoke all on public.demandes_acces from anon, authenticated;

-- Retour arrière :
--   drop table public.demandes_acces;
--   alter table public.comptes drop constraint comptes_equipe_role_check, drop column equipe_role;

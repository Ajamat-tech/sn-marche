-- Maison Casa : schéma Supabase
-- À exécuter une fois dans Supabase > SQL Editor.

create table if not exists public.commandes (
  id              text primary key,
  created_at      timestamptz not null default now(),
  nom             text not null,
  tel             text not null,
  adresse         text not null,
  heure           text not null,
  lat             double precision,
  lng             double precision,
  panier          jsonb not null,
  sous_total      integer not null check (sous_total > 0),
  frais_livraison integer not null check (frais_livraison >= 0),
  total           integer not null check (total > 0),
  statut          text not null default 'nouvelle'
                  check (statut in ('nouvelle','preparation','livraison','livree','annulee')),
  ip              text
);

create index if not exists commandes_created_idx on public.commandes (created_at desc);
create index if not exists commandes_statut_idx  on public.commandes (statut);
create index if not exists commandes_ip_idx      on public.commandes (ip, created_at desc);

create table if not exists public.login_attempts (
  id         bigserial primary key,
  ip         text not null,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_ip_idx on public.login_attempts (ip, created_at desc);

-- Sécurité : RLS activée SANS aucune politique.
-- Le navigateur (clé anon) ne peut donc rien lire ni écrire directement.
-- Seules les Edge Functions (clé service_role, côté serveur) accèdent aux données.
alter table public.commandes      enable row level security;
alter table public.login_attempts enable row level security;

-- =====================================================================
-- Version 2 : catalogue, paramètres, accès (PIN modifiables)
-- =====================================================================

create table if not exists public.produits (
  id          text primary key,
  name        text not null unique,
  price       integer not null check (price > 0),
  category    text not null,
  img         text not null default 'images/placeholder.png',
  kind        text not null default 'produit' check (kind in ('produit','pack')),
  contenu     jsonb,                              -- composition d'un pack : [{"name":"Bœuf","qty":1}]
  disponible  boolean not null default true,      -- false = en rupture (visible mais non commandable)
  actif       boolean not null default true,      -- false = archivé (invisible pour les clients)
  sort        integer not null default 0,
  updated_at  timestamptz not null default now()
);
create index if not exists produits_actif_idx on public.produits (actif, kind, sort);

create table if not exists public.parametres (
  cle    text primary key,
  valeur jsonb not null
);
insert into public.parametres (cle, valeur) values ('frais_zone_a', '1000'), ('frais_zone_b', '1500')
on conflict (cle) do nothing;

-- PIN modifiables depuis l'espace admin (sinon, secrets d'environnement du premier déploiement)
create table if not exists public.acces (
  role       text primary key check (role in ('vendeur','admin')),
  salt       text not null,
  hash       text not null,
  updated_at timestamptz not null default now()
);

alter table public.produits   enable row level security;
alter table public.parametres enable row level security;
alter table public.acces      enable row level security;

-- =====================================================================
-- Version 3 : motif d'annulation, durée de rupture, réglages de la boutique
-- =====================================================================
alter table public.commandes add column if not exists motif_annulation text;
alter table public.produits  add column if not exists rupture_depuis timestamptz;

-- Réglages (valeurs par défaut si absents) :
--   boutique_ouverte (true/false), message_fermeture ("..."), horaire_debut ("08:00"),
--   horaire_fin ("21:00"), jours_fermes ([0..6], 0 = dimanche)
insert into public.parametres (cle, valeur) values
  ('boutique_ouverte', 'true'), ('message_fermeture', '""'),
  ('horaire_debut', '"08:00"'), ('horaire_fin', '"21:00"'), ('jours_fermes', '[]')
on conflict (cle) do nothing;

-- =====================================================================
-- Version 4 : mode et référence de paiement déclarés par le client (Wave)
-- =====================================================================
alter table public.commandes add column if not exists paiement_mode text;   -- ex. 'wave'
alter table public.commandes add column if not exists paiement_ref  text;   -- référence de transaction Wave

-- =====================================================================
-- Version 5 : comptes individuels, rôles, journal d'activité
-- =====================================================================
create table if not exists public.comptes (
  id                 uuid primary key default gen_random_uuid(),
  login              text not null unique check (login ~ '^[a-z0-9._-]{3,30}$'),
  nom                text not null,
  -- 'staff' (commandes + stock) et 'admin' sont actifs ; 'partner' et 'livreur' sont réservés pour la suite
  role               text not null check (role in ('staff','admin','partner','livreur')),
  pin_salt           text not null,
  pin_hash           text not null,
  actif              boolean not null default true,
  created_at         timestamptz not null default now(),
  derniere_connexion timestamptz
);

create table if not exists public.journal (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  acteur_id   text not null,          -- uuid du compte, 'root' (compte principal) ou 'heritage' (ancien PIN partagé)
  acteur_nom  text not null,
  acteur_role text not null,
  action      text not null,          -- ex. commande.statut, stock.modifie, produit.modifie, parametres.modifie, compte.cree, connexion
  ressource   text not null,
  ressource_id text,
  avant       jsonb,
  apres       jsonb
);
create index if not exists journal_created_idx on public.journal (created_at desc);

-- Append-only : aucune modification ni suppression du journal, même avec la clé service_role.
create or replace function public.journal_interdit() returns trigger language plpgsql as $$
begin raise exception 'Le journal est en ajout seul'; end $$;
drop trigger if exists journal_no_update on public.journal;
create trigger journal_no_update before update or delete on public.journal
  for each row execute function public.journal_interdit();

alter table public.comptes enable row level security;
alter table public.journal enable row level security;

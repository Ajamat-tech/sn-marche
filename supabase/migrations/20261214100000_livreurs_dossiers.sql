-- Dossiers livreurs : identité, pièces justificatives (espace privé), garant, charte, caution, niveau.
-- Aucune table existante n'est modifiée. Pièces sensibles : bucket PRIVÉ, lecture par lien signé de 5 minutes.
create table if not exists public.livreurs_dossiers (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 2 and 80),
  telephone text not null check (telephone ~ '^[0-9]{8,15}$'),
  mode_transport text not null check (mode_transport in ('moto','velo','voiture','pied')),
  zone text,
  adresse_domicile text,
  garant_nom text,
  garant_telephone text check (garant_telephone is null or garant_telephone ~ '^[0-9]{8,15}$'),
  garant_lien text,
  charte_version text,
  charte_signee_le timestamptz,
  caution_xof integer not null default 0 check (caution_xof >= 0),
  caution_statut text not null default 'aucune' check (caution_statut in ('aucune','versee','rendue','retenue')),
  niveau smallint not null default 1 check (niveau between 1 and 3),
  statut text not null default 'brouillon' check (statut in ('brouillon','a_valider','valide','refuse','suspendu','archive')),
  motif text,
  cree_par_id text,
  cree_par text,
  valide_par text,
  valide_le timestamptz,
  compte_id uuid references public.comptes(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Un même numéro ne peut avoir qu'un dossier non archivé (détecte un livreur déjà refusé ou suspendu qui se réinscrit).
create unique index if not exists livreurs_dossiers_tel_actif on public.livreurs_dossiers (telephone) where statut <> 'archive';
create index if not exists livreurs_dossiers_statut_idx on public.livreurs_dossiers (statut, created_at desc);

create table if not exists public.livreurs_documents (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.livreurs_dossiers(id) on delete cascade,
  type text not null check (type in ('cni_recto','cni_verso','selfie','permis','carte_grise','casier','domicile')),
  path text not null,
  statut text not null default 'a_verifier' check (statut in ('a_verifier','valide','refuse')),
  motif text,
  verifie_par text,
  verifie_le timestamptz,
  expire_le date,
  created_at timestamptz not null default now(),
  unique (dossier_id, type)
);

alter table public.livreurs_dossiers enable row level security;
alter table public.livreurs_documents enable row level security;
revoke all on public.livreurs_dossiers, public.livreurs_documents from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('livreurs-documents', 'livreurs-documents', false, 1572864, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 1572864, allowed_mime_types = excluded.allowed_mime_types;

-- Retour arrière (sans pièces enregistrées) :
--   drop table public.livreurs_documents; drop table public.livreurs_dossiers;
--   delete from storage.buckets where id = 'livreurs-documents';  -- après avoir vidé le bucket

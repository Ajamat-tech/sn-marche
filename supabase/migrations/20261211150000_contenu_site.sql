-- Contenu du site modifiable depuis l'administration (annonce, accueil, categories, contact, mentions legales).
-- Une ligne par section. Lecture publique uniquement via la fonction contenu-site (service_role).
create table if not exists public.contenu_site (
  cle text primary key,
  valeur jsonb not null,
  maj_le timestamptz not null default now(),
  maj_par text
);
alter table public.contenu_site enable row level security;
revoke all on public.contenu_site from anon, authenticated;

-- ROLLBACK : drop table if exists public.contenu_site;

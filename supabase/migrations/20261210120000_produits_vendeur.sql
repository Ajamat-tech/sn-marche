-- Produits créés par les vendeurs + bucket d'images. Additif : aucune donnée existante modifiée.
-- NULL = produit de la plateforme (comportement actuel). Renseigné = produit privé de cette boutique.
begin;

alter table public.produits
  add column if not exists boutique_proprietaire_id uuid references public.boutiques(id) on delete restrict;

create index if not exists produits_proprietaire_idx
  on public.produits (boutique_proprietaire_id) where boutique_proprietaire_id is not null;

-- Bucket public en lecture ; les écritures passent uniquement par l'Edge Function vendeur-image (service role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produits-images', 'produits-images', true, 716800, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

commit;
-- Retour arrière : alter table public.produits drop column boutique_proprietaire_id;
--   (supprimer d'abord les produits privés ; le bucket se vide depuis le tableau de bord Storage)

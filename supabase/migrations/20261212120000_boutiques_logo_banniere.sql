-- Logo et bannière gérés depuis l'administration des boutiques.
-- Additif : les chemins existants restent valides, la bannière est facultative.
begin;

alter table public.boutiques
  add column if not exists banniere_path text;

-- Bucket public en lecture ; les écritures passent uniquement par l'Edge Function boutique-image (service role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('boutiques-images', 'boutiques-images', true, 1048576, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

commit;
-- Retour arrière : alter table public.boutiques drop column banniere_path;
--   (le bucket se vide depuis le tableau de bord Storage)

-- Catégories de boutiques pour l'accueil SN Market (filtre par catégorie). Idempotent, additif.
alter table public.boutiques add column if not exists categories text[] not null default '{}';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'boutiques_categories_valides') then
    alter table public.boutiques add constraint boutiques_categories_valides
      check (categories <@ array['mode','tech','electromenager','beaute','alimentation']::text[]);
  end if;
end $$;
update public.boutiques set categories = array['alimentation'] where slug = 'maison-casa' and categories = '{}';

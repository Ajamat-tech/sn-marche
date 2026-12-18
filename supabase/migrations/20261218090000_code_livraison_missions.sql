-- Code de livraison remis au client et exigé du livreur pour clôturer une course.
-- Additif : les missions actives existantes reçoivent un code ; les courses terminées restent inchangées.
alter table public.missions_logistiques
  add column if not exists code_livraison text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_code_livraison_check'
      and conrelid = 'public.missions_logistiques'::regclass
  ) then
    alter table public.missions_logistiques
      add constraint missions_logistiques_code_livraison_check
      check (code_livraison is null or code_livraison ~ '^[0-9]{6}$');
  end if;
end
$$;

update public.missions_logistiques
set code_livraison = lpad((floor(random() * 1000000))::integer::text, 6, '0')
where code_livraison is null
  and statut in ('proposee', 'acceptee', 'retrait_effectue', 'en_route');

comment on column public.missions_logistiques.code_livraison is
  'Code à 6 chiffres communiqué au client dans le suivi et vérifié par le livreur pour confirmer la remise.';

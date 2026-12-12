-- Catalogue v2 : public visé (femme / homme / enfant / tous), description, date de création (Nouveautés),
-- mise en avant par boutique, ventes des 30 derniers jours (Populaire). Additif : aucune donnée existante modifiée,
-- sauf le remplissage de cree_le pour les produits déjà présents (ils ne doivent pas apparaître comme « nouveautés »).
begin;

alter table public.produits
  add column if not exists public_cible text,
  add column if not exists description text,
  add column if not exists cree_le timestamptz not null default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'produits_public_cible_check') then
    alter table public.produits add constraint produits_public_cible_check
      check (public_cible is null or public_cible in ('femme','homme','enfant','tous'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'produits_description_check') then
    alter table public.produits add constraint produits_description_check
      check (description is null or char_length(description) <= 500);
  end if;
end $$;

-- Les produits existants ne sont pas des nouveautés (seulement ceux qui viennent d'être horodatés par la migration).
update public.produits set cree_le = now() - interval '90 days' where cree_le >= now() - interval '1 minute';

alter table public.offres_boutique add column if not exists mis_en_avant boolean not null default false;

-- Ventes livrées des 30 derniers jours par boutique et produit : base de la pastille « Populaire ».
create or replace view public.ventes_produits_30j with (security_invoker = true) as
select sc.boutique_id, l.produit_id, sum(l.quantite)::integer as quantite
from public.sous_commande_lignes l
join public.sous_commandes sc on sc.id = l.sous_commande_id
where sc.statut = 'livree' and sc.created_at > now() - interval '30 days'
group by sc.boutique_id, l.produit_id;
revoke all on public.ventes_produits_30j from public, anon, authenticated;

commit;
-- Retour arrière :
--   drop view public.ventes_produits_30j;
--   alter table public.offres_boutique drop column mis_en_avant;
--   alter table public.produits drop column public_cible, drop column description, drop column cree_le;

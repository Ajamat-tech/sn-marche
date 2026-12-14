-- Médias de boutique (logo, bannières) + suppression d'une boutique SANS historique. Additif.

-- 1) Bucket public en lecture ; écritures uniquement via l'Edge Function boutique-media (service_role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('boutiques-medias', 'boutiques-medias', true, 921600, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

-- 2) Bannières d'une boutique (3 maximum, contrôlé par la fonction serveur).
create table if not exists public.boutique_bannieres (
  id uuid primary key default gen_random_uuid(),
  boutique_id uuid not null references public.boutiques(id) on delete cascade,
  image_path text not null,
  alt text,
  ordre integer not null default 0,
  actif boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists boutique_bannieres_boutique_idx on public.boutique_bannieres (boutique_id, ordre);
alter table public.boutique_bannieres enable row level security;
revoke all on public.boutique_bannieres from anon, authenticated;

-- 3) Suppression définitive d'une boutique qui n'a AUCUNE commande ni commission.
--    Refuse la boutique principale et toute boutique ayant un historique (il faut alors l'archiver).
--    Les comptes rattachés sont désactivés et détachés (jamais supprimés). Le journal n'est pas touché.
create or replace function public.supprimer_boutique_vide(p_id uuid)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_b record;
  v_org uuid;
  v_nb_comptes int;
begin
  select id, slug, nom_public, organisation_id, est_boutique_proprietaire into v_b from boutiques where id = p_id for update;
  if not found then raise exception 'boutique_introuvable'; end if;
  if v_b.est_boutique_proprietaire then raise exception 'boutique_principale'; end if;
  if exists (select 1 from sous_commandes where boutique_id = p_id)
     or exists (select 1 from commandes where boutique_id = p_id)
     or exists (select 1 from commissions where boutique_id = p_id)
     or exists (select 1 from releves_commission where boutique_id = p_id)
     or exists (select 1 from reglements_commissions where boutique_id = p_id)
     or exists (select 1 from evaluations where cible_boutique_id = p_id)
  then raise exception 'a_historique'; end if;

  delete from offres_boutique where boutique_id = p_id;
  -- Produits propres à cette boutique et plus vendus nulle part ailleurs.
  delete from produits p where (p.cree_par_boutique_id = p_id or p.boutique_proprietaire_id = p_id)
    and not exists (select 1 from offres_boutique o where o.produit_id = p.id);
  update produits set cree_par_boutique_id = null where cree_par_boutique_id = p_id;
  update produits set boutique_proprietaire_id = null where boutique_proprietaire_id = p_id;

  update comptes set actif = false, boutique_id = null where boutique_id = p_id;
  get diagnostics v_nb_comptes = row_count;
  delete from livreurs_boutique where boutique_id = p_id;
  delete from abonnements_boutiques where boutique_id = p_id;
  delete from boutiques where id = p_id;  -- les bannières partent avec elle (cascade)

  -- L'organisation créée avec la boutique est supprimée si rien d'autre ne s'y rattache.
  v_org := v_b.organisation_id;
  begin
    if v_org is not null and not exists (select 1 from boutiques where organisation_id = v_org) then
      delete from organisations where id = v_org;
    end if;
  exception when foreign_key_violation then null;
  end;
  return jsonb_build_object('slug', v_b.slug, 'nom_public', v_b.nom_public, 'comptes_desactives', v_nb_comptes);
end $$;
revoke all on function public.supprimer_boutique_vide(uuid) from public, anon, authenticated;
grant execute on function public.supprimer_boutique_vide(uuid) to service_role;

-- 4) Compteurs par boutique pour l'administration (liste de contrôle de publication, choix supprimer / archiver).
create or replace view public.boutiques_compteurs with (security_invoker = true) as
select b.id as boutique_id,
  (select count(*) from public.offres_boutique o where o.boutique_id = b.id and o.statut = 'active')::int as nb_produits,
  (select count(*) from public.comptes c where c.boutique_id = b.id and c.actif)::int as nb_vendeurs,
  (select count(*) from public.sous_commandes s where s.boutique_id = b.id)::int as nb_commandes,
  (select count(*) from public.boutique_bannieres x where x.boutique_id = b.id)::int as nb_bannieres
from public.boutiques b;
revoke all on public.boutiques_compteurs from public, anon, authenticated;
grant select on public.boutiques_compteurs to service_role;

-- 5) Reprise de l'ancienne bannière unique (boutiques.banniere_path) dans la nouvelle table.
--    L'URL publique existante est conservée telle quelle ; le fichier reste dans l'ancien bucket.
insert into public.boutique_bannieres (boutique_id, image_path, alt, ordre, actif)
select b.id, btrim(b.banniere_path), null, 0, true
from public.boutiques b
where b.banniere_path is not null
  and btrim(b.banniere_path) <> ''
  and not exists (select 1 from public.boutique_bannieres x where x.boutique_id = b.id);
-- La vitrine remplace la bannière du hero : on neutralise l'ancienne valeur pour éviter un doublon.
update public.boutiques set banniere_path = null where banniere_path is not null;

-- ROLLBACK :
--   drop view if exists public.boutiques_compteurs;
--   drop function if exists public.supprimer_boutique_vide(uuid);
--   drop table if exists public.boutique_bannieres;
--   (le bucket boutiques-medias se vide puis se supprime depuis le tableau de bord Storage)

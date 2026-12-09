-- Annulation marketplace atomique : statut, libération du stock, paiements et parent.
-- À appliquer avant de déployer la version de vendeur-statut qui appelle cette RPC.
create or replace function public.annuler_sous_commande_marketplace(
  p_sous_commande_id uuid,
  p_motif text
)
returns jsonb
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_sc record;
  v_parent record;
  v_ligne record;
  v_offre record;
  v_avant integer;
  v_liberations jsonb := '[]'::jsonb;
  v_paiements_annules integer := 0;
  v_paiements_confirmes integer := 0;
  v_parent_statut text;
begin
  select * into v_sc
    from public.sous_commandes
   where id = p_sous_commande_id
   for update;
  if not found then
    raise exception 'SOUS_COMMANDE_INTROUVABLE';
  end if;

  -- Sérialise les annulations d'une même commande principale.
  select * into v_parent
    from public.commandes_principales
   where id = v_sc.commande_principale_id
   for update;

  if v_sc.statut in ('annulee', 'refusee', 'echec') then
    return jsonb_build_object(
      'deja', true,
      'statut', v_sc.statut,
      'liberations', v_liberations,
      'paiements_annules', 0
    );
  end if;
  if v_sc.statut = 'livree' then
    raise exception 'SOUS_COMMANDE_LIVREE';
  end if;

  update public.sous_commandes
     set statut = 'annulee', updated_at = now()
   where id = v_sc.id;

  for v_ligne in
    select * from public.sous_commande_lignes
     where sous_commande_id = v_sc.id
     order by created_at, id
  loop
    select * into v_offre
      from public.offres_boutique
     where id = v_ligne.offre_id
     for update;

    if found and v_offre.gestion_stock then
      v_avant := coalesce(v_offre.stock_disponible, 0);
      update public.offres_boutique
         set stock_disponible = v_avant + v_ligne.quantite,
             updated_at = now()
       where id = v_offre.id;

      insert into public.stocks_mouvements(
        offre_id, type_mouvement, variation, stock_avant, stock_apres,
        motif, reference_type, reference_id
      ) values (
        v_offre.id, 'liberation', v_ligne.quantite, v_avant, v_avant + v_ligne.quantite,
        left('Annulation commande' || coalesce(' : ' || nullif(p_motif, ''), ''), 200),
        'sous_commande', v_sc.id::text
      );

      v_liberations := v_liberations || jsonb_build_object(
        'offre_id', v_offre.id,
        'quantite', v_ligne.quantite,
        'stock_avant', v_avant,
        'stock_apres', v_avant + v_ligne.quantite
      );
    end if;
  end loop;

  select count(*) into v_paiements_confirmes
    from public.paiements
   where sous_commande_id = v_sc.id
     and statut in ('confirme', 'collecte_signalee');

  with maj as (
    update public.paiements
       set statut = 'annule', updated_at = now()
     where sous_commande_id = v_sc.id
       and statut in ('en_attente', 'initie')
     returning 1
  )
  select count(*) into v_paiements_annules from maj;

  if v_paiements_confirmes = 0 then
    update public.sous_commandes
       set paiement_statut = 'annule', updated_at = now()
     where id = v_sc.id;
  end if;

  update public.commissions
     set statut = 'annulee', updated_at = now()
   where sous_commande_id = v_sc.id
     and statut in ('a_calculer', 'a_regler', 'partiellement_reglee');

  if not exists (
    select 1
      from public.sous_commandes
     where commande_principale_id = v_sc.commande_principale_id
       and statut not in ('annulee', 'refusee', 'echec')
  ) then
    update public.commandes_principales
       set statut = 'annulee', updated_at = now()
     where id = v_sc.commande_principale_id
       and statut not in ('terminee', 'annulee');
  end if;

  select statut into v_parent_statut
    from public.commandes_principales
   where id = v_sc.commande_principale_id;

  return jsonb_build_object(
    'deja', false,
    'statut', 'annulee',
    'parent_statut', v_parent_statut,
    'liberations', v_liberations,
    'paiements_annules', v_paiements_annules
  );
end
$function$;

revoke all on function public.annuler_sous_commande_marketplace(uuid, text) from public, anon, authenticated;
grant execute on function public.annuler_sous_commande_marketplace(uuid, text) to service_role;

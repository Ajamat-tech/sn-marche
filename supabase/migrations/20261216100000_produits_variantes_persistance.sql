-- Catalogue vendeur persistant : produits enrichis, variantes SKU et commande par variante.
-- Migration additive et idempotente (la CI l'applique deux fois).

alter table public.produits add column if not exists brand text;
alter table public.produits add column if not exists rayon text;
alter table public.produits add column if not exists shop_collection text;
alter table public.produits add column if not exists tags text[] not null default '{}'::text[];
alter table public.produits add column if not exists option_axes jsonb not null default '[]'::jsonb;
alter table public.produits add column if not exists has_variants boolean not null default false;
alter table public.produits add column if not exists made_in_senegal boolean not null default false;
alter table public.produits add column if not exists terroir boolean not null default false;
alter table public.produits add column if not exists featured boolean not null default false;
alter table public.produits add column if not exists badges jsonb not null default '[]'::jsonb;

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  produit_id text not null references public.produits(id) on delete cascade,
  boutique_id uuid not null references public.boutiques(id) on delete restrict,
  sku text not null,
  options jsonb not null default '{}'::jsonb,
  price_fcfa integer not null,
  promo_price_fcfa integer,
  stock integer,
  image_url text,
  actif boolean not null default true,
  est_disponible boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint product_variants_sku_unique unique (boutique_id, sku),
  constraint product_variants_sku_check check (char_length(sku) between 1 and 120),
  constraint product_variants_options_check check (jsonb_typeof(options) = 'object'),
  constraint product_variants_prix_check check (price_fcfa > 0 and price_fcfa <= 1000000),
  constraint product_variants_promo_check check (promo_price_fcfa is null or (promo_price_fcfa > 0 and promo_price_fcfa < price_fcfa)),
  constraint product_variants_stock_check check (stock is null or (stock >= 0 and stock <= 100000))
);
create index if not exists product_variants_produit_idx on public.product_variants (produit_id, actif);
create index if not exists product_variants_boutique_idx on public.product_variants (boutique_id, actif);
create index if not exists product_variants_sku_idx on public.product_variants (sku);

alter table public.product_variants enable row level security;
revoke all on public.product_variants from public, anon, authenticated;

alter table public.sous_commande_lignes add column if not exists variante_id uuid references public.product_variants(id) on delete restrict;
alter table public.sous_commande_lignes add column if not exists variante_sku text;
alter table public.sous_commande_lignes alter column offre_id drop not null;
create index if not exists sous_commande_lignes_variante_idx on public.sous_commande_lignes (variante_id);

alter table public.stocks_mouvements add column if not exists variante_id uuid references public.product_variants(id) on delete restrict;
alter table public.stocks_mouvements alter column offre_id drop not null;
create index if not exists stocks_mouvements_variante_date_idx on public.stocks_mouvements (variante_id, created_at desc);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sous_commande_lignes_source_check') then
    alter table public.sous_commande_lignes
      add constraint sous_commande_lignes_source_check
      check (offre_id is not null or variante_id is not null);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'stocks_mouvements_source_check') then
    alter table public.stocks_mouvements
      add constraint stocks_mouvements_source_check
      check (offre_id is not null or variante_id is not null);
  end if;
end
$$;

CREATE OR REPLACE FUNCTION public.annuler_sous_commande_marketplace(p_sous_commande_id uuid, p_motif text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_sc record;
  v_parent record;
  v_ligne record;
  v_offre record;
  v_var record;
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
    if v_ligne.variante_id is not null then
      select * into v_var
        from public.product_variants
       where id = v_ligne.variante_id
       for update;
      -- On ne restaure que si une reservation de stock a reellement eu lieu a la commande
      -- et que la variante gere toujours un stock fini.
      if found and v_var.stock is not null and exists (
        select 1 from public.stocks_mouvements m
         where m.reference_type = 'sous_commande'
           and m.reference_id = v_sc.id::text
           and m.type_mouvement = 'reservation'
           and m.variante_id = v_var.id
      ) then
        v_avant := coalesce(v_var.stock, 0);
        update public.product_variants
           set stock = v_avant + v_ligne.quantite,
               updated_at = now()
         where id = v_var.id;

        insert into public.stocks_mouvements(
          variante_id, type_mouvement, variation, stock_avant, stock_apres,
          motif, reference_type, reference_id
        ) values (
          v_var.id, 'liberation', v_ligne.quantite, v_avant, v_avant + v_ligne.quantite,
          left('Annulation commande' || coalesce(' : ' || nullif(p_motif, ''), ''), 200),
          'sous_commande', v_sc.id::text
        );

        v_liberations := v_liberations || jsonb_build_object(
          'variante_id', v_var.id,
          'variante_sku', v_var.sku,
          'quantite', v_ligne.quantite,
          'stock_avant', v_avant,
          'stock_apres', v_avant + v_ligne.quantite
        );
      end if;
    elsif v_ligne.offre_id is not null then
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

CREATE OR REPLACE FUNCTION public.creer_commande_marketplace(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_cp_id uuid := gen_random_uuid();
  v_cp record;
  v_exist record;
  v_sc jsonb; v_l jsonb;
  v_bq record; v_plan record; v_offre record; v_var record; v_prod record;
  v_sc_id uuid;
  v_mode text; v_frais int; v_qte int; v_pu int; v_brut int; v_stock_av int;
  v_sku text;
  v_sous_total int; v_tot_brut int := 0; v_tot_liv int := 0; v_tot_cmd int := 0;
  v_out jsonb := '[]'::jsonb;
  v_pay jsonb; v_cle text;
  v_vus uuid[] := '{}';
begin
  v_cle := nullif(p->>'cle_idempotence','');

  if v_cle is not null then
    select * into v_exist from public.commandes_principales where cle_idempotence = v_cle;
    if found then
      if v_exist.client_user_id <> (p->>'client_user_id')::uuid then
        raise exception 'CLE_UTILISEE';
      end if;
      return jsonb_build_object(
        'deja', true, 'reference', v_exist.reference, 'total', v_exist.total_commande_xof,
        'sous_commandes', coalesce((
          select jsonb_agg(jsonb_build_object('reference', sc.reference, 'boutique_id', sc.boutique_id,
                 'total', sc.total_a_payer_xof) order by sc.created_at)
          from public.sous_commandes sc where sc.commande_principale_id = v_exist.id), '[]'::jsonb));
    end if;
  end if;

  if jsonb_typeof(p->'sous_commandes') <> 'array' or jsonb_array_length(p->'sous_commandes') < 1 then
    raise exception 'PANIER_VIDE';
  end if;

  insert into public.commandes_principales(id, client_user_id, client_nom, client_telephone,
      adresse_livraison, ville_livraison, instructions_livraison, latitude, longitude, cle_idempotence)
  values (v_cp_id, (p->>'client_user_id')::uuid, p->>'client_nom', p->>'client_telephone',
      p->>'adresse_livraison', nullif(p->>'ville_livraison',''), nullif(p->>'instructions_livraison',''),
      nullif(p->>'latitude','')::double precision, nullif(p->>'longitude','')::double precision, v_cle);

  for v_sc in select * from jsonb_array_elements(p->'sous_commandes') loop
    select * into v_bq from public.boutiques where id = (v_sc->>'boutique_id')::uuid for share;
    if not found or v_bq.statut <> 'active' or not v_bq.accepte_commandes then
      raise exception 'BOUTIQUE_INDISPONIBLE';
    end if;
    if v_bq.id = any(v_vus) then raise exception 'BOUTIQUE_EN_DOUBLE'; end if;
    v_vus := v_vus || v_bq.id;

    v_mode := v_sc->>'mode_livraison';
    if v_mode is null or not (v_mode = any(v_bq.modes_livraison)) then raise exception 'MODE_LIVRAISON_INVALIDE'; end if;
    v_frais := coalesce((v_sc->>'frais_livraison_xof')::int, 0);
    if v_frais < 0 then raise exception 'FRAIS_INVALIDES'; end if;

    select * into v_plan from public.plans_boutiques where code = v_bq.plan_code;
    if jsonb_typeof(v_sc->'lignes') <> 'array' or jsonb_array_length(v_sc->'lignes') < 1 then
      raise exception 'PANIER_VIDE';
    end if;

    v_sc_id := gen_random_uuid();
    insert into public.sous_commandes(id, commande_principale_id, boutique_id, mode_livraison,
        frais_livraison_beneficiaire, frais_livraison_xof, total_a_payer_xof, plan_code_snapshot, commission_pct_snapshot)
    values (v_sc_id, v_cp_id, v_bq.id, v_mode, case when v_frais > 0 then v_mode end, v_frais, v_frais,
        v_plan.code, v_plan.commission_pct);

    v_sous_total := 0;
    for v_l in select * from jsonb_array_elements(v_sc->'lignes') loop
      v_qte := (v_l->>'quantite')::int;
      if v_qte is null or v_qte < 1 or v_qte > 100 then raise exception 'QUANTITE_INVALIDE'; end if;

      if nullif(v_l->>'offre_id','') is not null then
        -- Offre historique : produit simple ou variante couleur/taille dans offres_boutique.
        select * into v_offre from public.offres_boutique
         where id = (v_l->>'offre_id')::uuid and boutique_id = v_bq.id for update;
        if not found or v_offre.statut <> 'active' then raise exception 'OFFRE_INCONNUE:%', coalesce(v_l->>'offre_id',''); end if;
        select * into v_prod from public.produits where id = v_offre.produit_id;
        if v_prod.actif is not true then raise exception 'OFFRE_INCONNUE:%', v_prod.name; end if;
        if not v_offre.est_disponible or not v_prod.disponible then raise exception 'INDISPONIBLE:%', v_prod.name; end if;

        v_pu := coalesce(v_offre.prix_promotionnel_xof, v_offre.prix_xof);
        if (v_l->>'prix_attendu') is null or (v_l->>'prix_attendu')::int <> v_pu then
          raise exception 'PRIX_MODIFIES:%', v_prod.name;
        end if;

        if v_offre.gestion_stock then
          if v_offre.stock_disponible < v_qte then raise exception 'STOCK_INSUFFISANT:%', v_prod.name; end if;
          v_stock_av := v_offre.stock_disponible;
          update public.offres_boutique set stock_disponible = stock_disponible - v_qte, updated_at = now()
           where id = v_offre.id;
          insert into public.stocks_mouvements(offre_id, type_mouvement, variation, stock_avant, stock_apres,
              motif, reference_type, reference_id)
          values (v_offre.id, 'reservation', -v_qte, v_stock_av, v_stock_av - v_qte,
              'Commande client', 'sous_commande', v_sc_id::text);
        end if;

        insert into public.sous_commande_lignes(sous_commande_id, offre_id, produit_id, nom_produit_snapshot,
            sku_snapshot, prix_unitaire_xof, quantite)
        values (v_sc_id, v_offre.id, v_prod.id, v_prod.name || coalesce(' (' || nullif(concat_ws(', ', v_offre.couleur, v_offre.taille), '') || ')', ''), v_offre.sku_boutique, v_pu, v_qte);
      else
        -- Variante du catalogue vendeur persistant : identification par boutique + SKU.
        v_sku := nullif(trim(v_l->>'variante_sku'), '');
        if v_sku is null then raise exception 'LIGNE_INVALIDE'; end if;
        select * into v_var from public.product_variants
         where boutique_id = v_bq.id and sku = v_sku for update;
        if not found or v_var.actif is not true then raise exception 'VARIANTE_INCONNUE:%', v_sku; end if;
        select * into v_prod from public.produits where id = v_var.produit_id;
        if v_prod.id is null or v_prod.actif is not true then raise exception 'VARIANTE_INCONNUE:%', v_sku; end if;
        if v_var.est_disponible is not true or v_prod.disponible is not true then raise exception 'INDISPONIBLE:%', v_prod.name; end if;

        v_pu := coalesce(v_var.promo_price_fcfa, v_var.price_fcfa);
        if (v_l->>'prix_attendu') is null or (v_l->>'prix_attendu')::int <> v_pu then
          raise exception 'PRIX_MODIFIES:%', v_prod.name;
        end if;

        if v_var.stock is not null then
          if v_var.stock < v_qte then raise exception 'STOCK_INSUFFISANT:%', v_prod.name; end if;
          v_stock_av := v_var.stock;
          update public.product_variants set stock = stock - v_qte, updated_at = now()
           where id = v_var.id;
          insert into public.stocks_mouvements(variante_id, type_mouvement, variation, stock_avant, stock_apres,
              motif, reference_type, reference_id)
          values (v_var.id, 'reservation', -v_qte, v_stock_av, v_stock_av - v_qte,
              'Commande client', 'sous_commande', v_sc_id::text);
        end if;

        insert into public.sous_commande_lignes(sous_commande_id, variante_id, produit_id, nom_produit_snapshot,
            sku_snapshot, variante_sku, prix_unitaire_xof, quantite)
        values (v_sc_id, v_var.id, v_prod.id,
            v_prod.name || coalesce(' (' || nullif((select string_agg(value, ', ' order by key) from jsonb_each_text(v_var.options)), '') || ')', ''),
            v_var.sku, v_var.sku, v_pu, v_qte);
      end if;

      v_sous_total := v_sous_total + v_pu * v_qte;
    end loop;

    update public.sous_commandes set
        sous_total_brut_xof = v_sous_total, montant_produits_xof = v_sous_total,
        base_commission_xof = v_sous_total, total_a_payer_xof = v_sous_total + v_frais
     where id = v_sc_id;

    v_pay := v_sc->'paiement';
    if v_pay is not null and jsonb_typeof(v_pay) = 'object' then
      insert into public.paiements(sous_commande_id, nature, beneficiaire_type, beneficiaire_organisation_id,
          mode_paiement, prestataire, reference_prestataire, cle_idempotence, montant_xof, statut)
      values (v_sc_id, 'produits', 'boutique', v_bq.organisation_id,
          v_pay->>'mode', v_pay->>'mode', upper(nullif(v_pay->>'reference','')),
          'cmd:' || v_sc_id::text || ':produits', v_sous_total, 'initie');
    end if;

    insert into public.sous_commande_evenements(sous_commande_id, acteur_user_id, acteur_type, evenement,
        nouveau_statut, details)
    values (v_sc_id, (p->>'client_user_id')::uuid, 'client', 'creation', 'nouvelle',
        jsonb_build_object('mode_livraison', v_mode, 'total', v_sous_total + v_frais));

    v_tot_brut := v_tot_brut + v_sous_total;
    v_tot_liv := v_tot_liv + v_frais;
    v_tot_cmd := v_tot_cmd + v_sous_total + v_frais;
    v_out := v_out || jsonb_build_object('reference', (select reference from public.sous_commandes where id = v_sc_id),
        'boutique_id', v_bq.id, 'total', v_sous_total + v_frais);
  end loop;

  update public.commandes_principales set
      sous_total_produits_xof = v_tot_brut, total_livraison_xof = v_tot_liv, total_commande_xof = v_tot_cmd,
      total_remises_xof = 0
   where id = v_cp_id;
  select * into v_cp from public.commandes_principales where id = v_cp_id;

  return jsonb_build_object('deja', false, 'reference', v_cp.reference, 'total', v_tot_cmd, 'sous_commandes', v_out);
end $function$;

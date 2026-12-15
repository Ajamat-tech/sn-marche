-- Fiche produit : couleurs et tailles. Une variante = une offre de la boutique (offres_boutique) qui partage le produit
-- et porte sa couleur / sa taille / sa photo / son prix / son stock. L'offre « de base » (sans couleur ni taille) reste
-- l'offre historique : aucune donnée existante n'est modifiée.
begin;

alter table public.offres_boutique
  add column if not exists couleur text,
  add column if not exists couleur_hex text,
  add column if not exists taille text,
  add column if not exists image_variante text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'offres_boutique_variante_check') then
    alter table public.offres_boutique add constraint offres_boutique_variante_check check (
      (couleur is null or char_length(couleur) between 1 and 30)
      and (taille is null or char_length(taille) between 1 and 20)
      and (couleur_hex is null or couleur_hex ~ '^#[0-9a-fA-F]{6}$')
      and (image_variante is null or char_length(image_variante) <= 300)
      and (couleur_hex is null or couleur is not null));
  end if;
end $$;

-- Une seule variante active par boutique / produit / couleur / taille.
create unique index if not exists offres_boutique_variante_unique
  on public.offres_boutique (boutique_id, produit_id, lower(coalesce(couleur, '')), lower(coalesce(taille, '')))
  where statut <> 'archivee' and (couleur is not null or taille is not null);

-- Le nom figé dans la commande indique la variante : « Ultra Run Pro (Noir, 42) ».
-- On modifie la fonction EN PLACE à partir de sa définition réelle ; elle échoue si le motif attendu a changé.
do $$
declare
  v_def text;
  v_old constant text := 'values (v_sc_id, v_offre.id, v_prod.id, v_prod.name, v_offre.sku_boutique, v_pu, v_qte)';
  v_new constant text := 'values (v_sc_id, v_offre.id, v_prod.id, v_prod.name || coalesce('' ('' || nullif(concat_ws('', '', v_offre.couleur, v_offre.taille), '''') || '')'', ''''), v_offre.sku_boutique, v_pu, v_qte)';
begin
  v_def := pg_get_functiondef('public.creer_commande_marketplace(jsonb)'::regprocedure);
  if position('v_offre.couleur' in v_def) > 0 then
    raise notice 'creer_commande_marketplace déjà à jour';
  elsif position(v_old in v_def) = 0 then
    raise exception 'creer_commande_marketplace : motif attendu introuvable, la fonction a changé : adapter la migration';
  else
    execute replace(v_def, v_old, v_new);
  end if;
end $$;

commit;

-- RETOUR ARRIÈRE (variantes désactivées d'abord, puis) :
--   drop index if exists public.offres_boutique_variante_unique;
--   alter table public.offres_boutique drop constraint if exists offres_boutique_variante_check;
--   alter table public.offres_boutique drop column couleur, drop column couleur_hex, drop column taille, drop column image_variante;
--   (la fonction creer_commande_marketplace : la recréer depuis schema.sql ; les lignes de commande déjà figées restent valides)

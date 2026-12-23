-- Données FICTIVES pour le projet Supabase maison-casa-test (jnbyhtzqlwuvfjnfhkga) UNIQUEMENT.
-- Voir scripts/README.md. Rejouable : identifiants fixes, insertions seules, une ligne déjà présente n'est jamais modifiée.
-- Tout ou rien : un seul bloc, donc aucune donnée partielle en cas d'erreur. Aucun compte, PIN ni secret.
do $donnees$
declare
  v_nouvelles integer;
begin
  -- ---------- Garde-fous : le repère de la base de test est exigé, toute donnée non fictive bloque ----------
  if not exists (select 1 from public.organisations where id = 'e2e00000-0000-4000-8000-000000000001') then
    raise exception 'REFUS : cette base n''est pas maison-casa-test (repère absent)';
  end if;
  if exists (select 1 from public.boutiques where nom_public not like 'TEST-%')
     or exists (select 1 from public.commandes)
     or exists (select 1 from public.commandes_principales where client_nom not like 'TEST-%')
     or exists (select 1 from public.produits where name not like 'TEST-%') then
    raise exception 'REFUS : cette base contient des données non fictives';
  end if;
  perform pg_advisory_xact_lock(hashtext('sn-market-donnees-test'));

  -- Identifiants fixes, reconnaissables au préfixe 7e570000 (genre, numéro).
  create or replace function pg_temp.idt(genre integer, n integer) returns uuid language sql immutable as
    $f$ select ('7e570000-0000-4000-8000-' || lpad(genre::text, 4, '0') || lpad(n::text, 8, '0'))::uuid $f$;

  -- ---------- Plans, organisations, boutiques ----------
  insert into public.plans_boutiques (code, nom, commission_pct, abonnement_mensuel_xof) values
    ('starter', 'TEST-Starter', 10, 0),
    ('business', 'TEST-Business', 8, 10000)
  on conflict do nothing;

  insert into public.organisations (id, nom, type, statut, ville, pays) values
    (pg_temp.idt(1, 1), 'TEST-Organisation Baobab', 'partenaire', 'actif', 'Dakar', 'SN'),
    (pg_temp.idt(1, 2), 'TEST-Organisation Teranga', 'partenaire', 'actif', 'Thiès', 'SN')
  on conflict do nothing;

  insert into public.boutiques (id, organisation_id, slug, nom_public, description, adresse, quartier, ville, statut, plan_code, modes_livraison, categories, ouverte, message_fermeture) values
    (pg_temp.idt(2, 1), pg_temp.idt(1, 1), 'test-epicerie-baobab', 'TEST-Épicerie Baobab', 'Boutique fictive pour les essais.', 'TEST-Rue 1', 'TEST-Quartier A', 'Dakar', 'active', 'starter', array['boutique'], array['alimentation'], true, ''),
    (pg_temp.idt(2, 2), pg_temp.idt(1, 1), 'test-mode-baobab', 'TEST-Mode Baobab', 'Boutique fictive pour les essais.', 'TEST-Rue 2', 'TEST-Quartier B', 'Dakar', 'active', 'business', array['boutique'], array['mode'], false, 'TEST-Fermeture pour inventaire'),
    (pg_temp.idt(2, 3), pg_temp.idt(1, 2), 'test-beaute-teranga', 'TEST-Beauté Teranga', 'Boutique fictive pour les essais.', 'TEST-Rue 3', 'TEST-Quartier C', 'Thiès', 'active', 'starter', array['boutique'], array['beaute'], true, '')
  on conflict do nothing;

  insert into public.abonnements_boutiques (id, boutique_id, plan_code, statut, prix_mensuel_snapshot_xof, commission_pct_snapshot, periode_debut) values
    (pg_temp.idt(3, 1), pg_temp.idt(2, 1), 'starter', 'actif', 0, 10, current_date - 90),
    (pg_temp.idt(3, 2), pg_temp.idt(2, 2), 'business', 'actif', 10000, 8, current_date - 90),
    (pg_temp.idt(3, 3), pg_temp.idt(2, 3), 'starter', 'actif', 0, 10, current_date - 90)
  on conflict do nothing;

  -- ---------- Catalogue : 20 produits (15 à offre simple, 5 à variantes) ----------
  create temp table t_produits on commit drop as
  select * from (values
    -- n, boutique, nom, catégorie, image, prix, promo, stock (null = non suivi), disponible, statut de l'offre
    ( 1, 1, 'Riz brisé 5 kg',      'epicerie', 'images/riz.jpg',          4500, null::int, 40::int, true,  'active'),
    ( 2, 1, 'Mil 1 kg',            'epicerie', 'images/mil.jpg',           900,  750,     25,      true,  'active'),
    ( 3, 1, 'Bissap séché 500 g',  'epicerie', 'images/bissap.png',       1500, null,      0,      true,  'active'),
    ( 4, 1, 'Oignons 1 kg',        'legumes',  'images/oignon.jpg',        700, null,      3,      true,  'active'),
    ( 5, 1, 'Tomates 1 kg',        'legumes',  'images/tomate.png',        800, null,   null,      true,  'active'),
    ( 6, 1, 'Mangues 1 kg',        'fruits',   'images/mangues.webp',     1200, 1000,     12,      false, 'active'),
    ( 7, 1, 'Farine de mil 1 kg',  'epicerie', 'images/farine de mil.jpg',1100, null,     18,      true,  'brouillon'),
    ( 8, 1, 'Miel de brousse',     'epicerie', null,                      3500, null,   null,      true,  'variantes'),
    ( 9, 2, 'Sac en wax',          'mode',     null,                      9500, null,      6,      true,  'active'),
    (10, 2, 'Foulard uni',         'mode',     null,                      3000, 2500,     15,      true,  'active'),
    (11, 2, 'Ceinture tressée',    'mode',     null,                      4000, null,      2,      true,  'active'),
    (12, 2, 'Boubou brodé',        'mode',     null,                     25000, null,   null,      true,  'variantes'),
    (13, 2, 'T-shirt coton',       'mode',     null,                      5000, null,   null,      true,  'variantes'),
    (14, 2, 'Sandales cuir',       'mode',     null,                     12000, null,   null,      true,  'variantes'),
    (15, 3, 'Beurre de karité',    'beaute',   null,                      2500, null,     30,      true,  'active'),
    (16, 3, 'Savon noir',          'beaute',   null,                      1500, 1200,     50,      true,  'active'),
    (17, 3, 'Huile de baobab',     'beaute',   null,                      6000, null,      4,      true,  'active'),
    (18, 3, 'Gommage au sel',      'beaute',   null,                      3500, null,      0,      true,  'active'),
    (19, 3, 'Encens traditionnel', 'beaute',   null,                      2000, null,   null,      true,  'suspendue'),
    (20, 3, 'Crème hydratante',    'beaute',   null,                      4500, null,   null,      true,  'variantes')
  ) as p(n, boutique, nom, categorie, img, prix, promo, stock, disponible, statut);

  create temp table t_variantes on commit drop as
  select * from (values
    -- n, produit, axe, valeur, libellé, prix, promo, stock
    ( 1,  8, 'format',  '250g',  '250 g', 3500, null::int, 20::int),
    ( 2,  8, 'format',  '500g',  '500 g', 6500, 6000,       8),
    ( 3, 12, 'taille',  'm',     'M',    25000, null,       5),
    ( 4, 12, 'taille',  'l',     'L',    25000, null,       3),
    ( 5, 12, 'taille',  'xl',    'XL',   27000, null,       0),
    ( 6, 13, 'taille',  's',     'S',     5000, 4000,      12),
    ( 7, 13, 'taille',  'm',     'M',     5000, 4000,      10),
    ( 8, 14, 'pointure','40',    '40',   12000, null,       7),
    ( 9, 14, 'pointure','42',    '42',   12000, null,    null),
    (10, 20, 'format',  '100ml', '100 ml', 4500, null,     16),
    (11, 20, 'format',  '200ml', '200 ml', 8000, 7500,      5)
  ) as v(n, produit, axe, valeur, libelle, prix, promo, stock);

  insert into public.produits (id, name, price, category, img, kind, disponible, actif, sort, boutique_proprietaire_id, cree_par_boutique_id, description, has_variants, option_axes)
  select 'test-produit-' || lpad(p.n::text, 2, '0'), 'TEST-' || p.nom, p.prix, p.categorie, coalesce(p.img, ''), 'produit', true, true, 1000 + p.n,
         pg_temp.idt(2, p.boutique), pg_temp.idt(2, p.boutique), 'Produit fictif pour les essais.', p.statut = 'variantes',
         coalesce((select jsonb_build_array(jsonb_build_object('id', min(v.axe), 'libelle', initcap(min(v.axe)),
                     'valeurs', jsonb_agg(jsonb_build_object('id', v.valeur, 'libelle', v.libelle) order by v.n))) from t_variantes v where v.produit = p.n having count(*) > 0), '[]'::jsonb)
  from t_produits p
  on conflict do nothing;

  insert into public.offres_boutique (id, boutique_id, produit_id, sku_boutique, prix_xof, prix_promotionnel_xof, gestion_stock, stock_disponible, est_disponible, statut)
  select pg_temp.idt(4, p.n), pg_temp.idt(2, p.boutique), 'test-produit-' || lpad(p.n::text, 2, '0'), 'TEST-SKU-' || lpad(p.n::text, 2, '0'),
         p.prix, p.promo, p.stock is not null, p.stock, p.disponible, p.statut
  from t_produits p where p.statut <> 'variantes'
  on conflict do nothing;

  insert into public.product_variants (id, produit_id, boutique_id, sku, options, price_fcfa, promo_price_fcfa, stock)
  select pg_temp.idt(5, v.n), 'test-produit-' || lpad(v.produit::text, 2, '0'), pg_temp.idt(2, p.boutique),
         'TEST-SKU-' || lpad(v.produit::text, 2, '0') || '-' || upper(v.valeur), jsonb_build_object(v.axe, v.valeur), v.prix, v.promo, v.stock
  from t_variantes v join t_produits p on p.n = v.produit
  on conflict do nothing;

  insert into public.stocks_mouvements (id, offre_id, variante_id, type_mouvement, variation, stock_avant, stock_apres, motif, created_at)
  select pg_temp.idt(6, m.n), case when m.offre is not null then pg_temp.idt(4, m.offre) end, case when m.variante is not null then pg_temp.idt(5, m.variante) end,
         m.type, m.apres - m.avant, m.avant, m.apres, 'TEST-' || m.motif, now() - make_interval(days => m.jours)
  from (values
    (1, 1, null::int, 'entree',      0,  45, 'Arrivage',   20),
    (2, 1, null,      'reservation', 45, 40, 'Commande',    2),
    (3, 3, null,      'sortie',       5,  0, 'Rupture',     4),
    (4, 4, null,      'correction',   5,  3, 'Inventaire',  3),
    (5, null, 5,      'reservation',  1,  0, 'Commande',    6),
    (6, 17, null,     'entree',       0,  4, 'Arrivage',    8)
  ) as m(n, offre, variante, type, avant, apres, motif, jours)
  on conflict do nothing;

  -- ---------- Commandes : les 9 statuts, dont un panier réparti sur deux boutiques (18 et 19) ----------
  -- Le schéma rattache une commande à un utilisateur : utilisateurs fictifs sans e-mail, téléphone ni mot de passe,
  -- donc sans aucune connexion possible.
  insert into auth.users (id, instance_id, aud, role, confirmation_token, recovery_token, email_change, email_change_token_new, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select pg_temp.idt(7, n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', '', '', '', '{}'::jsonb, '{"fictif": true}'::jsonb, now(), now()
  from generate_series(1, 4) n
  on conflict do nothing;

  create temp table t_sc on commit drop as
  select s.*, not exists (select 1 from public.sous_commandes x where x.id = pg_temp.idt(9, s.n)) as nouvelle
  from (values
    -- n, commande, boutique, client, statut, paiement, ancienneté en jours, frais de livraison
    ( 1,  1, 1, 1, 'livree',       'confirme',   60, 1000),
    ( 2,  2, 1, 2, 'livree',       'confirme',   55, 1000),
    ( 3,  3, 1, 3, 'livree',       'confirme',   28,    0),
    ( 4,  4, 1, 1, 'livree',       'confirme',   25, 1500),
    ( 5,  5, 1, 4, 'livree',       'confirme',    5, 1000),
    ( 6,  6, 1, 2, 'nouvelle',     'en_attente',  0, 1000),
    ( 7,  7, 1, 3, 'acceptee',     'en_attente',  1, 1000),
    ( 8,  8, 1, 4, 'preparation',  'confirme',    1,    0),
    ( 9,  9, 1, 1, 'prete',        'confirme',    2, 1000),
    (10, 10, 1, 2, 'en_livraison', 'confirme',    2, 1500),
    (11, 11, 1, 3, 'refusee',      'annule',      7, 1000),
    (12, 12, 1, 4, 'annulee',      'annule',      9, 1000),
    (13, 13, 1, 1, 'echec',        'echec',      12, 1000),
    (14, 14, 2, 2, 'livree',       'confirme',   20, 2000),
    (15, 15, 2, 3, 'livree',       'confirme',    6,    0),
    (16, 16, 2, 4, 'nouvelle',     'en_attente',  0, 2000),
    (17, 17, 3, 1, 'livree',       'confirme',   22, 1000),
    (18, 18, 1, 2, 'livree',       'confirme',    3, 1000),
    (19, 18, 3, 2, 'livree',       'confirme',    3, 1000),
    (20, 19, 3, 3, 'preparation',  'confirme',    1, 1000)
  ) as s(n, commande, boutique, client, statut, paiement, jours, frais);

  create temp table t_lignes on commit drop as
  select l.n, l.sc, l.quantite, l.offre, l.variante, coalesce(l.offre, v.produit) as produit,
         coalesce(v.promo, v.prix, p.promo, p.prix) as prix,
         'TEST-' || p.nom || coalesce(' (' || v.libelle || ')', '') as nom,
         'TEST-SKU-' || lpad(p.n::text, 2, '0') || coalesce('-' || upper(v.valeur), '') as sku
  from (values
    -- n, sous-commande, offre, variante, quantité
    ( 1,  1,  1, null::int, 2), ( 2,  1,  2, null, 3), ( 3,  2,  1, null, 1), ( 4,  3, null, 2, 2),
    ( 5,  4,  5, null, 4),      ( 6,  4,  4, null, 2), ( 7,  5,  1, null, 3), ( 8,  6,  2, null, 5),
    ( 9,  7,  1, null, 1),      (10,  8, null, 1, 1),  (11,  9,  5, null, 2), (12, 10,  1, null, 2),
    (13, 11,  3, null, 2),      (14, 12,  4, null, 1), (15, 13,  6, null, 3), (16, 14, null, 3, 1),
    (17, 14, 10, null, 1),      (18, 15, null, 6, 2),  (19, 16, null, 8, 1),  (20, 17, 16, null, 4),
    (21, 17, 17, null, 1),      (22, 18,  2, null, 2), (23, 19, 15, null, 2), (24, 20, null, 11, 1)
  ) as l(n, sc, offre, variante, quantite)
  left join t_variantes v on v.n = l.variante
  join t_produits p on p.n = coalesce(l.offre, v.produit);

  create temp table t_montants on commit drop as
  select s.*, m.brut, b.plan_code, pl.commission_pct, now() - make_interval(days => s.jours, hours => 2) as cree
  from t_sc s
  join (select sc, sum(prix * quantite)::integer as brut from t_lignes group by sc) m on m.sc = s.n
  join public.boutiques b on b.id = pg_temp.idt(2, s.boutique)
  join public.plans_boutiques pl on pl.code = b.plan_code
  where s.nouvelle;
  select count(*) into v_nouvelles from t_montants;

  insert into public.commandes_principales (id, reference, client_user_id, client_nom, client_telephone, adresse_livraison, ville_livraison, instructions_livraison, statut,
    sous_total_produits_xof, total_livraison_xof, total_commande_xof, cle_idempotence, created_at, updated_at, date_livraison, heure_livraison)
  select pg_temp.idt(8, commande), 'MC-TEST-' || lpad(commande::text, 3, '0'), pg_temp.idt(7, min(client)), 'TEST-Client ' || min(client),
         '00000000' || min(client), 'TEST-Adresse ' || min(client), 'Dakar', 'TEST-Ne pas livrer',
         case when bool_and(statut = 'livree') then 'terminee' when bool_and(statut in ('annulee', 'refusee', 'echec')) then 'annulee'
              when bool_and(statut = 'nouvelle') then 'nouvelle' else 'en_traitement' end,
         sum(brut), sum(frais), sum(brut + frais), 'test-commande-' || commande, min(cree), min(cree), (min(cree) + interval '1 day')::date, '10:00'
  from t_montants group by commande
  on conflict do nothing;

  -- Le déclencheur de la base crée lui-même la commission de chaque sous-commande.
  insert into public.sous_commandes (id, reference, commande_principale_id, boutique_id, statut, paiement_statut, mode_livraison, frais_livraison_beneficiaire, frais_livraison_xof,
    sous_total_brut_xof, montant_produits_xof, base_commission_xof, total_a_payer_xof, plan_code_snapshot, commission_pct_snapshot, created_at, updated_at)
  select pg_temp.idt(9, n), 'SMC-TEST-' || lpad(n::text, 3, '0'), pg_temp.idt(8, commande), pg_temp.idt(2, boutique), statut, paiement, 'boutique',
         case when frais > 0 then 'boutique' end, frais, brut, brut, brut, brut + frais, plan_code, commission_pct, cree, cree
  from t_montants
  on conflict do nothing;

  insert into public.sous_commande_lignes (id, sous_commande_id, offre_id, variante_id, produit_id, nom_produit_snapshot, sku_snapshot, variante_sku, prix_unitaire_xof, quantite)
  select pg_temp.idt(10, l.n), pg_temp.idt(9, l.sc), case when l.offre is not null then pg_temp.idt(4, l.offre) end, case when l.variante is not null then pg_temp.idt(5, l.variante) end,
         'test-produit-' || lpad(l.produit::text, 2, '0'), l.nom, l.sku, case when l.variante is not null then l.sku end, l.prix, l.quantite
  from t_lignes l join t_montants s on s.n = l.sc
  on conflict do nothing;

  -- L'historique n'a pas de clé fixe : il n'est écrit que pour les sous-commandes créées à ce passage.
  insert into public.sous_commande_evenements (sous_commande_id, acteur_type, evenement, ancien_statut, nouveau_statut, details, created_at)
  select pg_temp.idt(9, n), 'systeme', 'statut_modifie', 'nouvelle', statut,
         case when statut in ('annulee', 'refusee', 'echec') then '{"motif": "TEST-Motif fictif"}'::jsonb else '{}'::jsonb end, cree + interval '1 hour'
  from t_montants where statut <> 'nouvelle';

  insert into public.paiements (id, sous_commande_id, nature, beneficiaire_type, beneficiaire_organisation_id, mode_paiement, prestataire, reference_prestataire, cle_idempotence,
    montant_xof, statut, confirme_at, verifie_at, motif_rejet, created_at)
  select pg_temp.idt(11, s.n), pg_temp.idt(9, s.n), 'produits', 'boutique', b.organisation_id, case when s.n % 2 = 0 then 'orange_money' else 'wave' end, 'test',
         'TEST-PAIEMENT-' || lpad(s.n::text, 3, '0'), 'test-paiement-' || s.n, s.brut,
         case s.paiement when 'confirme' then 'confirme' when 'echec' then 'echec' when 'annule' then 'annule' else 'initie' end,
         case when s.paiement = 'confirme' then s.cree + interval '30 minutes' end, case when s.paiement in ('confirme', 'echec') then s.cree + interval '30 minutes' end,
         case when s.paiement = 'echec' then 'TEST-Référence introuvable' end, s.cree
  from t_montants s join public.boutiques b on b.id = pg_temp.idt(2, s.boutique)
  on conflict do nothing;

  update public.commissions c set statut = 'annulee', updated_at = now()
  from t_montants s
  where c.sous_commande_id = pg_temp.idt(9, s.n) and s.statut in ('annulee', 'refusee', 'echec') and c.statut = 'a_regler';

  -- ---------- Avis publiés ----------
  insert into public.evaluations (id, sous_commande_id, auteur_type, auteur_user_id, cible_type, cible_boutique_id, note, commentaire, visibilite, statut, created_at)
  select pg_temp.idt(12, a.sc), pg_temp.idt(9, s.n), 'client', pg_temp.idt(7, s.client), 'boutique', pg_temp.idt(2, s.boutique), a.note, a.commentaire, 'public', 'publie', s.cree + interval '1 day'
  from (values
    ( 1, 5, 'TEST-Très bon riz, livraison rapide.'), ( 2, 4, 'TEST-Conforme à la description.'), ( 3, 2, 'TEST-Pot de miel mal fermé.'),
    ( 4, 5, null), (14, 4, 'TEST-Belle broderie.'), (17, 3, 'TEST-Correct, un peu cher.')
  ) as a(sc, note, commentaire) join t_montants s on s.n = a.sc
  on conflict do nothing;

  -- ---------- Relevés : réglé, en retard, annulé, à régler ----------
  -- Les commandes livrées 5, 14, 15, 18 et 19 restent hors relevé : elles alimentent « à relever ».
  create temp table t_releves on commit drop as
  select r.*, not exists (select 1 from public.releves_commission x where x.id = pg_temp.idt(13, r.n)) as nouveau
  from (values
    (1, 1, array[1, 2], 'regle',  50, -43),
    (2, 1, array[3, 4], 'emis',   20, -10),
    (3, 2, array[14],   'annule', 15,  -8),
    (4, 3, array[17],   'emis',   10,  10)
  ) as r(n, boutique, sc, statut, jours, echeance);

  insert into public.releves_commission (id, reference, boutique_id, jusqu_au, nb_commandes, base_xof, montant_xof, statut, echeance, mode_reglement, reference_paiement, regle_at, note, cree_par, created_at)
  select pg_temp.idt(13, r.n), 'REL-TEST-' || lpad(r.n::text, 3, '0'), pg_temp.idt(2, r.boutique), current_date - r.jours, count(*), sum(c.base_eligible_xof), sum(c.montant_commission_xof),
         r.statut, current_date + r.echeance, case when r.statut = 'regle' then 'wave' end, case when r.statut = 'regle' then 'TEST-REGLEMENT-001' end,
         case when r.statut = 'regle' then now() - interval '45 days' end, 'TEST-Relevé fictif', 'TEST-Script', now() - make_interval(days => r.jours)
  from t_releves r join public.commissions c on c.sous_commande_id in (select pg_temp.idt(9, x) from unnest(r.sc) x)
  where r.nouveau
  group by r.n, r.boutique, r.statut, r.jours, r.echeance
  on conflict do nothing;

  update public.commissions c
     set releve_id = pg_temp.idt(13, r.n), statut = case when r.statut = 'regle' then 'reglee' else c.statut end, updated_at = now()
  from t_releves r
  where r.nouveau and r.statut <> 'annule' and c.releve_id is null and c.sous_commande_id in (select pg_temp.idt(9, x) from unnest(r.sc) x);

  raise notice 'Données fictives prêtes : % sous-commandes créées à ce passage (0 = déjà en place).', v_nouvelles;
end
$donnees$;

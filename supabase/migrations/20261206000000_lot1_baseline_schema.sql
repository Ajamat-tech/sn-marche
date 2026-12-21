-- Migration de base idempotente du schéma SN MARKET (Lot 1, étape 3).
-- Générée à partir de supabase/schema.sql (état live du 2026-12-18).
-- Applicable sur une base vide comme sur la base existante : chaque objet est créé
-- uniquement s'il est absent ; les fonctions et vues sont remplacées à l'identique.
-- Rollback : supabase/rollbacks/20261206000000_lot1_baseline_schema_down.sql

begin;

create schema if not exists public;
set search_path = public, pg_catalog;

-- Séquences non portées par une colonne identity
create sequence if not exists public."login_attempts_id_seq"
    as bigint
    increment by 1
    minvalue 1
    maxvalue 9223372036854775807
    start with 1
    cache 1
    no cycle;


-- Tables
create table if not exists public."abonnements_boutiques" (
    "id" uuid default gen_random_uuid() not null,
    "boutique_id" uuid not null,
    "plan_code" text not null,
    "statut" text default 'actif'::text not null,
    "prix_mensuel_snapshot_xof" integer not null,
    "commission_pct_snapshot" numeric(5,2) not null,
    "periode_debut" date not null,
    "periode_fin" date,
    "mode_renouvellement" text default 'manuel'::text not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."acces" (
    "role" text not null,
    "salt" text not null,
    "hash" text not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."adresses_clients" (
    "id" uuid default gen_random_uuid() not null,
    "user_id" uuid not null,
    "libelle" text,
    "adresse" text not null,
    "ville" text,
    "instructions" text,
    "lat" double precision,
    "lng" double precision,
    "principale" boolean default false not null,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."ajustements_commissions" (
    "id" uuid default gen_random_uuid() not null,
    "commission_id" uuid not null,
    "remboursement_id" uuid,
    "variation_base_xof" integer not null,
    "variation_commission_xof" integer not null,
    "motif" text not null,
    "cle_idempotence" text not null,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."boutique_bannieres" (
    "id" uuid default gen_random_uuid() not null,
    "boutique_id" uuid not null,
    "image_path" text not null,
    "alt" text,
    "ordre" integer default 0 not null,
    "actif" boolean default true not null,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."boutiques" (
    "id" uuid default gen_random_uuid() not null,
    "organisation_id" uuid not null,
    "slug" text not null,
    "nom_public" text not null,
    "description" text,
    "logo_path" text,
    "telephone_public" text,
    "email_public" text,
    "adresse" text,
    "ville" text,
    "pays" text default 'SN'::text not null,
    "statut" text default 'en_attente'::text not null,
    "est_boutique_proprietaire" boolean default false not null,
    "plan_code" text default 'starter'::text not null,
    "modes_livraison" text[] default ARRAY['plateforme'::text, 'boutique'::text] not null,
    "accepte_commandes" boolean default true not null,
    "validation_at" timestamp with time zone,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null,
    "quartier" text,
    "whatsapp" text,
    "wave_link" text,
    "om_numero" text,
    "ouverte" boolean default true not null,
    "message_fermeture" text default ''::text not null,
    "horaire_debut" text default '08:00'::text not null,
    "horaire_fin" text default '21:00'::text not null,
    "jours_fermes" jsonb default '[]'::jsonb not null,
    "frais_zone_a" integer default 1000 not null,
    "frais_zone_b" integer default 1500 not null,
    "ordre" integer default 0 not null,
    "categories" text[] default '{}'::text[] not null,
    "horaires_semaine" jsonb default '[]'::jsonb not null,
    "banniere_path" text
);

create table if not exists public."commande_evenements" (
    "id" bigint generated always as identity,
    "commande_id" text not null,
    "acteur_user_id" uuid,
    "acteur_role" text not null,
    "evenement" text not null,
    "ancien_statut" text,
    "nouveau_statut" text,
    "details" jsonb default '{}'::jsonb not null,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."commandes" (
    "id" text not null,
    "created_at" timestamp with time zone default now() not null,
    "nom" text not null,
    "tel" text not null,
    "adresse" text not null,
    "heure" text not null,
    "lat" double precision,
    "lng" double precision,
    "panier" jsonb not null,
    "sous_total" integer not null,
    "frais_livraison" integer not null,
    "total" integer not null,
    "statut" text default 'nouvelle'::text not null,
    "ip" text,
    "motif_annulation" text,
    "paiement_mode" text,
    "paiement_ref" text,
    "boutique_id" uuid,
    "date_livraison" date
);

create table if not exists public."commandes_principales" (
    "id" uuid default gen_random_uuid() not null,
    "reference" text default ('MC-'::text || upper(substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 12))) not null,
    "client_user_id" uuid not null,
    "client_nom" text not null,
    "client_telephone" text not null,
    "client_email" text,
    "adresse_livraison" text not null,
    "ville_livraison" text,
    "instructions_livraison" text,
    "latitude" double precision,
    "longitude" double precision,
    "statut" text default 'nouvelle'::text not null,
    "sous_total_produits_xof" integer default 0 not null,
    "total_remises_xof" integer default 0 not null,
    "total_livraison_xof" integer default 0 not null,
    "total_commande_xof" integer default 0 not null,
    "devise" text default 'XOF'::text not null,
    "cle_idempotence" text,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null,
    "date_livraison" date,
    "heure_livraison" text
);

create table if not exists public."commissions" (
    "id" uuid default gen_random_uuid() not null,
    "sous_commande_id" uuid not null,
    "boutique_id" uuid not null,
    "plan_code_snapshot" text not null,
    "taux_snapshot" numeric(5,2) not null,
    "base_eligible_xof" integer not null,
    "montant_commission_xof" integer not null,
    "statut" text default 'a_regler'::text not null,
    "echeance_at" timestamp with time zone,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null,
    "releve_id" uuid
);

create table if not exists public."comptes" (
    "id" uuid default gen_random_uuid() not null,
    "login" text not null,
    "nom" text not null,
    "role" text not null,
    "pin_salt" text not null,
    "pin_hash" text not null,
    "actif" boolean default true not null,
    "created_at" timestamp with time zone default now() not null,
    "derniere_connexion" timestamp with time zone,
    "auth_user_id" uuid,
    "boutique_id" uuid,
    "equipe_role" text
);

create table if not exists public."contenu_site" (
    "cle" text not null,
    "valeur" jsonb not null,
    "maj_le" timestamp with time zone default now() not null,
    "maj_par" text
);

create table if not exists public."demandes_acces" (
    "id" uuid default gen_random_uuid() not null,
    "compte_id" uuid not null,
    "compte_nom" text not null,
    "role_equipe" text not null,
    "permission" text not null,
    "motif" text not null,
    "statut" text default 'en_attente'::text not null,
    "duree" text,
    "reponse" text,
    "decide_par" text,
    "decide_le" timestamp with time zone,
    "expire_le" timestamp with time zone,
    "usages_restants" integer,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."evaluations" (
    "id" uuid default gen_random_uuid() not null,
    "sous_commande_id" uuid not null,
    "auteur_type" text not null,
    "auteur_user_id" uuid,
    "auteur_compte_id" uuid,
    "auteur_livreur_boutique_id" uuid,
    "cible_type" text not null,
    "cible_boutique_id" uuid,
    "cible_livreur_user_id" uuid,
    "cible_livreur_boutique_id" uuid,
    "cible_client_user_id" uuid,
    "note" smallint not null,
    "commentaire" text,
    "visibilite" text default 'public'::text not null,
    "statut" text default 'en_attente'::text not null,
    "motif_masquage" text,
    "masque_par_compte_id" uuid,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."journal" (
    "id" bigint generated always as identity,
    "created_at" timestamp with time zone default now() not null,
    "acteur_id" text not null,
    "acteur_nom" text not null,
    "acteur_role" text not null,
    "action" text not null,
    "ressource" text not null,
    "ressource_id" text,
    "avant" jsonb,
    "apres" jsonb,
    "boutique_id" uuid
);

create table if not exists public."livreurs" (
    "user_id" uuid not null,
    "statut" text default 'en_verification'::text not null,
    "mode_transport" text,
    "zone_service" text,
    "document_path" text,
    "document_verifie_at" timestamp with time zone,
    "derniere_lat" double precision,
    "derniere_lng" double precision,
    "position_at" timestamp with time zone,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."livreurs_boutique" (
    "id" uuid default gen_random_uuid() not null,
    "boutique_id" uuid not null,
    "user_id" uuid,
    "nom" text not null,
    "telephone" text not null,
    "mode_transport" text,
    "statut" text default 'en_verification'::text not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."livreurs_documents" (
    "id" uuid default gen_random_uuid() not null,
    "dossier_id" uuid not null,
    "type" text not null,
    "path" text not null,
    "statut" text default 'a_verifier'::text not null,
    "motif" text,
    "verifie_par" text,
    "verifie_le" timestamp with time zone,
    "expire_le" date,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."livreurs_dossiers" (
    "id" uuid default gen_random_uuid() not null,
    "nom" text not null,
    "telephone" text not null,
    "mode_transport" text not null,
    "zone" text,
    "adresse_domicile" text,
    "garant_nom" text,
    "garant_telephone" text,
    "garant_lien" text,
    "charte_version" text,
    "charte_signee_le" timestamp with time zone,
    "caution_xof" integer default 0 not null,
    "caution_statut" text default 'aucune'::text not null,
    "niveau" smallint default 1 not null,
    "statut" text default 'brouillon'::text not null,
    "motif" text,
    "cree_par_id" text,
    "cree_par" text,
    "valide_par" text,
    "valide_le" timestamp with time zone,
    "compte_id" uuid,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."login_attempts" (
    "id" bigint default nextval('login_attempts_id_seq'::regclass) not null,
    "ip" text not null,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."membres_organisation" (
    "id" uuid default gen_random_uuid() not null,
    "organisation_id" uuid not null,
    "user_id" uuid not null,
    "role" text not null,
    "actif" boolean default true not null,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."missions_livraison" (
    "id" uuid default gen_random_uuid() not null,
    "commande_id" text not null,
    "livreur_id" uuid,
    "statut" text default 'a_affecter'::text not null,
    "frais_livraison" integer default 0 not null,
    "code_confirmation_hash" text,
    "preuve_livraison_path" text,
    "attribuee_at" timestamp with time zone,
    "acceptee_at" timestamp with time zone,
    "retiree_at" timestamp with time zone,
    "livree_at" timestamp with time zone,
    "motif_echec" text,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."missions_logistiques" (
    "id" uuid default gen_random_uuid() not null,
    "sous_commande_id" uuid not null,
    "numero_mission" integer default 1 not null,
    "type_prestataire" text not null,
    "livreur_plateforme_id" uuid,
    "livreur_boutique_id" uuid,
    "statut" text default 'a_affecter'::text not null,
    "frais_livraison_xof" integer default 0 not null,
    "code_confirmation_hash" text,
    "preuve_livraison_path" text,
    "motif_echec" text,
    "attribuee_at" timestamp with time zone,
    "acceptee_at" timestamp with time zone,
    "retiree_at" timestamp with time zone,
    "livree_at" timestamp with time zone,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null,
    "livreur_compte_id" uuid,
    "code_livraison" text
);

create table if not exists public."offres_boutique" (
    "id" uuid default gen_random_uuid() not null,
    "boutique_id" uuid not null,
    "produit_id" text not null,
    "sku_boutique" text not null,
    "prix_xof" integer not null,
    "prix_promotionnel_xof" integer,
    "gestion_stock" boolean default false not null,
    "stock_disponible" integer,
    "est_disponible" boolean default true not null,
    "statut" text default 'active'::text not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null,
    "mis_en_avant" boolean default false not null,
    "couleur" text,
    "couleur_hex" text,
    "taille" text,
    "image_variante" text
);

create table if not exists public."organisations" (
    "id" uuid default gen_random_uuid() not null,
    "nom" text not null,
    "type" text not null,
    "statut" text default 'en_attente'::text not null,
    "telephone" text,
    "email" text,
    "adresse" text,
    "ville" text,
    "pays" text default 'SN'::text not null,
    "metadata" jsonb default '{}'::jsonb not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."paiements" (
    "id" uuid default gen_random_uuid() not null,
    "sous_commande_id" uuid not null,
    "nature" text not null,
    "beneficiaire_type" text not null,
    "beneficiaire_organisation_id" uuid not null,
    "mode_paiement" text not null,
    "prestataire" text,
    "reference_prestataire" text,
    "cle_idempotence" text not null,
    "montant_xof" integer not null,
    "devise" text default 'XOF'::text not null,
    "statut" text default 'en_attente'::text not null,
    "encaisse_par_livreur_boutique_id" uuid,
    "collecte_at" timestamp with time zone,
    "confirme_par_user_id" uuid,
    "confirme_at" timestamp with time zone,
    "metadata" jsonb default '{}'::jsonb not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null,
    "verifie_par_compte_id" uuid,
    "verifie_at" timestamp with time zone,
    "motif_rejet" text
);

create table if not exists public."parametres" (
    "cle" text not null,
    "valeur" jsonb not null
);

create table if not exists public."partenaires" (
    "organisation_id" uuid not null,
    "type_activite" text,
    "numero_identification" text,
    "commission_pct" numeric(5,2) default 0 not null,
    "delai_preparation_minutes" integer default 30 not null,
    "validation_at" timestamp with time zone,
    "notes_internes" text
);

create table if not exists public."plans_boutiques" (
    "code" text not null,
    "nom" text not null,
    "commission_pct" numeric(5,2) not null,
    "abonnement_mensuel_xof" integer default 0 not null,
    "devise" text default 'XOF'::text not null,
    "fonctionnalites" jsonb default '{}'::jsonb not null,
    "actif" boolean default true not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."plateforme_configuration" (
    "id" smallint not null,
    "organisation_operatrice_id" uuid not null,
    "nom_plateforme" text default 'SN MARKET'::text not null,
    "devise" text default 'XOF'::text not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."product_variants" (
    "id" uuid default gen_random_uuid() not null,
    "produit_id" text not null,
    "boutique_id" uuid not null,
    "sku" text not null,
    "options" jsonb default '{}'::jsonb not null,
    "price_fcfa" integer not null,
    "promo_price_fcfa" integer,
    "stock" integer,
    "image_url" text,
    "actif" boolean default true not null,
    "est_disponible" boolean default true not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."produits" (
    "id" text not null,
    "name" text not null,
    "price" integer not null,
    "category" text not null,
    "img" text default 'images/placeholder.png'::text not null,
    "kind" text default 'produit'::text not null,
    "contenu" jsonb,
    "disponible" boolean default true not null,
    "actif" boolean default true not null,
    "sort" integer default 0 not null,
    "updated_at" timestamp with time zone default now() not null,
    "rupture_depuis" timestamp with time zone,
    "cree_par_boutique_id" uuid,
    "boutique_proprietaire_id" uuid,
    "public_cible" text,
    "description" text,
    "cree_le" timestamp with time zone default now() not null,
    "brand" text,
    "rayon" text,
    "shop_collection" text,
    "tags" text[] default '{}'::text[] not null,
    "option_axes" jsonb default '[]'::jsonb not null,
    "has_variants" boolean default false not null,
    "made_in_senegal" boolean default false not null,
    "terroir" boolean default false not null,
    "featured" boolean default false not null,
    "badges" jsonb default '[]'::jsonb not null
);

create table if not exists public."profils" (
    "user_id" uuid not null,
    "type_compte" text default 'client'::text not null,
    "nom_complet" text,
    "telephone" text,
    "avatar_path" text,
    "actif" boolean default true not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."push_abonnements" (
    "id" uuid default gen_random_uuid() not null,
    "espace" text not null,
    "acteur_cle" text not null,
    "compte_id" uuid,
    "boutique_id" uuid,
    "endpoint" text not null,
    "p256dh" text not null,
    "auth" text not null,
    "expiration_epoch" bigint,
    "user_agent" text,
    "actif" boolean default true not null,
    "echecs" integer default 0 not null,
    "cree_le" timestamp with time zone default now() not null,
    "maj_le" timestamp with time zone default now() not null
);

create table if not exists public."push_config" (
    "id" boolean default true not null,
    "endpoint_url" text,
    "cron_secret" text default (replace((gen_random_uuid())::text, '-'::text, ''::text) || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null,
    "rappel_minutes" integer default 2 not null,
    "actif" boolean default false not null,
    "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."push_envois" (
    "abonnement_id" uuid not null,
    "cle_evenement" text not null,
    "dernier_envoi" timestamp with time zone default now() not null,
    "nb_envois" integer default 1 not null,
    "statut" text default 'envoye'::text not null
);

create table if not exists public."reglements_commissions" (
    "id" uuid default gen_random_uuid() not null,
    "boutique_id" uuid not null,
    "montant_xof" integer not null,
    "mode_reglement" text not null,
    "reference_reglement" text,
    "statut" text default 'en_attente'::text not null,
    "recu_at" timestamp with time zone,
    "verifie_par_user_id" uuid,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."releves_commission" (
    "id" uuid default gen_random_uuid() not null,
    "reference" text not null,
    "boutique_id" uuid not null,
    "jusqu_au" date not null,
    "nb_commandes" integer not null,
    "base_xof" integer not null,
    "montant_xof" integer not null,
    "statut" text default 'emis'::text not null,
    "echeance" date,
    "mode_reglement" text,
    "reference_paiement" text,
    "regle_at" timestamp with time zone,
    "note" text,
    "cree_par" text,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."remboursements" (
    "id" uuid default gen_random_uuid() not null,
    "paiement_id" uuid not null,
    "montant_xof" integer not null,
    "motif" text not null,
    "statut" text default 'demande'::text not null,
    "reference_prestataire" text,
    "demande_par_user_id" uuid,
    "traite_par_user_id" uuid,
    "traite_at" timestamp with time zone,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."sous_commande_evenements" (
    "id" bigint generated always as identity,
    "sous_commande_id" uuid not null,
    "acteur_user_id" uuid,
    "acteur_type" text not null,
    "evenement" text not null,
    "ancien_statut" text,
    "nouveau_statut" text,
    "details" jsonb default '{}'::jsonb not null,
    "created_at" timestamp with time zone default now() not null
);

create table if not exists public."sous_commande_lignes" (
    "id" uuid default gen_random_uuid() not null,
    "sous_commande_id" uuid not null,
    "offre_id" uuid,
    "produit_id" text not null,
    "nom_produit_snapshot" text not null,
    "sku_snapshot" text not null,
    "prix_unitaire_xof" integer not null,
    "quantite" integer not null,
    "remise_boutique_xof" integer default 0 not null,
    "remise_plateforme_xof" integer default 0 not null,
    "montant_brut_xof" integer generated always as ((prix_unitaire_xof * quantite)) stored,
    "base_commission_xof" integer generated always as (((prix_unitaire_xof * quantite) - remise_boutique_xof)) stored,
    "montant_client_xof" integer generated always as ((((prix_unitaire_xof * quantite) - remise_boutique_xof) - remise_plateforme_xof)) stored,
    "created_at" timestamp with time zone default now() not null,
    "variante_id" uuid,
    "variante_sku" text
);

create table if not exists public."sous_commandes" (
    "id" uuid default gen_random_uuid() not null,
    "reference" text default ('SMC-'::text || upper(substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 12))) not null,
    "commande_principale_id" uuid not null,
    "boutique_id" uuid not null,
    "statut" text default 'nouvelle'::text not null,
    "paiement_statut" text default 'en_attente'::text not null,
    "mode_livraison" text,
    "frais_livraison_beneficiaire" text,
    "frais_livraison_xof" integer default 0 not null,
    "sous_total_brut_xof" integer default 0 not null,
    "remise_boutique_xof" integer default 0 not null,
    "remise_plateforme_xof" integer default 0 not null,
    "montant_produits_xof" integer default 0 not null,
    "base_commission_xof" integer default 0 not null,
    "total_a_payer_xof" integer default 0 not null,
    "plan_code_snapshot" text not null,
    "commission_pct_snapshot" numeric(5,2) not null,
    "devise" text default 'XOF'::text not null,
    "created_at" timestamp with time zone default now() not null,
    "updated_at" timestamp with time zone default now() not null,
    "reservation_expire_at" timestamp with time zone
);

create table if not exists public."stocks_mouvements" (
    "id" uuid default gen_random_uuid() not null,
    "offre_id" uuid,
    "type_mouvement" text not null,
    "variation" integer not null,
    "stock_avant" integer not null,
    "stock_apres" integer not null,
    "motif" text,
    "acteur_user_id" uuid,
    "reference_type" text,
    "reference_id" text,
    "created_at" timestamp with time zone default now() not null,
    "variante_id" uuid
);


-- Contraintes
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'abonnements_boutiques_pkey'
      and conrelid = 'public."abonnements_boutiques"'::regclass
  ) then
    alter table public."abonnements_boutiques" add constraint "abonnements_boutiques_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'abonnements_boutiques_commission_pct_snapshot_check'
      and conrelid = 'public."abonnements_boutiques"'::regclass
  ) then
    alter table public."abonnements_boutiques" add constraint "abonnements_boutiques_commission_pct_snapshot_check" CHECK (commission_pct_snapshot >= 0::numeric AND commission_pct_snapshot <= 100::numeric);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'abonnements_boutiques_mode_renouvellement_check'
      and conrelid = 'public."abonnements_boutiques"'::regclass
  ) then
    alter table public."abonnements_boutiques" add constraint "abonnements_boutiques_mode_renouvellement_check" CHECK (mode_renouvellement = ANY (ARRAY['manuel'::text, 'automatique'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'abonnements_boutiques_periode_check'
      and conrelid = 'public."abonnements_boutiques"'::regclass
  ) then
    alter table public."abonnements_boutiques" add constraint "abonnements_boutiques_periode_check" CHECK (periode_fin IS NULL OR periode_fin >= periode_debut);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'abonnements_boutiques_prix_mensuel_snapshot_xof_check'
      and conrelid = 'public."abonnements_boutiques"'::regclass
  ) then
    alter table public."abonnements_boutiques" add constraint "abonnements_boutiques_prix_mensuel_snapshot_xof_check" CHECK (prix_mensuel_snapshot_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'abonnements_boutiques_statut_check'
      and conrelid = 'public."abonnements_boutiques"'::regclass
  ) then
    alter table public."abonnements_boutiques" add constraint "abonnements_boutiques_statut_check" CHECK (statut = ANY (ARRAY['en_attente'::text, 'actif'::text, 'expire'::text, 'suspendu'::text, 'annule'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'acces_pkey'
      and conrelid = 'public."acces"'::regclass
  ) then
    alter table public."acces" add constraint "acces_pkey" PRIMARY KEY (role);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'acces_role_check'
      and conrelid = 'public."acces"'::regclass
  ) then
    alter table public."acces" add constraint "acces_role_check" CHECK (role = ANY (ARRAY['vendeur'::text, 'admin'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'adresses_clients_pkey'
      and conrelid = 'public."adresses_clients"'::regclass
  ) then
    alter table public."adresses_clients" add constraint "adresses_clients_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ajustements_commissions_pkey'
      and conrelid = 'public."ajustements_commissions"'::regclass
  ) then
    alter table public."ajustements_commissions" add constraint "ajustements_commissions_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ajustements_commissions_cle_idempotence_key'
      and conrelid = 'public."ajustements_commissions"'::regclass
  ) then
    alter table public."ajustements_commissions" add constraint "ajustements_commissions_cle_idempotence_key" UNIQUE (cle_idempotence);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ajustements_commissions_variation_base_xof_check'
      and conrelid = 'public."ajustements_commissions"'::regclass
  ) then
    alter table public."ajustements_commissions" add constraint "ajustements_commissions_variation_base_xof_check" CHECK (variation_base_xof <> 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutique_bannieres_pkey'
      and conrelid = 'public."boutique_bannieres"'::regclass
  ) then
    alter table public."boutique_bannieres" add constraint "boutique_bannieres_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_pkey'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_slug_key'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_slug_key" UNIQUE (slug);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_categories_valides'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_categories_valides" CHECK (categories <@ ARRAY['mode'::text, 'tech'::text, 'electromenager'::text, 'beaute'::text, 'alimentation'::text]);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_frais_ck'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_frais_ck" CHECK (frais_zone_a >= 0 AND frais_zone_b >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_modes_livraison_check'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_modes_livraison_check" CHECK (cardinality(modes_livraison) > 0 AND modes_livraison <@ ARRAY['plateforme'::text, 'boutique'::text]);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_statut_check'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_statut_check" CHECK (statut = ANY (ARRAY['brouillon'::text, 'en_attente'::text, 'active'::text, 'suspendue'::text, 'refusee'::text, 'archivee'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_wave_ck'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_wave_ck" CHECK (wave_link IS NULL OR wave_link ~ '^https://pay\.wave\.com/'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_whatsapp_ck'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_whatsapp_ck" CHECK (whatsapp IS NULL OR whatsapp ~ '^[0-9]{8,15}$'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commande_evenements_pkey'
      and conrelid = 'public."commande_evenements"'::regclass
  ) then
    alter table public."commande_evenements" add constraint "commande_evenements_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_pkey'
      and conrelid = 'public."commandes"'::regclass
  ) then
    alter table public."commandes" add constraint "commandes_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_frais_livraison_check'
      and conrelid = 'public."commandes"'::regclass
  ) then
    alter table public."commandes" add constraint "commandes_frais_livraison_check" CHECK (frais_livraison >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_sous_total_check'
      and conrelid = 'public."commandes"'::regclass
  ) then
    alter table public."commandes" add constraint "commandes_sous_total_check" CHECK (sous_total > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_statut_check'
      and conrelid = 'public."commandes"'::regclass
  ) then
    alter table public."commandes" add constraint "commandes_statut_check" CHECK (statut = ANY (ARRAY['nouvelle'::text, 'preparation'::text, 'livraison'::text, 'livree'::text, 'annulee'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_total_check'
      and conrelid = 'public."commandes"'::regclass
  ) then
    alter table public."commandes" add constraint "commandes_total_check" CHECK (total > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_pkey'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_cle_idempotence_key'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_cle_idempotence_key" UNIQUE (cle_idempotence);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_reference_key'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_reference_key" UNIQUE (reference);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_devise_check'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_devise_check" CHECK (devise = 'XOF'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_latitude_check'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_latitude_check" CHECK (latitude IS NULL OR latitude >= '-90'::integer::double precision AND latitude <= 90::double precision);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_longitude_check'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_longitude_check" CHECK (longitude IS NULL OR longitude >= '-180'::integer::double precision AND longitude <= 180::double precision);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_sous_total_produits_xof_check'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_sous_total_produits_xof_check" CHECK (sous_total_produits_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_statut_check'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_statut_check" CHECK (statut = ANY (ARRAY['nouvelle'::text, 'en_traitement'::text, 'partiellement_terminee'::text, 'terminee'::text, 'annulee'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_total_commande_xof_check'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_total_commande_xof_check" CHECK (total_commande_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_total_livraison_xof_check'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_total_livraison_xof_check" CHECK (total_livraison_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_total_remises_xof_check'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_total_remises_xof_check" CHECK (total_remises_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_pkey'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_sous_commande_id_key'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_sous_commande_id_key" UNIQUE (sous_commande_id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_base_eligible_xof_check'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_base_eligible_xof_check" CHECK (base_eligible_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_calcul_ck'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_calcul_ck" CHECK (montant_commission_xof::numeric = round(base_eligible_xof::numeric * taux_snapshot / 100.0));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_montant_commission_xof_check'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_montant_commission_xof_check" CHECK (montant_commission_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_statut_check'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_statut_check" CHECK (statut = ANY (ARRAY['a_calculer'::text, 'a_regler'::text, 'partiellement_reglee'::text, 'reglee'::text, 'contestee'::text, 'annulee'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_taux_snapshot_check'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_taux_snapshot_check" CHECK (taux_snapshot >= 0::numeric AND taux_snapshot <= 100::numeric);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'comptes_pkey'
      and conrelid = 'public."comptes"'::regclass
  ) then
    alter table public."comptes" add constraint "comptes_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'comptes_login_key'
      and conrelid = 'public."comptes"'::regclass
  ) then
    alter table public."comptes" add constraint "comptes_login_key" UNIQUE (login);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'comptes_equipe_role_check'
      and conrelid = 'public."comptes"'::regclass
  ) then
    alter table public."comptes" add constraint "comptes_equipe_role_check" CHECK (equipe_role IS NULL OR (equipe_role = ANY (ARRAY['proprietaire'::text, 'responsable'::text, 'acquisition'::text, 'catalogue'::text, 'relation'::text, 'logistique'::text, 'finance'::text, 'lecture'::text])));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'comptes_login_check'
      and conrelid = 'public."comptes"'::regclass
  ) then
    alter table public."comptes" add constraint "comptes_login_check" CHECK (login ~ '^[a-z0-9._-]{3,30}$'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'comptes_role_check'
      and conrelid = 'public."comptes"'::regclass
  ) then
    alter table public."comptes" add constraint "comptes_role_check" CHECK (role = ANY (ARRAY['staff'::text, 'admin'::text, 'partner'::text, 'livreur'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'contenu_site_pkey'
      and conrelid = 'public."contenu_site"'::regclass
  ) then
    alter table public."contenu_site" add constraint "contenu_site_pkey" PRIMARY KEY (cle);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'demandes_acces_pkey'
      and conrelid = 'public."demandes_acces"'::regclass
  ) then
    alter table public."demandes_acces" add constraint "demandes_acces_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'demandes_acces_duree_check'
      and conrelid = 'public."demandes_acces"'::regclass
  ) then
    alter table public."demandes_acces" add constraint "demandes_acces_duree_check" CHECK (duree = ANY (ARRAY['une_fois'::text, '24h'::text, '7j'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'demandes_acces_motif_check'
      and conrelid = 'public."demandes_acces"'::regclass
  ) then
    alter table public."demandes_acces" add constraint "demandes_acces_motif_check" CHECK (char_length(motif) >= 5 AND char_length(motif) <= 400);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'demandes_acces_statut_check'
      and conrelid = 'public."demandes_acces"'::regclass
  ) then
    alter table public."demandes_acces" add constraint "demandes_acces_statut_check" CHECK (statut = ANY (ARRAY['en_attente'::text, 'accordee'::text, 'refusee'::text, 'expiree'::text, 'annulee'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_pkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_unique'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_unique" UNIQUE (sous_commande_id, auteur_type, cible_type);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_auteur_ck'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_auteur_ck" CHECK (auteur_type = 'client'::text AND auteur_user_id IS NOT NULL AND auteur_compte_id IS NULL AND auteur_livreur_boutique_id IS NULL OR auteur_type = 'livreur_plateforme'::text AND auteur_user_id IS NOT NULL AND auteur_compte_id IS NULL AND auteur_livreur_boutique_id IS NULL OR auteur_type = 'boutique'::text AND auteur_compte_id IS NOT NULL AND auteur_user_id IS NULL AND auteur_livreur_boutique_id IS NULL OR auteur_type = 'livreur_boutique'::text AND auteur_livreur_boutique_id IS NOT NULL AND auteur_user_id IS NULL AND auteur_compte_id IS NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_auteur_type_check'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_auteur_type_check" CHECK (auteur_type = ANY (ARRAY['client'::text, 'boutique'::text, 'livreur_plateforme'::text, 'livreur_boutique'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_cible_ck'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_cible_ck" CHECK (cible_type = 'boutique'::text AND cible_boutique_id IS NOT NULL AND cible_livreur_user_id IS NULL AND cible_livreur_boutique_id IS NULL AND cible_client_user_id IS NULL OR cible_type = 'livreur_plateforme'::text AND cible_livreur_user_id IS NOT NULL AND cible_boutique_id IS NULL AND cible_livreur_boutique_id IS NULL AND cible_client_user_id IS NULL OR cible_type = 'livreur_boutique'::text AND cible_livreur_boutique_id IS NOT NULL AND cible_boutique_id IS NULL AND cible_livreur_user_id IS NULL AND cible_client_user_id IS NULL OR cible_type = 'client'::text AND cible_client_user_id IS NOT NULL AND cible_boutique_id IS NULL AND cible_livreur_user_id IS NULL AND cible_livreur_boutique_id IS NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_cible_type_check'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_cible_type_check" CHECK (cible_type = ANY (ARRAY['boutique'::text, 'livreur_plateforme'::text, 'livreur_boutique'::text, 'client'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_commentaire_check'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_commentaire_check" CHECK (commentaire IS NULL OR char_length(commentaire) <= 500);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_note_check'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_note_check" CHECK (note >= 1 AND note <= 5);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_paires_ck'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_paires_ck" CHECK (auteur_type = 'client'::text AND (cible_type = ANY (ARRAY['boutique'::text, 'livreur_plateforme'::text, 'livreur_boutique'::text])) OR (auteur_type = ANY (ARRAY['boutique'::text, 'livreur_plateforme'::text, 'livreur_boutique'::text])) AND cible_type = 'client'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_statut_check'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_statut_check" CHECK (statut = ANY (ARRAY['en_attente'::text, 'publie'::text, 'refuse'::text, 'masque'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_visibilite_check'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_visibilite_check" CHECK (visibilite = ANY (ARRAY['public'::text, 'prive'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_visibilite_ck'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_visibilite_ck" CHECK (cible_type <> 'client'::text OR visibilite = 'prive'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'journal_pkey'
      and conrelid = 'public."journal"'::regclass
  ) then
    alter table public."journal" add constraint "journal_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_pkey'
      and conrelid = 'public."livreurs"'::regclass
  ) then
    alter table public."livreurs" add constraint "livreurs_pkey" PRIMARY KEY (user_id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_statut_check'
      and conrelid = 'public."livreurs"'::regclass
  ) then
    alter table public."livreurs" add constraint "livreurs_statut_check" CHECK (statut = ANY (ARRAY['en_verification'::text, 'actif'::text, 'indisponible'::text, 'suspendu'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_boutique_pkey'
      and conrelid = 'public."livreurs_boutique"'::regclass
  ) then
    alter table public."livreurs_boutique" add constraint "livreurs_boutique_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_boutique_store_user_unique'
      and conrelid = 'public."livreurs_boutique"'::regclass
  ) then
    alter table public."livreurs_boutique" add constraint "livreurs_boutique_store_user_unique" UNIQUE (boutique_id, user_id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_boutique_statut_check'
      and conrelid = 'public."livreurs_boutique"'::regclass
  ) then
    alter table public."livreurs_boutique" add constraint "livreurs_boutique_statut_check" CHECK (statut = ANY (ARRAY['en_verification'::text, 'actif'::text, 'indisponible'::text, 'suspendu'::text, 'archive'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_documents_pkey'
      and conrelid = 'public."livreurs_documents"'::regclass
  ) then
    alter table public."livreurs_documents" add constraint "livreurs_documents_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_documents_dossier_id_type_key'
      and conrelid = 'public."livreurs_documents"'::regclass
  ) then
    alter table public."livreurs_documents" add constraint "livreurs_documents_dossier_id_type_key" UNIQUE (dossier_id, type);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_documents_statut_check'
      and conrelid = 'public."livreurs_documents"'::regclass
  ) then
    alter table public."livreurs_documents" add constraint "livreurs_documents_statut_check" CHECK (statut = ANY (ARRAY['a_verifier'::text, 'valide'::text, 'refuse'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_documents_type_check'
      and conrelid = 'public."livreurs_documents"'::regclass
  ) then
    alter table public."livreurs_documents" add constraint "livreurs_documents_type_check" CHECK (type = ANY (ARRAY['cni_recto'::text, 'cni_verso'::text, 'selfie'::text, 'permis'::text, 'carte_grise'::text, 'casier'::text, 'domicile'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_pkey'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_caution_statut_check'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_caution_statut_check" CHECK (caution_statut = ANY (ARRAY['aucune'::text, 'versee'::text, 'rendue'::text, 'retenue'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_caution_xof_check'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_caution_xof_check" CHECK (caution_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_garant_telephone_check'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_garant_telephone_check" CHECK (garant_telephone IS NULL OR garant_telephone ~ '^[0-9]{8,15}$'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_mode_transport_check'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_mode_transport_check" CHECK (mode_transport = ANY (ARRAY['moto'::text, 'velo'::text, 'voiture'::text, 'pied'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_niveau_check'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_niveau_check" CHECK (niveau >= 1 AND niveau <= 3);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_nom_check'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_nom_check" CHECK (char_length(nom) >= 2 AND char_length(nom) <= 80);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_statut_check'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_statut_check" CHECK (statut = ANY (ARRAY['brouillon'::text, 'a_valider'::text, 'valide'::text, 'refuse'::text, 'suspendu'::text, 'archive'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_telephone_check'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_telephone_check" CHECK (telephone ~ '^[0-9]{8,15}$'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'login_attempts_pkey'
      and conrelid = 'public."login_attempts"'::regclass
  ) then
    alter table public."login_attempts" add constraint "login_attempts_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'membres_organisation_pkey'
      and conrelid = 'public."membres_organisation"'::regclass
  ) then
    alter table public."membres_organisation" add constraint "membres_organisation_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'membres_organisation' and column_name = 'user_id'
  ) and not exists (
    select 1 from pg_constraint
    where conname = 'membres_organisation_organisation_id_user_id_key'
      and conrelid = 'public."membres_organisation"'::regclass
  ) then
    alter table public."membres_organisation" add constraint "membres_organisation_organisation_id_user_id_key" UNIQUE (organisation_id, user_id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'membres_organisation_role_check'
      and conrelid = 'public."membres_organisation"'::regclass
  ) then
    alter table public."membres_organisation" add constraint "membres_organisation_role_check" CHECK (role = ANY (ARRAY['proprietaire'::text, 'gerant'::text, 'operateur'::text, 'stock_manager'::text, 'support'::text, 'logistique'::text, 'superviseur'::text, 'comptable'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_livraison_pkey'
      and conrelid = 'public."missions_livraison"'::regclass
  ) then
    alter table public."missions_livraison" add constraint "missions_livraison_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_livraison_frais_livraison_check'
      and conrelid = 'public."missions_livraison"'::regclass
  ) then
    alter table public."missions_livraison" add constraint "missions_livraison_frais_livraison_check" CHECK (frais_livraison >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_livraison_statut_check'
      and conrelid = 'public."missions_livraison"'::regclass
  ) then
    alter table public."missions_livraison" add constraint "missions_livraison_statut_check" CHECK (statut = ANY (ARRAY['a_affecter'::text, 'proposee'::text, 'acceptee'::text, 'retrait_effectue'::text, 'en_route'::text, 'livree'::text, 'echec'::text, 'annulee'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_pkey'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_numero_unique'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_numero_unique" UNIQUE (sous_commande_id, numero_mission);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_code_livraison_check'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_code_livraison_check" CHECK (code_livraison IS NULL OR code_livraison ~ '^[0-9]{6}$'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_courier_mode_check'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_courier_mode_check" CHECK (type_prestataire = 'plateforme'::text AND livreur_boutique_id IS NULL OR type_prestataire = 'boutique'::text AND livreur_plateforme_id IS NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_frais_livraison_xof_check'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_frais_livraison_xof_check" CHECK (frais_livraison_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_numero_mission_check'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_numero_mission_check" CHECK (numero_mission > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_statut_check'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_statut_check" CHECK (statut = ANY (ARRAY['a_affecter'::text, 'proposee'::text, 'acceptee'::text, 'retrait_effectue'::text, 'en_route'::text, 'livree'::text, 'echec'::text, 'annulee'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_type_prestataire_check'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_type_prestataire_check" CHECK (type_prestataire = ANY (ARRAY['plateforme'::text, 'boutique'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_pkey'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_boutique_sku_unique'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_boutique_sku_unique" UNIQUE (boutique_id, sku_boutique);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_check'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_check" CHECK (prix_promotionnel_xof IS NULL OR prix_promotionnel_xof > 0 AND prix_promotionnel_xof < prix_xof);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_prix_xof_check'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_prix_xof_check" CHECK (prix_xof > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_statut_check'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_statut_check" CHECK (statut = ANY (ARRAY['brouillon'::text, 'active'::text, 'suspendue'::text, 'archivee'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_stock_check'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_stock_check" CHECK (gestion_stock = false AND stock_disponible IS NULL OR gestion_stock = true AND stock_disponible IS NOT NULL AND stock_disponible >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_variante_check'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_variante_check" CHECK ((couleur IS NULL OR char_length(couleur) >= 1 AND char_length(couleur) <= 30) AND (taille IS NULL OR char_length(taille) >= 1 AND char_length(taille) <= 20) AND (couleur_hex IS NULL OR couleur_hex ~ '^#[0-9a-fA-F]{6}$'::text) AND (image_variante IS NULL OR char_length(image_variante) <= 300) AND (couleur_hex IS NULL OR couleur IS NOT NULL));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'organisations_pkey'
      and conrelid = 'public."organisations"'::regclass
  ) then
    alter table public."organisations" add constraint "organisations_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'organisations_statut_check'
      and conrelid = 'public."organisations"'::regclass
  ) then
    alter table public."organisations" add constraint "organisations_statut_check" CHECK (statut = ANY (ARRAY['en_attente'::text, 'actif'::text, 'suspendu'::text, 'refuse'::text, 'archive'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'organisations_type_check'
      and conrelid = 'public."organisations"'::regclass
  ) then
    alter table public."organisations" add constraint "organisations_type_check" CHECK (type = ANY (ARRAY['partenaire'::text, 'interne'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_pkey'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_cle_idempotence_key'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_cle_idempotence_key" UNIQUE (cle_idempotence);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_beneficiaire_type_check'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_beneficiaire_type_check" CHECK (beneficiaire_type = ANY (ARRAY['boutique'::text, 'plateforme'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_cod_store_courier_only'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_cod_store_courier_only" CHECK (mode_paiement = 'especes_livraison'::text AND beneficiaire_type = 'boutique'::text AND encaisse_par_livreur_boutique_id IS NOT NULL OR mode_paiement <> 'especes_livraison'::text AND encaisse_par_livreur_boutique_id IS NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_confirmation_check'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_confirmation_check" CHECK ((statut <> ALL (ARRAY['confirme'::text, 'collecte_signalee'::text])) OR confirme_at IS NOT NULL OR collecte_at IS NOT NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_devise_check'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_devise_check" CHECK (devise = 'XOF'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_mode_paiement_check'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_mode_paiement_check" CHECK (mode_paiement = ANY (ARRAY['wave'::text, 'orange_money'::text, 'free_money'::text, 'carte'::text, 'virement'::text, 'especes_livraison'::text, 'autre'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_montant_xof_check'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_montant_xof_check" CHECK (montant_xof > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_nature_check'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_nature_check" CHECK (nature = ANY (ARRAY['produits'::text, 'livraison'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_statut_check'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_statut_check" CHECK (statut = ANY (ARRAY['en_attente'::text, 'initie'::text, 'collecte_signalee'::text, 'confirme'::text, 'echec'::text, 'annule'::text, 'partiellement_rembourse'::text, 'rembourse'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'parametres_pkey'
      and conrelid = 'public."parametres"'::regclass
  ) then
    alter table public."parametres" add constraint "parametres_pkey" PRIMARY KEY (cle);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'partenaires_pkey'
      and conrelid = 'public."partenaires"'::regclass
  ) then
    alter table public."partenaires" add constraint "partenaires_pkey" PRIMARY KEY (organisation_id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'partenaires_commission_pct_check'
      and conrelid = 'public."partenaires"'::regclass
  ) then
    alter table public."partenaires" add constraint "partenaires_commission_pct_check" CHECK (commission_pct >= 0::numeric AND commission_pct <= 100::numeric);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'partenaires_delai_preparation_minutes_check'
      and conrelid = 'public."partenaires"'::regclass
  ) then
    alter table public."partenaires" add constraint "partenaires_delai_preparation_minutes_check" CHECK (delai_preparation_minutes >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plans_boutiques_pkey'
      and conrelid = 'public."plans_boutiques"'::regclass
  ) then
    alter table public."plans_boutiques" add constraint "plans_boutiques_pkey" PRIMARY KEY (code);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plans_boutiques_abonnement_mensuel_xof_check'
      and conrelid = 'public."plans_boutiques"'::regclass
  ) then
    alter table public."plans_boutiques" add constraint "plans_boutiques_abonnement_mensuel_xof_check" CHECK (abonnement_mensuel_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plans_boutiques_code_check'
      and conrelid = 'public."plans_boutiques"'::regclass
  ) then
    alter table public."plans_boutiques" add constraint "plans_boutiques_code_check" CHECK (code = ANY (ARRAY['starter'::text, 'business'::text, 'premium'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plans_boutiques_commission_pct_check'
      and conrelid = 'public."plans_boutiques"'::regclass
  ) then
    alter table public."plans_boutiques" add constraint "plans_boutiques_commission_pct_check" CHECK (commission_pct >= 0::numeric AND commission_pct <= 100::numeric);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plans_boutiques_devise_check'
      and conrelid = 'public."plans_boutiques"'::regclass
  ) then
    alter table public."plans_boutiques" add constraint "plans_boutiques_devise_check" CHECK (devise = 'XOF'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plateforme_configuration_pkey'
      and conrelid = 'public."plateforme_configuration"'::regclass
  ) then
    alter table public."plateforme_configuration" add constraint "plateforme_configuration_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plateforme_configuration_devise_check'
      and conrelid = 'public."plateforme_configuration"'::regclass
  ) then
    alter table public."plateforme_configuration" add constraint "plateforme_configuration_devise_check" CHECK (devise = 'XOF'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plateforme_configuration_id_check'
      and conrelid = 'public."plateforme_configuration"'::regclass
  ) then
    alter table public."plateforme_configuration" add constraint "plateforme_configuration_id_check" CHECK (id = 1);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_pkey'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_sku_unique'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_sku_unique" UNIQUE (boutique_id, sku);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_options_check'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_options_check" CHECK (jsonb_typeof(options) = 'object'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_prix_check'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_prix_check" CHECK (price_fcfa > 0 AND price_fcfa <= 1000000);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_promo_check'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_promo_check" CHECK (promo_price_fcfa IS NULL OR promo_price_fcfa > 0 AND promo_price_fcfa < price_fcfa);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_sku_check'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_sku_check" CHECK (char_length(sku) >= 1 AND char_length(sku) <= 120);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_stock_check'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_stock_check" CHECK (stock IS NULL OR stock >= 0 AND stock <= 100000);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'produits_pkey'
      and conrelid = 'public."produits"'::regclass
  ) then
    alter table public."produits" add constraint "produits_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'produits_description_check'
      and conrelid = 'public."produits"'::regclass
  ) then
    alter table public."produits" add constraint "produits_description_check" CHECK (description IS NULL OR char_length(description) <= 500);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'produits_kind_check'
      and conrelid = 'public."produits"'::regclass
  ) then
    alter table public."produits" add constraint "produits_kind_check" CHECK (kind = ANY (ARRAY['produit'::text, 'pack'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'produits_price_check'
      and conrelid = 'public."produits"'::regclass
  ) then
    alter table public."produits" add constraint "produits_price_check" CHECK (price > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'produits_public_cible_check'
      and conrelid = 'public."produits"'::regclass
  ) then
    alter table public."produits" add constraint "produits_public_cible_check" CHECK (public_cible IS NULL OR (public_cible = ANY (ARRAY['femme'::text, 'homme'::text, 'enfant'::text, 'tous'::text])));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profils_pkey'
      and conrelid = 'public."profils"'::regclass
  ) then
    alter table public."profils" add constraint "profils_pkey" PRIMARY KEY (user_id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profils_type_compte_check'
      and conrelid = 'public."profils"'::regclass
  ) then
    alter table public."profils" add constraint "profils_type_compte_check" CHECK (type_compte = ANY (ARRAY['client'::text, 'staff'::text, 'admin'::text, 'partner'::text, 'delivery'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_pkey'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_endpoint_key'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_endpoint_key" UNIQUE (endpoint);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_acteur_cle_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_acteur_cle_check" CHECK (char_length(acteur_cle) >= 1 AND char_length(acteur_cle) <= 80);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_auth_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_auth_check" CHECK (auth ~ '^[A-Za-z0-9_-]{20,40}$'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_coherence_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_coherence_check" CHECK (espace = 'vendeur'::text AND boutique_id IS NOT NULL OR espace = 'admin'::text AND boutique_id IS NULL OR espace = 'livreur'::text AND compte_id IS NOT NULL AND boutique_id IS NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_echecs_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_echecs_check" CHECK (echecs >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_endpoint_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_endpoint_check" CHECK (char_length(endpoint) <= 2048 AND endpoint ~ '^https://'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_espace_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_espace_check" CHECK (espace = ANY (ARRAY['vendeur'::text, 'admin'::text, 'livreur'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_expiration_epoch_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_expiration_epoch_check" CHECK (expiration_epoch IS NULL OR expiration_epoch >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_p256dh_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_p256dh_check" CHECK (p256dh ~ '^[A-Za-z0-9_-]{80,120}$'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_user_agent_check'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_user_agent_check" CHECK (user_agent IS NULL OR char_length(user_agent) <= 500);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_config_pkey'
      and conrelid = 'public."push_config"'::regclass
  ) then
    alter table public."push_config" add constraint "push_config_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_config_cron_secret_check'
      and conrelid = 'public."push_config"'::regclass
  ) then
    alter table public."push_config" add constraint "push_config_cron_secret_check" CHECK (char_length(cron_secret) = 64);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_config_endpoint_url_check'
      and conrelid = 'public."push_config"'::regclass
  ) then
    alter table public."push_config" add constraint "push_config_endpoint_url_check" CHECK (endpoint_url IS NULL OR endpoint_url ~ '^https://[^[:space:]]+$'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_config_id_check'
      and conrelid = 'public."push_config"'::regclass
  ) then
    alter table public."push_config" add constraint "push_config_id_check" CHECK (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_config_rappel_minutes_check'
      and conrelid = 'public."push_config"'::regclass
  ) then
    alter table public."push_config" add constraint "push_config_rappel_minutes_check" CHECK (rappel_minutes >= 1 AND rappel_minutes <= 60);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_envois_pkey'
      and conrelid = 'public."push_envois"'::regclass
  ) then
    alter table public."push_envois" add constraint "push_envois_pkey" PRIMARY KEY (abonnement_id, cle_evenement);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_envois_cle_evenement_check'
      and conrelid = 'public."push_envois"'::regclass
  ) then
    alter table public."push_envois" add constraint "push_envois_cle_evenement_check" CHECK (char_length(cle_evenement) >= 1 AND char_length(cle_evenement) <= 160);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_envois_nb_envois_check'
      and conrelid = 'public."push_envois"'::regclass
  ) then
    alter table public."push_envois" add constraint "push_envois_nb_envois_check" CHECK (nb_envois > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_envois_statut_check'
      and conrelid = 'public."push_envois"'::regclass
  ) then
    alter table public."push_envois" add constraint "push_envois_statut_check" CHECK (statut = ANY (ARRAY['envoye'::text, 'echec'::text, 'desactive'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reglements_commissions_pkey'
      and conrelid = 'public."reglements_commissions"'::regclass
  ) then
    alter table public."reglements_commissions" add constraint "reglements_commissions_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reglements_commissions_mode_reglement_check'
      and conrelid = 'public."reglements_commissions"'::regclass
  ) then
    alter table public."reglements_commissions" add constraint "reglements_commissions_mode_reglement_check" CHECK (mode_reglement = ANY (ARRAY['wave'::text, 'orange_money'::text, 'free_money'::text, 'virement'::text, 'especes'::text, 'autre'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reglements_commissions_montant_xof_check'
      and conrelid = 'public."reglements_commissions"'::regclass
  ) then
    alter table public."reglements_commissions" add constraint "reglements_commissions_montant_xof_check" CHECK (montant_xof > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reglements_commissions_statut_check'
      and conrelid = 'public."reglements_commissions"'::regclass
  ) then
    alter table public."reglements_commissions" add constraint "reglements_commissions_statut_check" CHECK (statut = ANY (ARRAY['en_attente'::text, 'confirme'::text, 'rejete'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'releves_commission_pkey'
      and conrelid = 'public."releves_commission"'::regclass
  ) then
    alter table public."releves_commission" add constraint "releves_commission_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'releves_commission_reference_key'
      and conrelid = 'public."releves_commission"'::regclass
  ) then
    alter table public."releves_commission" add constraint "releves_commission_reference_key" UNIQUE (reference);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'releves_commission_base_xof_check'
      and conrelid = 'public."releves_commission"'::regclass
  ) then
    alter table public."releves_commission" add constraint "releves_commission_base_xof_check" CHECK (base_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'releves_commission_mode_reglement_check'
      and conrelid = 'public."releves_commission"'::regclass
  ) then
    alter table public."releves_commission" add constraint "releves_commission_mode_reglement_check" CHECK (mode_reglement = ANY (ARRAY['wave'::text, 'orange_money'::text, 'especes'::text, 'autre'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'releves_commission_montant_xof_check'
      and conrelid = 'public."releves_commission"'::regclass
  ) then
    alter table public."releves_commission" add constraint "releves_commission_montant_xof_check" CHECK (montant_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'releves_commission_nb_commandes_check'
      and conrelid = 'public."releves_commission"'::regclass
  ) then
    alter table public."releves_commission" add constraint "releves_commission_nb_commandes_check" CHECK (nb_commandes > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'releves_commission_statut_check'
      and conrelid = 'public."releves_commission"'::regclass
  ) then
    alter table public."releves_commission" add constraint "releves_commission_statut_check" CHECK (statut = ANY (ARRAY['emis'::text, 'regle'::text, 'annule'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'remboursements_pkey'
      and conrelid = 'public."remboursements"'::regclass
  ) then
    alter table public."remboursements" add constraint "remboursements_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'remboursements_montant_xof_check'
      and conrelid = 'public."remboursements"'::regclass
  ) then
    alter table public."remboursements" add constraint "remboursements_montant_xof_check" CHECK (montant_xof > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'remboursements_statut_check'
      and conrelid = 'public."remboursements"'::regclass
  ) then
    alter table public."remboursements" add constraint "remboursements_statut_check" CHECK (statut = ANY (ARRAY['demande'::text, 'approuve'::text, 'en_cours'::text, 'confirme'::text, 'refuse'::text, 'echec'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_evenements_pkey'
      and conrelid = 'public."sous_commande_evenements"'::regclass
  ) then
    alter table public."sous_commande_evenements" add constraint "sous_commande_evenements_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_evenements_acteur_type_check'
      and conrelid = 'public."sous_commande_evenements"'::regclass
  ) then
    alter table public."sous_commande_evenements" add constraint "sous_commande_evenements_acteur_type_check" CHECK (acteur_type = ANY (ARRAY['client'::text, 'boutique'::text, 'livreur_boutique'::text, 'livreur_plateforme'::text, 'staff'::text, 'admin'::text, 'systeme'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_pkey'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_prix_unitaire_xof_check'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_prix_unitaire_xof_check" CHECK (prix_unitaire_xof > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_quantite_check'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_quantite_check" CHECK (quantite > 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_remise_boutique_xof_check'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_remise_boutique_xof_check" CHECK (remise_boutique_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_remise_plateforme_xof_check'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_remise_plateforme_xof_check" CHECK (remise_plateforme_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_remises_check'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_remises_check" CHECK ((remise_boutique_xof + remise_plateforme_xof) <= (prix_unitaire_xof * quantite));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_source_check'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_source_check" CHECK (offre_id IS NOT NULL OR variante_id IS NOT NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_pkey'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_reference_key'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_reference_key" UNIQUE (reference);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_unique_store_per_parent'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_unique_store_per_parent" UNIQUE (commande_principale_id, boutique_id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_amounts_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_amounts_check" CHECK ((remise_boutique_xof + remise_plateforme_xof) <= sous_total_brut_xof AND montant_produits_xof = (sous_total_brut_xof - remise_boutique_xof - remise_plateforme_xof) AND base_commission_xof = (sous_total_brut_xof - remise_boutique_xof) AND total_a_payer_xof = (montant_produits_xof + frais_livraison_xof));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_base_commission_xof_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_base_commission_xof_check" CHECK (base_commission_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_commission_pct_snapshot_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_commission_pct_snapshot_check" CHECK (commission_pct_snapshot >= 0::numeric AND commission_pct_snapshot <= 100::numeric);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_delivery_fee_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_delivery_fee_check" CHECK (frais_livraison_xof = 0 AND frais_livraison_beneficiaire IS NULL OR frais_livraison_xof > 0 AND frais_livraison_beneficiaire IS NOT NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_devise_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_devise_check" CHECK (devise = 'XOF'::text);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_frais_livraison_beneficiaire_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_frais_livraison_beneficiaire_check" CHECK (frais_livraison_beneficiaire IS NULL OR (frais_livraison_beneficiaire = ANY (ARRAY['plateforme'::text, 'boutique'::text])));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_frais_livraison_xof_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_frais_livraison_xof_check" CHECK (frais_livraison_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_mode_livraison_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_mode_livraison_check" CHECK (mode_livraison IS NULL OR (mode_livraison = ANY (ARRAY['plateforme'::text, 'boutique'::text])));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_montant_produits_xof_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_montant_produits_xof_check" CHECK (montant_produits_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_paiement_statut_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_paiement_statut_check" CHECK (paiement_statut = ANY (ARRAY['en_attente'::text, 'partiel'::text, 'confirme'::text, 'echec'::text, 'annule'::text, 'partiellement_rembourse'::text, 'rembourse'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_remise_boutique_xof_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_remise_boutique_xof_check" CHECK (remise_boutique_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_remise_plateforme_xof_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_remise_plateforme_xof_check" CHECK (remise_plateforme_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_sous_total_brut_xof_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_sous_total_brut_xof_check" CHECK (sous_total_brut_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_statut_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_statut_check" CHECK (statut = ANY (ARRAY['nouvelle'::text, 'acceptee'::text, 'refusee'::text, 'preparation'::text, 'prete'::text, 'en_livraison'::text, 'livree'::text, 'annulee'::text, 'echec'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_total_a_payer_xof_check'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_total_a_payer_xof_check" CHECK (total_a_payer_xof >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_pkey'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_pkey" PRIMARY KEY (id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_coherence_check'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_coherence_check" CHECK (stock_apres = (stock_avant + variation));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_source_check'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_source_check" CHECK (offre_id IS NOT NULL OR variante_id IS NOT NULL);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_stock_apres_check'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_stock_apres_check" CHECK (stock_apres >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_stock_avant_check'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_stock_avant_check" CHECK (stock_avant >= 0);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_type_mouvement_check'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_type_mouvement_check" CHECK (type_mouvement = ANY (ARRAY['entree'::text, 'sortie'::text, 'reservation'::text, 'liberation'::text, 'correction'::text]));
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_variation_check'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_variation_check" CHECK (variation <> 0);
  end if;
end
$do$;

-- Clés étrangères
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'abonnements_boutiques_boutique_id_fkey'
      and conrelid = 'public."abonnements_boutiques"'::regclass
  ) then
    alter table public."abonnements_boutiques" add constraint "abonnements_boutiques_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'abonnements_boutiques_plan_code_fkey'
      and conrelid = 'public."abonnements_boutiques"'::regclass
  ) then
    alter table public."abonnements_boutiques" add constraint "abonnements_boutiques_plan_code_fkey" FOREIGN KEY (plan_code) REFERENCES plans_boutiques(code);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'adresses_clients_user_id_fkey'
      and conrelid = 'public."adresses_clients"'::regclass
  ) then
    alter table public."adresses_clients" add constraint "adresses_clients_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ajustements_commissions_commission_id_fkey'
      and conrelid = 'public."ajustements_commissions"'::regclass
  ) then
    alter table public."ajustements_commissions" add constraint "ajustements_commissions_commission_id_fkey" FOREIGN KEY (commission_id) REFERENCES commissions(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ajustements_commissions_remboursement_id_fkey'
      and conrelid = 'public."ajustements_commissions"'::regclass
  ) then
    alter table public."ajustements_commissions" add constraint "ajustements_commissions_remboursement_id_fkey" FOREIGN KEY (remboursement_id) REFERENCES remboursements(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutique_bannieres_boutique_id_fkey'
      and conrelid = 'public."boutique_bannieres"'::regclass
  ) then
    alter table public."boutique_bannieres" add constraint "boutique_bannieres_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_organisation_id_fkey'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_organisation_id_fkey" FOREIGN KEY (organisation_id) REFERENCES organisations(id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'boutiques_plan_code_fkey'
      and conrelid = 'public."boutiques"'::regclass
  ) then
    alter table public."boutiques" add constraint "boutiques_plan_code_fkey" FOREIGN KEY (plan_code) REFERENCES plans_boutiques(code);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commande_evenements_acteur_user_id_fkey'
      and conrelid = 'public."commande_evenements"'::regclass
  ) then
    alter table public."commande_evenements" add constraint "commande_evenements_acteur_user_id_fkey" FOREIGN KEY (acteur_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commande_evenements_commande_id_fkey'
      and conrelid = 'public."commande_evenements"'::regclass
  ) then
    alter table public."commande_evenements" add constraint "commande_evenements_commande_id_fkey" FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_boutique_id_fkey'
      and conrelid = 'public."commandes"'::regclass
  ) then
    alter table public."commandes" add constraint "commandes_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commandes_principales_client_user_id_fkey'
      and conrelid = 'public."commandes_principales"'::regclass
  ) then
    alter table public."commandes_principales" add constraint "commandes_principales_client_user_id_fkey" FOREIGN KEY (client_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_boutique_id_fkey'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_plan_code_snapshot_fkey'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_plan_code_snapshot_fkey" FOREIGN KEY (plan_code_snapshot) REFERENCES plans_boutiques(code);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_releve_id_fkey'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_releve_id_fkey" FOREIGN KEY (releve_id) REFERENCES releves_commission(id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'commissions_sous_commande_id_fkey'
      and conrelid = 'public."commissions"'::regclass
  ) then
    alter table public."commissions" add constraint "commissions_sous_commande_id_fkey" FOREIGN KEY (sous_commande_id) REFERENCES sous_commandes(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'comptes_auth_user_id_fkey'
      and conrelid = 'public."comptes"'::regclass
  ) then
    alter table public."comptes" add constraint "comptes_auth_user_id_fkey" FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'comptes_boutique_id_fkey'
      and conrelid = 'public."comptes"'::regclass
  ) then
    alter table public."comptes" add constraint "comptes_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'demandes_acces_compte_id_fkey'
      and conrelid = 'public."demandes_acces"'::regclass
  ) then
    alter table public."demandes_acces" add constraint "demandes_acces_compte_id_fkey" FOREIGN KEY (compte_id) REFERENCES comptes(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_auteur_compte_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_auteur_compte_id_fkey" FOREIGN KEY (auteur_compte_id) REFERENCES comptes(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_auteur_livreur_boutique_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_auteur_livreur_boutique_id_fkey" FOREIGN KEY (auteur_livreur_boutique_id) REFERENCES livreurs_boutique(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_auteur_user_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_auteur_user_id_fkey" FOREIGN KEY (auteur_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_cible_boutique_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_cible_boutique_id_fkey" FOREIGN KEY (cible_boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_cible_client_user_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_cible_client_user_id_fkey" FOREIGN KEY (cible_client_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_cible_livreur_boutique_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_cible_livreur_boutique_id_fkey" FOREIGN KEY (cible_livreur_boutique_id) REFERENCES livreurs_boutique(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_cible_livreur_user_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_cible_livreur_user_id_fkey" FOREIGN KEY (cible_livreur_user_id) REFERENCES livreurs(user_id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_masque_par_compte_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_masque_par_compte_id_fkey" FOREIGN KEY (masque_par_compte_id) REFERENCES comptes(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'evaluations_sous_commande_id_fkey'
      and conrelid = 'public."evaluations"'::regclass
  ) then
    alter table public."evaluations" add constraint "evaluations_sous_commande_id_fkey" FOREIGN KEY (sous_commande_id) REFERENCES sous_commandes(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_user_id_fkey'
      and conrelid = 'public."livreurs"'::regclass
  ) then
    alter table public."livreurs" add constraint "livreurs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_boutique_boutique_id_fkey'
      and conrelid = 'public."livreurs_boutique"'::regclass
  ) then
    alter table public."livreurs_boutique" add constraint "livreurs_boutique_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_boutique_user_id_fkey'
      and conrelid = 'public."livreurs_boutique"'::regclass
  ) then
    alter table public."livreurs_boutique" add constraint "livreurs_boutique_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_documents_dossier_id_fkey'
      and conrelid = 'public."livreurs_documents"'::regclass
  ) then
    alter table public."livreurs_documents" add constraint "livreurs_documents_dossier_id_fkey" FOREIGN KEY (dossier_id) REFERENCES livreurs_dossiers(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'livreurs_dossiers_compte_id_fkey'
      and conrelid = 'public."livreurs_dossiers"'::regclass
  ) then
    alter table public."livreurs_dossiers" add constraint "livreurs_dossiers_compte_id_fkey" FOREIGN KEY (compte_id) REFERENCES comptes(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'membres_organisation_organisation_id_fkey'
      and conrelid = 'public."membres_organisation"'::regclass
  ) then
    alter table public."membres_organisation" add constraint "membres_organisation_organisation_id_fkey" FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'membres_organisation' and column_name = 'user_id'
  ) and not exists (
    select 1 from pg_constraint
    where conname = 'membres_organisation_user_id_fkey'
      and conrelid = 'public."membres_organisation"'::regclass
  ) then
    alter table public."membres_organisation" add constraint "membres_organisation_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_livraison_commande_id_fkey'
      and conrelid = 'public."missions_livraison"'::regclass
  ) then
    alter table public."missions_livraison" add constraint "missions_livraison_commande_id_fkey" FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_livraison_livreur_id_fkey'
      and conrelid = 'public."missions_livraison"'::regclass
  ) then
    alter table public."missions_livraison" add constraint "missions_livraison_livreur_id_fkey" FOREIGN KEY (livreur_id) REFERENCES livreurs(user_id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_livreur_boutique_id_fkey'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_livreur_boutique_id_fkey" FOREIGN KEY (livreur_boutique_id) REFERENCES livreurs_boutique(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_livreur_compte_id_fkey'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_livreur_compte_id_fkey" FOREIGN KEY (livreur_compte_id) REFERENCES comptes(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_livreur_plateforme_id_fkey'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_livreur_plateforme_id_fkey" FOREIGN KEY (livreur_plateforme_id) REFERENCES livreurs(user_id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_sous_commande_id_fkey'
      and conrelid = 'public."missions_logistiques"'::regclass
  ) then
    alter table public."missions_logistiques" add constraint "missions_logistiques_sous_commande_id_fkey" FOREIGN KEY (sous_commande_id) REFERENCES sous_commandes(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_boutique_id_fkey'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offres_boutique_produit_id_fkey'
      and conrelid = 'public."offres_boutique"'::regclass
  ) then
    alter table public."offres_boutique" add constraint "offres_boutique_produit_id_fkey" FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_beneficiaire_organisation_id_fkey'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_beneficiaire_organisation_id_fkey" FOREIGN KEY (beneficiaire_organisation_id) REFERENCES organisations(id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_confirme_par_user_id_fkey'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_confirme_par_user_id_fkey" FOREIGN KEY (confirme_par_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_encaisse_par_livreur_boutique_id_fkey'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_encaisse_par_livreur_boutique_id_fkey" FOREIGN KEY (encaisse_par_livreur_boutique_id) REFERENCES livreurs_boutique(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_sous_commande_id_fkey'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_sous_commande_id_fkey" FOREIGN KEY (sous_commande_id) REFERENCES sous_commandes(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'paiements_verifie_par_compte_id_fkey'
      and conrelid = 'public."paiements"'::regclass
  ) then
    alter table public."paiements" add constraint "paiements_verifie_par_compte_id_fkey" FOREIGN KEY (verifie_par_compte_id) REFERENCES comptes(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'partenaires_organisation_id_fkey'
      and conrelid = 'public."partenaires"'::regclass
  ) then
    alter table public."partenaires" add constraint "partenaires_organisation_id_fkey" FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plateforme_configuration_organisation_operatrice_id_fkey'
      and conrelid = 'public."plateforme_configuration"'::regclass
  ) then
    alter table public."plateforme_configuration" add constraint "plateforme_configuration_organisation_operatrice_id_fkey" FOREIGN KEY (organisation_operatrice_id) REFERENCES organisations(id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_boutique_id_fkey'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_variants_produit_id_fkey'
      and conrelid = 'public."product_variants"'::regclass
  ) then
    alter table public."product_variants" add constraint "product_variants_produit_id_fkey" FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'produits_boutique_proprietaire_id_fkey'
      and conrelid = 'public."produits"'::regclass
  ) then
    alter table public."produits" add constraint "produits_boutique_proprietaire_id_fkey" FOREIGN KEY (boutique_proprietaire_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'produits_cree_par_boutique_id_fkey'
      and conrelid = 'public."produits"'::regclass
  ) then
    alter table public."produits" add constraint "produits_cree_par_boutique_id_fkey" FOREIGN KEY (cree_par_boutique_id) REFERENCES boutiques(id);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profils_user_id_fkey'
      and conrelid = 'public."profils"'::regclass
  ) then
    alter table public."profils" add constraint "profils_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_boutique_id_fkey'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_abonnements_compte_id_fkey'
      and conrelid = 'public."push_abonnements"'::regclass
  ) then
    alter table public."push_abonnements" add constraint "push_abonnements_compte_id_fkey" FOREIGN KEY (compte_id) REFERENCES comptes(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_envois_abonnement_id_fkey'
      and conrelid = 'public."push_envois"'::regclass
  ) then
    alter table public."push_envois" add constraint "push_envois_abonnement_id_fkey" FOREIGN KEY (abonnement_id) REFERENCES push_abonnements(id) ON DELETE CASCADE;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reglements_commissions_boutique_id_fkey'
      and conrelid = 'public."reglements_commissions"'::regclass
  ) then
    alter table public."reglements_commissions" add constraint "reglements_commissions_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reglements_commissions_verifie_par_user_id_fkey'
      and conrelid = 'public."reglements_commissions"'::regclass
  ) then
    alter table public."reglements_commissions" add constraint "reglements_commissions_verifie_par_user_id_fkey" FOREIGN KEY (verifie_par_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'releves_commission_boutique_id_fkey'
      and conrelid = 'public."releves_commission"'::regclass
  ) then
    alter table public."releves_commission" add constraint "releves_commission_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'remboursements_demande_par_user_id_fkey'
      and conrelid = 'public."remboursements"'::regclass
  ) then
    alter table public."remboursements" add constraint "remboursements_demande_par_user_id_fkey" FOREIGN KEY (demande_par_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'remboursements_paiement_id_fkey'
      and conrelid = 'public."remboursements"'::regclass
  ) then
    alter table public."remboursements" add constraint "remboursements_paiement_id_fkey" FOREIGN KEY (paiement_id) REFERENCES paiements(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'remboursements_traite_par_user_id_fkey'
      and conrelid = 'public."remboursements"'::regclass
  ) then
    alter table public."remboursements" add constraint "remboursements_traite_par_user_id_fkey" FOREIGN KEY (traite_par_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_evenements_acteur_user_id_fkey'
      and conrelid = 'public."sous_commande_evenements"'::regclass
  ) then
    alter table public."sous_commande_evenements" add constraint "sous_commande_evenements_acteur_user_id_fkey" FOREIGN KEY (acteur_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_evenements_sous_commande_id_fkey'
      and conrelid = 'public."sous_commande_evenements"'::regclass
  ) then
    alter table public."sous_commande_evenements" add constraint "sous_commande_evenements_sous_commande_id_fkey" FOREIGN KEY (sous_commande_id) REFERENCES sous_commandes(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_offre_id_fkey'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_offre_id_fkey" FOREIGN KEY (offre_id) REFERENCES offres_boutique(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_produit_id_fkey'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_produit_id_fkey" FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_sous_commande_id_fkey'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_sous_commande_id_fkey" FOREIGN KEY (sous_commande_id) REFERENCES sous_commandes(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commande_lignes_variante_id_fkey'
      and conrelid = 'public."sous_commande_lignes"'::regclass
  ) then
    alter table public."sous_commande_lignes" add constraint "sous_commande_lignes_variante_id_fkey" FOREIGN KEY (variante_id) REFERENCES product_variants(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_boutique_id_fkey'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_boutique_id_fkey" FOREIGN KEY (boutique_id) REFERENCES boutiques(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_commande_principale_id_fkey'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_commande_principale_id_fkey" FOREIGN KEY (commande_principale_id) REFERENCES commandes_principales(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sous_commandes_plan_code_snapshot_fkey'
      and conrelid = 'public."sous_commandes"'::regclass
  ) then
    alter table public."sous_commandes" add constraint "sous_commandes_plan_code_snapshot_fkey" FOREIGN KEY (plan_code_snapshot) REFERENCES plans_boutiques(code);
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_acteur_user_id_fkey'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_acteur_user_id_fkey" FOREIGN KEY (acteur_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_offre_id_fkey'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_offre_id_fkey" FOREIGN KEY (offre_id) REFERENCES offres_boutique(id) ON DELETE RESTRICT;
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stocks_mouvements_variante_id_fkey'
      and conrelid = 'public."stocks_mouvements"'::regclass
  ) then
    alter table public."stocks_mouvements" add constraint "stocks_mouvements_variante_id_fkey" FOREIGN KEY (variante_id) REFERENCES product_variants(id) ON DELETE RESTRICT;
  end if;
end
$do$;

-- Index hors contraintes
CREATE INDEX IF NOT EXISTS abonnements_boutiques_store_status_idx ON public.abonnements_boutiques USING btree (boutique_id, statut, periode_debut DESC);
CREATE INDEX IF NOT EXISTS adresses_clients_user_idx ON public.adresses_clients USING btree (user_id);
CREATE INDEX IF NOT EXISTS ajustements_commissions_commission_idx ON public.ajustements_commissions USING btree (commission_id, created_at);
CREATE INDEX IF NOT EXISTS boutique_bannieres_boutique_idx ON public.boutique_bannieres USING btree (boutique_id, ordre);
CREATE INDEX IF NOT EXISTS boutiques_organisation_idx ON public.boutiques USING btree (organisation_id);
CREATE INDEX IF NOT EXISTS boutiques_statut_idx ON public.boutiques USING btree (statut);
CREATE INDEX IF NOT EXISTS commande_evenements_commande_idx ON public.commande_evenements USING btree (commande_id, created_at DESC);
CREATE INDEX IF NOT EXISTS commandes_boutique_idx ON public.commandes USING btree (boutique_id, created_at DESC);
CREATE INDEX IF NOT EXISTS commandes_created_idx ON public.commandes USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS commandes_ip_idx ON public.commandes USING btree (ip, created_at DESC);
CREATE INDEX IF NOT EXISTS commandes_statut_idx ON public.commandes USING btree (statut);
CREATE INDEX IF NOT EXISTS commandes_principales_client_date_idx ON public.commandes_principales USING btree (client_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS commandes_principales_statut_date_idx ON public.commandes_principales USING btree (statut, created_at DESC);
CREATE INDEX IF NOT EXISTS commissions_releve_idx ON public.commissions USING btree (releve_id) WHERE (releve_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS commissions_store_status_idx ON public.commissions USING btree (boutique_id, statut, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS comptes_auth_user_id_uidx ON public.comptes USING btree (auth_user_id) WHERE (auth_user_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS comptes_boutique_idx ON public.comptes USING btree (boutique_id);
CREATE INDEX IF NOT EXISTS demandes_acces_compte_idx ON public.demandes_acces USING btree (compte_id, statut);
CREATE INDEX IF NOT EXISTS demandes_acces_statut_idx ON public.demandes_acces USING btree (statut, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS demandes_acces_unique_attente ON public.demandes_acces USING btree (compte_id, permission) WHERE (statut = 'en_attente'::text);
CREATE INDEX IF NOT EXISTS evaluations_boutique_idx ON public.evaluations USING btree (cible_boutique_id, created_at DESC) WHERE (cible_type = 'boutique'::text);
CREATE INDEX IF NOT EXISTS evaluations_client_idx ON public.evaluations USING btree (cible_client_user_id) WHERE (cible_type = 'client'::text);
CREATE INDEX IF NOT EXISTS evaluations_livreur_b_idx ON public.evaluations USING btree (cible_livreur_boutique_id) WHERE (cible_type = 'livreur_boutique'::text);
CREATE INDEX IF NOT EXISTS evaluations_livreur_idx ON public.evaluations USING btree (cible_livreur_user_id) WHERE (cible_type = 'livreur_plateforme'::text);
CREATE INDEX IF NOT EXISTS journal_boutique_idx ON public.journal USING btree (boutique_id, created_at DESC);
CREATE INDEX IF NOT EXISTS journal_created_idx ON public.journal USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS livreurs_boutique_store_status_idx ON public.livreurs_boutique USING btree (boutique_id, statut);
CREATE INDEX IF NOT EXISTS livreurs_dossiers_statut_idx ON public.livreurs_dossiers USING btree (statut, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS livreurs_dossiers_tel_actif ON public.livreurs_dossiers USING btree (telephone) WHERE (statut <> 'archive'::text);
CREATE INDEX IF NOT EXISTS login_attempts_ip_idx ON public.login_attempts USING btree (ip, created_at DESC);
CREATE INDEX IF NOT EXISTS missions_livraison_commande_idx ON public.missions_livraison USING btree (commande_id, created_at DESC);
CREATE INDEX IF NOT EXISTS missions_livraison_livreur_statut_idx ON public.missions_livraison USING btree (livreur_id, statut, created_at DESC);
CREATE INDEX IF NOT EXISTS missions_logistiques_compte_statut_idx ON public.missions_logistiques USING btree (livreur_compte_id, statut, created_at DESC);
CREATE INDEX IF NOT EXISTS missions_logistiques_platform_courier_idx ON public.missions_logistiques USING btree (livreur_plateforme_id, statut);
CREATE INDEX IF NOT EXISTS missions_logistiques_status_date_idx ON public.missions_logistiques USING btree (statut, created_at DESC);
CREATE INDEX IF NOT EXISTS missions_logistiques_store_courier_idx ON public.missions_logistiques USING btree (livreur_boutique_id, statut);
CREATE INDEX IF NOT EXISTS offres_boutique_boutique_statut_idx ON public.offres_boutique USING btree (boutique_id, statut);
CREATE INDEX IF NOT EXISTS offres_boutique_disponible_idx ON public.offres_boutique USING btree (boutique_id, est_disponible) WHERE (statut = 'active'::text);
CREATE INDEX IF NOT EXISTS offres_boutique_produit_idx ON public.offres_boutique USING btree (produit_id);
CREATE UNIQUE INDEX IF NOT EXISTS offres_boutique_variante_unique ON public.offres_boutique USING btree (boutique_id, produit_id, lower(COALESCE(couleur, ''::text)), lower(COALESCE(taille, ''::text))) WHERE ((statut <> 'archivee'::text) AND ((couleur IS NOT NULL) OR (taille IS NOT NULL)));
CREATE INDEX IF NOT EXISTS paiements_beneficiary_date_idx ON public.paiements USING btree (beneficiaire_organisation_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS paiements_provider_reference_unique ON public.paiements USING btree (prestataire, reference_prestataire) WHERE (reference_prestataire IS NOT NULL);
CREATE INDEX IF NOT EXISTS paiements_suborder_status_idx ON public.paiements USING btree (sous_commande_id, statut);
CREATE INDEX IF NOT EXISTS paiements_verification_idx ON public.paiements USING btree (statut, verifie_at);
CREATE INDEX IF NOT EXISTS product_variants_boutique_idx ON public.product_variants USING btree (boutique_id, actif);
CREATE INDEX IF NOT EXISTS product_variants_produit_idx ON public.product_variants USING btree (produit_id, actif);
CREATE INDEX IF NOT EXISTS product_variants_sku_idx ON public.product_variants USING btree (sku);
CREATE INDEX IF NOT EXISTS produits_actif_idx ON public.produits USING btree (actif, kind, sort);
CREATE INDEX IF NOT EXISTS produits_proprietaire_idx ON public.produits USING btree (boutique_proprietaire_id) WHERE (boutique_proprietaire_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS push_abonnements_boutique_idx ON public.push_abonnements USING btree (boutique_id) WHERE (boutique_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS push_abonnements_compte_idx ON public.push_abonnements USING btree (compte_id) WHERE (compte_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS push_abonnements_espace_idx ON public.push_abonnements USING btree (espace, actif);
CREATE INDEX IF NOT EXISTS push_envois_evenement_idx ON public.push_envois USING btree (cle_evenement, dernier_envoi DESC);
CREATE INDEX IF NOT EXISTS reglements_commissions_store_date_idx ON public.reglements_commissions USING btree (boutique_id, created_at DESC);
CREATE INDEX IF NOT EXISTS releves_commission_boutique_idx ON public.releves_commission USING btree (boutique_id, created_at DESC);
CREATE INDEX IF NOT EXISTS remboursements_payment_status_idx ON public.remboursements USING btree (paiement_id, statut);
CREATE INDEX IF NOT EXISTS sous_commande_evenements_order_date_idx ON public.sous_commande_evenements USING btree (sous_commande_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sous_commande_lignes_offer_idx ON public.sous_commande_lignes USING btree (offre_id);
CREATE INDEX IF NOT EXISTS sous_commande_lignes_order_idx ON public.sous_commande_lignes USING btree (sous_commande_id);
CREATE INDEX IF NOT EXISTS sous_commande_lignes_variante_idx ON public.sous_commande_lignes USING btree (variante_id);
CREATE INDEX IF NOT EXISTS sous_commandes_parent_idx ON public.sous_commandes USING btree (commande_principale_id);
CREATE INDEX IF NOT EXISTS sous_commandes_payment_status_idx ON public.sous_commandes USING btree (paiement_statut);
CREATE INDEX IF NOT EXISTS sous_commandes_reservation_idx ON public.sous_commandes USING btree (reservation_expire_at) WHERE ((reservation_expire_at IS NOT NULL) AND (statut = 'nouvelle'::text));
CREATE INDEX IF NOT EXISTS sous_commandes_store_status_date_idx ON public.sous_commandes USING btree (boutique_id, statut, created_at DESC);
CREATE INDEX IF NOT EXISTS stocks_mouvements_offre_date_idx ON public.stocks_mouvements USING btree (offre_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stocks_mouvements_reference_idx ON public.stocks_mouvements USING btree (reference_type, reference_id);
CREATE INDEX IF NOT EXISTS stocks_mouvements_variante_date_idx ON public.stocks_mouvements USING btree (variante_id, created_at DESC);


-- Fonctions
CREATE OR REPLACE FUNCTION public.annuler_releve_commission(p_releve_id uuid, p_motif text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare r public.releves_commission%rowtype;
begin
  select * into r from public.releves_commission where id = p_releve_id for update;
  if not found then raise exception 'RELEVE_INTROUVABLE'; end if;
  if r.statut = 'annule' then return jsonb_build_object('deja', true); end if;
  if r.statut <> 'emis' then raise exception 'RELEVE_NON_ANNULABLE'; end if;
  update public.commissions set releve_id = null, updated_at = now() where releve_id = r.id;
  update public.releves_commission set statut = 'annule', note = coalesce(nullif(trim(p_motif), ''), note) where id = r.id;
  return jsonb_build_object('deja', false);
end $function$;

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

CREATE OR REPLACE FUNCTION public.emettre_releve_commission(p_boutique_id uuid, p_jusqu_au date, p_echeance_jours integer, p_acteur text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_id uuid; v_ref text; v_nb integer; v_base integer; v_montant integer; v_ids uuid[];
begin
  perform 1 from public.boutiques where id = p_boutique_id for update;
  if not found then raise exception 'BOUTIQUE_INTROUVABLE'; end if;

  select array_agg(commission_id), count(*), coalesce(sum(base_eligible_xof), 0), coalesce(sum(montant_commission_xof), 0)
    into v_ids, v_nb, v_base, v_montant
  from public.commissions_eligibles
  where boutique_id = p_boutique_id and livree_at is not null and livree_at::date <= p_jusqu_au;

  if v_nb = 0 or v_montant <= 0 then raise exception 'AUCUNE_COMMISSION'; end if;

  v_ref := 'REL-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
  insert into public.releves_commission(reference, boutique_id, jusqu_au, nb_commandes, base_xof, montant_xof, echeance, cree_par)
  values (v_ref, p_boutique_id, p_jusqu_au, v_nb, v_base, v_montant, current_date + greatest(coalesce(p_echeance_jours, 7), 0), left(coalesce(p_acteur, ''), 80))
  returning id into v_id;

  update public.commissions set releve_id = v_id, updated_at = now() where id = any(v_ids) and releve_id is null;
  return jsonb_build_object('id', v_id, 'reference', v_ref, 'nb_commandes', v_nb, 'base_xof', v_base, 'montant_xof', v_montant);
end $function$;

CREATE OR REPLACE FUNCTION public.evaluation_immuable()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if tg_op = 'DELETE' then raise exception 'Une notation ne se supprime pas : masquez-la'; end if;
  if (new.note, new.commentaire, new.sous_commande_id, new.auteur_type, new.cible_type,
      new.auteur_user_id, new.auteur_compte_id, new.auteur_livreur_boutique_id,
      new.cible_boutique_id, new.cible_livreur_user_id, new.cible_livreur_boutique_id, new.cible_client_user_id)
     is distinct from
     (old.note, old.commentaire, old.sous_commande_id, old.auteur_type, old.cible_type,
      old.auteur_user_id, old.auteur_compte_id, old.auteur_livreur_boutique_id,
      old.cible_boutique_id, old.cible_livreur_user_id, old.cible_livreur_boutique_id, old.cible_client_user_id) then
    raise exception 'Une notation ne se modifie pas : seule la moderation est possible';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.evenements_interdit_modif()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
begin raise exception 'L''historique des sous-commandes est en ajout seul'; end $function$;

CREATE OR REPLACE FUNCTION public.journal_interdit()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
begin raise exception 'Le journal est en ajout seul'; end $function$;

CREATE OR REPLACE FUNCTION public.regler_releve_commission(p_releve_id uuid, p_mode text, p_reference text, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_statut_regle constant text := 'reglee';
  r public.releves_commission%rowtype;
begin
  select * into r from public.releves_commission where id = p_releve_id for update;
  if not found then raise exception 'RELEVE_INTROUVABLE'; end if;
  if r.statut = 'regle' then return jsonb_build_object('deja', true); end if;
  if r.statut <> 'emis' then raise exception 'RELEVE_NON_REGLABLE'; end if;

  update public.releves_commission
     set statut = 'regle', mode_reglement = p_mode, reference_paiement = nullif(trim(p_reference), ''), note = nullif(trim(p_note), ''), regle_at = now()
   where id = r.id;
  update public.commissions set statut = v_statut_regle, updated_at = now() where releve_id = r.id and statut = 'a_regler';
  return jsonb_build_object('deja', false, 'montant_xof', r.montant_xof);
end $function$;

CREATE OR REPLACE FUNCTION public.supprimer_boutique_vide(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.trg_commission_sous_commande()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_montant integer;
begin
  if new.base_commission_xof is null or new.base_commission_xof <= 0 then
    return null;
  end if;
  if new.plan_code_snapshot is null or new.commission_pct_snapshot is null then
    return null;
  end if;

  v_montant := round(new.base_commission_xof::numeric * new.commission_pct_snapshot / 100.0)::integer;

  insert into public.commissions(
    sous_commande_id, boutique_id, plan_code_snapshot, taux_snapshot,
    base_eligible_xof, montant_commission_xof, statut
  ) values (
    new.id, new.boutique_id, new.plan_code_snapshot, new.commission_pct_snapshot,
    new.base_commission_xof, v_montant, 'a_regler'
  )
  on conflict (sous_commande_id) do update
    set boutique_id = excluded.boutique_id,
        plan_code_snapshot = excluded.plan_code_snapshot,
        taux_snapshot = excluded.taux_snapshot,
        base_eligible_xof = excluded.base_eligible_xof,
        montant_commission_xof = excluded.montant_commission_xof,
        updated_at = now()
    where public.commissions.statut in ('a_calculer', 'a_regler', 'partiellement_reglee');

  return null;
end
$function$;

CREATE OR REPLACE FUNCTION public.trg_totaux_commande_principale()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare s record; cp record;
begin
  select * into cp from public.commandes_principales where id = new.id;
  if not found then return null; end if;
  select coalesce(sum(sous_total_brut_xof),0) brut,
         coalesce(sum(remise_boutique_xof + remise_plateforme_xof),0) rem,
         coalesce(sum(frais_livraison_xof),0) liv,
         coalesce(sum(total_a_payer_xof),0) tot
    into s from public.sous_commandes where commande_principale_id = cp.id;
  if cp.sous_total_produits_xof <> s.brut or cp.total_remises_xof <> s.rem
     or cp.total_livraison_xof <> s.liv or cp.total_commande_xof <> s.tot then
    raise exception 'Totaux de la commande % incoherents avec ses sous-commandes', cp.reference;
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.trg_totaux_sous_commande()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if tg_table_name = 'sous_commandes' then
    perform public.verifier_totaux_sous_commande(new.id);
  else
    perform public.verifier_totaux_sous_commande(new.sous_commande_id);
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.valider_beneficiaire_paiement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_boutique_id uuid;
  v_boutique_org_id uuid;
  v_operateur_org_id uuid;
  v_mode_livraison text;
  v_frais_beneficiaire text;
begin
  select sc.boutique_id, sc.mode_livraison, sc.frais_livraison_beneficiaire
    into v_boutique_id, v_mode_livraison, v_frais_beneficiaire
  from public.sous_commandes sc
  where sc.id = new.sous_commande_id;

  if v_boutique_id is null then
    raise exception 'Sous-commande introuvable';
  end if;

  select b.organisation_id into v_boutique_org_id
  from public.boutiques b where b.id = v_boutique_id;

  select pc.organisation_operatrice_id into v_operateur_org_id
  from public.plateforme_configuration pc where pc.id = 1;

  if new.nature = 'produits' then
    if new.beneficiaire_type <> 'boutique'
       or new.beneficiaire_organisation_id <> v_boutique_org_id then
      raise exception 'Le paiement des produits doit être destiné à la boutique vendeuse';
    end if;
  elsif new.nature = 'livraison' then
    if v_frais_beneficiaire is null
       or new.beneficiaire_type <> v_frais_beneficiaire then
      raise exception 'Le bénéficiaire ne correspond pas à la configuration de livraison';
    end if;

    if v_frais_beneficiaire = 'boutique'
       and new.beneficiaire_organisation_id <> v_boutique_org_id then
      raise exception 'Les frais de livraison doivent être destinés à la boutique';
    elsif v_frais_beneficiaire = 'plateforme'
       and new.beneficiaire_organisation_id <> v_operateur_org_id then
      raise exception 'Les frais de livraison doivent être destinés à l''opérateur de la plateforme';
    end if;
  end if;

  if new.mode_paiement = 'especes_livraison' then
    if v_mode_livraison is distinct from 'boutique' then
      raise exception 'Le paiement à la livraison est désactivé pour les livraisons Maison Casa';
    end if;

    if not exists (
      select 1 from public.livreurs_boutique lb
      where lb.id = new.encaisse_par_livreur_boutique_id
        and lb.boutique_id = v_boutique_id
        and lb.statut = 'actif'
    ) then
      raise exception 'Le livreur chargé de l''encaissement doit appartenir à cette boutique et être actif';
    end if;
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.valider_evaluation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare sc record; cp record; m record;
begin
  select * into sc from public.sous_commandes where id = new.sous_commande_id;
  if sc.statut <> 'livree' then
    raise exception 'Une notation est possible uniquement apres la livraison';
  end if;
  select * into cp from public.commandes_principales where id = sc.commande_principale_id;

  -- livreur de la mission livree (la plus recente)
  select * into m from public.missions_logistiques
   where sous_commande_id = sc.id and statut = 'livree'
   order by numero_mission desc limit 1;

  -- auteur
  if new.auteur_type = 'client' and new.auteur_user_id <> cp.client_user_id then
    raise exception 'Ce client n''a pas passe cette commande';
  elsif new.auteur_type = 'boutique' and not exists
     (select 1 from public.comptes c where c.id = new.auteur_compte_id
        and c.actif and (c.boutique_id = sc.boutique_id or c.role = 'admin')) then
    raise exception 'Ce compte n''appartient pas a la boutique de la commande';
  elsif new.auteur_type = 'livreur_plateforme'
     and (m.id is null or m.type_prestataire <> 'plateforme' or m.livreur_plateforme_id <> new.auteur_user_id) then
    raise exception 'Ce livreur n''a pas livre cette commande';
  elsif new.auteur_type = 'livreur_boutique'
     and (m.id is null or m.type_prestataire <> 'boutique' or m.livreur_boutique_id <> new.auteur_livreur_boutique_id) then
    raise exception 'Ce livreur n''a pas livre cette commande';
  end if;

  -- cible
  if new.cible_type = 'boutique' and new.cible_boutique_id <> sc.boutique_id then
    raise exception 'Cette boutique n''est pas le vendeur de la commande';
  elsif new.cible_type = 'client' and new.cible_client_user_id <> cp.client_user_id then
    raise exception 'Ce client n''a pas passe cette commande';
  elsif new.cible_type = 'livreur_plateforme'
     and (m.id is null or m.type_prestataire <> 'plateforme' or m.livreur_plateforme_id <> new.cible_livreur_user_id) then
    raise exception 'Ce livreur n''a pas livre cette commande';
  elsif new.cible_type = 'livreur_boutique'
     and (m.id is null or m.type_prestataire <> 'boutique' or m.livreur_boutique_id <> new.cible_livreur_boutique_id) then
    raise exception 'Ce livreur n''a pas livre cette commande';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.valider_mission_logistique()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_boutique_id uuid;
  v_mode_livraison text;
begin
  select sc.boutique_id, sc.mode_livraison
    into v_boutique_id, v_mode_livraison
  from public.sous_commandes sc
  where sc.id = new.sous_commande_id;

  if v_boutique_id is null then
    raise exception 'Sous-commande introuvable';
  end if;

  if v_mode_livraison is not null and v_mode_livraison <> new.type_prestataire then
    raise exception 'Le prestataire ne correspond pas au mode de livraison choisi';
  end if;

  if new.livreur_boutique_id is not null and not exists (
    select 1 from public.livreurs_boutique lb
    where lb.id = new.livreur_boutique_id
      and lb.boutique_id = v_boutique_id
  ) then
    raise exception 'Le livreur doit appartenir à la boutique de la sous-commande';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.verifier_totaux_sous_commande(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare sc record; l record; p record; s record;
begin
  select * into sc from public.sous_commandes where id = p_id;
  if not found then return; end if;
  select coalesce(sum(montant_brut_xof),0) brut,
         coalesce(sum(remise_boutique_xof),0) rb,
         coalesce(sum(remise_plateforme_xof),0) rp
    into l from public.sous_commande_lignes where sous_commande_id = p_id;
  if sc.sous_total_brut_xof <> l.brut
     or sc.remise_boutique_xof <> l.rb
     or sc.remise_plateforme_xof <> l.rp then
    raise exception 'Totaux de la sous-commande % incoherents avec ses lignes', sc.reference;
  end if;
  select * into p from public.commandes_principales where id = sc.commande_principale_id;
  select coalesce(sum(sous_total_brut_xof),0) brut,
         coalesce(sum(remise_boutique_xof + remise_plateforme_xof),0) rem,
         coalesce(sum(frais_livraison_xof),0) liv,
         coalesce(sum(total_a_payer_xof),0) tot
    into s from public.sous_commandes where commande_principale_id = sc.commande_principale_id;
  if p.sous_total_produits_xof <> s.brut
     or p.total_remises_xof <> s.rem
     or p.total_livraison_xof <> s.liv
     or p.total_commande_xof <> s.tot then
    raise exception 'Totaux de la commande % incoherents avec ses sous-commandes', p.reference;
  end if;
end $function$;


-- Vues
create or replace view public."boutiques_compteurs" with (security_invoker=true) as
 SELECT id AS boutique_id,
    (( SELECT count(*) AS count
           FROM offres_boutique o
          WHERE o.boutique_id = b.id AND o.statut = 'active'::text))::integer AS nb_produits,
    (( SELECT count(*) AS count
           FROM comptes c
          WHERE c.boutique_id = b.id AND c.actif))::integer AS nb_vendeurs,
    (( SELECT count(*) AS count
           FROM sous_commandes s
          WHERE s.boutique_id = b.id))::integer AS nb_commandes,
    (( SELECT count(*) AS count
           FROM boutique_bannieres x
          WHERE x.boutique_id = b.id))::integer AS nb_bannieres
   FROM boutiques b
;

create or replace view public."commissions_eligibles" with (security_invoker=true) as
 SELECT c.id AS commission_id,
    c.boutique_id,
    c.sous_commande_id,
    sc.reference AS sous_commande_reference,
    c.base_eligible_xof,
    c.montant_commission_xof,
    c.taux_snapshot,
    ( SELECT min(e.created_at) AS min
           FROM sous_commande_evenements e
          WHERE e.sous_commande_id = c.sous_commande_id AND e.nouveau_statut = 'livree'::text) AS livree_at
   FROM commissions c
     JOIN sous_commandes sc ON sc.id = c.sous_commande_id
  WHERE c.statut = 'a_regler'::text AND c.releve_id IS NULL AND sc.statut = 'livree'::text AND c.montant_commission_xof > 0 AND (EXISTS ( SELECT 1
           FROM sous_commande_evenements e2
          WHERE e2.sous_commande_id = c.sous_commande_id AND e2.nouveau_statut = 'livree'::text))
;

create or replace view public."v_notes_boutiques" with (security_invoker=true) as
 SELECT cible_boutique_id AS boutique_id,
    round(avg(note), 2) AS moyenne,
    count(*)::integer AS nb_avis
   FROM evaluations
  WHERE cible_type = 'boutique'::text AND statut = 'publie'::text
  GROUP BY cible_boutique_id
;

create or replace view public."v_notes_clients" with (security_invoker=true) as
 SELECT cible_client_user_id AS client_user_id,
    round(avg(note), 2) AS moyenne,
    count(*)::integer AS nb_avis
   FROM evaluations
  WHERE cible_type = 'client'::text AND statut = 'publie'::text
  GROUP BY cible_client_user_id
;

create or replace view public."v_notes_livreurs" with (security_invoker=true) as
 SELECT cible_type,
    COALESCE(cible_livreur_user_id, cible_livreur_boutique_id) AS livreur_id,
    round(avg(note), 2) AS moyenne,
    count(*)::integer AS nb_avis
   FROM evaluations
  WHERE (cible_type = ANY (ARRAY['livreur_plateforme'::text, 'livreur_boutique'::text])) AND statut = 'publie'::text
  GROUP BY cible_type, (COALESCE(cible_livreur_user_id, cible_livreur_boutique_id))
;

create or replace view public."ventes_produits_30j" with (security_invoker=true) as
 SELECT sc.boutique_id,
    l.produit_id,
    sum(l.quantite)::integer AS quantite
   FROM sous_commande_lignes l
     JOIN sous_commandes sc ON sc.id = l.sous_commande_id
  WHERE sc.statut = 'livree'::text AND sc.created_at > (now() - '30 days'::interval)
  GROUP BY sc.boutique_id, l.produit_id
;


-- Triggers
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'ctrg_totaux_cp'
      and tgrelid = 'public."commandes_principales"'::regclass
      and not tgisinternal
  ) then
    CREATE CONSTRAINT TRIGGER ctrg_totaux_cp AFTER INSERT OR UPDATE ON commandes_principales DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_totaux_commande_principale();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_evaluation_immuable'
      and tgrelid = 'public."evaluations"'::regclass
      and not tgisinternal
  ) then
    CREATE TRIGGER trg_evaluation_immuable BEFORE DELETE OR UPDATE ON evaluations FOR EACH ROW EXECUTE FUNCTION evaluation_immuable();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_valider_evaluation'
      and tgrelid = 'public."evaluations"'::regclass
      and not tgisinternal
  ) then
    CREATE TRIGGER trg_valider_evaluation BEFORE INSERT ON evaluations FOR EACH ROW EXECUTE FUNCTION valider_evaluation();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'journal_no_update'
      and tgrelid = 'public."journal"'::regclass
      and not tgisinternal
  ) then
    CREATE TRIGGER journal_no_update BEFORE DELETE OR UPDATE ON journal FOR EACH ROW EXECUTE FUNCTION journal_interdit();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_valider_mission_logistique'
      and tgrelid = 'public."missions_logistiques"'::regclass
      and not tgisinternal
  ) then
    CREATE TRIGGER trg_valider_mission_logistique BEFORE INSERT OR UPDATE ON missions_logistiques FOR EACH ROW EXECUTE FUNCTION valider_mission_logistique();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_valider_beneficiaire_paiement'
      and tgrelid = 'public."paiements"'::regclass
      and not tgisinternal
  ) then
    CREATE TRIGGER trg_valider_beneficiaire_paiement BEFORE INSERT OR UPDATE ON paiements FOR EACH ROW EXECUTE FUNCTION valider_beneficiaire_paiement();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_evenements_ajout_seul'
      and tgrelid = 'public."sous_commande_evenements"'::regclass
      and not tgisinternal
  ) then
    CREATE TRIGGER trg_evenements_ajout_seul BEFORE DELETE OR UPDATE ON sous_commande_evenements FOR EACH ROW EXECUTE FUNCTION evenements_interdit_modif();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'ctrg_totaux_lignes'
      and tgrelid = 'public."sous_commande_lignes"'::regclass
      and not tgisinternal
  ) then
    CREATE CONSTRAINT TRIGGER ctrg_totaux_lignes AFTER INSERT OR UPDATE ON sous_commande_lignes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_totaux_sous_commande();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'ctrg_totaux_sc'
      and tgrelid = 'public."sous_commandes"'::regclass
      and not tgisinternal
  ) then
    CREATE CONSTRAINT TRIGGER ctrg_totaux_sc AFTER INSERT OR UPDATE ON sous_commandes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_totaux_sous_commande();
  end if;
end
$do$;
do $do$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_commission_sc'
      and tgrelid = 'public."sous_commandes"'::regclass
      and not tgisinternal
  ) then
    CREATE TRIGGER trg_commission_sc AFTER INSERT OR UPDATE OF sous_total_brut_xof, base_commission_xof, plan_code_snapshot, commission_pct_snapshot ON sous_commandes FOR EACH ROW EXECUTE FUNCTION trg_commission_sous_commande();
  end if;
end
$do$;

-- Row Level Security
alter table public."abonnements_boutiques" enable row level security;
alter table public."acces" enable row level security;
alter table public."adresses_clients" enable row level security;
alter table public."ajustements_commissions" enable row level security;
alter table public."boutique_bannieres" enable row level security;
alter table public."boutiques" enable row level security;
alter table public."commande_evenements" enable row level security;
alter table public."commandes" enable row level security;
alter table public."commandes_principales" enable row level security;
alter table public."commissions" enable row level security;
alter table public."comptes" enable row level security;
alter table public."contenu_site" enable row level security;
alter table public."demandes_acces" enable row level security;
alter table public."evaluations" enable row level security;
alter table public."journal" enable row level security;
alter table public."livreurs" enable row level security;
alter table public."livreurs_boutique" enable row level security;
alter table public."livreurs_documents" enable row level security;
alter table public."livreurs_dossiers" enable row level security;
alter table public."login_attempts" enable row level security;
alter table public."membres_organisation" enable row level security;
alter table public."missions_livraison" enable row level security;
alter table public."missions_logistiques" enable row level security;
alter table public."offres_boutique" enable row level security;
alter table public."organisations" enable row level security;
alter table public."paiements" enable row level security;
alter table public."parametres" enable row level security;
alter table public."partenaires" enable row level security;
alter table public."plans_boutiques" enable row level security;
alter table public."plateforme_configuration" enable row level security;
alter table public."product_variants" enable row level security;
alter table public."produits" enable row level security;
alter table public."profils" enable row level security;
alter table public."push_abonnements" enable row level security;
alter table public."push_config" enable row level security;
alter table public."push_envois" enable row level security;
alter table public."reglements_commissions" enable row level security;
alter table public."releves_commission" enable row level security;
alter table public."remboursements" enable row level security;
alter table public."sous_commande_evenements" enable row level security;
alter table public."sous_commande_lignes" enable row level security;
alter table public."sous_commandes" enable row level security;
alter table public."stocks_mouvements" enable row level security;
-- Aucune policy : accès direct réservé à service_role.


-- Propriété des séquences sérial
alter sequence public."login_attempts_id_seq" owned by public."login_attempts"."id";

-- Privilèges
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Privilèges par défaut pour les futurs objets créés par postgres
alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public grant all on tables to postgres;
alter default privileges for role postgres in schema public grant all on sequences to postgres;
alter default privileges for role postgres in schema public grant execute on functions to postgres;
alter default privileges for role postgres in schema public grant all on tables to service_role;
alter default privileges for role postgres in schema public grant all on sequences to service_role;
alter default privileges for role postgres in schema public grant execute on functions to service_role;

commit;

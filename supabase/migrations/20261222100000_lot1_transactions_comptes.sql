-- Lot 1 étape 8 — A5 : opérations de compte partenaire atomiques.
-- Création d'une organisation avec son propriétaire et suppression définitive
-- d'un compte partenaire sans historique, dans une seule transaction SQL.
-- Retour arrière : supabase/rollbacks/20261222100000_lot1_transactions_comptes_down.sql

begin;

create or replace function public.creer_organisation_proprietaire(
  p_nom text,
  p_type text,
  p_statut text,
  p_telephone text,
  p_email text,
  p_adresse text,
  p_ville text,
  p_pays text,
  p_metadata jsonb,
  p_login text,
  p_nom_proprietaire text,
  p_pin_salt text,
  p_pin_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_org uuid;
  v_compte uuid;
  v_membre uuid;
begin
  if coalesce(btrim(p_nom), '') = '' then
    raise exception 'NOM_ORGANISATION_OBLIGATOIRE' using errcode = '22023';
  end if;
  if coalesce(p_type, '') not in ('partenaire', 'interne') then
    raise exception 'TYPE_ORGANISATION_INVALIDE' using errcode = '22023';
  end if;
  if coalesce(p_statut, '') not in ('en_attente', 'actif', 'suspendu', 'refuse', 'archive') then
    raise exception 'STATUT_ORGANISATION_INVALIDE' using errcode = '22023';
  end if;
  if coalesce(p_login, '') !~ '^[a-z0-9._-]{3,30}$' then
    raise exception 'LOGIN_INVALIDE' using errcode = '22023';
  end if;
  if coalesce(btrim(p_nom_proprietaire), '') = '' then
    raise exception 'NOM_PROPRIETAIRE_OBLIGATOIRE' using errcode = '22023';
  end if;
  if coalesce(p_pin_salt, '') = '' or coalesce(p_pin_hash, '') = '' then
    raise exception 'PIN_OBLIGATOIRE' using errcode = '22023';
  end if;

  if exists (select 1 from public.comptes where login = p_login) then
    raise exception 'LOGIN_EXISTANT' using errcode = '23505';
  end if;

  insert into public.organisations (
    nom, type, statut, telephone, email, adresse, ville, pays, metadata
  ) values (
    btrim(p_nom), p_type, p_statut, p_telephone, p_email, p_adresse, p_ville,
    coalesce(nullif(p_pays, ''), 'SN'), coalesce(p_metadata, '{}'::jsonb)
  ) returning id into v_org;

  insert into public.comptes (
    login, nom, role, pin_salt, pin_hash, actif, pin_a_changer, token_version,
    boutique_id, equipe_role, derniere_connexion
  ) values (
    p_login, btrim(p_nom_proprietaire), 'partner', p_pin_salt, p_pin_hash,
    true, true, 0, null, null, null
  ) returning id into v_compte;

  insert into public.membres_organisation (organisation_id, compte_id, role, actif)
  values (v_org, v_compte, 'proprietaire', true)
  returning id into v_membre;

  return jsonb_build_object(
    'organisation_id', v_org,
    'compte_id', v_compte,
    'membre_id', v_membre,
    'login', p_login,
    'nom', btrim(p_nom_proprietaire)
  );
end
$function$;

create or replace function public.supprimer_compte_partenaire(
  p_compte_id uuid,
  p_confirmation text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_compte public.comptes%rowtype;
  v_organisations jsonb;
  v_supprimes integer;
begin
  select * into v_compte
  from public.comptes
  where id = p_compte_id
  for update;

  if not found then
    raise exception 'COMPTE_INTROUVABLE' using errcode = 'P0002';
  end if;
  if v_compte.role <> 'partner' then
    raise exception 'COMPTE_NON_PARTENAIRE' using errcode = 'P0001';
  end if;
  if lower(btrim(coalesce(p_confirmation, ''))) <> lower(v_compte.login) then
    raise exception 'CONFIRMATION_INCORRECTE' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.membres_organisation m
    where m.compte_id = p_compte_id
      and m.role = 'proprietaire'
      and m.actif is true
      and not exists (
        select 1
        from public.membres_organisation m2
        where m2.organisation_id = m.organisation_id
          and m2.id <> m.id
          and m2.role = 'proprietaire'
          and m2.actif is true
      )
  ) then
    raise exception 'DERNIER_PROPRIETAIRE_ACTIF' using errcode = 'P0001';
  end if;

  if v_compte.derniere_connexion is not null
     or exists (select 1 from public.journal where acteur_id = p_compte_id::text)
     or exists (
       select 1 from public.journal
       where ressource = 'compte' and ressource_id = p_compte_id::text
     ) then
    raise exception 'HISTORIQUE_PRESENT' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(distinct m.organisation_id), '[]'::jsonb)
  into v_organisations
  from public.membres_organisation m
  where m.compte_id = p_compte_id;

  delete from public.membres_organisation where compte_id = p_compte_id;
  delete from public.comptes where id = p_compte_id and role = 'partner';
  get diagnostics v_supprimes = row_count;
  if v_supprimes <> 1 then
    raise exception 'COMPTE_INTROUVABLE' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'compte_id', p_compte_id,
    'login', v_compte.login,
    'nom', v_compte.nom,
    'organisations', v_organisations
  );
end
$function$;

revoke all on function public.creer_organisation_proprietaire(text, text, text, text, text, text, text, text, jsonb, text, text, text, text) from public, anon, authenticated;
grant execute on function public.creer_organisation_proprietaire(text, text, text, text, text, text, text, text, jsonb, text, text, text, text) to service_role;

revoke all on function public.supprimer_compte_partenaire(uuid, text) from public, anon, authenticated;
grant execute on function public.supprimer_compte_partenaire(uuid, text) to service_role;

commit;

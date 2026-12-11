-- Relevés de commission : regrouper les commissions des commandes livrées d'une boutique,
-- enregistrer le règlement et conserver la référence de paiement.
-- Additif. La table historique reglements_commissions (vide) reste inchangée.
create table if not exists public.releves_commission (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  boutique_id uuid not null references public.boutiques(id) on delete restrict,
  jusqu_au date not null,
  nb_commandes integer not null check (nb_commandes > 0),
  base_xof integer not null check (base_xof >= 0),
  montant_xof integer not null check (montant_xof >= 0),
  statut text not null default 'emis' check (statut in ('emis', 'regle', 'annule')),
  echeance date,
  mode_reglement text check (mode_reglement in ('wave', 'orange_money', 'especes', 'autre')),
  reference_paiement text,
  regle_at timestamptz,
  note text,
  cree_par text,
  created_at timestamptz not null default now()
);
create index if not exists releves_commission_boutique_idx on public.releves_commission (boutique_id, created_at desc);
alter table public.releves_commission enable row level security;
revoke all on public.releves_commission from public, anon, authenticated;
grant select, insert, update on public.releves_commission to service_role;

alter table public.commissions add column if not exists releve_id uuid references public.releves_commission(id);
create index if not exists commissions_releve_idx on public.commissions (releve_id) where releve_id is not null;

create or replace view public.commissions_eligibles
with (security_invoker = true) as
select c.id as commission_id, c.boutique_id, c.sous_commande_id, sc.reference as sous_commande_reference,
       c.base_eligible_xof, c.montant_commission_xof, c.taux_snapshot,
       (select min(e.created_at) from public.sous_commande_evenements e
         where e.sous_commande_id = c.sous_commande_id and e.nouveau_statut = 'livree') as livree_at
from public.commissions c
join public.sous_commandes sc on sc.id = c.sous_commande_id
where c.statut = 'a_regler' and c.releve_id is null and sc.statut = 'livree' and c.montant_commission_xof > 0
  and exists (select 1 from public.sous_commande_evenements e2
               where e2.sous_commande_id = c.sous_commande_id and e2.nouveau_statut = 'livree');
revoke all on public.commissions_eligibles from public, anon, authenticated;
grant select on public.commissions_eligibles to service_role;

create or replace function public.emettre_releve_commission(p_boutique_id uuid, p_jusqu_au date, p_echeance_jours integer, p_acteur text)
returns jsonb language plpgsql security invoker set search_path to 'pg_catalog', 'public' as $$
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
end $$;

create or replace function public.regler_releve_commission(p_releve_id uuid, p_mode text, p_reference text, p_note text)
returns jsonb language plpgsql security invoker set search_path to 'pg_catalog', 'public' as $$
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
end $$;

create or replace function public.annuler_releve_commission(p_releve_id uuid, p_motif text)
returns jsonb language plpgsql security invoker set search_path to 'pg_catalog', 'public' as $$
declare r public.releves_commission%rowtype;
begin
  select * into r from public.releves_commission where id = p_releve_id for update;
  if not found then raise exception 'RELEVE_INTROUVABLE'; end if;
  if r.statut = 'annule' then return jsonb_build_object('deja', true); end if;
  if r.statut <> 'emis' then raise exception 'RELEVE_NON_ANNULABLE'; end if;
  update public.commissions set releve_id = null, updated_at = now() where releve_id = r.id;
  update public.releves_commission set statut = 'annule', note = coalesce(nullif(trim(p_motif), ''), note) where id = r.id;
  return jsonb_build_object('deja', false);
end $$;

revoke all on function public.emettre_releve_commission(uuid, date, integer, text), public.regler_releve_commission(uuid, text, text, text), public.annuler_releve_commission(uuid, text) from public, anon, authenticated;
grant execute on function public.emettre_releve_commission(uuid, date, integer, text), public.regler_releve_commission(uuid, text, text, text), public.annuler_releve_commission(uuid, text) to service_role;

insert into public.parametres(cle, valeur)
values ('commission_paiement', to_jsonb('Wave (https://pay.wave.com/m/M_sn_12ozYFbVWHJd/c/sn/) ou Orange Money (78 407 98 27)'::text))
on conflict (cle) do nothing;

-- Retour arrière (si aucun relevé réglé) :
--   alter table public.commissions drop column releve_id;
--   drop view public.commissions_eligibles;
--   drop function public.emettre_releve_commission(uuid, date, integer, text), public.regler_releve_commission(uuid, text, text, text), public.annuler_releve_commission(uuid, text);
--   drop table public.releves_commission;
--   delete from public.parametres where cle = 'commission_paiement';

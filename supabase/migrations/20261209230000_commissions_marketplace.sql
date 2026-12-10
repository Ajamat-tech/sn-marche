-- Crée la commission de la boutique dès que les totaux d'une sous-commande sont connus.
create or replace function public.trg_commission_sous_commande()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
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

create or replace trigger trg_commission_sc
after insert or update of sous_total_brut_xof, base_commission_xof, plan_code_snapshot, commission_pct_snapshot
on public.sous_commandes
for each row execute function public.trg_commission_sous_commande();

revoke all on function public.trg_commission_sous_commande() from public, anon, authenticated;
grant execute on function public.trg_commission_sous_commande() to service_role;

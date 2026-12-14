-- Rattache une mission plateforme au compte livreur créé depuis le dossier livreur.
-- L'ancienne colonne livreur_plateforme_id référence auth.users et reste réservée aux comptes Supabase Auth.
alter table public.missions_logistiques
  add column if not exists livreur_compte_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'missions_logistiques_livreur_compte_id_fkey'
      and conrelid = 'public.missions_logistiques'::regclass
  ) then
    alter table public.missions_logistiques
      add constraint missions_logistiques_livreur_compte_id_fkey
      foreign key (livreur_compte_id) references public.comptes(id) on delete set null;
  end if;
end
$$;

create index if not exists missions_logistiques_compte_statut_idx
  on public.missions_logistiques using btree (livreur_compte_id, statut, created_at desc);

comment on column public.missions_logistiques.livreur_compte_id is
  'Compte livreur SN MARKET (comptes.id) chargé de la mission ; distinct de livreur_plateforme_id (auth.users).';

-- Phase 1 : vérification manuelle des paiements Wave et isolation des commandes historiques.

alter table public.paiements
  add column if not exists verifie_par_compte_id uuid references public.comptes(id) on delete set null,
  add column if not exists verifie_at timestamptz,
  add column if not exists motif_rejet text;

create index if not exists paiements_verification_idx
  on public.paiements (statut, verifie_at);

-- Les commandes historiques antérieures au multi-boutiques appartiennent à la boutique propriétaire.
update public.commandes c
set boutique_id = b.id
from public.boutiques b
where b.slug = 'maison-casa'
  and c.boutique_id is null;

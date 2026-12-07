-- Phase 1 : rattacher les commandes historiques à la boutique principale.
-- Les commandes legacy (table commandes) ne portaient pas de boutique_id ;
-- l'espace vendeur filtre désormais par boutique.
update public.commandes c
set boutique_id = b.id
from public.boutiques b
where b.slug = 'maison-casa'
  and c.boutique_id is null;

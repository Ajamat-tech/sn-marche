-- Renommage final de la plateforme en Sen Marché.
-- Les identifiants techniques `sn-marche` (dépôt, URL, Supabase, cache PWA)
-- et la boutique historique `maison-casa` restent inchangés.
update public.plateforme_configuration
set nom_plateforme = 'Sen Marché', updated_at = now()
where id = 1;

alter table public.plateforme_configuration
  alter column nom_plateforme set default 'Sen Marché'::text;

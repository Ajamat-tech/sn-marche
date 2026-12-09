-- Identité finale : SN MARKET pour la plateforme, Maison Casa pour la boutique partenaire.
-- Les identifiants techniques `sn-marche` (dépôt, URL, Supabase, cache PWA)
-- et `maison-casa` restent inchangés.
update public.plateforme_configuration
set nom_plateforme = 'SN MARKET', updated_at = now()
where id = 1;

alter table public.plateforme_configuration
  alter column nom_plateforme set default 'SN MARKET'::text;

update public.boutiques
set logo_path = 'images/boutiques/maison-casa.png', updated_at = now()
where slug = 'maison-casa';

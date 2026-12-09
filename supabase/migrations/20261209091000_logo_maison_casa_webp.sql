-- Logo de la boutique Maison Casa au format webp fourni avec l'accueil SN Market. Idempotent, additif.
update public.boutiques set logo_path = 'images/boutiques/maison-casa.webp', updated_at = now()
where slug = 'maison-casa';

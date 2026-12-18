alter table public.evaluations drop constraint if exists evaluations_statut_check;
alter table public.evaluations alter column statut set default 'en_attente';
alter table public.evaluations add constraint evaluations_statut_check
  check (statut = any (array['en_attente'::text, 'publie'::text, 'refuse'::text, 'masque'::text]));

-- Horaires d'ouverture par boutique et par jour.
-- La colonne horaires_semaine contient 7 objets : jour (0=dimanche), debut, fin, ferme.
-- Les colonnes horaire_debut/horaire_fin/jours_fermes restent synchronisées pour compatibilité.

alter table public.boutiques
  add column if not exists horaires_semaine jsonb not null default '[]'::jsonb;

comment on column public.boutiques.horaires_semaine is
  'Planning hebdomadaire : [{jour:0-6, debut:HH:MM, fin:HH:MM, ferme:boolean}] (jours triés)';

update public.boutiques b
set horaires_semaine = (
  select jsonb_agg(
    jsonb_build_object(
      'jour', d,
      'debut', case
        when coalesce(b.horaire_debut, '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         and coalesce(b.horaire_fin, '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         and b.horaire_debut < b.horaire_fin
        then b.horaire_debut else '08:00' end,
      'fin', case
        when coalesce(b.horaire_debut, '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         and coalesce(b.horaire_fin, '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         and b.horaire_debut < b.horaire_fin
        then b.horaire_fin else '21:00' end,
      'ferme', coalesce(b.jours_fermes, '[]'::jsonb) @> to_jsonb(d)
    )
    order by d
  )
  from generate_series(0, 6) as d
)
where case
  when jsonb_typeof(b.horaires_semaine) = 'array' then jsonb_array_length(b.horaires_semaine) <> 7
  else true
end;

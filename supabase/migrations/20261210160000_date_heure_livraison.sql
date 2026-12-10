-- Jour et heure de livraison souhaités pour les commandes (marketplace et historique).
-- Additif et idempotent : les commandes existantes restent sans date/heure.
alter table public.commandes_principales add column if not exists date_livraison date;
alter table public.commandes_principales add column if not exists heure_livraison text;
alter table public.commandes add column if not exists date_livraison date;

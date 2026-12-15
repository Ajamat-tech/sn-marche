-- Alertes Web Push gratuites : abonnements navigateur, configuration VAPID et relances.
-- Le cron et pg_net sont activés seulement s'ils sont disponibles (la CI locale reste valide).
create table if not exists public.push_config (
  id boolean primary key default true check (id),
  endpoint_url text check (endpoint_url is null or endpoint_url ~ '^https://[^[:space:]]+$'),
  cron_secret text not null default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  rappel_minutes integer not null default 2 check (rappel_minutes between 1 and 60),
  actif boolean not null default false,
  updated_at timestamp with time zone not null default now(),
  constraint push_config_cron_secret_check check (char_length(cron_secret) = 64)
);

create table if not exists public.push_abonnements (
  id uuid primary key default gen_random_uuid(),
  espace text not null check (espace in ('vendeur', 'admin', 'livreur')),
  acteur_cle text not null check (char_length(acteur_cle) between 1 and 80),
  compte_id uuid references public.comptes(id) on delete cascade,
  boutique_id uuid references public.boutiques(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 2048 and endpoint ~ '^https://'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,120}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{20,40}$'),
  expiration_epoch bigint check (expiration_epoch is null or expiration_epoch >= 0),
  user_agent text check (user_agent is null or char_length(user_agent) <= 500),
  actif boolean not null default true,
  echecs integer not null default 0 check (echecs >= 0),
  cree_le timestamp with time zone not null default now(),
  maj_le timestamp with time zone not null default now(),
  constraint push_abonnements_coherence_check check (
    (espace = 'vendeur' and boutique_id is not null)
    or (espace = 'admin' and boutique_id is null)
    or (espace = 'livreur' and compte_id is not null and boutique_id is null)
  )
);
create index if not exists push_abonnements_espace_idx on public.push_abonnements (espace, actif);
create index if not exists push_abonnements_compte_idx on public.push_abonnements (compte_id) where compte_id is not null;
create index if not exists push_abonnements_boutique_idx on public.push_abonnements (boutique_id) where boutique_id is not null;

create table if not exists public.push_envois (
  abonnement_id uuid not null references public.push_abonnements(id) on delete cascade,
  cle_evenement text not null check (char_length(cle_evenement) between 1 and 160),
  dernier_envoi timestamp with time zone not null default now(),
  nb_envois integer not null default 1 check (nb_envois > 0),
  statut text not null default 'envoye' check (statut in ('envoye', 'echec', 'desactive')),
  primary key (abonnement_id, cle_evenement)
);
create index if not exists push_envois_evenement_idx on public.push_envois (cle_evenement, dernier_envoi desc);

alter table public.push_config enable row level security;
alter table public.push_abonnements enable row level security;
alter table public.push_envois enable row level security;
revoke all on public.push_config from public, anon, authenticated;
revoke all on public.push_abonnements from public, anon, authenticated;
revoke all on public.push_envois from public, anon, authenticated;

insert into public.push_config (id) values (true) on conflict (id) do nothing;

-- Active pg_cron et pg_net si l'hébergeur les propose. Sur un PostgreSQL local sans ces
-- extensions, la migration reste applicable et le cron est simplement absent.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and not exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute 'create extension pg_cron';
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and not exists (select 1 from pg_extension where extname = 'pg_net') then
    execute 'create extension pg_net';
  end if;
end
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    if exists (select 1 from cron.job where jobname = 'sn-market-push-rappels') then
      perform cron.unschedule('sn-market-push-rappels');
    end if;
    execute $cron$
      select cron.schedule('sn-market-push-rappels', '* * * * *', $job$
        select net.http_post(
          url := c.endpoint_url,
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || c.cron_secret
          ),
          body := '{"source":"cron"}'::jsonb,
          timeout_milliseconds := 10000
        )
        from public.push_config c
        where c.id and c.actif and c.endpoint_url is not null;
      $job$)
    $cron$;
  end if;
end
$$;

comment on table public.push_config is
  'Configuration unique des alertes Web Push : endpoint de la fonction push-envoyer, secret cron, cadence des rappels.';
comment on table public.push_abonnements is
  'Abonnements Web Push par navigateur et par espace (vendeur, admin, livreur).';
comment on table public.push_envois is
  'Journal de déduplication des notifications et des rappels envoyés.';

-- Retour arrière :
--   select cron.unschedule('sn-market-push-rappels');
--   drop table public.push_envois;
--   drop table public.push_abonnements;
--   drop table public.push_config;

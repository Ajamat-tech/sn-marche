-- QR code Orange Money propre à chaque boutique (additif).
-- Le site affichait un seul QR code pour toutes les boutiques et aucune colonne ne permettait d'en ranger un par boutique.
-- Retour arrière : supabase/rollbacks/20261226100000_boutiques_om_qr_down.sql

begin;

alter table public.boutiques add column if not exists om_qr_path text;

do $do$
begin
  if not exists (select 1 from pg_constraint where conname = 'boutiques_om_qr_ck' and conrelid = 'public.boutiques'::regclass) then
    alter table public.boutiques add constraint boutiques_om_qr_ck
      check (om_qr_path is null or om_qr_path ~ '^(https://|images/)');
  end if;
end
$do$;

-- Deux boutiques ne peuvent jamais afficher le même fichier.
create unique index if not exists boutiques_om_qr_unique on public.boutiques (om_qr_path) where om_qr_path is not null;

-- Le QR code affiché jusqu'ici accompagne le numéro de Maison Casa : elle seule le garde.
update public.boutiques
   set om_qr_path = 'images/qr-orange-money.png'
 where slug = 'maison-casa' and om_qr_path is null;

commit;

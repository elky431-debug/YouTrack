-- Mes gains : revenus directs (produit tagué) ou indirects (autre produit acheté après un clic).
-- Peut être relancé sans risque : ne recrée rien et ne supprime rien.
alter table public.user_earnings add column if not exists kind text not null default 'direct';

do $$
begin
  alter table public.user_earnings add constraint user_earnings_kind_check check (kind in ('direct', 'indirect'));
exception when duplicate_object then null;
end $$;

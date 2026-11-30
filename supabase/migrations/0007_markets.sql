-- Tagtout multi-pays (30 novembre 2026) : France (principal) et États-Unis (test). Chaque chaîne, produit, candidate et
-- abonnement appartient à un marché ; chaque abonné choisit le sien (et sa langue). Défaut : FR, rien ne change pour
-- les données existantes.

alter table public.channels add column if not exists market text not null default 'FR';
alter table public.products add column if not exists market text not null default 'FR';
alter table public.channel_candidates add column if not exists market text not null default 'FR';
alter table public.subscriptions add column if not exists market text not null default 'FR';
alter table public.profiles add column if not exists market text;
alter table public.profiles add column if not exists locale text;

do $$ begin
  alter table public.channels add constraint channels_market_check check (market in ('FR', 'US'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.products add constraint products_market_check check (market in ('FR', 'US'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.channel_candidates add constraint channel_candidates_market_check check (market in ('FR', 'US'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.subscriptions add constraint subscriptions_market_check check (market in ('FR', 'US'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_market_check check (market is null or market in ('FR', 'US'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_locale_check check (locale is null or locale in ('fr', 'en'));
exception when duplicate_object then null; end $$;

create index if not exists channels_market_idx on public.channels (market, watched);
create index if not exists products_market_idx on public.products (market);
create index if not exists channel_candidates_market_idx on public.channel_candidates (market, status);
create index if not exists subscriptions_market_idx on public.subscriptions (market, plan);
create index if not exists profiles_market_idx on public.profiles (market, created_at);

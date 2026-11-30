-- Tagtout : schéma initial (version 1).
-- Les tables du catalogue (channels, videos, products, product_tags, daily_views) ne sont lues que côté serveur, avec
-- la clé service_role : RLS activée sans politique pour anon et authenticated, donc aucune lecture directe depuis le
-- navigateur (les limites d'abonnement ne sont pas contournables). Les tables d'un utilisateur ont en plus une
-- politique de lecture de ses propres lignes, au cas où un client Supabase serait un jour utilisé côté navigateur.

create extension if not exists pgcrypto;

-- Comptes ----------------------------------------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  plan text not null default 'aucun' check (plan in ('aucun', 'tagtout', 'fondateur')),
  created_at timestamptz not null default now()
);
create index if not exists profiles_email_idx on public.profiles (lower(email));

create table if not exists public.subscriptions (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan text not null check (plan in ('tagtout', 'fondateur')),
  status text not null,
  provider text not null check (provider in ('whop', 'simule', 'admin')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subscriptions_user_idx on public.subscriptions (user_id);
create index if not exists subscriptions_plan_status_idx on public.subscriptions (plan, status);

create table if not exists public.billing_events (
  id text primary key,
  type text not null,
  created_at timestamptz not null default now()
);

-- Catalogue --------------------------------------------------------------------------------------------------------

create table if not exists public.channels (
  id text primary key,                       -- UC… (ou @pseudo tant que l'identifiant n'est pas connu)
  handle text,
  title text not null,
  url text not null,
  subscribers bigint,
  thumbnail_url text,
  country text,
  watched boolean not null default false,    -- liste surveillée chaque jour (produits gagnants)
  source text not null default 'admin' check (source in ('admin', 'utilisateur')),
  last_scraped_at timestamptz,
  last_run_id text,
  last_run_status text check (last_run_status in ('en_cours', 'termine', 'echec')),
  last_run_started_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists channels_handle_idx on public.channels (lower(handle)) where handle is not null;
create index if not exists channels_watched_idx on public.channels (watched);

create table if not exists public.videos (
  id text primary key,                       -- identifiant YouTube (11 caractères)
  channel_id text not null references public.channels (id) on delete cascade on update cascade,
  title text not null,
  url text not null,
  published_at timestamptz,
  is_short boolean,
  thumbnail_url text,
  views bigint,
  views_gain_7d bigint,
  views_gain_30d bigint,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists videos_channel_idx on public.videos (channel_id);
create index if not exists videos_published_idx on public.videos (published_at desc);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,                  -- marchand + identifiant chez lui (ASIN…), sinon adresse nettoyée
  title text not null,
  merchant text,
  category text,
  price numeric(12, 2),
  currency text,
  url text,
  image_url text,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_merchant_idx on public.products (merchant);
create index if not exists products_category_idx on public.products (category);

create table if not exists public.product_tags (
  product_id uuid not null references public.products (id) on delete cascade,
  video_id text not null references public.videos (id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  primary key (product_id, video_id)
);
create index if not exists product_tags_video_idx on public.product_tags (video_id);

create table if not exists public.daily_views (
  video_id text not null references public.videos (id) on delete cascade,
  day date not null,
  views bigint not null,
  primary key (video_id, day)
);
create index if not exists daily_views_day_idx on public.daily_views (day);

-- Données des utilisateurs -----------------------------------------------------------------------------------------

create table if not exists public.user_saved_products (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.user_earnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  product_id uuid references public.products (id) on delete set null,
  product_label text not null,
  video_id text references public.videos (id) on delete set null,
  video_label text,
  merchant text,
  commission numeric(12, 2) not null,
  sales_amount numeric(12, 2),
  quantity integer,
  source text not null default 'manuel' check (source in ('manuel', 'csv')),
  created_at timestamptz not null default now()
);
create index if not exists user_earnings_user_idx on public.user_earnings (user_id, day desc);

create table if not exists public.channel_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  channel_id text not null references public.channels (id) on delete cascade on update cascade,
  created_at timestamptz not null default now()
);
create index if not exists channel_scans_user_idx on public.channel_scans (user_id, created_at desc);

-- Tâches planifiées ------------------------------------------------------------------------------------------------

create table if not exists public.cron_runs (
  id uuid primary key default gen_random_uuid(),
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null check (status in ('en_cours', 'ok', 'echec')),
  details jsonb not null default '{}'::jsonb
);
create index if not exists cron_runs_started_idx on public.cron_runs (started_at desc);

-- RLS --------------------------------------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.billing_events enable row level security;
alter table public.channels enable row level security;
alter table public.videos enable row level security;
alter table public.products enable row level security;
alter table public.product_tags enable row level security;
alter table public.daily_views enable row level security;
alter table public.user_saved_products enable row level security;
alter table public.user_earnings enable row level security;
alter table public.channel_scans enable row level security;
alter table public.cron_runs enable row level security;

drop policy if exists "profil : lecture de soi" on public.profiles;
create policy "profil : lecture de soi" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "abonnements : lecture de soi" on public.subscriptions;
create policy "abonnements : lecture de soi" on public.subscriptions for select to authenticated using (user_id = auth.uid());
drop policy if exists "enregistrés : lecture de soi" on public.user_saved_products;
create policy "enregistrés : lecture de soi" on public.user_saved_products for select to authenticated using (user_id = auth.uid());
drop policy if exists "gains : lecture de soi" on public.user_earnings;
create policy "gains : lecture de soi" on public.user_earnings for select to authenticated using (user_id = auth.uid());

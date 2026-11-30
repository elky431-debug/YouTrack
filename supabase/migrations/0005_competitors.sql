-- « Mes concurrents » (30 novembre 2026) : niche de l'abonné, concurrents surveillés, chaînes candidates trouvées par
-- l'API YouTube Data. Aucune dépense Apify ni Nexscope : tout vient de la base et de l'API YouTube (gratuite).

-- Chaîne et niche de chaque abonné.
create table if not exists public.user_competitor_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  channel_url text,
  channel_id text,
  channel_title text,
  niche text,
  niche_source text not null default 'choix' check (niche_source in ('chaine', 'choix')),
  niche_scores jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Concurrents surveillés : alerte quand une nouvelle vidéo avec produits arrive en base après `created_at`.
create table if not exists public.user_watched_competitors (
  user_id uuid not null references public.profiles (id) on delete cascade,
  channel_id text not null references public.channels (id) on delete cascade on update cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  primary key (user_id, channel_id)
);
create index if not exists user_watched_competitors_channel_idx on public.user_watched_competitors (channel_id);

-- Chaînes candidates : trouvées par recherche YouTube (ou demandées par un abonné), en attente de la décision de
-- l'admin. Jamais scannées par Apify tant que l'admin ne les ajoute pas aux chaînes surveillées.
create table if not exists public.channel_candidates (
  id text primary key,
  title text not null,
  handle text,
  url text not null,
  subscribers bigint,
  thumbnail_url text,
  country text,
  niche text,
  keyword text,
  origin text not null default 'recherche' check (origin in ('recherche', 'abonne')),
  status text not null default 'nouvelle' check (status in ('nouvelle', 'ajoutee', 'ignoree')),
  found_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists channel_candidates_status_idx on public.channel_candidates (status, found_at desc);

alter table public.user_competitor_profiles enable row level security;
alter table public.user_watched_competitors enable row level security;
alter table public.channel_candidates enable row level security;

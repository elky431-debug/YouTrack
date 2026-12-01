-- Offres Pro et Marque : nouvelles valeurs de plan, scripts Short générés par IA, radar marque, listes de créateurs.
-- Peut être relancé sans risque : ne recrée rien et ne supprime aucune donnée.

-- 1. Plans autorisés : aucun, tagtout (Créateur), fondateur, pro, marque.
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check check (plan in ('aucun', 'tagtout', 'fondateur', 'pro', 'marque'));
alter table public.subscriptions drop constraint if exists subscriptions_plan_check;
alter table public.subscriptions add constraint subscriptions_plan_check check (plan in ('tagtout', 'fondateur', 'pro', 'marque'));

-- 2. Scripts Short générés par IA (offre Pro : 30 par mois et par abonné).
create table if not exists public.ai_scripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_title text not null,
  locale text not null default 'fr',
  content jsonb not null,
  model text,
  created_at timestamptz not null default now()
);
create index if not exists ai_scripts_user_idx on public.ai_scripts (user_id, created_at desc);

-- 3. Radar marque (offre Marque) : les produits de la marque et jusqu'à 5 concurrents, reconnus par ASIN ou mot-clé.
create table if not exists public.brand_trackers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('marque', 'concurrent')),
  name text not null,
  market text not null default 'FR' check (market in ('FR', 'US')),
  asins text[] not null default '{}',
  keywords text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists brand_trackers_user_idx on public.brand_trackers (user_id);

-- 4. Listes de créateurs (offre Marque) : chaînes publiques seulement, aucune adresse e-mail.
create table if not exists public.creator_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create index if not exists creator_lists_user_idx on public.creator_lists (user_id);

create table if not exists public.creator_list_items (
  list_id uuid not null references public.creator_lists (id) on delete cascade,
  channel_id text not null,
  added_at timestamptz not null default now(),
  primary key (list_id, channel_id)
);

-- Lues et écrites seulement côté serveur (clé serveur) : RLS activé, aucune règle pour les visiteurs.
alter table public.ai_scripts enable row level security;
alter table public.brand_trackers enable row level security;
alter table public.creator_lists enable row level security;
alter table public.creator_list_items enable row level security;

grant all on public.ai_scripts, public.brand_trackers, public.creator_lists, public.creator_list_items to service_role;

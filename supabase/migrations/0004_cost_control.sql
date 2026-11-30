-- Coûts minimum (30 novembre 2026) : Apify ne lit que les nouvelles vidéos, une seule fois chacune ; Nexscope n'enrichit
-- que les produits demandés ; preuve de la renonciation au droit de rétractation.

-- Demande d'enrichissement Amazon (produit ouvert ou enregistré par un abonné).
alter table public.products add column if not exists enrich_requested_at timestamptz;

-- Nouvelles vidéos détectées par l'API YouTube Data (playlist des mises en ligne), scannées une seule fois par Apify.
create table if not exists public.video_queue (
  video_id text primary key,
  channel_id text not null,
  published_at timestamptz,
  detected_at timestamptz not null default now(),
  scanned_at timestamptz,
  run_id text,
  products_found integer
);
create index if not exists video_queue_todo_idx on public.video_queue (scanned_at nulls first, published_at desc);
create index if not exists video_queue_channel_idx on public.video_queue (channel_id);

-- Consentements horodatés (renonciation au droit de rétractation avant paiement).
create table if not exists public.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists user_consents_user_idx on public.user_consents (user_id, created_at desc);

alter table public.video_queue enable row level security;
alter table public.user_consents enable row level security;

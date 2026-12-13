-- « Monétise tes anciennes vidéos » (offre Pro) : les 50 dernières vidéos d'une chaîne lues par l'API YouTube Data
-- (données publiques), gardées 7 jours puis supprimées par l'entretien quotidien.
-- Peut être relancé sans risque : ne recrée rien et ne supprime aucune donnée.

create table if not exists public.video_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  market text not null default 'FR' check (market in ('FR', 'US')),
  channel_id text not null,
  channel_title text not null,
  channel_url text not null,
  channel_thumbnail text,
  videos jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now(),
  sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists video_analyses_user_idx on public.video_analyses (user_id, created_at desc);
create index if not exists video_analyses_channel_idx on public.video_analyses (channel_id, fetched_at desc);

-- Lue et écrite seulement côté serveur (clé serveur) : RLS active, aucune règle pour les clés publiques.
alter table public.video_analyses enable row level security;
grant all on public.video_analyses to service_role;

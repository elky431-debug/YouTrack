-- Alertes e-mail des concurrents (Resend) : préférences et résumés envoyés (un par abonné et par jour au plus).

create table if not exists public.email_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  competitor_alerts boolean not null default true,
  -- Désinscription (lien de l'e-mail ou en-tête List-Unsubscribe), plainte ou adresse en échec définitif.
  unsubscribed_at timestamptz,
  bounced_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.email_digests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  day date not null,
  status text not null default 'en_cours' check (status in ('en_cours', 'envoye', 'simule', 'echec')),
  video_ids jsonb not null default '[]'::jsonb,
  provider_id text,
  message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  -- Garantie « un e-mail par jour au plus » : la ligne du jour est réservée avant l'envoi.
  unique (user_id, kind, day)
);
create index if not exists email_digests_user_idx on public.email_digests (user_id, kind, sent_at desc);

alter table public.email_preferences enable row level security;
alter table public.email_digests enable row level security;

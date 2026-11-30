-- Réglages de l'application modifiables depuis l'admin (plafond de crédits Nexscope par jour…) et compteurs du jour.
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;

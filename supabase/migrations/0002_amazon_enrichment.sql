-- Enrichissement des produits Amazon par Nexscope (amazon-market-product-detail, marché fr) : note, nombre d'avis,
-- catégorie Amazon, rang des ventes, date du dernier enrichissement (une fois par produit, puis chaque semaine).
alter table public.products add column if not exists rating numeric(3, 2);
alter table public.products add column if not exists reviews_count integer;
alter table public.products add column if not exists marketplace_category text;
alter table public.products add column if not exists sales_rank integer;
alter table public.products add column if not exists enriched_at timestamptz;
create index if not exists products_enriched_idx on public.products (enriched_at nulls first);

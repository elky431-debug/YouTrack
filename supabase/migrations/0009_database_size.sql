-- Forfait gratuit de Supabase (500 Mo) : taille de la base lisible dans l'admin, et droits de la clé serveur.
-- Peut être relancé sans risque : ne recrée rien et ne supprime rien.

-- Taille totale de la base et tables les plus lourdes (index compris), en octets.
create or replace function public.tagtout_database_size()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select jsonb_build_object(
    'total', pg_database_size(current_database()),
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object('name', t.name, 'bytes', t.bytes) order by t.bytes desc)
      from (
        select c.relname as name, pg_total_relation_size(c.oid) as bytes
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
        order by pg_total_relation_size(c.oid) desc
        limit 8
      ) t
    ), '[]'::jsonb)
  );
$$;

-- Seule la clé serveur (secret / service_role) peut la lire ; jamais les visiteurs ni les abonnés.
revoke all on function public.tagtout_database_size() from public;
revoke all on function public.tagtout_database_size() from anon, authenticated;
grant execute on function public.tagtout_database_size() to service_role;

-- Droits de la clé serveur sur toutes les tables de Tagtout (les nouveaux projets Supabase ne les donnent plus
-- toujours d'office). Les visiteurs et abonnés restent limités par les règles RLS des migrations précédentes.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

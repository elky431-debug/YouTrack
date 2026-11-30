import { getRepo } from '@/lib/db';
import type { Catalog } from '@/lib/db/types';
import { DEFAULT_MARKET, type Market } from '@/lib/markets';

/**
 * Catalogue servi aux écrans (classement, fiches), par marché. Gardé 5 minutes en mémoire : il ne change qu'au relevé
 * quotidien et aux analyses de chaînes, qui le vident.
 */
const TTL_MS = 5 * 60_000;
const cache = new Map<Market, { at: number; value: Promise<Catalog> }>();

export function getCatalog(market: Market = DEFAULT_MARKET): Promise<Catalog> {
  const hit = cache.get(market);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = getRepo().loadCatalog({ market });
  cache.set(market, { at: Date.now(), value });
  value.catch(() => cache.delete(market));
  return value;
}

export function clearCatalogCache(): void {
  cache.clear();
}

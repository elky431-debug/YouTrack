import { getRepo } from '@/lib/db';
import type { Catalog } from '@/lib/db/types';

/**
 * Catalogue servi aux écrans (classement, fiches). Gardé 5 minutes en mémoire : il ne change qu'au relevé quotidien
 * et aux analyses de chaînes, qui le vident.
 */
const TTL_MS = 5 * 60_000;
let cached: { at: number; value: Promise<Catalog> } | null = null;

export function getCatalog(): Promise<Catalog> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const value = getRepo().loadCatalog();
  cached = { at: Date.now(), value };
  value.catch(() => {
    cached = null;
  });
  return value;
}

export function clearCatalogCache(): void {
  cached = null;
}

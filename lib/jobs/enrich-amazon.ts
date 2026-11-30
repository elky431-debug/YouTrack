import { clearCatalogCache } from '@/lib/catalog';
import { categoryFromMarketplace } from '@/lib/categories';
import type { Repo } from '@/lib/db';
import type { Product, ProductEnrichment } from '@/lib/db/types';
import { env } from '@/lib/env';
import { fetchAmazonDetails, isNexscopeConfigured, NexscopeError, AMAZON_BATCH, readChargedCredits } from '@/lib/data/nexscope';
import { addSpent, affordableProducts, getCreditsPerProduct, getDailyCap, getSpentToday, setCreditsPerProduct } from '@/lib/nexscope-budget';

/** Un produit est enrichi une fois, puis remis à jour toutes les semaines. */
export const ENRICH_EVERY_DAYS = 7;

export interface EnrichResult {
  checked: number;
  enriched: number;
  notFound: number;
  /** Crédits Nexscope réellement facturés pendant le passage (journal d'usage), si lus. */
  credits?: number;
  /** Raison d'un passage sauté ou arrêté (clé absente, plafond du jour atteint…). */
  message?: string;
}

/** ASIN d'un produit Amazon : clé `amazon:<asin>`, sinon son adresse /dp/<asin>. */
export function asinOf(product: Pick<Product, 'key' | 'url'>): string | null {
  const fromKey = product.key.match(/^amazon:([a-z0-9]{10})$/i);
  if (fromKey) return fromKey[1].toUpperCase();
  const fromUrl = product.url?.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?#]|$)/i);
  return fromUrl ? fromUrl[1].toUpperCase() : null;
}

/**
 * Enrichit les produits Amazon par Nexscope : prix, note, nombre d'avis, rayon Amazon, rang des ventes et photo. Les
 * jamais enrichis d'abord, puis ceux dont l'enrichissement a plus de 7 jours ; au plus `limit` produits par passage.
 * Un produit que Nexscope ne connaît pas est marqué comme vu (nouvel essai la semaine suivante).
 */
export async function enrichAmazonProducts(repo: Repo, options: { now?: Date; limit?: number; force?: boolean } = {}): Promise<EnrichResult> {
  if (!isNexscopeConfigured()) return { checked: 0, enriched: 0, notFound: 0, message: 'NEXSCOPE_API_KEY absent : pas d’enrichissement Amazon.' };
  const now = options.now ?? new Date();
  const olderThan = options.force ? now.toISOString() : new Date(now.getTime() - ENRICH_EVERY_DAYS * 86_400_000).toISOString();
  // Plafond de crédits du jour (admin) : on n'enrichit que ce que le reste du budget permet, au coût mesuré par produit.
  const [cap, spent, perProduct] = await Promise.all([getDailyCap(repo), getSpentToday(repo, now), getCreditsPerProduct(repo)]);
  const affordable = affordableProducts(cap, spent, perProduct);
  const limit = Math.min(options.limit ?? env.nexscopeMaxProductsPerRun, affordable);
  if (limit <= 0) {
    return { checked: 0, enriched: 0, notFound: 0, message: `Plafond Nexscope du jour atteint (${spent} / ${cap} crédits) : reprise demain.` };
  }
  const products = await repo.listProductsToEnrich({ merchant: 'Amazon', olderThanIso: olderThan, limit });
  const result: EnrichResult = { checked: products.length, enriched: 0, notFound: 0, credits: 0 };
  if (!products.length) return result;

  const nowIso = now.toISOString();
  const withAsin = products.map((p) => ({ product: p, asin: asinOf(p) }));
  // Sans ASIN, rien à demander : marqué comme vu pour ne pas le reprendre à chaque passage.
  const rows: ProductEnrichment[] = withAsin.filter((x) => !x.asin).map((x) => ({ id: x.product.id, enriched_at: nowIso }));
  const todo = withAsin.filter((x): x is { product: Product; asin: string } => Boolean(x.asin));

  for (let i = 0; i < todo.length; i += AMAZON_BATCH) {
    const batch = todo.slice(i, i + AMAZON_BATCH);
    let details;
    const callStart = Date.now() - 2000;
    try {
      details = await fetchAmazonDetails(batch.map((x) => x.asin));
      // Coût réel lu dans le journal d'usage (quelques secondes de délai) ; à défaut, l'estimation.
      let charged: number | null = null;
      for (let attempt = 0; attempt < 3 && !charged; attempt++) {
        if (attempt) await new Promise((r) => setTimeout(r, 2000));
        charged = await readChargedCredits(callStart).catch(() => null);
      }
      const cost = charged || perProduct * batch.length;
      result.credits = (result.credits ?? 0) + cost;
      await addSpent(repo, cost, now);
      if (charged) await setCreditsPerProduct(repo, charged / batch.length);
    } catch (error) {
      // Une erreur arrête le passage (un seul appel raté toutes les 15 minutes au plus) ; les produits non traités
      // seront repris au prochain passage.
      result.message = error instanceof Error ? error.message : String(error);
      if (!(error instanceof NexscopeError)) console.warn('[nexscope]', result.message);
      break;
    }
    for (const { product, asin } of batch) {
      const d = details.get(asin);
      if (!d) {
        result.notFound += 1;
        rows.push({ id: product.id, enriched_at: nowIso });
        continue;
      }
      result.enriched += 1;
      const mapped = product.category === 'Autre' || !product.category ? categoryFromMarketplace(d.category) : null;
      rows.push({
        id: product.id,
        enriched_at: nowIso,
        ...(d.price !== null ? { price: d.price, currency: d.currency } : {}),
        ...(d.rating !== null ? { rating: d.rating } : {}),
        ...(d.reviews !== null ? { reviews_count: d.reviews } : {}),
        ...(d.category ? { marketplace_category: d.category } : {}),
        ...(d.salesRank !== null ? { sales_rank: d.salesRank } : {}),
        ...(d.imageUrl ? { image_url: d.imageUrl } : {}),
        ...(mapped ? { category: mapped } : {}),
      });
    }
  }
  await repo.updateProductEnrichment(rows);
  clearCatalogCache();
  return result;
}

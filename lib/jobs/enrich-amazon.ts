import { clearCatalogCache } from '@/lib/catalog';
import { categoryFromMarketplace } from '@/lib/categories';
import { monthlyBudgetLeft } from '@/lib/costs';
import { parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { Catalog, Product, ProductEnrichment } from '@/lib/db/types';
import { AMAZON_BATCH, fetchAmazonDetails, isNexscopeConfigured, NexscopeError, readChargedCredits } from '@/lib/data/nexscope';
import { addSpent, affordableCalls, getCreditsPerCall, getDailyCap, getSpentToday, setCreditsPerCall } from '@/lib/nexscope-budget';
import { baseKey, DEFAULT_MARKET, MARKET_INFO, MARKETS, type Market } from '@/lib/markets';
import { rankProducts } from '@/lib/ranking';
import { getFlagRules, isPromotionBanned } from '@/lib/sensitive';

/**
 * Enrichissement Amazon à la demande (Nexscope `amazon-product-history`, 10 crédits par appel de 1 à 5 produits) :
 *  1. produits ouverts ou enregistrés par un abonné (jamais enrichis) ;
 *  2. top 50 des produits gagnants (classement 7 jours), jamais enrichis ;
 *  3. mise à jour une fois par mois, seulement pour le top 30.
 * Un produit (même ASIN) n'est donc enrichi qu'une fois, hors mise à jour mensuelle du top 30. Les autres attendent.
 * Les appels sont remplis par 5 (même prix) ; une demande seule attend jusqu'à une heure qu'un lot se forme.
 */
export const TOP_ENRICH = 50;
export const TOP_REFRESH = 30;
export const REFRESH_EVERY_DAYS = 30;
/** Délai maximum d'une demande d'abonné avant un appel, même incomplet. */
export const REQUEST_WAIT_MS = 60 * 60_000;

export interface EnrichResult {
  checked: number;
  enriched: number;
  notFound: number;
  /** Appels Nexscope faits. */
  calls?: number;
  /** Crédits réellement facturés (journal d'usage), si lus. */
  credits?: number;
  /** Raison d'un passage sauté ou arrêté (clé absente, plafond atteint, lot en attente…). */
  message?: string;
}

/** ASIN d'un produit Amazon : clé `amazon:<asin>`, sinon son adresse /dp/<asin>. */
export function asinOf(product: Pick<Product, 'key' | 'url'>): string | null {
  const fromKey = baseKey(product.key).match(/^amazon:([a-z0-9]{10})$/i);
  if (fromKey) return fromKey[1].toUpperCase();
  const fromUrl = product.url?.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?#]|$)/i);
  return fromUrl ? fromUrl[1].toUpperCase() : null;
}

export interface EnrichPlan {
  requested: Product[];
  top: Product[];
  refresh: Product[];
}

/** Produits à enrichir, par priorité. Pur (sur le catalogue) : testé. */
export function planEnrichment(catalog: Catalog, now: Date, exclude?: (product: Product) => boolean): EnrichPlan {
  // Produits à la promotion interdite (France) : hors des produits gagnants, donc hors du top à enrichir.
  const ranked = rankProducts(catalog, { period: 7, format: 'tous', exclude }, parisDay(now)).map((r) => r.product);
  const amazon = (p: Product) => p.merchant === 'Amazon' && asinOf(p) !== null;
  const requested = catalog.products
    .filter((p) => amazon(p) && !p.enriched_at && p.enrich_requested_at)
    .sort((a, b) => (a.enrich_requested_at ?? '').localeCompare(b.enrich_requested_at ?? ''));
  const requestedIds = new Set(requested.map((p) => p.id));
  const top = ranked.slice(0, TOP_ENRICH).filter((p) => amazon(p) && !p.enriched_at && !requestedIds.has(p.id));
  const staleBefore = new Date(now.getTime() - REFRESH_EVERY_DAYS * 86_400_000).toISOString();
  const refresh = ranked.slice(0, TOP_REFRESH).filter((p) => amazon(p) && p.enriched_at !== null && p.enriched_at < staleBefore);
  return { requested, top, refresh };
}

function toRow(product: Product, nowIso: string, d: Awaited<ReturnType<typeof fetchAmazonDetails>> extends Map<string, infer T> ? T : never): ProductEnrichment {
  const mapped = product.category === 'Autre' || !product.category ? categoryFromMarketplace(d.category) : null;
  return {
    id: product.id,
    enriched_at: nowIso,
    ...(d.price !== null ? { price: d.price, currency: d.currency } : {}),
    ...(d.rating !== null ? { rating: d.rating } : {}),
    ...(d.reviews !== null ? { reviews_count: d.reviews } : {}),
    ...(d.category ? { marketplace_category: d.category } : {}),
    ...(d.salesRank !== null ? { sales_rank: d.salesRank } : {}),
    ...(d.imageUrl ? { image_url: d.imageUrl } : {}),
    ...(mapped ? { category: mapped } : {}),
  };
}

/**
 * Enrichissement de tous les marchés (France puis États-Unis), chacun avec son marché Amazon et son plafond du jour.
 */
export async function enrichAllMarkets(repo: Repo, options: { now?: Date; immediate?: boolean } = {}): Promise<EnrichResult> {
  const total: EnrichResult = { checked: 0, enriched: 0, notFound: 0, calls: 0, credits: 0 };
  const messages: string[] = [];
  for (const market of MARKETS) {
    const r = await enrichAmazonProducts(repo, { ...options, market });
    total.checked += r.checked;
    total.enriched += r.enriched;
    total.notFound += r.notFound;
    total.calls = (total.calls ?? 0) + (r.calls ?? 0);
    total.credits = (total.credits ?? 0) + (r.credits ?? 0);
    if (r.message) messages.push(`${market} : ${r.message}`);
  }
  if (messages.length) total.message = messages.join(' · ');
  return total;
}

/**
 * Un passage d'enrichissement pour un marché. `immediate` : ne pas attendre qu'un lot de 5 se forme (bouton admin,
 * commande). `only` : seulement ces produits (s'ils sont Amazon et jamais enrichis).
 */
export async function enrichAmazonProducts(
  repo: Repo,
  options: { now?: Date; immediate?: boolean; only?: string[]; catalog?: Catalog; market?: Market } = {},
): Promise<EnrichResult> {
  if (!isNexscopeConfigured()) return { checked: 0, enriched: 0, notFound: 0, message: 'NEXSCOPE_API_KEY absent : pas d’enrichissement Amazon.' };
  const now = options.now ?? new Date();
  const market = options.market ?? DEFAULT_MARKET;
  const catalog = options.catalog ?? (await repo.loadCatalog({ market }));
  const flags = market === 'FR' ? await getFlagRules(repo) : null;
  const plan = planEnrichment(catalog, now, flags ? (p) => isPromotionBanned(p, market, flags) : undefined);
  let queue: Product[] = [...plan.requested, ...plan.top, ...plan.refresh];
  if (options.only) {
    const only = new Set(options.only);
    queue = catalog.products.filter((p) => only.has(p.id) && p.merchant === 'Amazon' && asinOf(p) && !p.enriched_at && (p.market ?? DEFAULT_MARKET) === market);
  }
  if (!queue.length) return { checked: 0, enriched: 0, notFound: 0 };

  // Une demande seule attend qu'un lot de 5 se forme (même prix), une heure au plus.
  const oldestRequest = plan.requested[0]?.enrich_requested_at;
  const waited = oldestRequest ? now.getTime() - Date.parse(oldestRequest) >= REQUEST_WAIT_MS : true;
  if (!options.immediate && !options.only && queue.length < AMAZON_BATCH && !waited) {
    return { checked: 0, enriched: 0, notFound: 0, message: `${queue.length} produit(s) en attente d’un lot de ${AMAZON_BATCH}.` };
  }

  if ((await monthlyBudgetLeft(repo, now)) <= 0) {
    return { checked: 0, enriched: 0, notFound: 0, message: 'Plafond mensuel des coûts atteint : aucun appel payant jusqu’au mois prochain.' };
  }
  const [cap, spent, perCall] = await Promise.all([getDailyCap(repo, market), getSpentToday(repo, now, market), getCreditsPerCall(repo)]);
  const calls = Math.min(affordableCalls(cap, spent, perCall), Math.ceil(queue.length / AMAZON_BATCH));
  if (calls <= 0) return { checked: 0, enriched: 0, notFound: 0, message: `Plafond Nexscope du jour atteint (${spent} / ${cap} crédits) : reprise demain.` };

  const nowIso = now.toISOString();
  const result: EnrichResult = { checked: 0, enriched: 0, notFound: 0, calls: 0, credits: 0 };
  const rows: ProductEnrichment[] = [];
  for (let c = 0; c < calls; c++) {
    const batch = queue.slice(c * AMAZON_BATCH, (c + 1) * AMAZON_BATCH).map((p) => ({ product: p, asin: asinOf(p)! }));
    if (!batch.length) break;
    const callStart = Date.now() - 2000;
    let details;
    try {
      details = await fetchAmazonDetails(batch.map((x) => x.asin), MARKET_INFO[market].amazon.nexscope);
    } catch (error) {
      // Une erreur arrête le passage (un seul appel raté par passage au plus) ; la suite est reprise plus tard.
      result.message = error instanceof Error ? error.message : String(error);
      if (!(error instanceof NexscopeError)) console.warn('[nexscope]', result.message);
      break;
    }
    // Coût réel lu dans le journal d'usage (quelques secondes de délai) ; à défaut, l'estimation.
    let charged: number | null = null;
    for (let attempt = 0; attempt < 3 && !charged; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 2000));
      charged = await readChargedCredits(callStart).catch(() => null);
    }
    const cost = charged || perCall;
    await addSpent(repo, cost, now, market);
    if (charged) await setCreditsPerCall(repo, charged);
    result.calls = (result.calls ?? 0) + 1;
    result.credits = (result.credits ?? 0) + cost;
    result.checked += batch.length;
    for (const { product, asin } of batch) {
      const d = details.get(asin);
      if (!d) {
        // Inconnu de Nexscope : marqué comme fait, jamais redemandé (hors mise à jour mensuelle du top 30).
        result.notFound += 1;
        rows.push({ id: product.id, enriched_at: nowIso });
        continue;
      }
      result.enriched += 1;
      rows.push(toRow(product, nowIso, d));
    }
  }
  await repo.updateProductEnrichment(rows);
  clearCatalogCache();
  return result;
}

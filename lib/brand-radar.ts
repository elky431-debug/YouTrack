import type { BrandTracker, Catalog, Channel, Product, Video } from '@/lib/db/types';
import { asinOf } from '@/lib/jobs/enrich-amazon';

/**
 * Radar marque (offre Marque) : les produits de la marque et ceux de jusqu'à 5 concurrents, reconnus par ASIN (ou
 * adresse Amazon) et par mots-clés (nom de marque dans le titre). Pour chaque groupe : produits trouvés, créateurs qui
 * les taguent, vidéos, vues, évolution sur 7 et 30 jours, nouveaux créateurs. Base existante, aucun appel payant.
 * Pur : testé.
 */
export const MAX_COMPETITORS = 5;
export const MAX_IDENTIFIERS = 60;

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/** « B0ABCD1234, https://amazon.fr/dp/B0EFGH5678, Moulinex » → ASIN et mots-clés. */
export function parseIdentifiers(text: string): { asins: string[]; keywords: string[] } {
  const asins = new Set<string>();
  const keywords = new Set<string>();
  for (const raw of text.split(/[\n,;]+/)) {
    const part = raw.trim();
    if (!part) continue;
    const fromUrl = part.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?#]|$)/i);
    if (fromUrl) {
      asins.add(fromUrl[1].toUpperCase());
      continue;
    }
    if (/^[A-Z0-9]{10}$/i.test(part) && /\d/.test(part) && /^(B0|\d)/i.test(part)) {
      asins.add(part.toUpperCase());
      continue;
    }
    if (/^https?:\/\//i.test(part)) continue;
    if (part.length >= 2) keywords.add(part.slice(0, 60));
  }
  return { asins: [...asins].slice(0, MAX_IDENTIFIERS), keywords: [...keywords].slice(0, MAX_IDENTIFIERS) };
}

export function trackerMatches(tracker: Pick<BrandTracker, 'asins' | 'keywords'>, product: Pick<Product, 'key' | 'url' | 'title'>): boolean {
  const asin = asinOf(product);
  if (asin && tracker.asins.includes(asin)) return true;
  const title = ` ${plain(product.title)} `;
  return tracker.keywords.some((k) => {
    const word = plain(k);
    return word.length >= 2 && new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(title);
  });
}

export interface RadarCreator {
  channel: Channel;
  videos: number;
  views: number;
  products: number;
  /** Première fois que Tagtout a vu ce créateur taguer un produit du groupe. */
  firstTagAt: string;
}

export interface RadarProduct {
  product: Product;
  videos: number;
  creators: number;
  views: number;
  views7: number;
  views30: number;
}

export interface RadarGroup {
  tracker: BrandTracker;
  products: RadarProduct[];
  creators: RadarCreator[];
  totals: { products: number; creators: number; videos: number; views: number; views7: number; views30: number; newCreators30: number };
}

export function radarGroup(catalog: Catalog, tracker: BrandTracker, now: Date): RadarGroup {
  const matched = catalog.products.filter((p) => trackerMatches(tracker, p));
  const ids = new Set(matched.map((p) => p.id));
  const videoById = new Map(catalog.videos.map((v) => [v.id, v]));
  const channelById = new Map(catalog.channels.map((c) => [c.id, c]));
  const byProduct = new Map<string, Video[]>();
  const byChannel = new Map<string, { videos: Set<string>; products: Set<string>; first: string }>();
  for (const t of catalog.tags) {
    if (!ids.has(t.product_id)) continue;
    const video = videoById.get(t.video_id);
    if (!video) continue;
    const list = byProduct.get(t.product_id) ?? [];
    if (!list.some((v) => v.id === video.id)) list.push(video);
    byProduct.set(t.product_id, list);
    const c = byChannel.get(video.channel_id) ?? { videos: new Set<string>(), products: new Set<string>(), first: t.first_seen_at };
    c.videos.add(video.id);
    c.products.add(t.product_id);
    if (t.first_seen_at < c.first) c.first = t.first_seen_at;
    byChannel.set(video.channel_id, c);
  }
  const products: RadarProduct[] = matched
    .map((product) => {
      const videos = byProduct.get(product.id) ?? [];
      return {
        product,
        videos: videos.length,
        creators: new Set(videos.map((v) => v.channel_id)).size,
        views: videos.reduce((s, v) => s + (v.views ?? 0), 0),
        views7: videos.reduce((s, v) => s + Math.max(0, v.views_gain_7d ?? 0), 0),
        views30: videos.reduce((s, v) => s + Math.max(0, v.views_gain_30d ?? 0), 0),
      };
    })
    .sort((a, b) => b.views30 - a.views30 || b.views - a.views);
  const creators: RadarCreator[] = [...byChannel.entries()]
    .map(([id, c]) => {
      const channel = channelById.get(id);
      if (!channel) return null;
      const views = [...c.videos].reduce((s, vid) => s + (videoById.get(vid)?.views ?? 0), 0);
      return { channel, videos: c.videos.size, views, products: c.products.size, firstTagAt: c.first };
    })
    .filter((x): x is RadarCreator => x !== null)
    .sort((a, b) => b.views - a.views);
  const since30 = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  return {
    tracker,
    products,
    creators,
    totals: {
      products: products.length,
      creators: creators.length,
      videos: products.reduce((s, p) => s + p.videos, 0),
      views: products.reduce((s, p) => s + p.views, 0),
      views7: products.reduce((s, p) => s + p.views7, 0),
      views30: products.reduce((s, p) => s + p.views30, 0),
      newCreators30: creators.filter((c) => c.firstTagAt >= since30).length,
    },
  };
}

export interface RadarAlert {
  tracker: BrandTracker;
  channel: Channel;
  product: Product;
  video: Video;
  foundAt: string;
}

/** Créateurs qui taguent pour la première fois un produit suivi depuis `sinceIso` (alerte e-mail du jour). */
export function newRadarCreators(catalog: Catalog, trackers: BrandTracker[], sinceIso: string | null): RadarAlert[] {
  if (!trackers.length) return [];
  const videoById = new Map(catalog.videos.map((v) => [v.id, v]));
  const channelById = new Map(catalog.channels.map((c) => [c.id, c]));
  const productById = new Map(catalog.products.map((p) => [p.id, p]));
  const out: RadarAlert[] = [];
  for (const tracker of trackers) {
    const ids = new Set(catalog.products.filter((p) => trackerMatches(tracker, p)).map((p) => p.id));
    const first = new Map<string, { at: string; productId: string; videoId: string }>();
    for (const t of catalog.tags) {
      if (!ids.has(t.product_id)) continue;
      const video = videoById.get(t.video_id);
      if (!video) continue;
      const prev = first.get(video.channel_id);
      if (!prev || t.first_seen_at < prev.at) first.set(video.channel_id, { at: t.first_seen_at, productId: t.product_id, videoId: t.video_id });
    }
    for (const [channelId, f] of first) {
      if (sinceIso && f.at <= sinceIso) continue;
      const channel = channelById.get(channelId);
      const product = productById.get(f.productId);
      const video = videoById.get(f.videoId);
      if (channel && product && video) out.push({ tracker, channel, product, video, foundAt: f.at });
    }
  }
  return out.sort((a, b) => b.foundAt.localeCompare(a.foundAt));
}

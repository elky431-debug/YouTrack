import { addDays } from '@/lib/dates';
import type { Catalog, DailyView, Product } from '@/lib/db/types';

/**
 * « Produit qui décolle » (alertes de l'offre Pro, dans le résumé e-mail du jour) :
 *  - créateurs : le produit atteint 3 chaînes qui le taguent (il en avait moins 48 h plus tôt) ;
 *  - vues : les vues cumulées des vidéos qui le taguent ont au moins doublé en 48 h (à partir de 1 000 vues, pour ne
 *    pas signaler 50 → 100).
 * Calcul sur la base existante (tags, relevés de vues de l'API YouTube) : aucun appel payant. Pur : testé.
 */
export const TRENDING_CREATORS = 3;
export const TRENDING_MIN_VIEWS = 1000;
export const TRENDING_WINDOW_HOURS = 48;

export interface TrendingProduct {
  product: Product;
  reason: 'createurs' | 'vues';
  channelsBefore: number;
  channelsNow: number;
  viewsBefore: number | null;
  viewsNow: number | null;
}

export function detectTrending(catalog: Catalog, dailyViews: DailyView[], now: Date): TrendingProduct[] {
  const cutoff = new Date(now.getTime() - TRENDING_WINDOW_HOURS * 3_600_000).toISOString();
  const videoById = new Map(catalog.videos.map((v) => [v.id, v]));
  // Première apparition de chaque chaîne sur chaque produit.
  const firstByProductChannel = new Map<string, Map<string, string>>();
  const videosByProduct = new Map<string, Set<string>>();
  for (const t of catalog.tags) {
    const video = videoById.get(t.video_id);
    if (!video) continue;
    const channels = firstByProductChannel.get(t.product_id) ?? new Map<string, string>();
    const prev = channels.get(video.channel_id);
    if (!prev || t.first_seen_at < prev) channels.set(video.channel_id, t.first_seen_at);
    firstByProductChannel.set(t.product_id, channels);
    const vids = videosByProduct.get(t.product_id) ?? new Set<string>();
    vids.add(t.video_id);
    videosByProduct.set(t.product_id, vids);
  }

  // Vues de chaque vidéo au dernier relevé et 2 jours avant.
  const latestDay = dailyViews.reduce((d, r) => (r.day > d ? r.day : d), '');
  const beforeDay = latestDay ? addDays(latestDay, -2) : '';
  const viewsAt = (day: string) => {
    const map = new Map<string, number>();
    for (const r of dailyViews) if (r.day === day) map.set(r.video_id, r.views);
    return map;
  };
  const now2 = latestDay ? viewsAt(latestDay) : new Map<string, number>();
  const before2 = beforeDay ? viewsAt(beforeDay) : new Map<string, number>();

  const out: TrendingProduct[] = [];
  for (const product of catalog.products) {
    const channels = firstByProductChannel.get(product.id);
    if (!channels) continue;
    const channelsNow = channels.size;
    const channelsBefore = [...channels.values()].filter((at) => at <= cutoff).length;
    let viewsNow: number | null = null;
    let viewsBefore: number | null = null;
    if (latestDay && beforeDay) {
      let sumNow = 0;
      let sumBefore = 0;
      for (const id of videosByProduct.get(product.id) ?? []) {
        const n = now2.get(id);
        const b = before2.get(id);
        // Comparaison à vidéos égales : une vidéo sans relevé 2 jours avant ne compte pas (elle est neuve).
        if (n === undefined || b === undefined) continue;
        sumNow += n;
        sumBefore += b;
      }
      if (sumBefore > 0) {
        viewsNow = sumNow;
        viewsBefore = sumBefore;
      }
    }
    if (channelsNow >= TRENDING_CREATORS && channelsBefore < TRENDING_CREATORS) {
      out.push({ product, reason: 'createurs', channelsBefore, channelsNow, viewsBefore, viewsNow });
    } else if (viewsBefore !== null && viewsNow !== null && viewsBefore >= TRENDING_MIN_VIEWS && viewsNow >= viewsBefore * 2) {
      out.push({ product, reason: 'vues', channelsBefore, channelsNow, viewsBefore, viewsNow });
    }
  }
  // Les plus fortes hausses d'abord.
  const score = (t: TrendingProduct) => (t.reason === 'createurs' ? 1000 + t.channelsNow : (t.viewsNow ?? 0) / Math.max(1, t.viewsBefore ?? 1));
  return out.sort((a, b) => score(b) - score(a));
}

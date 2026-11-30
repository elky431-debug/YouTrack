import { estimateGainPerSale, type CommissionRates, type GainEstimate } from '@/lib/commission';
import { addDays, dayOf, daysBetween } from '@/lib/dates';
import type { Catalog, Channel, DailyView, Product, Video } from '@/lib/db/types';
import type { Period } from '@/lib/gains';

export type FormatFilter = 'tous' | 'short' | 'long';
export type SortKey = 'vues' | 'videos' | 'recent' | 'classement' | 'gain';
export const SORT_KEYS: SortKey[] = ['vues', 'videos', 'recent', 'classement', 'gain'];

export interface RankingFilters {
  period: Period;
  format: FormatFilter;
  merchant?: string | null;
  category?: string | null;
  priceMin?: number | null;
  priceMax?: number | null;
  q?: string | null;
  sort?: SortKey;
  /** Taux de commission du marché : gain estimé par vente de chaque produit. */
  rates?: CommissionRates;
  /** Produits exclus du classement (promotion interdite en France). */
  exclude?: (product: Product) => boolean;
}

export interface RankedProduct {
  product: Product;
  /** Vues gagnées sur la période par les vidéos (du format choisi) qui taguent le produit. */
  periodViews: number;
  /** Vues totales de ces vidéos. */
  totalViews: number;
  videoCount: number;
  /** Vidéos publiées pendant la période. */
  newVideoCount: number;
  channelCount: number;
  shortCount: number;
  lastPublishedAt: string | null;
  topVideo: Video | null;
  /** Gain estimé pour une vente (prix × taux de la catégorie) ; null sans prix ou sans taux. */
  gain: GainEstimate | null;
}

export function matchesFormat(video: Pick<Video, 'is_short'>, format: FormatFilter): boolean {
  if (format === 'tous') return true;
  if (format === 'short') return video.is_short === true;
  return video.is_short === false;
}

export function gainOf(video: Video, period: Period): number {
  return (period === 7 ? video.views_gain_7d : video.views_gain_30d) ?? 0;
}

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Produits gagnants : les produits tagués par les chaînes surveillées, classés par vues cumulées des vidéos qui les
 * taguent sur la période (7 ou 30 jours). Un produit n'apparaît que s'il a fait des vues ou a été tagué par une
 * nouvelle vidéo pendant la période.
 */
export function rankProducts(catalog: Catalog, filters: RankingFilters, today: string): RankedProduct[] {
  const watched = new Set(catalog.channels.filter((c) => c.watched).map((c) => c.id));
  const videos = new Map(catalog.videos.filter((v) => watched.has(v.channel_id)).map((v) => [v.id, v]));
  const cutoff = addDays(today, -filters.period);
  const q = filters.q ? normalize(filters.q.trim()) : '';

  const tagsByProduct = new Map<string, Video[]>();
  for (const tag of catalog.tags) {
    const video = videos.get(tag.video_id);
    if (!video || !matchesFormat(video, filters.format)) continue;
    const list = tagsByProduct.get(tag.product_id) ?? [];
    list.push(video);
    tagsByProduct.set(tag.product_id, list);
  }

  const out: RankedProduct[] = [];
  for (const product of catalog.products) {
    const list = tagsByProduct.get(product.id);
    if (!list?.length) continue;
    if (filters.merchant && product.merchant !== filters.merchant) continue;
    if (filters.category && product.category !== filters.category) continue;
    if (typeof filters.priceMin === 'number' && (product.price === null || product.price < filters.priceMin)) continue;
    if (typeof filters.priceMax === 'number' && (product.price === null || product.price > filters.priceMax)) continue;
    if (q && !normalize(product.title).includes(q)) continue;
    if (filters.exclude?.(product)) continue;

    let periodViews = 0;
    let totalViews = 0;
    let newVideoCount = 0;
    let shortCount = 0;
    let lastPublishedAt: string | null = null;
    let topVideo: Video | null = null;
    const channels = new Set<string>();
    for (const v of list) {
      const gain = gainOf(v, filters.period);
      periodViews += gain;
      totalViews += v.views ?? 0;
      channels.add(v.channel_id);
      if (v.is_short) shortCount += 1;
      const published = dayOf(v.published_at);
      if (published && published >= cutoff) newVideoCount += 1;
      if (v.published_at && (!lastPublishedAt || v.published_at > lastPublishedAt)) lastPublishedAt = v.published_at;
      if (!topVideo || gain > gainOf(topVideo, filters.period)) topVideo = v;
    }
    if (periodViews <= 0 && newVideoCount === 0) continue;
    const gain = filters.rates ? estimateGainPerSale(product, filters.rates) : null;
    out.push({ product, periodViews, totalViews, videoCount: list.length, newVideoCount, channelCount: channels.size, shortCount, lastPublishedAt, topVideo, gain });
  }

  const sort = filters.sort ?? 'vues';
  out.sort((a, b) => {
    if (sort === 'videos') return b.videoCount - a.videoCount || b.periodViews - a.periodViews;
    if (sort === 'recent') return (b.lastPublishedAt ?? '').localeCompare(a.lastPublishedAt ?? '') || b.periodViews - a.periodViews;
    // Classement des ventes Amazon (Best Sellers Rank) : n° 1 d'abord, produits sans classement à la fin.
    // Gain estimé par vente : le plus élevé d'abord, produits sans prix à la fin.
    if (sort === 'gain') return (b.gain?.amount ?? -1) - (a.gain?.amount ?? -1) || b.periodViews - a.periodViews;
    if (sort === 'classement') return (a.product.sales_rank ?? Infinity) - (b.product.sales_rank ?? Infinity) || b.periodViews - a.periodViews;
    return b.periodViews - a.periodViews || b.videoCount - a.videoCount;
  });
  return out;
}

/** Valeurs des filtres présentes dans le catalogue (listes déroulantes). */
export function facets(catalog: Catalog): { merchants: string[]; categories: string[] } {
  const watched = new Set(catalog.channels.filter((c) => c.watched).map((c) => c.id));
  const videoIds = new Set(catalog.videos.filter((v) => watched.has(v.channel_id)).map((v) => v.id));
  const productIds = new Set(catalog.tags.filter((t) => videoIds.has(t.video_id)).map((t) => t.product_id));
  const merchants = new Set<string>();
  const categories = new Set<string>();
  for (const p of catalog.products) {
    if (!productIds.has(p.id)) continue;
    if (p.merchant) merchants.add(p.merchant);
    if (p.category) categories.add(p.category);
  }
  const fr = (a: string, b: string) => a.localeCompare(b, 'fr');
  return { merchants: [...merchants].sort(fr), categories: [...categories].sort(fr) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Fiche produit
// ---------------------------------------------------------------------------------------------------------------------

export interface ProductVideo {
  video: Video;
  channel: Channel | null;
  taggedSince: string;
}

export interface CurvePoint {
  day: string;
  /** Vidéos qui taguent le produit, publiées (ou repérées) à cette date. */
  videos: number;
  /** Vues cumulées de ces vidéos ce jour-là (relevés quotidiens ; dernier relevé connu reporté). */
  views: number | null;
}

export function productVideos(catalog: Catalog, productId: string): ProductVideo[] {
  const videos = new Map(catalog.videos.map((v) => [v.id, v]));
  const channels = new Map(catalog.channels.map((c) => [c.id, c]));
  return catalog.tags
    .filter((t) => t.product_id === productId)
    .map((t) => {
      const video = videos.get(t.video_id);
      return video ? { video, channel: channels.get(video.channel_id) ?? null, taggedSince: t.first_seen_at } : null;
    })
    .filter((x): x is ProductVideo => x !== null)
    .sort((a, b) => (b.video.views ?? 0) - (a.video.views ?? 0));
}

/**
 * Courbe d'apparition : nombre de vidéos qui taguent le produit et leurs vues cumulées, jour par jour, de la première
 * apparition à aujourd'hui (90 jours au plus).
 */
export function appearanceCurve(items: ProductVideo[], history: DailyView[], today: string, maxDays = 90): CurvePoint[] {
  if (!items.length) return [];
  const appear = items.map((i) => dayOf(i.video.published_at) ?? dayOf(i.taggedSince) ?? today);
  let start = appear.reduce((min, d) => (d < min ? d : min), today);
  const floor = addDays(today, -maxDays);
  if (start < floor) start = floor;
  const byVideo = new Map<string, DailyView[]>();
  for (const h of history) {
    const list = byVideo.get(h.video_id) ?? [];
    list.push(h);
    byVideo.set(h.video_id, list);
  }
  for (const list of byVideo.values()) list.sort((a, b) => a.day.localeCompare(b.day));
  const hasHistory = history.length > 0;
  const points: CurvePoint[] = [];
  const total = daysBetween(start, today);
  for (let i = 0; i <= total; i++) {
    const day = addDays(start, i);
    let count = 0;
    let views = 0;
    let known = false;
    items.forEach((item, index) => {
      if (appear[index] > day) return;
      count += 1;
      const snaps = byVideo.get(item.video.id);
      let last: DailyView | undefined;
      if (snaps) for (const s of snaps) if (s.day <= day) last = s;
      if (last) {
        views += last.views;
        known = true;
      }
    });
    points.push({ day, videos: count, views: hasHistory && known ? views : null });
  }
  return points;
}

// ---------------------------------------------------------------------------------------------------------------------
// Espion de chaînes
// ---------------------------------------------------------------------------------------------------------------------

export interface ChannelProduct {
  product: Product;
  videos: Video[];
  totalViews: number;
  lastPublishedAt: string | null;
}

export interface ChannelSummary {
  products: ChannelProduct[];
  videos: Array<{ video: Video; products: Product[] }>;
  totalViews: number;
}

/** Tout ce qu'une chaîne tague : produits (avec les vues de chaque vidéo) et vidéos (avec leurs produits). */
export function channelSummary(catalog: Catalog, channelId: string): ChannelSummary {
  const videos = catalog.videos.filter((v) => v.channel_id === channelId);
  const videoById = new Map(videos.map((v) => [v.id, v]));
  const productById = new Map(catalog.products.map((p) => [p.id, p]));
  const byProduct = new Map<string, Video[]>();
  const byVideo = new Map<string, Product[]>();
  for (const tag of catalog.tags) {
    const video = videoById.get(tag.video_id);
    const product = productById.get(tag.product_id);
    if (!video || !product) continue;
    byProduct.set(product.id, [...(byProduct.get(product.id) ?? []), video]);
    byVideo.set(video.id, [...(byVideo.get(video.id) ?? []), product]);
  }
  const products: ChannelProduct[] = [...byProduct.entries()].map(([id, list]) => ({
    product: productById.get(id)!,
    videos: [...list].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)),
    totalViews: list.reduce((s, v) => s + (v.views ?? 0), 0),
    lastPublishedAt: list.reduce<string | null>((m, v) => (v.published_at && (!m || v.published_at > m) ? v.published_at : m), null),
  }));
  products.sort((a, b) => b.totalViews - a.totalViews);
  const taggedVideos = videos
    .filter((v) => byVideo.has(v.id))
    .map((video) => ({ video, products: byVideo.get(video.id)! }))
    .sort((a, b) => (b.video.published_at ?? '').localeCompare(a.video.published_at ?? ''));
  return { products, videos: taggedVideos, totalViews: taggedVideos.reduce((s, x) => s + (x.video.views ?? 0), 0) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Vues par jour
// ---------------------------------------------------------------------------------------------------------------------

/** Vues par jour d'une vidéo depuis sa publication (au moins 1 jour) ; null sans date ou sans vues. */
export function viewsPerDay(video: Pick<Video, 'views' | 'published_at'>, now = Date.now()): number | null {
  if (video.views === null || !video.published_at) return null;
  const published = Date.parse(video.published_at);
  if (!Number.isFinite(published)) return null;
  const days = Math.max(1, (now - published) / 86_400_000);
  return video.views / days;
}

/** Somme des vues par jour des vidéos qui ont une date ; null si aucune n'en a. */
export function productViewsPerDay(videos: Array<Pick<Video, 'views' | 'published_at'>>, now = Date.now()): number | null {
  const values = videos.map((v) => viewsPerDay(v, now)).filter((x): x is number => x !== null);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

/** Jours de relevés réels des vues (les points reportés de la courbe ne comptent pas) : il en faut 2 pour la tracer. */
export function snapshotDays(history: Array<Pick<DailyView, 'day'>>): number {
  return new Set(history.map((h) => h.day)).size;
}

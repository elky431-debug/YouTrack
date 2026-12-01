import { CATEGORIES, categorize, type Category } from '@/lib/categories';
import type { Catalog, Channel, Product, Video, WatchedCompetitor } from '@/lib/db/types';

/**
 * « Mes concurrents » : calculs purs (testés), sur la base existante. Aucun appel payant : les vidéos, produits et vues
 * viennent du relevé et de l'espion ; la niche d'une chaîne d'abonné se déduit des produits qu'elle tague (base) et
 * des titres de ses vidéos (API YouTube Data, gratuite).
 */

/** Niches proposées : les catégories des produits, sauf « Autre ». */
export const NICHES = CATEGORIES.filter((c) => c !== 'Autre') as Exclude<Category, 'Autre'>[];
export type Niche = (typeof NICHES)[number];

export function isNiche(value: unknown): value is Niche {
  return typeof value === 'string' && (NICHES as readonly string[]).includes(value);
}

/** Un produit tagué pèse plus qu'un titre de vidéo (c'est ce qu'il vend vraiment). */
const PRODUCT_WEIGHT = 3;
const TITLE_WEIGHT = 1;

export interface NicheGuess {
  niche: Niche | null;
  scores: Partial<Record<Niche, number>>;
  /** Signaux utilisés : produits tagués (catégorie connue) et titres reconnus. */
  products: number;
  titles: number;
}

/** Niche d'une chaîne : catégories de ses produits tagués (×3) et titres de ses vidéos (×1). Null sans signal. */
export function deduceNiche(input: { productCategories: Array<string | null>; titles: string[] }): NicheGuess {
  const scores: Partial<Record<Niche, number>> = {};
  let products = 0;
  let titles = 0;
  for (const c of input.productCategories) {
    if (!isNiche(c)) continue;
    scores[c] = (scores[c] ?? 0) + PRODUCT_WEIGHT;
    products += 1;
  }
  for (const t of input.titles) {
    const c = categorize(t);
    if (!isNiche(c)) continue;
    scores[c] = (scores[c] ?? 0) + TITLE_WEIGHT;
    titles += 1;
  }
  const best = (Object.entries(scores) as Array<[Niche, number]>).sort((a, b) => b[1] - a[1] || NICHES.indexOf(a[0]) - NICHES.indexOf(b[0]))[0];
  return { niche: best ? best[0] : null, scores, products, titles };
}

export interface ChannelIndex {
  videosByChannel: Map<string, Video[]>;
  productsByVideo: Map<string, Product[]>;
  firstTagByVideo: Map<string, string>;
}

/** Vidéos avec produits de chaque chaîne, produits de chaque vidéo, premier tag de chaque vidéo. */
export function indexCatalog(catalog: Catalog): ChannelIndex {
  const productById = new Map(catalog.products.map((p) => [p.id, p]));
  const productsByVideo = new Map<string, Product[]>();
  const firstTagByVideo = new Map<string, string>();
  for (const t of catalog.tags) {
    const p = productById.get(t.product_id);
    if (!p) continue;
    const list = productsByVideo.get(t.video_id) ?? [];
    if (!list.some((x) => x.id === p.id)) list.push(p);
    productsByVideo.set(t.video_id, list);
    const prev = firstTagByVideo.get(t.video_id);
    if (!prev || t.first_seen_at < prev) firstTagByVideo.set(t.video_id, t.first_seen_at);
  }
  const videosByChannel = new Map<string, Video[]>();
  for (const v of catalog.videos) {
    if (!productsByVideo.has(v.id)) continue;
    const list = videosByChannel.get(v.channel_id) ?? [];
    list.push(v);
    videosByChannel.set(v.channel_id, list);
  }
  return { videosByChannel, productsByVideo, firstTagByVideo };
}

/**
 * Progression : vues gagnées par jour sur les 7 derniers jours, comparées à celles des 23 jours d'avant (même fenêtre de
 * 30 jours). +0,35 = +35 %. `nouveau` : rien avant, des vues maintenant. Null : aucune vue sur 30 jours.
 */
export function progression(views7: number, views30: number): number | 'nouveau' | null {
  const before = Math.max(0, views30 - views7);
  if (views30 <= 0) return null;
  if (before <= 0) return views7 > 0 ? 'nouveau' : null;
  return Math.round(((views7 / 7) / (before / 23) - 1) * 100) / 100;
}

export interface CompetitorRow {
  channel: Channel;
  /** Vues gagnées sur 30 jours par ses vidéos avec produits. */
  views30: number;
  views7: number;
  progression: number | 'nouveau' | null;
  /** Produits tagués dans la niche / en tout. */
  nicheProducts: number;
  products: number;
  /** Vidéos avec produits (toutes) et part de celles qui ont un produit de la niche. */
  videos: number;
  nicheVideos: number;
  lastTaggedAt: string | null;
}

export type CompetitorSort = 'vues' | 'progression';

/**
 * Concurrents d'une niche : chaînes de la base qui taguent au moins un produit de cette niche, classées par vues des
 * vidéos avec produits sur 30 jours, ou par progression. La chaîne de l'abonné est exclue.
 */
export function rankCompetitors(catalog: Catalog, niche: Niche, options: { exclude?: string | null; sort?: CompetitorSort } = {}): CompetitorRow[] {
  const index = indexCatalog(catalog);
  const rows: CompetitorRow[] = [];
  for (const channel of catalog.channels) {
    if (channel.id === options.exclude) continue;
    const videos = index.videosByChannel.get(channel.id) ?? [];
    if (!videos.length) continue;
    const products = new Map<string, Product>();
    const nicheProducts = new Set<string>();
    let nicheVideos = 0;
    let views30 = 0;
    let views7 = 0;
    let lastTaggedAt: string | null = null;
    for (const v of videos) {
      const list = index.productsByVideo.get(v.id) ?? [];
      let inNiche = false;
      for (const p of list) {
        products.set(p.id, p);
        if (p.category === niche) {
          nicheProducts.add(p.id);
          inNiche = true;
        }
      }
      if (inNiche) nicheVideos += 1;
      views30 += Math.max(0, v.views_gain_30d ?? 0);
      views7 += Math.max(0, v.views_gain_7d ?? 0);
      const at = v.published_at ?? index.firstTagByVideo.get(v.id) ?? null;
      if (at && (!lastTaggedAt || at > lastTaggedAt)) lastTaggedAt = at;
    }
    if (!nicheProducts.size) continue;
    rows.push({
      channel,
      views30,
      views7,
      progression: progression(views7, views30),
      nicheProducts: nicheProducts.size,
      products: products.size,
      videos: videos.length,
      nicheVideos,
      lastTaggedAt,
    });
  }
  const prog = (r: CompetitorRow) => (r.progression === 'nouveau' ? Number.MAX_SAFE_INTEGER : (r.progression ?? -Infinity));
  rows.sort((a, b) =>
    options.sort === 'progression'
      ? prog(b) - prog(a) || b.views30 - a.views30
      : b.views30 - a.views30 || b.nicheProducts - a.nicheProducts || (b.lastTaggedAt ?? '').localeCompare(a.lastTaggedAt ?? ''),
  );
  return rows;
}

export interface CompetitorProduct {
  product: Product;
  /** Vues totales des vidéos du concurrent qui taguent ce produit, et vues gagnées sur 30 jours. */
  views: number;
  views30: number;
  videos: number;
  lastPublishedAt: string | null;
  inNiche: boolean;
}

export interface CompetitorVideo {
  video: Video;
  products: Product[];
}

export interface CompetitorDetail {
  products: CompetitorProduct[];
  topVideos: CompetitorVideo[];
  /** Produits qu'il tague et que l'abonné ne tague pas encore (null : chaîne de l'abonné inconnue de la base). */
  missing: CompetitorProduct[] | null;
  views30: number;
  views7: number;
  progression: number | 'nouveau' | null;
}

/**
 * Fiche d'un concurrent : ses produits tagués (niche d'abord, puis par vues), ses meilleures vidéos avec produits, et les
 * produits qu'il tague que l'abonné ne tague pas (comparaison avec la chaîne de l'abonné si elle est dans la base).
 */
export function competitorDetail(
  catalog: Catalog,
  channelId: string,
  options: { niche?: Niche | null; myChannelId?: string | null; topVideos?: number } = {},
): CompetitorDetail {
  const index = indexCatalog(catalog);
  const videos = index.videosByChannel.get(channelId) ?? [];
  const byProduct = new Map<string, CompetitorProduct>();
  let views30 = 0;
  let views7 = 0;
  for (const v of videos) {
    views30 += Math.max(0, v.views_gain_30d ?? 0);
    views7 += Math.max(0, v.views_gain_7d ?? 0);
    for (const p of index.productsByVideo.get(v.id) ?? []) {
      const row = byProduct.get(p.id) ?? { product: p, views: 0, views30: 0, videos: 0, lastPublishedAt: null, inNiche: options.niche ? p.category === options.niche : false };
      row.views += v.views ?? 0;
      row.views30 += Math.max(0, v.views_gain_30d ?? 0);
      row.videos += 1;
      if (v.published_at && (!row.lastPublishedAt || v.published_at > row.lastPublishedAt)) row.lastPublishedAt = v.published_at;
      byProduct.set(p.id, row);
    }
  }
  const products = [...byProduct.values()].sort((a, b) => Number(b.inNiche) - Number(a.inNiche) || b.views30 - a.views30 || b.views - a.views);
  const topVideos = [...videos]
    .sort((a, b) => (b.views_gain_30d ?? 0) - (a.views_gain_30d ?? 0) || (b.views ?? 0) - (a.views ?? 0))
    .slice(0, options.topVideos ?? 6)
    .map((video) => ({ video, products: index.productsByVideo.get(video.id) ?? [] }));

  let missing: CompetitorProduct[] | null = null;
  const mine = options.myChannelId ? index.videosByChannel.get(options.myChannelId) : undefined;
  if (options.myChannelId && catalog.channels.some((c) => c.id === options.myChannelId)) {
    const myProducts = new Set((mine ?? []).flatMap((v) => (index.productsByVideo.get(v.id) ?? []).map((p) => p.id)));
    missing = products.filter((p) => !myProducts.has(p.product.id));
  }
  return { products, topVideos, missing, views30, views7, progression: progression(views7, views30) };
}

export interface CompetitorNews {
  channel: Channel;
  video: Video;
  products: Product[];
  /** Arrivée dans la base (premier tag relevé). */
  foundAt: string;
  /** Pas encore vue par l'abonné. */
  unseen: boolean;
}

/** Marge pour une vidéo publiée juste avant la mise en surveillance mais relevée après. */
const PUBLISHED_MARGIN_MS = 24 * 3_600_000;

/**
 * Nouveautés des concurrents surveillés : vidéos avec produits publiées après la mise en surveillance (un jour de marge)
 * et arrivées dans la base après elle. Les plus récentes d'abord. Rien n'est relevé exprès : elles arrivent avec le
 * relevé quotidien (chaînes surveillées par Tagtout) ou une analyse de l'espion.
 */
export function competitorNews(catalog: Catalog, watched: WatchedCompetitor[], limit = 20): CompetitorNews[] {
  if (!watched.length) return [];
  const index = indexCatalog(catalog);
  const channels = new Map(catalog.channels.map((c) => [c.id, c]));
  const out: CompetitorNews[] = [];
  for (const w of watched) {
    const channel = channels.get(w.channel_id);
    if (!channel) continue;
    const since = Date.parse(w.created_at);
    for (const video of index.videosByChannel.get(w.channel_id) ?? []) {
      const foundAt = index.firstTagByVideo.get(video.id);
      if (!foundAt || Date.parse(foundAt) <= since) continue;
      if (video.published_at && Date.parse(video.published_at) < since - PUBLISHED_MARGIN_MS) continue;
      out.push({ channel, video, products: index.productsByVideo.get(video.id) ?? [], foundAt, unseen: foundAt > w.seen_at });
    }
  }
  return out.sort((a, b) => b.foundAt.localeCompare(a.foundAt)).slice(0, limit);
}

/** Nombre de nouveautés pas encore vues (pastille du menu). */
export function unseenNewsCount(catalog: Catalog, watched: WatchedCompetitor[]): number {
  return competitorNews(catalog, watched, 99).filter((n) => n.unseen).length;
}

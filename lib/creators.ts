import { deduceNiche, indexCatalog, progression } from '@/lib/competitors';
import type { Catalog, Channel, Product } from '@/lib/db/types';

/**
 * Recherche de créateurs (offre Marque) : chaînes de la base qui taguent des produits, avec leur niche, leur pays, les
 * vues moyennes de leurs vidéos avec produits, le nombre de produits tagués, leurs marchands et leur progression.
 * Seules des informations publiques : lien de la chaîne, jamais d'adresse e-mail (RGPD). Pur : testé.
 */
export interface CreatorRow {
  channel: Channel;
  niche: string | null;
  videos: number;
  /** Vues moyennes des vidéos avec produits (null : aucune vue connue). */
  avgViews: number | null;
  totalViews: number;
  products: number;
  merchants: string[];
  views7: number;
  views30: number;
  progression: number | 'nouveau' | null;
  lastVideoAt: string | null;
  topProducts: Product[];
}

export type CreatorSort = 'vues' | 'moyenne' | 'produits' | 'progression';
export type ProgressionFilter = 'hausse' | 'baisse' | 'nouveau';

export interface CreatorFilters {
  niche?: string | null;
  country?: string | null;
  minAvgViews?: number | null;
  maxAvgViews?: number | null;
  minProducts?: number | null;
  merchant?: string | null;
  progression?: ProgressionFilter | null;
  q?: string | null;
  sort?: CreatorSort;
}

export function buildCreatorRows(catalog: Catalog): CreatorRow[] {
  const index = indexCatalog(catalog);
  const rows: CreatorRow[] = [];
  for (const channel of catalog.channels) {
    const videos = index.videosByChannel.get(channel.id) ?? [];
    if (!videos.length) continue;
    const products = new Map<string, { product: Product; views: number }>();
    let totalViews = 0;
    let known = 0;
    let views7 = 0;
    let views30 = 0;
    let lastVideoAt: string | null = null;
    for (const v of videos) {
      if (v.views !== null) {
        totalViews += v.views;
        known += 1;
      }
      views7 += Math.max(0, v.views_gain_7d ?? 0);
      views30 += Math.max(0, v.views_gain_30d ?? 0);
      const at = v.published_at ?? index.firstTagByVideo.get(v.id) ?? null;
      if (at && (!lastVideoAt || at > lastVideoAt)) lastVideoAt = at;
      for (const p of index.productsByVideo.get(v.id) ?? []) {
        const entry = products.get(p.id) ?? { product: p, views: 0 };
        entry.views += v.views ?? 0;
        products.set(p.id, entry);
      }
    }
    const list = [...products.values()];
    const niche = deduceNiche({ productCategories: list.map((x) => x.product.category), titles: videos.map((v) => v.title) }).niche;
    rows.push({
      channel,
      niche,
      videos: videos.length,
      avgViews: known ? Math.round(totalViews / known) : null,
      totalViews,
      products: list.length,
      merchants: [...new Set(list.map((x) => x.product.merchant).filter((m): m is string => Boolean(m)))].sort(),
      views7,
      views30,
      progression: progression(views7, views30),
      lastVideoAt,
      topProducts: list.sort((a, b) => b.views - a.views).slice(0, 5).map((x) => x.product),
    });
  }
  return rows;
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function searchCreators(rows: CreatorRow[], f: CreatorFilters): CreatorRow[] {
  const q = f.q ? plain(f.q.trim()) : '';
  const out = rows.filter((r) => {
    if (f.niche && r.niche !== f.niche) return false;
    if (f.country && (r.channel.country ?? '') !== f.country) return false;
    if (typeof f.minAvgViews === 'number' && (r.avgViews ?? -1) < f.minAvgViews) return false;
    if (typeof f.maxAvgViews === 'number' && (r.avgViews === null || r.avgViews > f.maxAvgViews)) return false;
    if (typeof f.minProducts === 'number' && r.products < f.minProducts) return false;
    if (f.merchant && !r.merchants.includes(f.merchant)) return false;
    if (f.progression === 'nouveau' && r.progression !== 'nouveau') return false;
    if (f.progression === 'hausse' && !(r.progression === 'nouveau' || (typeof r.progression === 'number' && r.progression > 0))) return false;
    if (f.progression === 'baisse' && !(typeof r.progression === 'number' && r.progression < 0)) return false;
    if (q && !plain(`${r.channel.title} ${r.channel.handle ?? ''}`).includes(q)) return false;
    return true;
  });
  const prog = (r: CreatorRow) => (r.progression === 'nouveau' ? Number.MAX_SAFE_INTEGER : (r.progression ?? -Infinity));
  const sort = f.sort ?? 'vues';
  out.sort((a, b) => {
    if (sort === 'moyenne') return (b.avgViews ?? -1) - (a.avgViews ?? -1);
    if (sort === 'produits') return b.products - a.products || b.views30 - a.views30;
    if (sort === 'progression') return prog(b) - prog(a) || b.views30 - a.views30;
    return b.views30 - a.views30 || b.totalViews - a.totalViews;
  });
  return out;
}

/** Valeurs des filtres présentes dans la base (listes déroulantes). */
export function creatorFacets(rows: CreatorRow[]): { niches: string[]; countries: string[]; merchants: string[] } {
  const niches = new Set<string>();
  const countries = new Set<string>();
  const merchants = new Set<string>();
  for (const r of rows) {
    if (r.niche) niches.add(r.niche);
    if (r.channel.country) countries.add(r.channel.country);
    for (const m of r.merchants) merchants.add(m);
  }
  const sort = (a: string, b: string) => a.localeCompare(b, 'fr');
  return { niches: [...niches].sort(sort), countries: [...countries].sort(sort), merchants: [...merchants].sort(sort) };
}

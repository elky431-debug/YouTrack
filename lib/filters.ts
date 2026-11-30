import { isCategory } from '@/lib/categories';
import type { Period } from '@/lib/gains';
import type { FormatFilter, RankingFilters, SortKey } from '@/lib/ranking';

export type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, key: string): string | null {
  const v = params[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : null;
}

function price(value: string | null): number | null {
  if (!value) return null;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Filtres des produits gagnants lus dans l'adresse (?periode=30&format=short&marchand=Amazon…). */
export function readRankingFilters(params: SearchParams): RankingFilters & { limit: number } {
  const period: Period = one(params, 'periode') === '30' ? 30 : 7;
  const f = one(params, 'format');
  const format: FormatFilter = f === 'short' || f === 'long' ? f : 'tous';
  const t = one(params, 'tri');
  const sort: SortKey = t === 'videos' || t === 'recent' || t === 'classement' || t === 'gain' ? t : 'vues';
  const category = one(params, 'categorie');
  const limit = Math.min(500, Math.max(25, Number(one(params, 'limite')) || 50));
  return {
    period,
    format,
    sort,
    merchant: one(params, 'marchand'),
    category: category && isCategory(category) ? category : null,
    priceMin: price(one(params, 'prixmin')),
    priceMax: price(one(params, 'prixmax')),
    q: one(params, 'q')?.slice(0, 80) ?? null,
    limit,
  };
}

/** Adresse de la page avec certains filtres changés (null : retiré). */
export function hrefWith(base: string, params: SearchParams, changes: Record<string, string | null>): string {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    const s = Array.isArray(v) ? v[0] : v;
    if (s && !(k in changes)) out.set(k, s);
  }
  for (const [k, v] of Object.entries(changes)) if (v !== null) out.set(k, v);
  const qs = out.toString();
  return qs ? `${base}?${qs}` : base;
}

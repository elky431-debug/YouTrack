import type { CreatorFilters, CreatorSort, ProgressionFilter } from '@/lib/creators';
import type { SearchParams } from '@/lib/filters';

function one(params: SearchParams, key: string): string | null {
  const v = params[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : null;
}

function int(value: string | null): number | null {
  if (!value) return null;
  const n = Number(value.replace(/[\s  ]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

/** Filtres de la recherche de créateurs, lus dans l'adresse (page et export CSV). */
export function readCreatorFilters(params: SearchParams): CreatorFilters {
  const sort = one(params, 'tri');
  const prog = one(params, 'progression');
  return {
    niche: one(params, 'niche'),
    country: one(params, 'pays'),
    minAvgViews: int(one(params, 'vues_min')),
    maxAvgViews: int(one(params, 'vues_max')),
    minProducts: int(one(params, 'produits_min')),
    merchant: one(params, 'marchand'),
    progression: prog === 'hausse' || prog === 'baisse' || prog === 'nouveau' ? (prog as ProgressionFilter) : null,
    q: one(params, 'q'),
    sort: sort === 'moyenne' || sort === 'produits' || sort === 'progression' ? (sort as CreatorSort) : 'vues',
  };
}

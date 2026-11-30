import { CATEGORIES, isCategory, type Category } from '@/lib/categories';
import type { Repo } from '@/lib/db';
import type { Product } from '@/lib/db/types';
import { DEFAULT_MARKET, marketSuffix, type Market } from '@/lib/markets';

/**
 * Gain estimé par vente = prix × taux de commission de la catégorie du produit, par pays (Amazon.fr pour la France,
 * Amazon.com pour les États-Unis). Une estimation : le taux réel de chaque produit s'affiche dans YouTube Studio.
 * Taux en pour cent, modifiables dans l'admin (réglage `commission:taux`, suffixe `:US`). Aucun appel payant.
 */
export type CommissionRates = Record<Category, number>;

/**
 * Taux de départ.
 * - États-Unis : barème standard du programme Amazon Associates (Kitchen et Automotive 4,5 %, Home, Home Improvement,
 *   Lawn & Garden, Beauty, Toys, Baby, Pets, Sports, Headphones 3 %, Apparel, Shoes, Jewelry, Watches 4 %, Health &
 *   Personal Care 1 %, autres catégories 4 %).
 * - France : valeurs prudentes à vérifier sur le barème de Partenaires Amazon (modifiables dans l'admin).
 */
export const DEFAULT_COMMISSION_RATES: Record<Market, CommissionRates> = {
  FR: {
    Cuisine: 5,
    Maison: 5,
    Bricolage: 5,
    Jardin: 5,
    Beauté: 5,
    Santé: 3,
    'High-tech': 3,
    Mode: 7,
    Sport: 5,
    Enfants: 3,
    Animaux: 5,
    Auto: 5,
    Autre: 3,
  },
  US: {
    Cuisine: 4.5,
    Maison: 3,
    Bricolage: 3,
    Jardin: 3,
    Beauté: 3,
    Santé: 1,
    'High-tech': 3,
    Mode: 4,
    Sport: 3,
    Enfants: 3,
    Animaux: 3,
    Auto: 4.5,
    Autre: 4,
  },
};

export const MAX_RATE = 50;
const KEY = (market: Market) => `commission:taux${marketSuffix(market)}`;

/** « 4,5 », « 4.5 % » → 4,5 ; null si illisible ou hors de 0 à 50 %. */
export function parseRate(raw: unknown): number | null {
  const s = String(raw ?? '').replace(/[%\s]/g, '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= MAX_RATE ? Math.round(n * 100) / 100 : null;
}

/** Taux enregistrés complétés par les taux de départ (une catégorie sans taux valable garde celui de départ). */
export function mergeRates(stored: unknown, market: Market = DEFAULT_MARKET): CommissionRates {
  const base = { ...DEFAULT_COMMISSION_RATES[market] };
  if (!stored || typeof stored !== 'object') return base;
  for (const c of CATEGORIES) {
    const v = parseRate((stored as Record<string, unknown>)[c]);
    if (v !== null) base[c] = v;
  }
  return base;
}

export async function getCommissionRates(repo: Repo, market: Market = DEFAULT_MARKET): Promise<CommissionRates> {
  return mergeRates(await repo.getSetting(KEY(market)), market);
}

export async function setCommissionRates(repo: Repo, market: Market, rates: Partial<Record<Category, number>>): Promise<CommissionRates> {
  const next = mergeRates({ ...(await getCommissionRates(repo, market)), ...rates }, market);
  await repo.setSetting(KEY(market), next);
  return next;
}

export function rateFor(product: Pick<Product, 'category'>, rates: CommissionRates): number {
  return rates[isCategory(product.category) ? product.category : 'Autre'];
}

export interface GainEstimate {
  /** Gain estimé pour une vente, dans la devise du produit. */
  amount: number;
  /** Taux appliqué, en pour cent. */
  rate: number;
}

/** Prix × taux de la catégorie ; null sans prix connu. Pur : testé. */
export function estimateGainPerSale(product: Pick<Product, 'price' | 'category'>, rates: CommissionRates): GainEstimate | null {
  if (product.price === null || !(product.price > 0)) return null;
  const rate = rateFor(product, rates);
  return { amount: Math.round(product.price * rate) / 100, rate };
}

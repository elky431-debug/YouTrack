import { parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import { env } from '@/lib/env';

/**
 * Plafond de crédits Nexscope par jour (réglable dans l'admin) et compteur du jour. Le coût d'un produit est mesuré
 * après chaque appel (journal d'usage de Nexscope) et sert d'estimation pour le suivant.
 */
const CAP_KEY = 'nexscope:plafond_jour';
const PER_PRODUCT_KEY = 'nexscope:credits_par_produit';
const spentKey = (day: string) => `nexscope:credits:${day}`;

/** Coût mesuré le 30 novembre 2026 pour un produit (un ASIN par appel) : 63 crédits. */
export const DEFAULT_CREDITS_PER_PRODUCT = 63;

function positive(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export async function getDailyCap(repo: Repo): Promise<number> {
  return positive(await repo.getSetting(CAP_KEY)) ?? env.nexscopeDailyCredits;
}

export async function setDailyCap(repo: Repo, credits: number): Promise<void> {
  await repo.setSetting(CAP_KEY, Math.max(0, Math.round(credits)));
}

export async function getSpentToday(repo: Repo, now = new Date()): Promise<number> {
  return positive(await repo.getSetting(spentKey(parisDay(now)))) ?? 0;
}

export async function addSpent(repo: Repo, credits: number, now = new Date()): Promise<number> {
  const total = (await getSpentToday(repo, now)) + Math.max(0, credits);
  await repo.setSetting(spentKey(parisDay(now)), total);
  return total;
}

export async function getCreditsPerProduct(repo: Repo): Promise<number> {
  return positive(await repo.getSetting(PER_PRODUCT_KEY)) || DEFAULT_CREDITS_PER_PRODUCT;
}

export async function setCreditsPerProduct(repo: Repo, credits: number): Promise<void> {
  if (credits > 0) await repo.setSetting(PER_PRODUCT_KEY, Math.round(credits * 10) / 10);
}

/** Produits qu'on peut encore enrichir aujourd'hui sans dépasser le plafond. */
export function affordableProducts(cap: number, spent: number, perProduct: number): number {
  if (perProduct <= 0) return 0;
  return Math.max(0, Math.floor((cap - spent) / perProduct));
}

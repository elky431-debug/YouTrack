import type { Repo } from '@/lib/db';
import { env } from '@/lib/env';
import { nexscopeCreditsToday, recordNexscopeCredits } from '@/lib/costs';

/**
 * Plafond de crédits Nexscope par jour (réglable dans l'admin, 300 par défaut) et coût mesuré d'un appel. Route
 * `amazon-product-history` : facturée par APPEL (10 crédits pour 1 à 5 ASIN, mesuré le 30 novembre 2026).
 */
const CAP_KEY = 'nexscope:plafond_jour';
const PER_CALL_KEY = 'nexscope:credits_par_appel';

/** Coût mesuré le 30 novembre 2026 : 10 crédits par appel (1 ou 3 ASIN facturés pareil). */
export const DEFAULT_CREDITS_PER_CALL = 10;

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

export const getSpentToday = (repo: Repo, now = new Date()) => nexscopeCreditsToday(repo, now);
export const addSpent = (repo: Repo, credits: number, now = new Date()) => recordNexscopeCredits(repo, credits, now);

export async function getCreditsPerCall(repo: Repo): Promise<number> {
  return positive(await repo.getSetting(PER_CALL_KEY)) || DEFAULT_CREDITS_PER_CALL;
}

export async function setCreditsPerCall(repo: Repo, credits: number): Promise<void> {
  if (credits > 0) await repo.setSetting(PER_CALL_KEY, Math.round(credits * 10) / 10);
}

/** Appels encore possibles aujourd'hui sans dépasser le plafond. */
export function affordableCalls(cap: number, spent: number, perCall: number): number {
  if (perCall <= 0) return 0;
  return Math.max(0, Math.floor((cap - spent) / perCall));
}

import { parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import { env } from '@/lib/env';
import { DEFAULT_MARKET, MARKETS, marketSuffix, type Market } from '@/lib/markets';

/**
 * Registre des coûts payants (règle : moins de 30 $ par mois au démarrage, FR + US cumulés, chaque appel justifié).
 *  - Apify : coût réel de chaque passage (`usageTotalUsd`), en dollars, par jour et par mois (Paris), par marché.
 *  - Nexscope : crédits réellement facturés (journal d'usage), convertis en dollars au tarif NEXSCOPE_USD_PER_CREDIT
 *    (par défaut celui mesuré par Tracktout : 19 $ pour 24 000 crédits), par marché.
 * Au-delà du plafond mensuel commun (COST_MONTHLY_LIMIT_USD, 30 $), plus aucun appel payant jusqu'au mois suivant.
 * Clés de la France inchangées (compatibilité), suffixe `:US` pour les États-Unis.
 */

const month = (day: string) => day.slice(0, 7);
const KEYS = {
  apifyDay: (day: string, m: Market) => `cout:apify:jour:${day}${marketSuffix(m)}`,
  apifyMonth: (day: string, m: Market) => `cout:apify:mois:${month(day)}${marketSuffix(m)}`,
  nexDay: (day: string, m: Market) => `nexscope:credits:${day}${marketSuffix(m)}`,
  nexMonth: (day: string, m: Market) => `nexscope:credits:mois:${month(day)}${marketSuffix(m)}`,
};

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

async function add(repo: Repo, key: string, amount: number): Promise<number> {
  const total = Math.round((num(await repo.getSetting(key)) + Math.max(0, amount)) * 10_000) / 10_000;
  await repo.setSetting(key, total);
  return total;
}

export async function recordApifyCost(repo: Repo, usd: number, now = new Date(), market: Market = DEFAULT_MARKET): Promise<void> {
  if (!(usd > 0)) return;
  const day = parisDay(now);
  await add(repo, KEYS.apifyDay(day, market), usd);
  await add(repo, KEYS.apifyMonth(day, market), usd);
}

export async function recordNexscopeCredits(repo: Repo, credits: number, now = new Date(), market: Market = DEFAULT_MARKET): Promise<number> {
  const day = parisDay(now);
  await add(repo, KEYS.nexMonth(day, market), credits);
  return add(repo, KEYS.nexDay(day, market), credits);
}

export async function apifySpentToday(repo: Repo, now = new Date(), market: Market = DEFAULT_MARKET): Promise<number> {
  return num(await repo.getSetting(KEYS.apifyDay(parisDay(now), market)));
}

export async function nexscopeCreditsToday(repo: Repo, now = new Date(), market: Market = DEFAULT_MARKET): Promise<number> {
  return num(await repo.getSetting(KEYS.nexDay(parisDay(now), market)));
}

export interface MarketCosts {
  apifyToday: number;
  apifyMonth: number;
  nexscopeCreditsToday: number;
  nexscopeCreditsMonth: number;
  nexscopeUsdToday: number;
  nexscopeUsdMonth: number;
  totalToday: number;
  totalMonth: number;
}

export interface CostSummary extends MarketCosts {
  /** Détail par marché, pour comparer la France et les États-Unis. */
  byMarket: Record<Market, MarketCosts>;
  /** Projection linéaire du total à la fin du mois. */
  projectedMonth: number;
  limit: number;
  /** Projection au-delà du plafond : alerte dans l'admin. */
  alert: boolean;
  /** Plafond du mois atteint : plus aucun appel payant. */
  blocked: boolean;
}

function daysInMonth(day: string): number {
  const [y, m] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

async function marketCosts(repo: Repo, day: string, market: Market): Promise<MarketCosts> {
  const [apifyToday, apifyMonth, nexToday, nexMonth] = await Promise.all(
    [KEYS.apifyDay(day, market), KEYS.apifyMonth(day, market), KEYS.nexDay(day, market), KEYS.nexMonth(day, market)].map(async (k) => num(await repo.getSetting(k))),
  );
  const rate = env.nexscopeUsdPerCredit;
  return {
    apifyToday,
    apifyMonth,
    nexscopeCreditsToday: nexToday,
    nexscopeCreditsMonth: nexMonth,
    nexscopeUsdToday: nexToday * rate,
    nexscopeUsdMonth: nexMonth * rate,
    totalToday: apifyToday + nexToday * rate,
    totalMonth: apifyMonth + nexMonth * rate,
  };
}

export async function costSummary(repo: Repo, now = new Date()): Promise<CostSummary> {
  const day = parisDay(now);
  const entries = await Promise.all(MARKETS.map(async (m) => [m, await marketCosts(repo, day, m)] as const));
  const byMarket = Object.fromEntries(entries) as Record<Market, MarketCosts>;
  const sum = (k: keyof MarketCosts) => MARKETS.reduce((s, m) => s + byMarket[m][k], 0);
  const totalMonth = sum('totalMonth');
  const dayOfMonth = Number(day.slice(8, 10));
  const projectedMonth = dayOfMonth > 0 ? (totalMonth / dayOfMonth) * daysInMonth(day) : totalMonth;
  const limit = env.costMonthlyLimitUsd;
  return {
    apifyToday: sum('apifyToday'),
    apifyMonth: sum('apifyMonth'),
    nexscopeCreditsToday: sum('nexscopeCreditsToday'),
    nexscopeCreditsMonth: sum('nexscopeCreditsMonth'),
    nexscopeUsdToday: sum('nexscopeUsdToday'),
    nexscopeUsdMonth: sum('nexscopeUsdMonth'),
    totalToday: sum('totalToday'),
    totalMonth,
    byMarket,
    projectedMonth,
    limit,
    alert: projectedMonth > limit,
    blocked: totalMonth >= limit,
  };
}

/** Plus aucun appel payant une fois le plafond du mois atteint (FR + US cumulés). */
export async function monthlyBudgetLeft(repo: Repo, now = new Date()): Promise<number> {
  const s = await costSummary(repo, now);
  return Math.max(0, s.limit - s.totalMonth);
}

import { parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import { env } from '@/lib/env';

/**
 * Registre des coûts payants (règle : moins de 30 $ par mois au démarrage, chaque appel payant justifié).
 *  - Apify : coût réel de chaque passage (`usageTotalUsd`), en dollars, par jour et par mois (Paris).
 *  - Nexscope : crédits réellement facturés (journal d'usage), convertis en dollars au tarif NEXSCOPE_USD_PER_CREDIT
 *    (par défaut celui mesuré par Tracktout : 19 $ pour 24 000 crédits).
 * Au-delà du plafond mensuel (COST_MONTHLY_LIMIT_USD, 30 $), plus aucun appel payant jusqu'au mois suivant.
 */

const month = (day: string) => day.slice(0, 7);
const KEYS = {
  apifyDay: (day: string) => `cout:apify:jour:${day}`,
  apifyMonth: (day: string) => `cout:apify:mois:${month(day)}`,
  nexDay: (day: string) => `nexscope:credits:${day}`,
  nexMonth: (day: string) => `nexscope:credits:mois:${month(day)}`,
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

export async function recordApifyCost(repo: Repo, usd: number, now = new Date()): Promise<void> {
  if (!(usd > 0)) return;
  const day = parisDay(now);
  await add(repo, KEYS.apifyDay(day), usd);
  await add(repo, KEYS.apifyMonth(day), usd);
}

export async function recordNexscopeCredits(repo: Repo, credits: number, now = new Date()): Promise<number> {
  const day = parisDay(now);
  await add(repo, KEYS.nexMonth(day), credits);
  return add(repo, KEYS.nexDay(day), credits);
}

export async function apifySpentToday(repo: Repo, now = new Date()): Promise<number> {
  return num(await repo.getSetting(KEYS.apifyDay(parisDay(now))));
}

export async function nexscopeCreditsToday(repo: Repo, now = new Date()): Promise<number> {
  return num(await repo.getSetting(KEYS.nexDay(parisDay(now))));
}

export interface CostSummary {
  apifyToday: number;
  apifyMonth: number;
  nexscopeCreditsToday: number;
  nexscopeCreditsMonth: number;
  nexscopeUsdToday: number;
  nexscopeUsdMonth: number;
  totalToday: number;
  totalMonth: number;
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

export async function costSummary(repo: Repo, now = new Date()): Promise<CostSummary> {
  const day = parisDay(now);
  const [apifyToday, apifyMonth, nexToday, nexMonth] = await Promise.all(
    [KEYS.apifyDay(day), KEYS.apifyMonth(day), KEYS.nexDay(day), KEYS.nexMonth(day)].map(async (k) => num(await repo.getSetting(k))),
  );
  const rate = env.nexscopeUsdPerCredit;
  const totalToday = apifyToday + nexToday * rate;
  const totalMonth = apifyMonth + nexMonth * rate;
  const dayOfMonth = Number(day.slice(8, 10));
  const projectedMonth = dayOfMonth > 0 ? (totalMonth / dayOfMonth) * daysInMonth(day) : totalMonth;
  const limit = env.costMonthlyLimitUsd;
  return {
    apifyToday,
    apifyMonth,
    nexscopeCreditsToday: nexToday,
    nexscopeCreditsMonth: nexMonth,
    nexscopeUsdToday: nexToday * rate,
    nexscopeUsdMonth: nexMonth * rate,
    totalToday,
    totalMonth,
    projectedMonth,
    limit,
    alert: projectedMonth > limit,
    blocked: totalMonth >= limit,
  };
}

/** Plus aucun appel payant une fois le plafond du mois atteint. */
export async function monthlyBudgetLeft(repo: Repo, now = new Date()): Promise<number> {
  const s = await costSummary(repo, now);
  return Math.max(0, s.limit - s.totalMonth);
}

import { addDays, daysBetween, parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import { IMPORT_JOB } from '@/lib/jobs/import';
import { DAILY_JOB } from '@/lib/jobs/refresh';

export interface Freshness {
  /** Date du dernier relevé réussi (ISO). */
  lastRefreshAt: string | null;
  trackingStart: string | null;
  /** Jours de mesure des vues (0 : aucun relevé). */
  trackedDays: number;
}

export async function getFreshness(): Promise<Freshness> {
  const repo = getRepo();
  const [runs, trackingStart] = await Promise.all([repo.listCronRuns(20), repo.getTrackingStart()]);
  // Dernière mise à jour des données : relevé quotidien ou import d'un export Apify.
  const last = runs.find((r) => (r.job === DAILY_JOB || r.job === IMPORT_JOB) && r.status === 'ok');
  return { lastRefreshAt: last?.finished_at ?? null, trackingStart, trackedDays: trackingStart ? daysBetween(trackingStart, parisDay()) : 0 };
}

/** Jour où le classement sur `period` jours sera complet (null : déjà complet ou aucun relevé). */
export function completeOn(freshness: Freshness, period: number): string | null {
  if (!freshness.trackingStart || freshness.trackedDays >= period) return null;
  return addDays(freshness.trackingStart, period);
}

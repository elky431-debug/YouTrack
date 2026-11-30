import { clearCatalogCache } from '@/lib/catalog';
import { addDays, parisDay } from '@/lib/dates';
import { getRepo, type Repo } from '@/lib/db';
import type { CronRun } from '@/lib/db/types';
import { getProvider } from '@/lib/data/provider';
import { SAMPLE_CHANNELS, sampleChannelId } from '@/lib/data/sample';
import { APIFY_PRICE_PER_PRODUCT_USD } from '@/lib/data/apify';
import { fetchVideos, isYoutubeConfigured } from '@/lib/data/youtube';
import { env } from '@/lib/env';
import { computeGains } from '@/lib/gains';
import { enrichAmazonProducts, type EnrichResult } from './enrich-amazon';
import { ingestTags, type IngestStats } from './ingest';
import { pollPendingScans } from './spy';

export const DAILY_JOB = 'releve-quotidien';
/** Chaînes par passage Apify : un passage qui échoue n'emporte qu'une partie de la liste. */
export const CHANNELS_PER_RUN = 100;
/** Le relevé du jour part à partir de 5 h (Paris). */
export const START_HOUR_PARIS = 5;
/** Un passage sans nouvelles depuis 6 heures est abandonné. */
const STALE_MS = 6 * 3_600_000;

export interface DailyRunEntry {
  id: string;
  channelIds: string[];
  status: 'en_cours' | 'termine' | 'echec';
  stats?: IngestStats;
  skipped?: number;
  costUsd?: number | null;
  message?: string;
}

export interface DailyDetails {
  day: string;
  provider: string;
  runs: DailyRunEntry[];
  gains?: number;
  refreshedViews?: number;
  message?: string;
}

/**
 * Répartit le budget quotidien : produits lus au plus par chaîne (5 au moins, 100 au plus) et plafond d'un passage de
 * `n` chaînes. Pur : testé.
 */
export function dailyBudgetSplit(channelCount: number, budgetUsd: number): { perChannel: number; perBatchUsd: (n: number) => number } {
  const perChannel = channelCount ? Math.max(5, Math.min(100, Math.floor(budgetUsd / APIFY_PRICE_PER_PRODUCT_USD / channelCount))) : 0;
  return { perChannel, perBatchUsd: (n) => (channelCount ? (budgetUsd * n) / channelCount : 0) };
}

function parisHour(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(now));
}

async function startDaily(repo: Repo, today: string): Promise<CronRun> {
  const run = await repo.startCronRun(DAILY_JOB);
  const provider = getProvider();
  let channels = await repo.listChannels({ watched: true });
  const details: DailyDetails = { day: today, provider: provider.name, runs: [] };
  if (provider.name === 'exemple') {
    // Sans Apify : seules les chaînes d'exemple sont « relevées » ; les vraies chaînes ne reçoivent jamais de fausses vidéos.
    const sample = new Set(SAMPLE_CHANNELS.map((c) => sampleChannelId(c.handle)));
    const real = channels.filter((c) => !sample.has(c.id)).length;
    channels = channels.filter((c) => sample.has(c.id));
    if (real) details.message = `${real} chaîne${real > 1 ? 's' : ''} réelle${real > 1 ? 's' : ''} non relevée${real > 1 ? 's' : ''} : APIFY_TOKEN absent.`;
  }
  if (!channels.length) {
    details.message ??= 'Aucune chaîne surveillée : ajoute des chaînes dans l’admin.';
    await repo.finishCronRun(run.id, 'ok', details as unknown as Record<string, unknown>);
    return { ...run, status: 'ok', details: details as unknown as Record<string, unknown> };
  }
  // Budget du jour réparti entre les chaînes : produits lus par chaîne et plafond de chaque passage (0,004 $ par produit).
  const { perChannel, perBatchUsd } = dailyBudgetSplit(channels.length, env.apifyDailyBudgetUsd);
  details.message ??= `Budget ${env.apifyDailyBudgetUsd} $ : ${perChannel} produits au plus par chaîne.`;
  for (let i = 0; i < channels.length; i += CHANNELS_PER_RUN) {
    const batch = channels.slice(i, i + CHANNELS_PER_RUN);
    try {
      const id = await provider.startScan(
        batch.map((c) => c.url),
        { maxProductsPerInput: perChannel, maxChargeUsd: Math.max(0.05, Math.round(perBatchUsd(batch.length) * 100) / 100) },
      );
      details.runs.push({ id, channelIds: batch.map((c) => c.id), status: 'en_cours' });
    } catch (error) {
      details.runs.push({ id: '', channelIds: batch.map((c) => c.id), status: 'echec', message: error instanceof Error ? error.message : String(error) });
    }
  }
  await repo.updateCronRun(run.id, details as unknown as Record<string, unknown>);
  return { ...run, details: details as unknown as Record<string, unknown> };
}

/** Met à jour les vues des vidéos connues que le scraper n'a pas relues aujourd'hui (API YouTube Data, 90 derniers jours). */
async function refreshKnownViews(repo: Repo, today: string, nowIso: string): Promise<number> {
  if (!isYoutubeConfigured()) return 0;
  const catalog = await repo.loadCatalog();
  const floor = addDays(today, -90);
  const stale = catalog.videos.filter((v) => v.last_seen_at.slice(0, 10) < today && (v.published_at ?? v.created_at).slice(0, 10) >= floor);
  if (!stale.length) return 0;
  const fresh = await fetchVideos(stale.map((v) => v.id));
  const byId = new Map(stale.map((v) => [v.id, v]));
  const updates = fresh.filter((f) => typeof f.views === 'number' && byId.has(f.id));
  await repo.upsertVideos(
    updates.map((f) => {
      const v = byId.get(f.id)!;
      return { id: v.id, channel_id: v.channel_id, title: v.title, url: v.url, views: f.views! };
    }),
    nowIso,
  );
  await repo.upsertDailyViews(updates.map((f) => ({ video_id: f.id, day: today, views: f.views! })));
  return updates.length;
}

/** Recalcule les vues gagnées sur 7 et 30 jours de toutes les vidéos. */
export async function recomputeGains(repo: Repo, today: string): Promise<number> {
  const catalog = await repo.loadCatalog();
  const history = await repo.listDailyViews({ sinceDay: addDays(today, -31) });
  const gains = computeGains(catalog.videos, history, today);
  await repo.updateVideoGains(gains);
  return gains.length;
}

async function continueDaily(repo: Repo, run: CronRun, now: Date): Promise<CronRun['status']> {
  const details = run.details as unknown as DailyDetails;
  const provider = getProvider();
  const nowIso = now.toISOString();
  for (const entry of details.runs.filter((r) => r.status === 'en_cours')) {
    try {
      const state = await provider.getScan(entry.id);
      if (state.status === 'en_cours') continue;
      entry.costUsd = state.costUsd;
      if (state.status === 'echec') {
        entry.status = 'echec';
        entry.message = state.message;
      } else {
        entry.stats = await ingestTags(repo, state.tags, { today: details.day, nowIso });
        entry.skipped = state.skipped;
        entry.status = 'termine';
        for (const id of entry.channelIds) await repo.updateChannel(id, { last_scraped_at: nowIso });
      }
    } catch (error) {
      entry.message = error instanceof Error ? error.message : String(error);
      // Erreur passagère (réseau) : on réessaie au prochain passage, sauf si le relevé traîne depuis trop longtemps.
      if (now.getTime() - Date.parse(run.started_at) > STALE_MS) entry.status = 'echec';
    }
    await repo.updateCronRun(run.id, details as unknown as Record<string, unknown>);
  }
  if (details.runs.some((r) => r.status === 'en_cours')) {
    if (now.getTime() - Date.parse(run.started_at) > STALE_MS) {
      for (const r of details.runs) if (r.status === 'en_cours') r.status = 'echec';
    } else return 'en_cours';
  }
  details.refreshedViews = await refreshKnownViews(repo, details.day, nowIso).catch(() => 0);
  details.gains = await recomputeGains(repo, details.day);
  const ok = details.runs.length === 0 || details.runs.some((r) => r.status === 'termine');
  await repo.finishCronRun(run.id, ok ? 'ok' : 'echec', details as unknown as Record<string, unknown>);
  clearCatalogCache();
  return ok ? 'ok' : 'echec';
}

export interface TickResult {
  daily: 'lance' | 'en_cours' | 'ok' | 'echec' | 'rien';
  scans: number;
  /** Produits Amazon enrichis par Nexscope pendant ce passage. */
  enrich?: EnrichResult;
  /** Dates de publication rattrapées par l'API YouTube Data. */
  dates?: number;
}

async function dailyStep(repo: Repo, now: Date, force: boolean): Promise<TickResult['daily']> {
  const today = parisDay(now);
  const runs = (await repo.listCronRuns(20)).filter((r) => r.job === DAILY_JOB);
  const current = runs.find((r) => r.status === 'en_cours');
  if (current) return continueDaily(repo, current, now);
  const doneToday = runs.some((r) => (r.details as Partial<DailyDetails>).day === today);
  if (!force && (doneToday || parisHour(now) < START_HOUR_PARIS)) return 'rien';
  const started = await startDaily(repo, today);
  if (started.status !== 'en_cours') return 'ok';
  const status = await continueDaily(repo, started, now);
  return status === 'en_cours' ? 'lance' : status;
}

/**
 * Un passage de la tâche planifiée (toutes les 15 minutes) : suit les analyses de chaînes en cours, lance le relevé du
 * jour à partir de 5 h (Paris) s'il n'a pas encore eu lieu, enregistre les passages Apify terminés, rattrape les dates
 * de publication manquantes et enrichit les produits Amazon (Nexscope, une fois par semaine et par produit).
 * `force` relance un relevé même si celui du jour a déjà eu lieu (bouton de l'admin).
 */
export async function tick(options: { now?: Date; force?: boolean } = {}): Promise<TickResult> {
  const repo = getRepo();
  const now = options.now ?? new Date();
  const scans = await pollPendingScans(repo, now);
  const daily = await dailyStep(repo, now, Boolean(options.force));
  const dates = await backfillPublishedDates(repo, now).catch(() => 0);
  const enrich = await enrichAmazonProducts(repo, { now }).catch((error: unknown) => ({ checked: 0, enriched: 0, notFound: 0, message: String(error) }));
  return { daily, scans, enrich, dates };
}

/**
 * Vidéos sans date de publication (le scraper ne la donne pas toujours) : date lue par l'API YouTube Data, pour les
 * « vues par jour ». 500 vidéos au plus par passage (10 unités de quota).
 */
export async function backfillPublishedDates(repo: Repo, now = new Date()): Promise<number> {
  if (!isYoutubeConfigured()) return 0;
  const catalog = await repo.loadCatalog();
  const missing = catalog.videos.filter((v) => !v.published_at).slice(0, 500);
  if (!missing.length) return 0;
  const found = (await fetchVideos(missing.map((v) => v.id))).filter((f) => f.publishedAt);
  const byId = new Map(missing.map((v) => [v.id, v]));
  await repo.upsertVideos(
    found.map((f) => {
      const v = byId.get(f.id)!;
      return { id: v.id, channel_id: v.channel_id, title: v.title, url: v.url, published_at: f.publishedAt, ...(f.views !== null ? { views: f.views } : {}) };
    }),
    now.toISOString(),
  );
  if (found.length) clearCatalogCache();
  return found.length;
}

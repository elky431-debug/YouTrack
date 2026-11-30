import { clearCatalogCache } from '@/lib/catalog';
import { addDays, parisDay } from '@/lib/dates';
import { getRepo, type Repo } from '@/lib/db';
import type { CronRun } from '@/lib/db/types';
import { getProvider } from '@/lib/data/provider';
import { SAMPLE_CHANNELS, sampleChannelId } from '@/lib/data/sample';
import { fetchVideos, isYoutubeConfigured } from '@/lib/data/youtube';
import { env } from '@/lib/env';
import { computeGains } from '@/lib/gains';
import { DEFAULT_MARKET, MARKETS, type Market } from '@/lib/markets';
import { dailyCompetitorDigests, type DigestRunResult } from './competitor-digest';
import { dailyDiscovery, type DiscoverResult } from './discover';
import { enrichAllMarkets, type EnrichResult } from './enrich-amazon';
import { recordApifyCost } from '@/lib/costs';
import { ingestTags, type IngestStats } from './ingest';
import { apifyBudgetLeft, applyVideoRun, detectNewVideos, getCostPerVideo, isActiveChannel, lastTagByChannel, resolveProvisionalChannel, startVideoRun } from './video-scan';
import { pollPendingScans } from './spy';
import { dailyMaintenance, type PruneResult } from '@/lib/jobs/maintenance';

export const DAILY_JOB = 'releve-quotidien';
/** Le relevé du jour part à partir de 5 h (Paris). */
export const START_HOUR_PARIS = 5;
/** Un passage sans nouvelles depuis 6 heures est abandonné. */
const STALE_MS = 6 * 3_600_000;
/** Vidéos au plus dans le passage Apify du jour. */
export const MAX_VIDEOS_PER_DAY = 300;

export interface DailyRunEntry {
  id: string;
  /** Marché du passage (un passage Apify par marché et par jour). */
  market?: Market;
  /** Vidéos envoyées à Apify (relevé par vidéos) ou chaînes (données d'exemple). */
  videoIds?: string[];
  channelIds?: string[];
  status: 'en_cours' | 'termine' | 'echec';
  maxChargeUsd?: number;
  stats?: IngestStats;
  scanned?: number;
  released?: number;
  skipped?: number;
  costUsd?: number | null;
  message?: string;
}

export interface MarketDailyDetails {
  detected: number;
  activeChannels: number;
  inactiveChannels: number;
  message?: string;
}

export interface DailyDetails {
  day: string;
  provider: string;
  runs: DailyRunEntry[];
  /** Nouvelles vidéos détectées (API YouTube Data, gratuit), tous marchés. */
  detected?: number;
  activeChannels?: number;
  inactiveChannels?: number;
  /** Détail par marché. */
  markets?: Partial<Record<Market, MarketDailyDetails>>;
  gains?: number;
  refreshedViews?: number;
  message?: string;
}

/** Nombre de vidéos à confier au passage du jour : budget ÷ coût estimé par vidéo (1 à 300). Pur : testé. */
export function videosForBudget(budgetUsd: number, costPerVideoUsd: number, queued: number): number {
  if (budgetUsd <= 0 || queued <= 0) return 0;
  return Math.max(1, Math.min(queued, MAX_VIDEOS_PER_DAY, Math.floor(budgetUsd / Math.max(0.0005, costPerVideoUsd))));
}

function parisHour(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(now));
}

const asDetails = (d: DailyDetails) => d as unknown as Record<string, unknown>;

/** Données d'exemple (sans Apify) : seules les chaînes d'exemple sont « relevées », gratuitement. */
async function startSampleDaily(repo: Repo, run: CronRun, details: DailyDetails): Promise<CronRun> {
  const sample = new Set(SAMPLE_CHANNELS.map((c) => sampleChannelId(c.handle)));
  const channels = (await repo.listChannels({ watched: true })).filter((c) => sample.has(c.id));
  if (channels.length) {
    const id = await getProvider().startScan(channels.map((c) => c.url));
    details.runs.push({ id, channelIds: channels.map((c) => c.id), status: 'en_cours' });
  } else details.message = 'Aucune chaîne d’exemple à relever (APIFY_TOKEN absent : les vraies chaînes ne sont pas relevées).';
  await repo.updateCronRun(run.id, asDetails(details));
  return { ...run, details: asDetails(details) };
}

/**
 * Relevé du jour d'un marché : nouvelles vidéos des chaînes actives détectées par l'API YouTube Data (gratuit), puis UN
 * SEUL passage Apify (geo du marché) sur les vidéos de la file, dans la limite du budget du jour de ce marché.
 */
async function startMarketDaily(repo: Repo, details: DailyDetails, market: Market, now: Date): Promise<void> {
  let watched = await repo.listChannels({ watched: true, market });
  if (!watched.length) return;
  for (const c of watched.filter((x) => !x.id.startsWith('UC'))) await resolveProvisionalChannel(repo, c).catch(() => null);
  watched = await repo.listChannels({ watched: true, market });
  const lastTag = lastTagByChannel(await repo.loadCatalog({ market }));
  const active = watched.filter((c) => isActiveChannel(c, lastTag.get(c.id), now));
  const info: MarketDailyDetails = { detected: 0, activeChannels: active.length, inactiveChannels: watched.length - active.length };
  for (const c of active) {
    if (!c.id.startsWith('UC')) continue;
    info.detected += (await detectNewVideos(repo, c.id, now, { sinceDays: env.apifyFirstScanDays }).catch(() => [])).length;
  }

  // Un seul passage Apify sur la file de ce marché, dans son budget du jour (réserve de l'espion laissée de côté).
  // Seulement les vidéos des chaînes surveillées et actives (jamais celles d'une analyse de l'espion refusée, ni d'une
  // chaîne devenue inactive), les plus récentes d'abord.
  const budget = await apifyBudgetLeft(repo, 'releve', now, market);
  const activeIds = active.filter((c) => c.id.startsWith('UC')).map((c) => c.id);
  const pending = activeIds.length ? await repo.listQueue({ limit: MAX_VIDEOS_PER_DAY, channelIds: activeIds }) : [];
  const count = videosForBudget(budget, await getCostPerVideo(repo), pending.length);
  if (count > 0) {
    const batch = pending.slice(0, count);
    try {
      const id = await startVideoRun(repo, batch.map((q) => q.video_id), budget, market);
      details.runs.push({ id, market, videoIds: batch.map((q) => q.video_id), status: 'en_cours', maxChargeUsd: budget });
    } catch (error) {
      details.runs.push({ id: '', market, videoIds: batch.map((q) => q.video_id), status: 'echec', message: error instanceof Error ? error.message : String(error) });
    }
  } else if (pending.length > 0) {
    info.message = `Budget Apify du jour épuisé : ${pending.length} vidéo(s) attendent demain.`;
  } else info.message = 'Aucune nouvelle vidéo à scanner aujourd’hui : aucun appel Apify.';
  details.markets = { ...details.markets, [market]: info };
  details.detected = (details.detected ?? 0) + info.detected;
  details.activeChannels = (details.activeChannels ?? 0) + info.activeChannels;
  details.inactiveChannels = (details.inactiveChannels ?? 0) + info.inactiveChannels;
}

/** Relevé du jour (Apify) : un passage par marché (France, puis États-Unis), chacun avec son budget. */
async function startDaily(repo: Repo, today: string, now: Date): Promise<CronRun> {
  const run = await repo.startCronRun(DAILY_JOB);
  const provider = getProvider();
  const details: DailyDetails = { day: today, provider: provider.name, runs: [] };
  if (provider.name === 'exemple') return startSampleDaily(repo, run, details);
  if (!isYoutubeConfigured()) {
    details.message = 'YOUTUBE_API_KEY absent : impossible de détecter les nouvelles vidéos, aucun appel Apify.';
    await repo.updateCronRun(run.id, asDetails(details));
    return { ...run, details: asDetails(details) };
  }
  for (const market of MARKETS) await startMarketDaily(repo, details, market, now);
  const messages = MARKETS.map((m) => details.markets?.[m]?.message).filter(Boolean);
  if (!details.runs.length) details.message = messages.length ? [...new Set(messages)].join(' ') : 'Aucune chaîne surveillée.';
  await repo.updateCronRun(run.id, asDetails(details));
  return { ...run, details: asDetails(details) };
}

/**
 * Vues des vidéos connues (avec produits) mises à jour par l'API YouTube Data uniquement, jamais par Apify : 1 unité de
 * quota pour 50 vidéos, vidéos des 90 derniers jours.
 */
async function refreshViewsFromYoutube(repo: Repo, today: string, nowIso: string): Promise<number> {
  if (!isYoutubeConfigured()) return 0;
  const catalog = await repo.loadCatalog();
  const tagged = new Set(catalog.tags.map((t) => t.video_id));
  const floor = addDays(today, -90);
  const videos = catalog.videos.filter((v) => tagged.has(v.id) && (v.published_at ?? v.created_at).slice(0, 10) >= floor);
  if (!videos.length) return 0;
  const fresh = await fetchVideos(videos.map((v) => v.id));
  const byId = new Map(videos.map((v) => [v.id, v]));
  const updates = fresh.filter((f) => typeof f.views === 'number' && byId.has(f.id));
  await repo.upsertVideos(
    updates.map((f) => {
      const v = byId.get(f.id)!;
      return { id: v.id, channel_id: v.channel_id, title: f.title || v.title, url: v.url, views: f.views!, ...(f.publishedAt ? { published_at: f.publishedAt } : {}) };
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
        if (entry.videoIds) {
          // Passage raté : les vidéos retournent dans la file ; son éventuel coût est compté.
          await repo.assignRun(entry.videoIds, null);
          await recordApifyCost(repo, state.costUsd ?? 0, now, entry.market ?? DEFAULT_MARKET);
        }
      } else if (entry.videoIds) {
        const applied = await applyVideoRun(repo, { runId: entry.id, state, maxChargeUsd: entry.maxChargeUsd ?? 1, now, market: entry.market ?? DEFAULT_MARKET });
        Object.assign(entry, { status: 'termine', stats: applied.stats, scanned: applied.scanned, released: applied.released, skipped: state.skipped });
      } else {
        // Données d'exemple (chaînes) : gratuit.
        entry.stats = await ingestTags(repo, state.tags, { today: details.day, nowIso });
        entry.skipped = state.skipped;
        entry.status = 'termine';
        for (const id of entry.channelIds ?? []) await repo.updateChannel(id, { last_scraped_at: nowIso });
      }
    } catch (error) {
      entry.message = error instanceof Error ? error.message : String(error);
      // Erreur passagère (réseau) : on réessaie au prochain passage, sauf si le relevé traîne depuis trop longtemps.
      if (now.getTime() - Date.parse(run.started_at) > STALE_MS) entry.status = 'echec';
    }
    await repo.updateCronRun(run.id, asDetails(details));
  }
  if (details.runs.some((r) => r.status === 'en_cours')) {
    if (now.getTime() - Date.parse(run.started_at) > STALE_MS) {
      for (const r of details.runs) if (r.status === 'en_cours') r.status = 'echec';
    } else return 'en_cours';
  }
  details.refreshedViews = await refreshViewsFromYoutube(repo, details.day, nowIso).catch(() => 0);
  details.gains = await recomputeGains(repo, details.day);
  const ok = details.runs.length === 0 || details.runs.some((r) => r.status === 'termine');
  await repo.finishCronRun(run.id, ok ? 'ok' : 'echec', asDetails(details));
  clearCatalogCache();
  return ok ? 'ok' : 'echec';
}

export interface TickResult {
  /** Découverte de chaînes candidates (API YouTube, gratuite), une fois par jour. */
  discovery?: DiscoverResult | null;
  /** Résumés e-mail des concurrents surveillés, une fois par jour à partir de 8 h (Paris). */
  digests?: DigestRunResult | null;
  daily: 'lance' | 'en_cours' | 'ok' | 'echec' | 'rien';
  scans: number;
  /** Produits Amazon enrichis par Nexscope pendant ce passage. */
  enrich?: EnrichResult;
  /** Dates de publication rattrapées par l'API YouTube Data. */
  dates?: number;
  /** Nettoyage quotidien de l'historique de vues (plus de 90 jours). */
  maintenance?: PruneResult | null;
}

async function dailyStep(repo: Repo, now: Date, force: boolean): Promise<TickResult['daily']> {
  const today = parisDay(now);
  const runs = (await repo.listCronRuns(20)).filter((r) => r.job === DAILY_JOB);
  const current = runs.find((r) => r.status === 'en_cours');
  if (current) return continueDaily(repo, current, now);
  const doneToday = runs.some((r) => (r.details as Partial<DailyDetails>).day === today);
  if (!force && (doneToday || parisHour(now) < START_HOUR_PARIS)) return 'rien';
  const started = await startDaily(repo, today, now);
  if (started.status !== 'en_cours') return 'ok';
  const status = await continueDaily(repo, started, now);
  return status === 'en_cours' ? 'lance' : status;
}

/**
 * Un passage de la tâche planifiée (toutes les 15 minutes) : suit les analyses de chaînes en cours, lance le relevé du
 * jour à partir de 5 h (Paris) s'il n'a pas encore eu lieu, enregistre le passage Apify terminé, rattrape les dates de
 * publication manquantes et enrichit les produits Amazon demandés (Nexscope, lots de 5).
 * `force` relance un relevé même si celui du jour a déjà eu lieu (bouton de l'admin).
 */
export async function tick(options: { now?: Date; force?: boolean } = {}): Promise<TickResult> {
  const repo = getRepo();
  const now = options.now ?? new Date();
  const scans = await pollPendingScans(repo, now);
  const daily = await dailyStep(repo, now, Boolean(options.force));
  const dates = await backfillPublishedDates(repo, now).catch(() => 0);
  const enrich = await enrichAllMarkets(repo, { now }).catch((error: unknown) => ({ checked: 0, enriched: 0, notFound: 0, message: String(error) }));
  const discovery = await dailyDiscovery(repo, now).catch(() => null);
  // Après le relevé du jour (5 h) : les vidéos qu'il apporte partent dans le résumé ; s'il traîne, au suivant.
  const digests = await dailyCompetitorDigests(repo, now).catch((error: unknown) => ({ users: 0, sent: 0, simulated: 0, skipped: 0, failed: 0, message: String(error) }));
  // Forfait gratuit de Supabase : historique de vues de plus de 90 jours supprimé, une fois par jour.
  const maintenance = await dailyMaintenance(repo, now).catch(() => null);
  return { daily, scans, enrich, dates, discovery, digests, maintenance };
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

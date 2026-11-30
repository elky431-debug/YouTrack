import { apifySpentToday, monthlyBudgetLeft, recordApifyCost } from '@/lib/costs';
import { addDays, dayOf, parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { Catalog, Channel } from '@/lib/db/types';
import { APIFY_MAX_PRODUCTS_PER_INPUT, APIFY_PRICE_PER_PRODUCT_USD } from '@/lib/data/apify';
import { getProvider } from '@/lib/data/provider';
import type { ScanState } from '@/lib/data/types';
import { fetchRecentUploads, resolveChannel } from '@/lib/data/youtube';
import { env } from '@/lib/env';
import { DEFAULT_MARKET, MARKET_INFO, type Market } from '@/lib/markets';
import { parseChannelUrl, videoUrl } from '@/lib/youtube-urls';
import { ingestTags, type IngestStats } from './ingest';

/**
 * Apify ne lit QUE des vidéos nouvelles, une seule fois chacune (règle des coûts du 30 novembre 2026) :
 *  1. détection gratuite par l'API YouTube Data (playlist des mises en ligne de chaque chaîne active) ;
 *  2. les vidéos inconnues entrent dans la file `video_queue` ;
 *  3. un passage Apify reçoit les adresses de ces vidéos (jamais une chaîne entière) ; une vidéo scannée n'est jamais
 *     rescannée ;
 *  4. les vues sont ensuite tenues à jour par l'API YouTube Data uniquement.
 */

/** Une chaîne qui n'a tagué aucun produit depuis 60 jours sort du scan Apify (ses vues restent suivies, gratuitement). */
export const INACTIVE_AFTER_DAYS = 60;
/** Vidéos lues dans la playlist des mises en ligne à chaque détection. */
export const UPLOADS_PER_CHECK = 10;
/** Coût estimé d'une vidéo scannée avant toute mesure (la plupart n'ont aucun produit tagué : 0 $). */
export const DEFAULT_COST_PER_VIDEO_USD = 0.01;
const COST_PER_VIDEO_KEY = 'apify:cout_par_video';

/** Dernier tag produit de chaque chaîne (date de publication de la vidéo, sinon date du tag). */
export function lastTagByChannel(catalog: Catalog): Map<string, string> {
  const videoById = new Map(catalog.videos.map((v) => [v.id, v]));
  const out = new Map<string, string>();
  for (const t of catalog.tags) {
    const v = videoById.get(t.video_id);
    if (!v) continue;
    const at = v.published_at ?? t.first_seen_at;
    const prev = out.get(v.channel_id);
    if (!prev || at > prev) out.set(v.channel_id, at);
  }
  return out;
}

/**
 * Chaîne active : un produit tagué dans les 60 derniers jours, ou ajoutée il y a moins de 60 jours (le temps de la
 * découvrir). Pur : testé.
 */
export function isActiveChannel(channel: Pick<Channel, 'id' | 'created_at'>, lastTag: string | undefined, now: Date): boolean {
  const limit = addDays(parisDay(now), -INACTIVE_AFTER_DAYS);
  if (lastTag) return (dayOf(lastTag) ?? '') >= limit;
  return (dayOf(channel.created_at) ?? '') >= limit;
}

/** Chaîne enregistrée sous son @pseudo : identifiant UC… retrouvé par l'API YouTube Data (1 unité de quota). */
export async function resolveProvisionalChannel(repo: Repo, channel: Channel): Promise<Channel | null> {
  if (channel.id.startsWith('UC')) return channel;
  const ref = parseChannelUrl(channel.url) ?? (channel.handle ? parseChannelUrl(channel.handle) : null);
  const found = ref ? await resolveChannel(ref).catch(() => null) : null;
  if (!found) return null;
  await repo.renameChannel(channel.id, found.id);
  await repo.updateChannel(found.id, {
    title: found.title,
    handle: found.handle ?? channel.handle,
    url: `https://www.youtube.com/channel/${found.id}`,
    ...(found.subscribers !== null ? { subscribers: found.subscribers } : {}),
    ...(found.thumbnail ? { thumbnail_url: found.thumbnail } : {}),
  });
  return repo.getChannel(found.id);
}

/**
 * Nouvelles vidéos d'une chaîne (gratuit) : dernières mises en ligne, publiées depuis `sinceDays` jours, ni déjà en base
 * ni déjà dans la file. Elles sont ajoutées à la file ; renvoie leurs identifiants.
 */
export async function detectNewVideos(repo: Repo, channelId: string, now: Date, options: { max?: number; sinceDays?: number } = {}): Promise<string[]> {
  const uploads = await fetchRecentUploads(channelId, options.max ?? UPLOADS_PER_CHECK);
  const since = options.sinceDays ? new Date(now.getTime() - options.sinceDays * 86_400_000).toISOString() : null;
  const recent = uploads.filter((u) => !since || !u.publishedAt || u.publishedAt >= since);
  if (!recent.length) return [];
  const known = await repo.knownVideoIds(recent.map((u) => u.videoId));
  const fresh = recent.filter((u) => !known.has(u.videoId));
  await repo.queueVideos(
    fresh.map((u) => ({ video_id: u.videoId, channel_id: channelId, published_at: u.publishedAt })),
    now.toISOString(),
  );
  return fresh.map((u) => u.videoId);
}

export async function getCostPerVideo(repo: Repo): Promise<number> {
  const v = Number(await repo.getSetting(COST_PER_VIDEO_KEY));
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_COST_PER_VIDEO_USD;
}

/**
 * Budget Apify encore disponible aujourd'hui pour `usage` dans un marché (budget du marché, moins la réserve de l'espion
 * pour le relevé, moins ce qui est déjà dépensé), jamais au-delà de ce qui reste du plafond mensuel commun.
 */
export async function apifyBudgetLeft(repo: Repo, usage: 'releve' | 'espion', now = new Date(), market: Market = DEFAULT_MARKET): Promise<number> {
  const reserve = usage === 'releve' ? env.apifySpyReserveUsd : 0;
  const today = Math.max(0, env.apifyDailyBudgetUsdFor(market) - reserve - (await apifySpentToday(repo, now, market)));
  return Math.min(today, await monthlyBudgetLeft(repo, now));
}

/** Pire coût d'une vidéo : 20 produits × 0,004 $ = 0,08 $. */
export const WORST_COST_PER_VIDEO_USD = APIFY_MAX_PRODUCTS_PER_INPUT * APIFY_PRICE_PER_PRODUCT_USD;

/** Lance UN passage Apify sur ces vidéos (adresses de vidéos seulement) et les rattache à ce passage dans la file. */
export async function startVideoRun(repo: Repo, videoIds: string[], maxChargeUsd: number, market: Market = DEFAULT_MARKET): Promise<string> {
  const runId = await getProvider().startScan(
    videoIds.map((id) => videoUrl(id)),
    {
      maxProductsPerInput: APIFY_MAX_PRODUCTS_PER_INPUT,
      maxChargeUsd: Math.max(0.01, Math.round(maxChargeUsd * 100) / 100),
      ...(market === DEFAULT_MARKET ? {} : { country: MARKET_INFO[market].geo }),
    },
  );
  await repo.assignRun(videoIds, runId);
  return runId;
}

export interface AppliedRun {
  stats: IngestStats;
  scanned: number;
  released: number;
  costUsd: number;
}

/**
 * Passage terminé : enregistre les produits, marque les vidéos scannées (jamais rescannées) et compte le coût. Si le
 * plafond de dépense a coupé le passage, seules les vidéos qui ont renvoyé des produits sont marquées ; les autres
 * retournent dans la file (les rescanner ne coûte rien si elles n'ont aucun produit).
 */
export async function applyVideoRun(
  repo: Repo,
  options: { runId: string; state: ScanState; maxChargeUsd: number; now: Date; channelId?: string; market?: Market },
): Promise<AppliedRun> {
  const market = options.market ?? DEFAULT_MARKET;
  const { runId, state, now } = options;
  const nowIso = now.toISOString();
  const queued = await repo.listQueueByRun(runId);
  const ids = queued.map((q) => q.video_id);
  const stats = await ingestTags(repo, state.tags, { today: parisDay(now), nowIso, channelId: options.channelId, market });
  const perVideo = new Map<string, Set<string>>();
  for (const t of state.tags) perVideo.set(t.video.id, (perVideo.get(t.video.id) ?? new Set()).add(`${t.product.merchant}|${t.product.url ?? t.product.title}`));
  const cost = state.costUsd ?? 0;
  const capped = cost >= options.maxChargeUsd * 0.98;
  const scannedIds = capped ? ids.filter((id) => perVideo.has(id)) : ids;
  const released = ids.filter((id) => !scannedIds.includes(id));
  await repo.markScanned(scannedIds.map((id) => ({ video_id: id, products_found: perVideo.get(id)?.size ?? 0 })), runId, nowIso);
  if (released.length) await repo.assignRun(released, null);
  await recordApifyCost(repo, cost, now, market);
  if (scannedIds.length && state.costUsd !== null) {
    // Estimation lissée du coût d'une vidéo (moitié ancienne, moitié mesurée).
    const measured = cost / scannedIds.length;
    const previous = await getCostPerVideo(repo);
    await repo.setSetting(COST_PER_VIDEO_KEY, Math.max(0.0005, Math.round(((previous + measured) / 2) * 100_000) / 100_000));
  }
  return { stats, scanned: scannedIds.length, released: released.length, costUsd: cost };
}

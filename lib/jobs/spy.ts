import { clearCatalogCache } from '@/lib/catalog';
import { recordApifyCost } from '@/lib/costs';
import { parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { Channel } from '@/lib/db/types';
import { getProvider } from '@/lib/data/provider';
import { isYoutubeConfigured, resolveChannel } from '@/lib/data/youtube';
import { DEFAULT_MARKET, type Market } from '@/lib/markets';
import { channelKey, parseChannelUrl } from '@/lib/youtube-urls';
import { ingestTags } from './ingest';
import { apifyBudgetLeft, applyVideoRun, detectNewVideos, startVideoRun, WORST_COST_PER_VIDEO_USD } from './video-scan';

/** Nouvelles analyses payantes par abonné et par 24 heures. Une chaîne servie depuis la base ne compte pas. */
export const SPY_DAILY_LIMIT = 3;
/** Une chaîne analysée dans les 7 derniers jours est servie depuis la base, sans nouvel appel. */
export const SPY_FRESH_DAYS = 7;
/** Vidéos lues au plus pour une chaîne analysée (ses dernières mises en ligne, détectées gratuitement). */
export const SPY_MAX_VIDEOS = 10;
/** Une analyse sans nouvelles depuis 30 minutes est abandonnée. */
const SPY_STALE_MS = 30 * 60_000;
const maxKey = (runId: string) => `apify:plafond:${runId}`;

/** Raisons d'un refus, traduites à l'écran (`messages.spy.errors`). */
export type SpyErrorCode = 'adresse' | 'indisponible' | 'introuvable' | 'quota' | 'pause';

export class SpyError extends Error {
  constructor(
    message: string,
    readonly code: SpyErrorCode = 'indisponible',
  ) {
    super(message);
    this.name = 'SpyError';
  }
}

function isFresh(channel: Channel, now: Date): boolean {
  return Boolean(channel.last_scraped_at && now.getTime() - Date.parse(channel.last_scraped_at) < SPY_FRESH_DAYS * 86_400_000);
}

/**
 * Espion de chaîne : retrouve la chaîne collée par l'utilisateur. Analysée il y a moins de 7 jours : servie depuis la
 * base. Sinon : ses 10 dernières vidéos sont lues gratuitement (API YouTube Data) et seules celles jamais scannées
 * partent chez Apify, en un passage. Renvoie l'identifiant de la chaîne (la page de résultats suit l'analyse).
 */
/** `dailyLimit` : analyses de nouvelles chaînes par 24 heures (3 en Créateur, 10 en Pro et Marque : `lib/entitlements.ts`). */
export async function requestChannelScan(repo: Repo, userId: string, input: string, now = new Date(), market: Market = DEFAULT_MARKET, dailyLimit = SPY_DAILY_LIMIT): Promise<string> {
  const ref = parseChannelUrl(input);
  if (!ref) throw new SpyError('Adresse de chaîne non reconnue. Colle un lien du type youtube.com/@pseudo ou youtube.com/channel/UC…', 'adresse');
  const provider = getProvider();
  const live = provider.name !== 'exemple';
  if (live && !isYoutubeConfigured()) throw new SpyError('L’espion de chaînes est momentanément indisponible. Réessaie plus tard.', 'indisponible');

  const resolved = isYoutubeConfigured() ? await resolveChannel(ref).catch(() => null) : null;
  if (isYoutubeConfigured() && !resolved) throw new SpyError('Chaîne introuvable sur YouTube. Vérifie le lien.', 'introuvable');
  const handle = resolved?.handle ?? (ref.kind === 'handle' ? ref.handle : null);
  let channel = (resolved ? await repo.getChannel(resolved.id) : null) ?? (handle ? await repo.findChannelByHandle(handle) : null) ?? (ref.kind === 'id' ? await repo.getChannel(ref.id) : null);
  if (!channel && ref.kind === 'legacy') channel = await repo.getChannel(channelKey(ref));
  if (channel && (channel.last_run_status === 'en_cours' || isFresh(channel, now))) return channel.id;
  // Sans Apify, l'analyse ne produit que des données d'exemple : jamais sur une chaîne déjà en base (vraie ou non).
  if (channel && !live) return channel.id;

  if (!channel) {
    const id = resolved?.id ?? channelKey(ref);
    await repo.upsertChannels([
      {
        id,
        title: resolved?.title ?? (handle ?? (ref.kind === 'legacy' ? ref.name : id)).replace(/^@/, ''),
        url: resolved ? `https://www.youtube.com/channel/${resolved.id}` : ref.url,
        handle: handle ?? undefined,
        subscribers: resolved?.subscribers ?? undefined,
        thumbnail_url: resolved?.thumbnail ?? undefined,
        country: resolved?.country ?? undefined,
        source: 'utilisateur',
        market,
        watched: false,
      },
    ]);
    channel = (await repo.getChannel(id))!;
  }

  if (!live) {
    // Données d'exemple : gratuit, toujours permis.
    const runId = await provider.startScan([channel.url]);
    await repo.updateChannel(channel.id, { last_run_id: runId, last_run_status: 'en_cours', last_run_started_at: now.toISOString() });
    await repo.addChannelScan(userId, channel.id);
    const after = await pollChannelScan(repo, channel.id, now);
    return after?.id ?? channel.id;
  }

  // Vidéos jamais scannées parmi les 10 dernières (détection gratuite) : s'il n'y en a aucune, rien à payer.
  await detectNewVideos(repo, channel.id, now, { max: SPY_MAX_VIDEOS });
  const todo = await repo.listQueue({ limit: SPY_MAX_VIDEOS, channelIds: [channel.id] });
  if (!todo.length) {
    await repo.updateChannel(channel.id, { last_scraped_at: now.toISOString(), last_run_status: 'termine' });
    return channel.id;
  }

  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  if ((await repo.listChannelScans(userId, since)).length >= dailyLimit) {
    throw new SpyError(`Tu as lancé ${dailyLimit} analyses de nouvelles chaînes ces dernières 24 heures. Réessaie plus tard (les chaînes déjà analysées restent consultables).`, 'quota');
  }
  const budget = await apifyBudgetLeft(repo, 'espion', now, channel.market ?? market);
  if (budget < 0.01) {
    throw new SpyError('Les analyses de nouvelles chaînes sont en pause jusqu’à demain. Les chaînes déjà analysées restent consultables.', 'pause');
  }
  const maxCharge = Math.min(budget, todo.length * WORST_COST_PER_VIDEO_USD);
  const runId = await startVideoRun(repo, todo.map((q) => q.video_id), maxCharge, channel.market ?? market);
  await repo.setSetting(maxKey(runId), maxCharge);
  await repo.updateChannel(channel.id, { last_run_id: runId, last_run_status: 'en_cours', last_run_started_at: now.toISOString() });
  await repo.addChannelScan(userId, channel.id);
  const after = await pollChannelScan(repo, channel.id, now);
  return after?.id ?? channel.id;
}

/** Suit l'analyse d'une chaîne ; enregistre les résultats quand elle est terminée. */
export async function pollChannelScan(repo: Repo, channelId: string, now = new Date()): Promise<Channel | null> {
  const channel = await repo.getChannel(channelId);
  if (!channel || channel.last_run_status !== 'en_cours' || !channel.last_run_id) return channel;
  const provider = getProvider();
  const runId = channel.last_run_id;
  const state = await provider
    .getScan(runId)
    .catch((error: unknown) => ({ status: 'en_cours' as const, tags: [], skipped: 0, costUsd: null, message: String(error) }));
  if (state.status === 'en_cours') {
    if (channel.last_run_started_at && now.getTime() - Date.parse(channel.last_run_started_at) > SPY_STALE_MS) {
      await repo.updateChannel(channel.id, { last_run_status: 'echec' });
      return repo.getChannel(channel.id);
    }
    return channel;
  }
  if (provider.name !== 'exemple') {
    if (state.status === 'echec') {
      const queued = await repo.listQueueByRun(runId);
      await repo.assignRun(queued.map((q) => q.video_id), null);
      await recordApifyCost(repo, state.costUsd ?? 0, now, channel.market ?? DEFAULT_MARKET);
      await repo.updateChannel(channel.id, { last_run_status: 'echec' });
      return repo.getChannel(channel.id);
    }
    const maxCharge = Number(await repo.getSetting(maxKey(runId))) || SPY_MAX_VIDEOS * WORST_COST_PER_VIDEO_USD;
    await applyVideoRun(repo, { runId, state, maxChargeUsd: maxCharge, now, channelId: channel.id, market: channel.market ?? DEFAULT_MARKET });
    await repo.updateChannel(channel.id, { last_run_status: 'termine', last_scraped_at: now.toISOString() });
    clearCatalogCache();
    return repo.getChannel(channel.id);
  }

  // Données d'exemple.
  if (state.status === 'echec') {
    await repo.updateChannel(channel.id, { last_run_status: 'echec' });
    return repo.getChannel(channel.id);
  }
  let targetId = channel.id;
  const realId = state.tags.find((t) => t.video.channel.id)?.video.channel.id;
  if (realId && !channel.id.startsWith('UC') && realId !== channel.id) {
    await repo.renameChannel(channel.id, realId);
    targetId = realId;
  }
  await ingestTags(repo, state.tags, { today: parisDay(now), nowIso: now.toISOString(), channelId: targetId, newChannelSource: 'utilisateur', market: channel.market ?? DEFAULT_MARKET });
  await repo.updateChannel(targetId, { last_run_status: 'termine', last_scraped_at: now.toISOString() });
  clearCatalogCache();
  return repo.getChannel(targetId);
}

/** Analyses restées en cours (l'utilisateur a quitté la page) : suivies par la tâche planifiée. */
export async function pollPendingScans(repo: Repo, now = new Date()): Promise<number> {
  const pending = (await repo.listChannels()).filter((c) => c.last_run_status === 'en_cours').slice(0, 20);
  for (const c of pending) await pollChannelScan(repo, c.id, now).catch(() => null);
  return pending.length;
}

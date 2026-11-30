import { clearCatalogCache } from '@/lib/catalog';
import { parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { Channel } from '@/lib/db/types';
import { getProvider } from '@/lib/data/provider';
import { isYoutubeConfigured, resolveChannel } from '@/lib/data/youtube';
import { channelKey, parseChannelUrl } from '@/lib/youtube-urls';
import { ingestTags } from './ingest';

/** Analyses de nouvelles chaînes par utilisateur et par 24 heures (coût Apify). Une chaîne déjà à jour ne compte pas. */
export const SPY_DAILY_LIMIT = 10;
/** Une chaîne analysée il y a moins de 24 heures est servie telle quelle. */
export const SPY_FRESH_MS = 24 * 3_600_000;
/** Vidéos lues pour une chaîne espionnée (les plus récentes). */
export const SPY_MAX_VIDEOS = 30;
/** Produits lus au plus par analyse : 60 × 0,004 $ = 0,24 $ au maximum par chaîne espionnée. */
export const SPY_MAX_PRODUCTS = 60;
/** Une analyse sans nouvelles depuis 30 minutes est abandonnée. */
const SPY_STALE_MS = 30 * 60_000;

export class SpyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpyError';
  }
}

function isFresh(channel: Channel, now: Date): boolean {
  return Boolean(channel.last_scraped_at && now.getTime() - Date.parse(channel.last_scraped_at) < SPY_FRESH_MS);
}

/**
 * Espion de chaîne : retrouve la chaîne collée par l'utilisateur et lance son analyse si elle n'est pas déjà à jour.
 * Renvoie l'identifiant de la chaîne (la page de résultats suit l'analyse).
 */
export async function requestChannelScan(repo: Repo, userId: string, input: string, now = new Date()): Promise<string> {
  const ref = parseChannelUrl(input);
  if (!ref) throw new SpyError('Adresse de chaîne non reconnue. Colle un lien du type youtube.com/@pseudo ou youtube.com/channel/UC…');

  const resolved = isYoutubeConfigured() ? await resolveChannel(ref).catch(() => null) : null;
  if (isYoutubeConfigured() && !resolved) throw new SpyError('Chaîne introuvable sur YouTube. Vérifie le lien.');

  const handle = resolved?.handle ?? (ref.kind === 'handle' ? ref.handle : null);
  let channel = (resolved ? await repo.getChannel(resolved.id) : null) ?? (handle ? await repo.findChannelByHandle(handle) : null) ?? (ref.kind === 'id' ? await repo.getChannel(ref.id) : null);
  if (!channel && ref.kind === 'legacy') channel = await repo.getChannel(channelKey(ref));

  if (channel && (channel.last_run_status === 'en_cours' || isFresh(channel, now))) return channel.id;
  // Sans Apify, l'analyse ne produit que des données d'exemple : jamais sur une chaîne déjà en base (vraie ou non).
  if (channel && getProvider().name === 'exemple') return channel.id;

  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const used = await repo.listChannelScans(userId, since);
  if (used.length >= SPY_DAILY_LIMIT) {
    throw new SpyError(`Tu as lancé ${SPY_DAILY_LIMIT} analyses de chaînes ces dernières 24 heures. Réessaie plus tard (les chaînes déjà analysées restent consultables).`);
  }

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
        watched: false,
      },
    ]);
    channel = (await repo.getChannel(id))!;
  }

  const runId = await getProvider().startScan([channel.url], { maxVideosPerChannel: SPY_MAX_VIDEOS, maxProductsPerInput: SPY_MAX_PRODUCTS, maxChargeUsd: 0.3 });
  await repo.updateChannel(channel.id, { last_run_id: runId, last_run_status: 'en_cours', last_run_started_at: now.toISOString() });
  await repo.addChannelScan(userId, channel.id);
  // Fournisseur d'exemple : terminé tout de suite. La chaîne a pu prendre son vrai identifiant UC… pendant l'analyse.
  const after = await pollChannelScan(repo, channel.id, now);
  return after?.id ?? channel.id;
}

/** Suit l'analyse d'une chaîne ; enregistre les résultats quand elle est terminée. */
export async function pollChannelScan(repo: Repo, channelId: string, now = new Date()): Promise<Channel | null> {
  const channel = await repo.getChannel(channelId);
  if (!channel || channel.last_run_status !== 'en_cours' || !channel.last_run_id) return channel;
  const state = await getProvider()
    .getScan(channel.last_run_id)
    .catch((error: unknown) => ({ status: 'en_cours' as const, tags: [], skipped: 0, costUsd: null, message: String(error) }));
  if (state.status === 'en_cours') {
    if (channel.last_run_started_at && now.getTime() - Date.parse(channel.last_run_started_at) > SPY_STALE_MS) {
      await repo.updateChannel(channel.id, { last_run_status: 'echec' });
      return repo.getChannel(channel.id);
    }
    return channel;
  }
  if (state.status === 'echec') {
    await repo.updateChannel(channel.id, { last_run_status: 'echec' });
    return repo.getChannel(channel.id);
  }
  // Le fournisseur donne parfois le vrai identifiant UC… d'une chaîne enregistrée sous son @pseudo.
  let targetId = channel.id;
  const realId = state.tags.find((t) => t.video.channel.id)?.video.channel.id;
  if (realId && !channel.id.startsWith('UC') && realId !== channel.id) {
    await repo.renameChannel(channel.id, realId);
    targetId = realId;
  }
  await ingestTags(repo, state.tags, { today: parisDay(now), nowIso: now.toISOString(), channelId: targetId, newChannelSource: 'utilisateur' });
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

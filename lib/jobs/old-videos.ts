import { parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { Catalog, OldVideo, VideoAnalysis } from '@/lib/db/types';
import { fetchRecentUploads, fetchVideos, isYoutubeConfigured, resolveChannel, shortFromDuration } from '@/lib/data/youtube';
import { isLocalMode } from '@/lib/env';
import type { Market } from '@/lib/markets';
import { channelKey, parseChannelUrl } from '@/lib/youtube-urls';

/**
 * « Monétise tes anciennes vidéos » (offre Pro, `DECISIONS.md` 89-90) : les 50 dernières vidéos d'une chaîne, lues
 * gratuitement par l'API YouTube Data (playlist des mises en ligne + détails : 3 unités de quota avec la chaîne), jamais
 * par Apify ni Nexscope.
 *  - 1 nouvelle analyse de chaîne par jour (heure de Paris) et par abonné.
 *  - Résultat gardé 7 jours : rouvrir une chaîne déjà analysée ne compte pas ; une chaîne analysée par un autre abonné
 *    depuis moins de 7 jours est reprise sans appel à YouTube.
 *  - Sans clé YouTube en mode local : vidéos d'exemple (titres de produits de la base), toujours signalées.
 */
export const OLD_VIDEOS_COUNT = 50;
export const OLD_VIDEOS_CACHE_DAYS = 7;
const DESCRIPTION_KEPT = 1000;

export type OldVideosErrorCode = 'adresse' | 'introuvable' | 'indisponible' | 'quota' | 'vide';

export class OldVideosError extends Error {
  constructor(readonly code: OldVideosErrorCode) {
    super(`anciennes vidéos : ${code}`);
    this.name = 'OldVideosError';
  }
}

export function cacheSince(now: Date): string {
  return new Date(now.getTime() - OLD_VIDEOS_CACHE_DAYS * 86_400_000).toISOString();
}

/** Vidéos d'exemple : les titres de 12 produits de la base (mode local sans clé YouTube seulement). */
function sampleVideos(catalog: Catalog, now: Date): OldVideo[] {
  return catalog.products.slice(0, 12).map((p, i) => ({
    id: `exemple${String(i).padStart(4, '0')}`.slice(0, 11),
    title: p.title.split(/\s+/).slice(0, 8).join(' '),
    description: '',
    tags: [],
    views: 1000 * (12 - i),
    published_at: new Date(now.getTime() - (i + 1) * 9 * 86_400_000).toISOString(),
    is_short: i % 2 === 0,
  }));
}

/**
 * Analyse (ou retrouve) une chaîne. `perDay` = nouvelles analyses par jour de l'offre (0 = fonction non incluse,
 * vérifiée avant par l'appelant). Renvoie l'analyse et si elle a été retrouvée sans rien compter.
 */
export async function analyzeOldVideos(
  repo: Repo,
  input: { userId: string; market: Market; url: string; perDay: number; now?: Date; catalog?: () => Promise<Catalog> },
): Promise<{ analysis: VideoAnalysis; reused: boolean }> {
  const now = input.now ?? new Date();
  const ref = parseChannelUrl(input.url);
  if (!ref) throw new OldVideosError('adresse');
  const youtube = isYoutubeConfigured();
  if (!youtube && !isLocalMode()) throw new OldVideosError('indisponible');

  // Erreur de l'API (réseau, quota) : indisponible ; réponse sans chaîne : introuvable.
  const channel = youtube
    ? await resolveChannel(ref).catch((error) => {
        console.warn('[anciennes vidéos] YouTube', error instanceof Error ? error.message : error);
        throw new OldVideosError('indisponible');
      })
    : null;
  if (youtube && !channel) throw new OldVideosError('introuvable');
  const channelId = channel?.id ?? (ref.kind === 'id' ? ref.id : channelKey(ref));

  // Déjà analysée par l'abonné depuis moins de 7 jours : on la rouvre, sans compter.
  const since = cacheSince(now);
  const recent = await repo.listVideoAnalyses(input.userId, since);
  const mine = recent.find((a) => a.channel_id === channelId);
  if (mine) {
    const full = await repo.getVideoAnalysis(mine.id);
    if (full) return { analysis: full, reused: true };
  }
  const today = parisDay(now);
  if (recent.filter((a) => parisDay(new Date(a.created_at)) === today).length >= input.perDay) throw new OldVideosError('quota');

  const base = {
    user_id: input.userId,
    market: input.market,
    channel_id: channelId,
    channel_title: channel?.title ?? (ref.kind === 'handle' ? ref.handle : ref.kind === 'legacy' ? ref.name : channelId),
    channel_url: channel?.handle ? `https://www.youtube.com/${channel.handle}` : ref.url,
    channel_thumbnail: channel?.thumbnail ?? null,
  };

  if (!youtube) {
    const catalog = input.catalog ? await input.catalog() : null;
    const videos = catalog ? sampleVideos(catalog, now) : [];
    if (!videos.length) throw new OldVideosError('vide');
    return { analysis: await repo.addVideoAnalysis({ ...base, videos, fetched_at: now.toISOString(), sample: true }), reused: false };
  }

  // Analysée par un autre abonné depuis moins de 7 jours : mêmes vidéos, aucun appel à YouTube.
  const shared = await repo.findChannelVideoAnalysis(channelId, since);
  if (shared) {
    return { analysis: await repo.addVideoAnalysis({ ...base, videos: shared.videos, fetched_at: shared.fetched_at, sample: false }), reused: false };
  }

  const uploads = await fetchRecentUploads(channelId, OLD_VIDEOS_COUNT).catch((error) => {
    console.warn('[anciennes vidéos] YouTube', error instanceof Error ? error.message : error);
    throw new OldVideosError('indisponible');
  });
  if (!uploads.length) throw new OldVideosError('vide');
  const details = new Map((await fetchVideos(uploads.map((u) => u.videoId)).catch(() => [])).map((v) => [v.id, v]));
  const videos: OldVideo[] = uploads.map((u) => {
    const d = details.get(u.videoId);
    return {
      id: u.videoId,
      title: d?.title ?? '',
      description: (d?.description ?? '').slice(0, DESCRIPTION_KEPT),
      tags: d?.tags ?? [],
      views: d?.views ?? null,
      published_at: d?.publishedAt ?? u.publishedAt,
      is_short: d ? shortFromDuration(d.durationSeconds) : null,
    };
  });
  return { analysis: await repo.addVideoAnalysis({ ...base, videos: videos.filter((v) => v.title), fetched_at: now.toISOString(), sample: false }), reused: false };
}

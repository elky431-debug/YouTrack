import { env } from '@/lib/env';
import type { ChannelRef } from '@/lib/youtube-urls';
import { parseDuration } from './normalize';

/**
 * API YouTube Data v3 (developers.google.com/youtube/v3) : complète chaînes et vidéos (abonnés, titre, date, vues,
 * durée). Clé dans l'en-tête `X-goog-api-key`, jamais dans l'adresse. Quota : 1 unité par appel `list` (50 éléments).
 */

const API = 'https://www.googleapis.com/youtube/v3';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
let fetchImpl: FetchLike | null = null;
export function setYoutubeFetchForTests(f: FetchLike | null) {
  fetchImpl = f;
}

export function isYoutubeConfigured(): boolean {
  return Boolean(env.youtubeApiKey) || fetchImpl !== null;
}

async function yt<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `${API}/${path}?${new URLSearchParams(params)}`;
  const response = await (fetchImpl ?? fetch)(url, { headers: { 'X-goog-api-key': env.youtubeApiKey, Accept: 'application/json' }, cache: 'no-store' });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`YouTube Data ${path} : ${response.status} ${text.slice(0, 200)}`);
  }
  return (await response.json()) as T;
}

export interface YoutubeChannel {
  id: string;
  title: string;
  handle: string | null;
  subscribers: number | null;
  thumbnail: string | null;
  country: string | null;
}

export interface YoutubeVideo {
  id: string;
  channelId: string;
  title: string;
  /** Description (2 000 caractères au plus) et mots-clés de la vidéo : sujet de la vidéo pour « Anciennes vidéos ». */
  description: string;
  tags: string[];
  publishedAt: string | null;
  views: number | null;
  durationSeconds: number | null;
  thumbnail: string | null;
}

interface ChannelItem {
  id: string;
  snippet?: { title?: string; customUrl?: string; country?: string; thumbnails?: Record<string, { url?: string }> };
  statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean };
}

function toChannel(item: ChannelItem): YoutubeChannel {
  const custom = item.snippet?.customUrl ?? null;
  return {
    id: item.id,
    title: item.snippet?.title ?? item.id,
    handle: custom ? (custom.startsWith('@') ? custom : `@${custom}`) : null,
    subscribers: item.statistics?.hiddenSubscriberCount ? null : item.statistics?.subscriberCount ? Number(item.statistics.subscriberCount) : null,
    thumbnail: item.snippet?.thumbnails?.default?.url ?? item.snippet?.thumbnails?.medium?.url ?? null,
    country: item.snippet?.country ?? null,
  };
}

/** Retrouve une chaîne à partir de son adresse (identifiant, @pseudo, ancien /user/ ou /c/). */
export async function resolveChannel(ref: ChannelRef): Promise<YoutubeChannel | null> {
  if (!isYoutubeConfigured()) return null;
  const part = 'snippet,statistics';
  let data: { items?: ChannelItem[] };
  if (ref.kind === 'id') data = await yt('channels', { part, id: ref.id });
  else if (ref.kind === 'handle') data = await yt('channels', { part, forHandle: ref.handle });
  else {
    data = await yt('channels', { part, forUsername: ref.name });
    if (!data.items?.length) {
      // Ancienne adresse /c/nom : pas de recherche directe, on passe par la recherche (100 unités de quota).
      const search = await yt<{ items?: Array<{ id?: { channelId?: string } }> }>('search', { part: 'snippet', type: 'channel', q: ref.name, maxResults: '1' });
      const id = search.items?.[0]?.id?.channelId;
      data = id ? await yt('channels', { part, id }) : { items: [] };
    }
  }
  const item = data.items?.[0];
  return item ? toChannel(item) : null;
}

/** Détails de chaînes par identifiant (paquets de 50). */
export async function fetchChannels(ids: string[]): Promise<YoutubeChannel[]> {
  if (!isYoutubeConfigured()) return [];
  const out: YoutubeChannel[] = [];
  const unique = [...new Set(ids.filter((id) => /^UC[A-Za-z0-9_-]{22}$/.test(id)))];
  for (let i = 0; i < unique.length; i += 50) {
    const data = await yt<{ items?: ChannelItem[] }>('channels', { part: 'snippet,statistics', id: unique.slice(i, i + 50).join(','), maxResults: '50' });
    out.push(...(data.items ?? []).map(toChannel));
  }
  return out;
}

/** Détails de vidéos par identifiant (paquets de 50) : titre, date, vues, durée. */
export async function fetchVideos(ids: string[]): Promise<YoutubeVideo[]> {
  if (!isYoutubeConfigured()) return [];
  const out: YoutubeVideo[] = [];
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 50) {
    const data = await yt<{
      items?: Array<{
        id: string;
        snippet?: { channelId?: string; title?: string; description?: string; tags?: string[]; publishedAt?: string; thumbnails?: Record<string, { url?: string }> };
        statistics?: { viewCount?: string };
        contentDetails?: { duration?: string };
      }>;
    }>('videos', { part: 'snippet,statistics,contentDetails', id: unique.slice(i, i + 50).join(','), maxResults: '50' });
    for (const item of data.items ?? []) {
      out.push({
        id: item.id,
        channelId: item.snippet?.channelId ?? '',
        title: item.snippet?.title ?? '',
        description: (item.snippet?.description ?? '').slice(0, 2000),
        tags: (item.snippet?.tags ?? []).slice(0, 30),
        publishedAt: item.snippet?.publishedAt ?? null,
        views: item.statistics?.viewCount ? Number(item.statistics.viewCount) : null,
        durationSeconds: parseDuration(item.contentDetails?.duration),
        thumbnail: item.snippet?.thumbnails?.high?.url ?? item.snippet?.thumbnails?.medium?.url ?? null,
      });
    }
  }
  return out;
}

/**
 * Short ou vidéo longue d'après la durée, quand le scraper ne le dit pas : ≤ 60 s = Short, > 3 min = vidéo longue
 * (les Shorts durent jusqu'à 3 minutes depuis octobre 2024) ; entre les deux, inconnu.
 */
export function shortFromDuration(seconds: number | null): boolean | null {
  if (seconds === null) return null;
  if (seconds <= 60) return true;
  if (seconds > 180) return false;
  return null;
}

export interface Upload {
  videoId: string;
  publishedAt: string | null;
}

/**
 * Dernières vidéos mises en ligne par une chaîne (Shorts compris) : playlist « uploads », dont l'identifiant est celui
 * de la chaîne avec UU à la place de UC (playlistItems.list, 1 unité de quota pour 50 vidéos au plus). Gratuit : c'est
 * ce qui détecte les nouvelles vidéos, avant tout appel payant.
 */
export async function fetchRecentUploads(channelId: string, max = 10): Promise<Upload[]> {
  if (!isYoutubeConfigured() || !/^UC[A-Za-z0-9_-]{22}$/.test(channelId)) return [];
  const data = await yt<{ items?: Array<{ contentDetails?: { videoId?: string; videoPublishedAt?: string } }> }>('playlistItems', {
    part: 'contentDetails',
    playlistId: `UU${channelId.slice(2)}`,
    maxResults: String(Math.min(50, Math.max(1, max))),
  });
  return (data.items ?? [])
    .map((i) => ({ videoId: i.contentDetails?.videoId ?? '', publishedAt: i.contentDetails?.videoPublishedAt ?? null }))
    .filter((u) => /^[A-Za-z0-9_-]{11}$/.test(u.videoId));
}

/** Coût d'une recherche dans le quota YouTube Data (search.list : 100 unités, contre 1 pour la plupart des lectures). */
export const SEARCH_UNITS = 100;

export interface SearchHit {
  videoId: string;
  channelId: string;
  channelTitle: string | null;
}

/**
 * Vidéos françaises d'un mot-clé (search.list, 100 unités) : 50 au plus, publiées depuis `publishedAfter`, les plus vues
 * d'abord. Sert seulement à découvrir des chaînes candidates (jamais scannées sans l'accord de l'admin).
 */
export async function searchVideos(q: string, options: { publishedAfter?: string; max?: number; regionCode?: string; relevanceLanguage?: string } = {}): Promise<SearchHit[]> {
  if (!isYoutubeConfigured()) return [];
  const data = await yt<{ items?: Array<{ id?: { videoId?: string }; snippet?: { channelId?: string; channelTitle?: string } }> }>('search', {
    part: 'snippet',
    type: 'video',
    q,
    regionCode: options.regionCode ?? 'FR',
    relevanceLanguage: options.relevanceLanguage ?? 'fr',
    order: 'viewCount',
    maxResults: String(Math.min(50, Math.max(1, options.max ?? 50))),
    ...(options.publishedAfter ? { publishedAfter: options.publishedAfter } : {}),
  });
  return (data.items ?? [])
    .map((i) => ({ videoId: i.id?.videoId ?? '', channelId: i.snippet?.channelId ?? '', channelTitle: i.snippet?.channelTitle ?? null }))
    .filter((h) => /^UC[A-Za-z0-9_-]{22}$/.test(h.channelId));
}

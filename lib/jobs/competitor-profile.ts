import type { Repo } from '@/lib/db';
import type { Channel } from '@/lib/db/types';
import { deduceNiche, type NicheGuess } from '@/lib/competitors';
import { fetchRecentUploads, fetchVideos, isYoutubeConfigured, resolveChannel } from '@/lib/data/youtube';
import { parseChannelUrl } from '@/lib/youtube-urls';

export class CompetitorError extends Error {
  constructor(
    message: string,
    readonly code: 'adresse' | 'introuvable' | 'indisponible' = 'indisponible',
  ) {
    super(message);
    this.name = 'CompetitorError';
  }
}

/** Titres lus pour deviner la niche (playlist des mises en ligne + détails : 2 unités de quota). */
const TITLES_READ = 30;

export interface ChannelNiche {
  channelId: string;
  title: string;
  url: string;
  guess: NicheGuess;
}

/**
 * Chaîne de l'abonné → sa niche, gratuitement : produits qu'elle tague déjà dans la base (si un relevé ou l'espion l'a
 * lue) et titres de ses 30 dernières vidéos (API YouTube Data). Aucun appel Apify ni Nexscope.
 */
export async function nicheFromChannel(repo: Repo, input: string): Promise<ChannelNiche> {
  const ref = parseChannelUrl(input);
  if (!ref) throw new CompetitorError('Adresse de chaîne non reconnue. Colle un lien du type youtube.com/@pseudo.', 'adresse');
  let channel: Channel | null = null;
  let resolved: Awaited<ReturnType<typeof resolveChannel>> = null;
  if (isYoutubeConfigured()) {
    resolved = await resolveChannel(ref).catch(() => null);
    if (!resolved) throw new CompetitorError('Chaîne introuvable sur YouTube. Vérifie le lien.', 'introuvable');
    channel = await repo.getChannel(resolved.id);
  }
  if (!channel && ref.kind === 'handle') channel = await repo.findChannelByHandle(ref.handle);
  if (!channel && ref.kind === 'id') channel = await repo.getChannel(ref.id);
  const channelId = resolved?.id ?? channel?.id;
  if (!channelId) throw new CompetitorError('Impossible de lire cette chaîne pour l’instant : choisis ta niche dans la liste.', 'indisponible');

  const catalog = channel ? await repo.loadCatalog({ channelIds: [channel.id] }) : null;
  const productCategories = catalog ? catalog.products.map((p) => p.category) : [];
  const titles = catalog ? catalog.videos.map((v) => v.title) : [];
  if (isYoutubeConfigured() && channelId.startsWith('UC')) {
    const uploads = await fetchRecentUploads(channelId, TITLES_READ).catch(() => []);
    const known = new Set(catalog?.videos.map((v) => v.id) ?? []);
    const fresh = uploads.map((u) => u.videoId).filter((id) => !known.has(id));
    if (fresh.length) titles.push(...(await fetchVideos(fresh).catch(() => [])).map((v) => v.title));
  }
  const handle = resolved?.handle ?? channel?.handle ?? null;
  return {
    channelId,
    title: resolved?.title ?? channel?.title ?? handle ?? channelId,
    url: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${channelId}`,
    guess: deduceNiche({ productCategories, titles }),
  };
}

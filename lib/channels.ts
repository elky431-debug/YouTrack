import { DEFAULT_MARKET, type Market } from '@/lib/markets';
import type { Repo } from '@/lib/db';
import { isYoutubeConfigured, resolveChannel } from '@/lib/data/youtube';
import { channelKey, parseChannelUrl } from '@/lib/youtube-urls';

export interface AddChannelsResult {
  added: number;
  already: number;
  invalid: string[];
}

/**
 * Ajoute des chaînes à la liste surveillée (admin ou script). Avec la clé YouTube Data, chaque chaîne est retrouvée
 * (identifiant UC…, nom, abonnés) ; sans, elle est enregistrée sous son @pseudo et prendra son identifiant au relevé.
 */
export async function addWatchedChannels(repo: Repo, lines: string[], market: Market = DEFAULT_MARKET): Promise<AddChannelsResult> {
  const result: AddChannelsResult = { added: 0, already: 0, invalid: [] };
  const seen = new Set<string>();
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const ref = parseChannelUrl(line.split(/[\s,;]+/)[0]);
    if (!ref) {
      result.invalid.push(line);
      continue;
    }
    const resolved = isYoutubeConfigured() ? await resolveChannel(ref).catch(() => null) : null;
    if (isYoutubeConfigured() && !resolved) {
      result.invalid.push(`${line} (introuvable sur YouTube)`);
      continue;
    }
    const handle = resolved?.handle ?? (ref.kind === 'handle' ? ref.handle : null);
    const id = resolved?.id ?? channelKey(ref);
    if (seen.has(id)) continue;
    seen.add(id);
    const existing = (await repo.getChannel(id)) ?? (handle ? await repo.findChannelByHandle(handle) : null);
    if (existing) {
      if (existing.watched) result.already += 1;
      else {
        await repo.updateChannel(existing.id, { watched: true, market });
        result.added += 1;
      }
      continue;
    }
    await repo.upsertChannels([
      {
        id,
        title: resolved?.title ?? (handle ?? (ref.kind === 'legacy' ? ref.name : id)).replace(/^@/, ''),
        url: resolved ? `https://www.youtube.com/channel/${resolved.id}` : ref.url,
        handle: handle ?? undefined,
        subscribers: resolved?.subscribers ?? undefined,
        thumbnail_url: resolved?.thumbnail ?? undefined,
        country: resolved?.country ?? undefined,
        market,
        watched: true,
        source: 'admin',
      },
    ]);
    result.added += 1;
  }
  return result;
}

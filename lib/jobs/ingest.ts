import { categorize } from '@/lib/categories';
import type { Repo } from '@/lib/db';
import type { ChannelUpsert, ProductUpsert, VideoUpsert } from '@/lib/db/repo';
import type { DailyView } from '@/lib/db/types';
import { fetchChannels, fetchVideos, isYoutubeConfigured, shortFromDuration } from '@/lib/data/youtube';
import type { ScrapedTag } from '@/lib/data/types';
import { cleanProductUrl, merchantName, productKey } from '@/lib/merchants';
import { DEFAULT_MARKET, marketKey, type Market } from '@/lib/markets';
import { videoThumbnail } from '@/lib/youtube-urls';

export interface IngestStats {
  videos: number;
  products: number;
  tags: number;
  /** Lignes ignorées faute de savoir à quelle chaîne appartient la vidéo. */
  withoutChannel: number;
}

export interface IngestOptions {
  today: string;
  nowIso: string;
  /** Analyse d'une seule chaîne : toutes les vidéos lui appartiennent. */
  channelId?: string;
  /** Statut des chaînes découvertes (jamais modifié pour une chaîne déjà connue). */
  newChannelSource?: 'admin' | 'utilisateur';
  /** Marché du relevé : les chaînes découvertes y sont rangées et les produits ont des clés propres au marché. */
  market?: Market;
}

/**
 * Enregistre les couples (vidéo, produit) lus par le fournisseur : chaînes, vidéos, produits, tags et vues du jour.
 * Complète d'abord avec l'API YouTube Data si sa clé est là (vues fraîches, date, durée, abonnés). Idempotent.
 */
export async function ingestTags(repo: Repo, tags: ScrapedTag[], options: IngestOptions): Promise<IngestStats> {
  const stats: IngestStats = { videos: 0, products: 0, tags: 0, withoutChannel: 0 };
  if (!tags.length) return stats;
  const market = options.market ?? DEFAULT_MARKET;

  // 1. Compléments YouTube Data (vidéos puis chaînes).
  const videoIds = [...new Set(tags.map((t) => t.video.id))];
  const ytVideos = isYoutubeConfigured() ? new Map((await fetchVideos(videoIds).catch(() => [])).map((v) => [v.id, v])) : new Map();

  // 2. Chaîne de chaque vidéo.
  const known = await repo.listChannels();
  const byHandle = new Map(known.filter((c) => c.handle).map((c) => [c.handle!.toLowerCase(), c]));
  const channelOf = (t: ScrapedTag): string | null => {
    if (options.channelId) return options.channelId;
    const yt = ytVideos.get(t.video.id);
    if (yt?.channelId) return yt.channelId;
    if (t.video.channel.id) return t.video.channel.id;
    const handle = t.video.channel.handle?.toLowerCase();
    if (handle) return byHandle.get(handle)?.id ?? handle;
    return null;
  };

  const channelRows = new Map<string, ChannelUpsert>();
  const videoRows = new Map<string, VideoUpsert>();
  const productRows = new Map<string, ProductUpsert>();
  const pairs: Array<{ key: string; videoId: string }> = [];
  for (const t of tags) {
    const channelId = channelOf(t);
    if (!channelId) {
      stats.withoutChannel += 1;
      continue;
    }
    const existing = known.find((c) => c.id === channelId);
    if (!channelRows.has(channelId)) {
      const c = t.video.channel;
      channelRows.set(channelId, {
        id: channelId,
        title: existing?.title ?? c.title ?? c.handle ?? channelId,
        url: existing?.url ?? c.url ?? (channelId.startsWith('UC') ? `https://www.youtube.com/channel/${channelId}` : `https://www.youtube.com/${c.handle ?? channelId}`),
        handle: c.handle ?? existing?.handle ?? undefined,
        subscribers: c.subscribers ?? undefined,
        thumbnail_url: c.thumbnail ?? undefined,
        ...(existing ? {} : { source: options.newChannelSource ?? 'admin', watched: false, market }),
      });
    }
    const yt = ytVideos.get(t.video.id);
    if (!videoRows.has(t.video.id)) {
      videoRows.set(t.video.id, {
        id: t.video.id,
        channel_id: channelId,
        title: yt?.title || t.video.title || 'Vidéo sans titre',
        url: t.video.url,
        published_at: yt?.publishedAt ?? t.video.publishedAt ?? undefined,
        is_short: t.video.isShort ?? shortFromDuration(yt?.durationSeconds ?? null) ?? undefined,
        // Toujours la miniature officielle de la vidéo, tirée de son identifiant.
        thumbnail_url: videoThumbnail(t.video.id),
        views: yt?.views ?? t.video.views ?? undefined,
      });
    }
    const merchant = merchantName(t.product.merchant, t.product.url);
    const key = marketKey(productKey({ merchant, url: t.product.url, externalId: t.product.externalId, title: t.product.title }), market);
    if (!productRows.has(key)) {
      productRows.set(key, {
        key,
        market,
        title: t.product.title,
        merchant,
        category: categorize(t.product.title, { given: t.product.category, merchant }),
        price: t.product.price ?? undefined,
        currency: t.product.currency ?? undefined,
        url: cleanProductUrl(t.product.url) ?? undefined,
        image_url: t.product.image ?? undefined,
      });
    }
    pairs.push({ key, videoId: t.video.id });
  }

  // 3. Abonnés, titres et pseudos des chaînes (API YouTube Data).
  if (isYoutubeConfigured()) {
    const details = await fetchChannels([...channelRows.keys()]).catch(() => []);
    for (const d of details) {
      const row = channelRows.get(d.id);
      if (row) Object.assign(row, { title: d.title, handle: d.handle ?? row.handle, subscribers: d.subscribers ?? row.subscribers, thumbnail_url: d.thumbnail ?? row.thumbnail_url, country: d.country ?? undefined });
    }
  }

  // 4. Chaîne enregistrée sous son @pseudo (identifiant pas encore connu) : elle prend son vrai identifiant `UC…`,
  //    et garde son statut (surveillée ou non).
  for (const row of channelRows.values()) {
    if (!row.id.startsWith('UC') || !row.handle) continue;
    const prior = byHandle.get(row.handle.toLowerCase());
    if (prior && prior.id !== row.id) {
      await repo.renameChannel(prior.id, row.id);
      delete row.watched;
      delete row.source;
    }
  }

  // 5. Enregistrement.
  await repo.upsertChannels([...channelRows.values()]);
  await repo.upsertVideos([...videoRows.values()], options.nowIso);
  const ids = await repo.upsertProducts([...productRows.values()], options.nowIso);
  const tagRows = pairs.map((p) => ({ product_id: ids.get(p.key)!, video_id: p.videoId })).filter((t) => t.product_id);
  await repo.upsertTags(tagRows, options.nowIso);
  const views: DailyView[] = [...videoRows.values()]
    .filter((v) => typeof v.views === 'number')
    .map((v) => ({ video_id: v.id, day: options.today, views: v.views as number }));
  await repo.upsertDailyViews(views);

  stats.videos = videoRows.size;
  stats.products = productRows.size;
  stats.tags = new Set(tagRows.map((t) => `${t.product_id}|${t.video_id}`)).size;
  return stats;
}

import { clearCatalogCache } from '@/lib/catalog';
import type { Repo } from '@/lib/db';
import { SAMPLE_CHANNELS, SAMPLE_PRODUCT_URLS, sampleChannelId } from '@/lib/data/sample';

export interface PurgeResult {
  channels: number;
  videos: number;
  products: number;
}

/**
 * Retire les données d'exemple (produits fictifs, leurs vidéos, et les chaînes qui n'ont que des vidéos d'exemple),
 * pour ne jamais mélanger produits fictifs et vrais produits. Les vraies chaînes, vidéos et produits ne sont pas touchés.
 */
export async function purgeSampleData(repo: Repo): Promise<PurgeResult> {
  const catalog = await repo.loadCatalog();
  const sampleProducts = new Set(catalog.products.filter((p) => p.url !== null && SAMPLE_PRODUCT_URLS.has(p.url)).map((p) => p.id));
  if (!sampleProducts.size) return { channels: 0, videos: 0, products: 0 };

  const tagsByVideo = new Map<string, string[]>();
  for (const t of catalog.tags) tagsByVideo.set(t.video_id, [...(tagsByVideo.get(t.video_id) ?? []), t.product_id]);
  const sampleVideos = new Set(
    catalog.videos.filter((v) => (tagsByVideo.get(v.id) ?? []).length > 0 && tagsByVideo.get(v.id)!.every((p) => sampleProducts.has(p))).map((v) => v.id),
  );
  const seeded = new Set(SAMPLE_CHANNELS.map((c) => sampleChannelId(c.handle)));
  const channels = catalog.channels
    .filter((c) => {
      const videos = catalog.videos.filter((v) => v.channel_id === c.id);
      if (!videos.length) return seeded.has(c.id);
      return videos.every((v) => sampleVideos.has(v.id));
    })
    .map((c) => c.id);
  const channelSet = new Set(channels);
  const videosLeft = [...sampleVideos].filter((id) => !channelSet.has(catalog.videos.find((v) => v.id === id)!.channel_id));

  await repo.deleteChannels(channels);
  await repo.deleteVideos(videosLeft);
  await repo.deleteProducts([...sampleProducts]);
  clearCatalogCache();
  return { channels: channels.length, videos: sampleVideos.size, products: sampleProducts.size };
}

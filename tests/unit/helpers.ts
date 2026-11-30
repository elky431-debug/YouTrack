import type { Catalog, Channel, Product, ProductTag, Video } from '@/lib/db/types';

export function channel(id: string, patch: Partial<Channel> = {}): Channel {
  return {
    id,
    handle: `@${id.toLowerCase()}`,
    title: id,
    url: `https://www.youtube.com/@${id.toLowerCase()}`,
    subscribers: 1000,
    thumbnail_url: null,
    country: 'FR',
    market: 'FR',
    watched: true,
    source: 'admin',
    last_scraped_at: null,
    last_run_id: null,
    last_run_status: null,
    last_run_started_at: null,
    created_at: '2026-11-01T00:00:00Z',
    ...patch,
  };
}

export function video(id: string, channelId: string, patch: Partial<Video> = {}): Video {
  return {
    id,
    channel_id: channelId,
    title: `Vidéo ${id}`,
    url: `https://www.youtube.com/watch?v=${id}`,
    published_at: '2026-11-20T10:00:00Z',
    is_short: true,
    thumbnail_url: null,
    views: 1000,
    views_gain_7d: 100,
    views_gain_30d: 500,
    last_seen_at: '2026-11-29T05:00:00Z',
    created_at: '2026-11-20T10:00:00Z',
    ...patch,
  };
}

export function product(id: string, patch: Partial<Product> = {}): Product {
  return {
    id,
    key: `amazon:${id}`,
    title: `Produit ${id}`,
    merchant: 'Amazon',
    category: 'Maison',
    price: 30,
    currency: 'EUR',
    url: null,
    image_url: null,
    rating: null,
    reviews_count: null,
    marketplace_category: null,
    sales_rank: null,
    enriched_at: null,
    enrich_requested_at: null,
    market: 'FR',
    first_seen_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-29T00:00:00Z',
    ...patch,
  };
}

export function tag(productId: string, videoId: string): ProductTag {
  return { product_id: productId, video_id: videoId, first_seen_at: '2026-11-20T10:00:00Z' };
}

export function catalog(parts: Partial<Catalog>): Catalog {
  return { channels: [], videos: [], products: [], tags: [], ...parts };
}

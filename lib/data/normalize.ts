import { parseAmount } from '@/lib/csv';
import { parseChannelUrl, parseVideoId, videoThumbnail, videoUrl } from '@/lib/youtube-urls';
import type { ScrapedChannel, ScrapedProduct, ScrapedTag } from './types';

/**
 * Lecture tolérante des lignes d'un actor Apify. Les actors YouTube Shopping n'ont pas tous le même format : une ligne
 * par produit (avec les champs de la vidéo), une ligne par vidéo (avec un tableau de produits), ou des objets imbriqués
 * `video` / `channel` / `product`. On cherche chaque champ sous ses noms habituels ; un champ absent reste null.
 * Le test sur 10 chaînes (`npm run apify:test`) affiche les champs reçus pour ajuster cette liste si besoin.
 */

type Loose = Record<string, unknown>;

const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);

function first(sources: Loose[], keys: string[]): unknown {
  for (const source of sources) {
    for (const key of keys) {
      const v = source[key];
      if (v !== undefined && v !== null && v !== '') return v;
    }
  }
  return undefined;
}

function str(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (isObj(v)) return str(v.text ?? v.simpleText ?? v.url ?? v.name ?? v.title);
  return null;
}

/** « 12 345 », « 12K », « 1,2 M de vues », « 3.4M views », 12345 → nombre. */
export function parseCount(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  const s = str(v);
  if (!s) return null;
  const m = s.replace(/[  ]/g, ' ').match(/(\d[\d\s.,]*)\s*(k|m|md|b|mrd|mille|millions?|milliards?)?\b/i);
  if (!m) return null;
  const unit = (m[2] ?? '').toLowerCase();
  const multiplier = unit === 'k' || unit === 'mille' ? 1e3 : unit === 'm' || unit.startsWith('million') ? 1e6 : unit === 'b' || unit === 'md' || unit === 'mrd' || unit.startsWith('milliard') ? 1e9 : 1;
  let digits = m[1].trim();
  if (multiplier === 1) digits = digits.replace(/[\s.,]/g, '');
  else digits = digits.replace(/\s/g, '').replace(',', '.');
  const n = Number(digits);
  return Number.isFinite(n) ? Math.round(n * multiplier) : null;
}

const CURRENCY_SYMBOLS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP' };

export function parsePrice(v: unknown, currencyHint?: unknown): { price: number | null; currency: string | null } {
  let currency = str(currencyHint)?.toUpperCase() ?? null;
  if (currency && currency.length !== 3) currency = CURRENCY_SYMBOLS[currency] ?? null;
  if (typeof v === 'number') return { price: Number.isFinite(v) ? v : null, currency: currency ?? 'EUR' };
  if (isObj(v)) {
    const inner = parsePrice(v.value ?? v.amount ?? v.price ?? v.current, v.currency ?? v.currencyCode ?? currency);
    return inner;
  }
  const s = str(v);
  if (!s) return { price: null, currency };
  if (!currency) {
    for (const [symbol, code] of Object.entries(CURRENCY_SYMBOLS)) if (s.includes(symbol)) currency = code;
    const code = s.match(/\b(EUR|USD|GBP)\b/i);
    if (code) currency = code[1].toUpperCase();
  }
  const amount = s.match(/\d[\d\s.,  ]*/);
  return { price: amount ? parseAmount(amount[0]) : null, currency: currency ?? 'EUR' };
}

function parseBool(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  if (v === 'true' || v === 1 || v === 'yes') return true;
  if (v === 'false' || v === 0 || v === 'no') return false;
  return null;
}

/** Durée « PT45S », « 0:45 », « 1:02:03 » ou secondes → secondes. */
export function parseDuration(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = str(v);
  if (!s) return null;
  const iso = s.match(/^P(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)$/i);
  if (iso) return Number(iso[1] ?? 0) * 3600 + Number(iso[2] ?? 0) * 60 + Number(iso[3] ?? 0);
  if (/^\d+(:\d{1,2}){1,2}$/.test(s)) return s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
  if (/^\d+$/.test(s)) return Number(s);
  return null;
}

function parseDateValue(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v > 1e12 ? v : v * 1000).toISOString();
  const s = str(v);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

const VIDEO_KEYS = {
  id: ['videoId', 'video_id', 'videoID', 'id'],
  url: ['videoUrl', 'video_url', 'videoLink', 'url', 'link'],
  title: ['videoTitle', 'video_title', 'title', 'name'],
  publishedAt: ['publishedAt', 'published_at', 'published_date', 'publishedDate', 'uploadDate', 'upload_date', 'publishDate', 'date', 'datePublished', 'publishedTime'],
  views: ['viewCount', 'views', 'view_count', 'videoViews', 'viewsCount', 'numberOfViews'],
  isShort: ['isShort', 'is_short', 'isShorts', 'short'],
  type: ['type', 'videoType', 'format', 'contentType'],
  duration: ['duration', 'lengthSeconds', 'durationSeconds', 'length'],
  thumbnail: ['thumbnailUrl', 'thumbnail', 'videoThumbnail', 'thumbnail_url'],
};

const CHANNEL_KEYS = {
  id: ['channelId', 'channel_id', 'channelID', 'authorId', 'id'],
  handle: ['channelHandle', 'channel_handle', 'handle', 'channelUsername', 'customUrl'],
  title: ['channelName', 'channelTitle', 'channel_name', 'channel_title', 'author', 'authorName', 'name', 'title'],
  url: ['channelUrl', 'channel_url', 'authorUrl', 'url'],
  subscribers: ['subscriberCount', 'subscribers', 'channelSubscribers', 'numberOfSubscribers', 'subscriber_count'],
  thumbnail: ['channelThumbnail', 'channelAvatar', 'channel_avatar', 'channel_thumbnail', 'avatar', 'thumbnail'],
};

const PRODUCT_KEYS = {
  id: ['asin', 'merchant_item_id', 'merchantItemId', 'productId', 'product_id', 'offerId', 'sku', 'id'],
  title: ['productTitle', 'productName', 'product_title', 'title', 'name'],
  price: ['price', 'productPrice', 'currentPrice', 'priceText', 'price_text', 'formattedPrice', 'salePrice'],
  currency: ['currency', 'currencyCode', 'priceCurrency'],
  merchant: ['merchant', 'merchantName', 'merchant_name', 'retailer', 'retailerName', 'store', 'storeName', 'vendor', 'seller', 'sellerName', 'product_domain', 'domain', 'brand'],
  url: ['final_product_url', 'finalProductUrl', 'productUrl', 'product_url', 'productLink', 'merchantUrl', 'url', 'link', 'affiliateUrl'],
  image: ['productImage', 'imageUrl', 'image', 'image_url', 'thumbnail', 'thumbnailUrl', 'picture'],
  category: ['category', 'productCategory', 'categoryName'],
};

/** Champs d'une ligne « à plat » qui décrivent la vidéo ou la chaîne, jamais le produit. */
const VIDEO_OR_CHANNEL_KEY = /^(video|channel|author|subscriber|view|published|upload|is_?short|duration|length)/i;

const PRODUCT_ARRAYS = ['products', 'taggedProducts', 'shoppingProducts', 'shopping', 'productTags', 'items', 'merchandise'];

function readChannel(sources: Loose[], item: Loose): ScrapedChannel {
  const nested = [item.channel, item.author, item.creator].filter(isObj);
  // Dans un objet `channel`, les noms génériques (id, name, url) désignent la chaîne ; à plat, seulement les noms préfixés.
  const pick = (keys: string[]) => first(nested, keys) ?? first(sources, keys.filter((k) => /channel|author|subscriber|handle|custom/i.test(k)));
  const url = str(pick(CHANNEL_KEYS.url));
  const ref = url ? parseChannelUrl(url) : null;
  let handle = str(pick(CHANNEL_KEYS.handle));
  if (handle && !handle.startsWith('@')) handle = `@${handle}`;
  if (!handle && ref?.kind === 'handle') handle = ref.handle;
  let id = str(pick(CHANNEL_KEYS.id));
  if (id && !/^UC[A-Za-z0-9_-]{22}$/.test(id)) id = null;
  if (!id && ref?.kind === 'id') id = ref.id;
  return {
    id,
    handle,
    title: str(pick(CHANNEL_KEYS.title)),
    url: ref?.url ?? url,
    subscribers: parseCount(pick(CHANNEL_KEYS.subscribers)),
    thumbnail: str(pick(CHANNEL_KEYS.thumbnail)),
  };
}

function readProduct(p: Loose): ScrapedProduct | null {
  const title = str(first([p], PRODUCT_KEYS.title));
  if (!title) return null;
  const { price, currency } = parsePrice(first([p], PRODUCT_KEYS.price), first([p], PRODUCT_KEYS.currency));
  return {
    externalId: str(first([p], PRODUCT_KEYS.id)),
    title: title.slice(0, 300),
    price,
    currency,
    merchant: str(first([p], PRODUCT_KEYS.merchant)),
    url: str(first([p], PRODUCT_KEYS.url)),
    image: str(first([p], PRODUCT_KEYS.image)),
    category: str(first([p], PRODUCT_KEYS.category)),
  };
}

/** Lit une ligne de l'actor ; renvoie les couples (vidéo, produit) qu'elle contient, ou [] si elle est illisible. */
export function normalizeItem(item: unknown): ScrapedTag[] {
  if (!isObj(item)) return [];
  // Ligne par vidéo (avec un tableau de produits) : ses champs génériques (id, url, title, views) sont ceux de la vidéo.
  const videoObj = isObj(item.video) ? item.video : PRODUCT_ARRAYS.some((k) => Array.isArray(item[k])) ? item : null;
  const videoSources = videoObj ? [videoObj, item] : [item];
  // Identifiant de la vidéo : champ dédié, sinon tiré de son adresse. Dans une ligne à plat, « id » et « url »
  // peuvent désigner le produit : on n'accepte qu'un identifiant au format YouTube.
  const rawUrl = str(first(videoSources, ['videoUrl', 'video_url', 'videoLink'])) ?? (videoObj ? str(first([videoObj], ['url', 'link'])) : null);
  const rawId = str(first(videoSources, ['videoId', 'video_id', 'videoID'])) ?? (videoObj ? str(videoObj.id) : null);
  const genericUrl = str(item.url);
  const id = parseVideoId(rawId) ?? parseVideoId(rawUrl) ?? parseVideoId(genericUrl);
  if (!id) return [];
  const url = rawUrl ?? (genericUrl && parseVideoId(genericUrl) ? genericUrl : null);
  const typeText = (str(first(videoSources, VIDEO_KEYS.type)) ?? '').toLowerCase();
  const duration = parseDuration(first(videoSources, VIDEO_KEYS.duration));
  let isShort = parseBool(first(videoSources, VIDEO_KEYS.isShort));
  if (isShort === null && typeText) isShort = typeText.includes('short') ? true : /video|long|regular|live/.test(typeText) ? false : null;
  if (isShort === null && url) isShort = /\/shorts\//.test(url) ? true : null;
  if (isShort === null && duration !== null) isShort = duration <= 60 ? true : duration > 180 ? false : null;
  const titleSources = videoObj ? [videoObj] : [];
  const video = {
    id,
    url: url && /^https?:\/\//.test(url) ? url : videoUrl(id, isShort),
    title: str(first(videoSources, ['videoTitle', 'video_title'])) ?? str(first(titleSources, ['title', 'name'])),
    publishedAt: parseDateValue(first(videoSources, VIDEO_KEYS.publishedAt)),
    views: parseCount(first(videoSources, ['viewCount', 'videoViews', 'view_count', 'viewsCount', 'numberOfViews'])) ?? (videoObj ? parseCount(videoObj.views) : parseCount(item.views)),
    isShort,
    thumbnail: str(first(videoSources, ['videoThumbnail', 'videoThumbnailUrl'])) ?? (videoObj ? str(first([videoObj], ['thumbnailUrl', 'thumbnail'])) : null) ?? videoThumbnail(id),
    channel: readChannel(videoSources, item),
  };

  // Produits : tableau dans la ligne (une ligne par vidéo), objet `product`, ou champs à plat (une ligne par produit).
  const products: ScrapedProduct[] = [];
  for (const key of PRODUCT_ARRAYS) {
    const list = item[key] ?? videoObj?.[key];
    if (Array.isArray(list)) for (const p of list) if (isObj(p)) products.push(...[readProduct(p)].filter((x): x is ScrapedProduct => x !== null));
  }
  if (!products.length && isObj(item.product)) {
    const p = readProduct(item.product);
    if (p) products.push(p);
  }
  if (!products.length) {
    // Une ligne par produit : tout ce qui n'est pas un champ de la vidéo ou de la chaîne. « title », « name », « url »
    // et « id » sont ceux du produit seulement si la vidéo a ses propres champs (videoTitle, video_url, video_id…).
    const videoHasTitle = Boolean(str(item.videoTitle) ?? str(item.video_title));
    const flat = readProduct(
      Object.fromEntries(
        Object.entries(item).filter(([k]) => {
          if (VIDEO_OR_CHANNEL_KEY.test(k)) return false;
          if (k === 'title' || k === 'name') return videoHasTitle;
          if (k === 'url' || k === 'link') return Boolean(rawUrl) && !parseVideoId(str(item[k]));
          if (k === 'id') return Boolean(rawId);
          if (k === 'thumbnail' || k === 'thumbnailUrl' || k === 'views' || k === 'date' || k === 'type') return false;
          return true;
        }),
      ),
    );
    if (flat && (flat.price !== null || flat.merchant || flat.url)) products.push(flat);
  }
  return products.map((product) => ({ video, product }));
}

/** Lit toutes les lignes, compte celles qu'on n'a pas su lire. */
export function normalizeItems(items: unknown[]): { tags: ScrapedTag[]; skipped: number } {
  const tags: ScrapedTag[] = [];
  let skipped = 0;
  for (const item of items) {
    const out = normalizeItem(item);
    if (out.length) tags.push(...out);
    else skipped += 1;
  }
  return { tags, skipped };
}

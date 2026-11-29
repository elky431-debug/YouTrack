import { addDays, daysBetween } from '@/lib/dates';
import { parseChannelUrl } from '@/lib/youtube-urls';
import type { ScanState, ScrapedChannel, ScrapedProduct, ScrapedTag, ShoppingDataProvider } from './types';

/**
 * Données d'exemple (mode sans clé Apify) : chaînes, vidéos et produits fictifs, déterministes, toujours affichés avec
 * la mention « Données d'exemple ». Les produits sont sans marque et leurs liens ne mènent à aucun vrai produit.
 */

export const SAMPLE_PRODUCTS: Array<Omit<ScrapedProduct, 'externalId' | 'image' | 'category' | 'currency'> & { weight: number }> = [
  { title: 'Friteuse sans huile double panier 8 L', price: 129.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP001', weight: 10 },
  { title: 'Aspirateur balai sans fil anti-enchevêtrement', price: 199, merchant: 'SharkNinja', url: 'https://www.sharkninja.fr/exemple/aspirateur-balai', weight: 9 },
  { title: 'Mini projecteur portable 1080p', price: 89.9, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP002', weight: 8 },
  { title: 'Perceuse visseuse sans fil 18 V avec 2 batteries', price: 79.9, merchant: 'Leroy Merlin', url: 'https://www.leroymerlin.fr/produits/exemple-perceuse-90000001.html', weight: 7 },
  { title: 'Brosse soufflante 5 en 1', price: 59.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP003', weight: 8 },
  { title: 'Robot aspirateur laveur avec station', price: 349, merchant: 'Cdiscount', url: 'https://www.cdiscount.com/exemple/f-1100001-robotlaveur01.html', weight: 6 },
  { title: 'Écouteurs sans fil à réduction de bruit', price: 39.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP004', weight: 9 },
  { title: 'Blender chauffant 1,75 L', price: 99.99, merchant: 'SharkNinja', url: 'https://www.sharkninja.fr/exemple/blender-chauffant', weight: 5 },
  { title: 'Pistolet de massage 6 têtes', price: 49.9, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP005', weight: 7 },
  { title: 'Lampe de bureau LED pliable', price: 24.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP006', weight: 4 },
  { title: 'Nettoyeur haute pression 150 bars', price: 159, merchant: 'Leroy Merlin', url: 'https://www.leroymerlin.fr/produits/exemple-nettoyeur-90000002.html', weight: 5 },
  { title: 'Machine à café grain avec broyeur', price: 279.99, merchant: 'Cdiscount', url: 'https://www.cdiscount.com/exemple/f-1100002-cafegrain01.html', weight: 4 },
  { title: 'Ring light 26 cm avec trépied', price: 22.9, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP007', weight: 6 },
  { title: 'Défroisseur vapeur portable', price: 34.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP008', weight: 5 },
  { title: 'Tapis de yoga antidérapant 6 mm', price: 19.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP009', weight: 3 },
  { title: 'Taille-haie sans fil 50 cm', price: 119, merchant: 'Leroy Merlin', url: 'https://www.leroymerlin.fr/produits/exemple-taille-haie-90000003.html', weight: 3 },
  { title: 'Caméra de surveillance Wi-Fi extérieure', price: 45.99, merchant: 'Cdiscount', url: 'https://www.cdiscount.com/exemple/f-1100003-camerawifi01.html', weight: 5 },
  { title: 'Organiseur de réfrigérateur lot de 8', price: 26.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP010', weight: 4 },
  { title: 'Sèche-cheveux ionique compact', price: 69.99, merchant: 'SharkNinja', url: 'https://www.sharkninja.fr/exemple/seche-cheveux', weight: 4 },
  { title: 'Arbre à chat 140 cm', price: 54.9, merchant: 'Cdiscount', url: 'https://www.cdiscount.com/exemple/f-1100004-arbrechat01.html', weight: 3 },
  { title: 'Clé à choc sans fil 300 Nm', price: 89, merchant: 'Leroy Merlin', url: 'https://www.leroymerlin.fr/produits/exemple-cle-choc-90000004.html', weight: 3 },
  { title: 'Dashcam avant arrière 4K', price: 74.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP011', weight: 4 },
  { title: 'Gourde isotherme 1 L', price: 17.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP012', weight: 2 },
  { title: 'Jeu de construction 1 200 pièces', price: 39.99, merchant: 'Cdiscount', url: 'https://www.cdiscount.com/exemple/f-1100005-construction01.html', weight: 3 },
  { title: 'Purificateur d’air filtre HEPA', price: 129, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP013', weight: 3 },
  { title: 'Batterie externe 20 000 mAh charge rapide', price: 29.99, merchant: 'Amazon', url: 'https://www.amazon.fr/dp/B0EXEMP014', weight: 5 },
  { title: 'Plancha électrique inox', price: 64.9, merchant: 'Cdiscount', url: 'https://www.cdiscount.com/exemple/f-1100006-plancha01.html', weight: 2 },
  { title: 'Kit d’étagères murales flottantes', price: 32.5, merchant: 'Leroy Merlin', url: 'https://www.leroymerlin.fr/produits/exemple-etageres-90000005.html', weight: 2 },
];

export const SAMPLE_CHANNELS: Array<{ handle: string; title: string; subscribers: number; shortsRatio: number; reach: number }> = [
  { handle: '@lestestsdelea', title: 'Les tests de Léa', subscribers: 48200, shortsRatio: 0.8, reach: 1.4 },
  { handle: '@bricolomalin', title: 'Bricolo Malin', subscribers: 126000, shortsRatio: 0.4, reach: 2 },
  { handle: '@maisonfutee', title: 'Maison Futée', subscribers: 23400, shortsRatio: 0.9, reach: 0.9 },
  { handle: '@techapetitprix', title: 'Tech à petit prix', subscribers: 87500, shortsRatio: 0.6, reach: 1.6 },
  { handle: '@cuisineexpress', title: 'Cuisine Express', subscribers: 15600, shortsRatio: 1, reach: 0.7 },
  { handle: '@lesbonsplansdenico', title: 'Les bons plans de Nico', subscribers: 61000, shortsRatio: 0.7, reach: 1.2 },
  { handle: '@deballagefr', title: 'Déballage FR', subscribers: 9800, shortsRatio: 1, reach: 0.6 },
  { handle: '@beautetestee', title: 'Beauté testée', subscribers: 34000, shortsRatio: 0.85, reach: 1 },
  { handle: '@garageduweekend', title: 'Le garage du week-end', subscribers: 52300, shortsRatio: 0.3, reach: 1.1 },
  { handle: '@astucesdumaison', title: 'Astuces du quotidien', subscribers: 4100, shortsRatio: 1, reach: 0.5 },
  { handle: '@jardinfacile', title: 'Jardin facile', subscribers: 19700, shortsRatio: 0.5, reach: 0.7 },
  { handle: '@gadgetsdusoir', title: 'Gadgets du soir', subscribers: 7200, shortsRatio: 1, reach: 0.8 },
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function rng(seed: string): () => number {
  let a = hash(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function fakeId(seed: string, length: number): string {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < length; i++) out += ID_CHARS[Math.floor(r() * ID_CHARS.length)];
  return out;
}

export function sampleChannelId(handle: string): string {
  return `UC${fakeId(`chaine:${handle.toLowerCase()}`, 22)}`;
}

function pickWeighted<T extends { weight: number }>(items: T[], r: () => number): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let x = r() * total;
  for (const item of items) {
    x -= item.weight;
    if (x <= 0) return item;
  }
  return items[items.length - 1];
}

const HOOKS = ['Je teste', 'Ça vaut le coup ?', 'Mon avis honnête sur', 'Le meilleur rapport qualité-prix :', 'Arrêtez tout :', 'Test complet :', 'Je l’ai acheté pour vous :'];

/** Vues d'une vidéo `age` jours après sa publication : montée rapide puis plateau. */
export function viewsAtAge(finalViews: number, age: number): number {
  if (age < 0) return 0;
  return Math.round(finalViews * (1 - Math.exp(-(age + 1) / 6)));
}

export interface SampleVideo {
  tag: ScrapedTag[];
  publishedDay: string;
  /** Vues à terme (le plateau de la courbe). */
  plateau: number;
}

/**
 * Vidéos d'exemple d'une chaîne : `count` vidéos réparties sur les `spanDays` derniers jours, 1 à 3 produits chacune.
 */
export function sampleVideosForChannel(input: { url: string; handle?: string | null; title?: string | null }, today: string, count = 14, spanDays = 60): SampleVideo[] {
  const ref = parseChannelUrl(input.url);
  const handle = input.handle ?? (ref?.kind === 'handle' ? ref.handle : `@${(ref?.kind === 'legacy' ? ref.name : 'chaine').toLowerCase()}`);
  const known = SAMPLE_CHANNELS.find((c) => c.handle.toLowerCase() === handle.toLowerCase());
  const r = rng(`videos:${handle.toLowerCase()}`);
  const channel: ScrapedChannel = {
    id: ref?.kind === 'id' ? ref.id : sampleChannelId(handle),
    handle,
    title: input.title ?? known?.title ?? handle.replace(/^@/, ''),
    url: ref?.url ?? `https://www.youtube.com/${handle}`,
    subscribers: known?.subscribers ?? Math.round(2000 + r() * 60000),
    thumbnail: null,
  };
  const reach = known?.reach ?? 0.5 + r();
  const shortsRatio = known?.shortsRatio ?? 0.7;
  const out: SampleVideo[] = [];
  for (let i = 0; i < count; i++) {
    const age = Math.floor(r() * spanDays);
    const publishedDay = addDays(today, -age);
    const isShort = r() < shortsRatio;
    const products: ScrapedProduct[] = [];
    const n = 1 + Math.floor(r() * (isShort ? 2 : 3));
    for (let k = 0; k < n; k++) {
      const p = pickWeighted(SAMPLE_PRODUCTS, r);
      if (products.some((x) => x.url === p.url)) continue;
      products.push({ externalId: null, title: p.title, price: p.price, currency: 'EUR', merchant: p.merchant, url: p.url, image: null, category: null });
    }
    const main = SAMPLE_PRODUCTS.find((p) => p.url === products[0].url)!;
    const plateau = Math.round((isShort ? 9000 : 4000) * reach * (0.3 + r() * 1.7) * (0.5 + main.weight / 5));
    const id = fakeId(`video:${handle}:${i}`, 11);
    const title = `${HOOKS[Math.floor(r() * HOOKS.length)]} ${products[0].title.toLowerCase()}`;
    const views = viewsAtAge(plateau, daysBetween(publishedDay, today));
    const video = {
      id,
      url: isShort ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
      title: title.charAt(0).toUpperCase() + title.slice(1),
      publishedAt: `${publishedDay}T${String(8 + Math.floor(r() * 12)).padStart(2, '0')}:00:00Z`,
      views,
      isShort,
      thumbnail: null,
      channel,
    };
    out.push({ tag: products.map((product) => ({ video, product })), publishedDay, plateau });
  }
  return out;
}

/** Fournisseur d'exemple : le passage se termine tout de suite, avec les vues du jour. */
export class SampleProvider implements ShoppingDataProvider {
  readonly name = 'exemple' as const;

  constructor(private readonly today: () => string) {}

  async startScan(channelUrls: string[]): Promise<string> {
    return `exemple:${Buffer.from(JSON.stringify(channelUrls)).toString('base64url')}`;
  }

  async getScan(runId: string): Promise<ScanState> {
    const urls = JSON.parse(Buffer.from(runId.replace(/^exemple:/, ''), 'base64url').toString('utf8')) as string[];
    const tags = urls.flatMap((url) => sampleVideosForChannel({ url }, this.today()).flatMap((v) => v.tag));
    return { status: 'termine', tags, skipped: 0, costUsd: 0 };
  }
}

/** Adresses des produits d'exemple : c'est à elles qu'on reconnaît les données d'exemple dans une base. */
export const SAMPLE_PRODUCT_URLS = new Set(SAMPLE_PRODUCTS.map((p) => p.url));

/** La base contient-elle des données d'exemple (seed ou espion sans Apify) ? */
export function hasSampleData(catalog: { products: Array<{ url: string | null }> }): boolean {
  return catalog.products.some((p) => p.url !== null && SAMPLE_PRODUCT_URLS.has(p.url));
}

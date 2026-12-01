import { isAllowedImageHost } from '@/config/image-hosts.mjs';
import { getCommissionRates, type CommissionRates } from '@/lib/commission';
import { hasSampleData } from '@/lib/data/sample';
import { dayOf } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { Catalog } from '@/lib/db/types';
import type { Locale } from '@/lib/db/types';
import type { Market } from '@/lib/markets';
import { rankProducts, type RankedProduct } from '@/lib/ranking';
import { getFlagRules, isPromotionBanned, type FlagRules } from '@/lib/sensitive';
import illustrations from './landing-cards-illustrations.json';

/**
 * Cartes produits qui défilent derrière la vidéo de l'accueil (même décor que Tracktout, `DECISIONS.md` 82-83).
 *  - De vrais produits Tagtout du marché, lus en base côté serveur (aucun appel payant) : classés par vues des 7 derniers
 *    jours, le top 5 retiré (réservé aux abonnés, comme Tracktout), seulement avec une photo d'un domaine autorisé, des
 *    vues sur la semaine et sans promotion interdite en France, catégories mélangées.
 *  - Moins de 18 produits (base vide, données d'exemple) : les 36 photos de produits des cartes de Tracktout, copiées dans
 *    `public/landing/produits/`, en cartes d'illustration sans aucun chiffre, signalées sous la section. Jamais de
 *    donnée d'exemple présentée comme réelle.
 */
export interface LandingCard {
  id: string;
  name: Record<Locale, string>;
  image: string;
  category: string | null;
  price: number | null;
  currency: string | null;
  /** Vues gagnées sur 7 jours par les vidéos qui taguent le produit. */
  views7: number | null;
  /** Gain estimé pour une vente (prix × taux de la catégorie), toujours affiché avec « ≈ ». */
  gain: number | null;
}

export interface LandingCards {
  source: 'catalogue' | 'illustration';
  cards: LandingCard[];
}

export const LANDING_SKIP = 5;
export const LANDING_COUNT = 36;
/** En dessous, la sélection est jugée trop maigre : cartes d'illustration. */
export const LANDING_MIN = 18;

export const ILLUSTRATION_CARDS: LandingCard[] = (illustrations as Array<{ id: string; image: string; category: string; name: Record<Locale, string> }>).map((x) => ({
  id: x.id,
  name: x.name,
  image: x.image,
  category: x.category,
  price: null,
  currency: null,
  views7: null,
  gain: null,
}));

export function hasValidImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && isAllowedImageHost(parsed.hostname);
  } catch {
    return false;
  }
}

/** Une catégorie après l'autre (dans l'ordre du classement à l'intérieur de chaque catégorie). */
export function mixCategories<T extends { category: string | null }>(items: T[]): T[] {
  const byCategory = new Map<string, T[]>();
  for (const item of items) byCategory.set(item.category ?? '', [...(byCategory.get(item.category ?? '') ?? []), item]);
  const queues = [...byCategory.values()];
  const mixed: T[] = [];
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) mixed.push(q.shift()!);
  return mixed;
}

function toCard(r: RankedProduct): LandingCard {
  return {
    id: r.product.id,
    name: { fr: r.product.title, en: r.product.title },
    image: r.product.image_url!,
    category: r.product.category,
    price: r.product.price,
    currency: r.product.currency,
    views7: r.periodViews,
    gain: r.gain?.amount ?? null,
  };
}

/** Candidats du marché : top 5 retiré AVANT tout filtre (c'est le top 5 des abonnés), puis photo valide et vues sur 7 jours. */
export function pickLandingCards(
  catalog: Catalog,
  market: Market,
  options: { today: string; rates?: CommissionRates; flags?: FlagRules | null; count?: number },
): LandingCard[] {
  if (hasSampleData(catalog)) return [];
  const exclude = options.flags ? (p: Catalog['products'][number]) => isPromotionBanned(p, market, options.flags!) : undefined;
  const ranked = rankProducts(catalog, { period: 7, format: 'tous', sort: 'vues', rates: options.rates, exclude }, options.today);
  const rest = ranked.slice(LANDING_SKIP).filter((r) => r.periodViews > 0 && hasValidImageUrl(r.product.image_url)).map(toCard);
  return mixCategories(rest).slice(0, options.count ?? LANDING_COUNT);
}

/** L'image répond vraiment (HEAD, 3 s au plus) et c'est une image. */
async function imageResponds(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(3000), cache: 'no-store' });
    return response.ok && (response.headers.get('content-type') ?? '').startsWith('image/');
  } catch {
    return false;
  }
}

export async function loadLandingCards(
  repo: Repo,
  catalog: Catalog,
  market: Market,
  now: Date = new Date(),
  check: (url: string) => Promise<boolean> = imageResponds,
): Promise<LandingCards> {
  try {
    const [rates, flags] = await Promise.all([getCommissionRates(repo, market), market === 'FR' ? getFlagRules(repo) : Promise.resolve(null)]);
    const candidates = pickLandingCards(catalog, market, { today: dayOf(now.toISOString())!, rates, flags, count: LANDING_COUNT + 12 });
    if (candidates.length >= LANDING_MIN) {
      const ok = await Promise.all(candidates.map((c) => check(c.image)));
      const cards = candidates.filter((_, i) => ok[i]).slice(0, LANDING_COUNT);
      if (cards.length >= LANDING_MIN) return { source: 'catalogue', cards };
    }
  } catch (error) {
    console.warn('[accueil] cartes produits', error instanceof Error ? error.message : error);
  }
  return { source: 'illustration', cards: ILLUSTRATION_CARDS };
}

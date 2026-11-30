import { CATEGORIES, isCategory, type Category } from '@/lib/categories';
import type { Repo } from '@/lib/db';
import type { Product } from '@/lib/db/types';
import { DEFAULT_MARKET, marketSuffix, type Market } from '@/lib/markets';

/**
 * Gain estimé par vente = prix × taux de commission, par pays (Amazon.fr pour la France, Amazon.com pour les
 * États-Unis). Le taux vient d'abord d'un rayon particulier du barème reconnu dans le rayon Amazon ou le titre (cartes
 * cadeaux, consoles, épicerie, livres…), sinon de la catégorie Tagtout du produit. Une estimation : le taux réel de
 * chaque produit s'affiche dans YouTube Studio. Taux en pour cent, modifiables dans l'admin (réglage `commission:bareme`,
 * suffixe `:US`). Aucun appel payant.
 */

/** Rayons du barème plus fins que les catégories Tagtout, essayés dans cet ordre avant la catégorie. */
export const SPECIAL_RATES = [
  'Cartes cadeaux',
  'Consoles et jeux vidéo',
  'Épicerie',
  'Gros électroménager',
  'Kindle',
  'Livres',
  'Musique (CD, vinyles)',
  'Luxe',
  'Handmade',
  'Bagages',
  'Bijoux',
  'Informatique',
] as const;
export type SpecialRate = (typeof SPECIAL_RATES)[number];
export type RateKey = Category | SpecialRate;
export const RATE_KEYS: RateKey[] = [...CATEGORIES, ...SPECIAL_RATES];
export type CommissionRates = Record<RateKey, number>;

/**
 * Reconnaissance des rayons particuliers : rayon Amazon (Nexscope, en français ou en anglais) ou mots du titre.
 * `categories` : le titre ne compte que pour ces catégories Tagtout (« collier » est un bijou en Mode, pas en Animaux).
 */
const SPECIAL_RULES: Record<SpecialRate, { rayon: RegExp; title?: RegExp; categories?: Category[] }> = {
  'Cartes cadeaux': { rayon: /^(cartes? cadeaux?|gift cards?)/, title: /\b(cartes? cadeaux?|e-?cartes? cadeaux?|gift ?cards?)\b/ },
  'Consoles et jeux vidéo': {
    rayon: /^(jeux video|video games)/,
    title: /\b(consoles? de jeux?|ps5|playstation ?5|xbox series|nintendo switch|steam deck|game console|gaming console)\b/,
  },
  Épicerie: { rayon: /^(epicerie|grocery)/ },
  'Gros électroménager': {
    rayon: /^(gros electromenager|appliances)/,
    title: /\b(lave-linge|lave-vaisselle|seche-linge|refrigerateur|frigo americain|congelateur|cave a vin|four encastrable|washing machine|dishwasher|tumble dryer|refrigerator|chest freezer|upright freezer)\b/,
  },
  Kindle: { rayon: /^kindle/, title: /\bkindle\b/ },
  Livres: { rayon: /^(livres|books)/, title: /\b(broche|relie|livre de poche|paperback|hardcover)\b/ },
  'Musique (CD, vinyles)': { rayon: /^(musique|cd et vinyles|cds? (&|and) vinyl|digital music)/, title: /\b(vinyles?|vinyl|cd album)\b/ },
  Luxe: { rayon: /^(luxe|luxury)/ },
  Handmade: { rayon: /^handmade/ },
  Bagages: { rayon: /^(bagages|luggage)/, title: /\b(valises?|bagages? cabine|suitcases?|carry-on luggage)\b/ },
  Bijoux: {
    rayon: /^(bijoux|jewelry|jewellery)/,
    title: /\b(bijoux?|bagues?|colliers?|pendentifs?|boucles d'oreilles|necklaces?|earrings|pendants?|jewelry|jewellery)\b/,
    categories: ['Mode', 'Autre'],
  },
  Informatique: {
    rayon: /^(informatique|computers)/,
    title: /\b(ordinateur|pc portable|pc gamer|laptop|macbook|chromebook|disque dur|ssd|carte graphique|graphics card|ecran pc|computer monitor)\b/,
  },
};

/**
 * Taux de départ.
 * - France : barème officiel de Partenaires Amazon (6 % mode, vêtements et accessoires, luxe, chaussures, sacs,
 *   montres ; 5 % livres, meubles, maison, bricolage, bijoux, Kindle, cuisine, musique, outils, handmade ; 4 % beauté,
 *   bagages, soins personnels, sport et fitness ; 2,5 % gros électroménager, électronique mobile et grand public ; 1 %
 *   épicerie, consoles de jeux vidéo ; 0 % cartes cadeaux ; 3 % toutes les autres catégories).
 * - États-Unis : barème standard Amazon Associates (Kitchen, Automotive et Physical Books 4,5 % ; Home, Home
 *   Improvement, Lawn & Garden, Beauty, Toys, Baby, Pets, Sports, Headphones 3 % ; Apparel, Jewelry, Luggage, Kindle
 *   devices 4 % ; PC 2,5 % ; Health & Personal Care, Grocery, Video Games & Consoles 1 % ; Gift Cards 0 % ; Physical
 *   Music, Handmade 5 % ; Luxury Beauty 10 % ; autres 4 %).
 */
export const DEFAULT_COMMISSION_RATES: Record<Market, CommissionRates> = {
  FR: {
    Cuisine: 5,
    Maison: 5,
    Bricolage: 5,
    Jardin: 3,
    Beauté: 4,
    Santé: 4,
    'High-tech': 2.5,
    Mode: 6,
    Sport: 4,
    Enfants: 3,
    Animaux: 3,
    Auto: 3,
    Autre: 3,
    'Cartes cadeaux': 0,
    'Consoles et jeux vidéo': 1,
    Épicerie: 1,
    'Gros électroménager': 2.5,
    Kindle: 5,
    Livres: 5,
    'Musique (CD, vinyles)': 5,
    Luxe: 6,
    Handmade: 5,
    Bagages: 4,
    Bijoux: 5,
    Informatique: 3,
  },
  US: {
    Cuisine: 4.5,
    Maison: 3,
    Bricolage: 3,
    Jardin: 3,
    Beauté: 3,
    Santé: 1,
    'High-tech': 3,
    Mode: 4,
    Sport: 3,
    Enfants: 3,
    Animaux: 3,
    Auto: 4.5,
    Autre: 4,
    'Cartes cadeaux': 0,
    'Consoles et jeux vidéo': 1,
    Épicerie: 1,
    'Gros électroménager': 3,
    Kindle: 4,
    Livres: 4.5,
    'Musique (CD, vinyles)': 5,
    Luxe: 10,
    Handmade: 5,
    Bagages: 4,
    Bijoux: 4,
    Informatique: 2.5,
  },
};

export const MAX_RATE = 50;
/**
 * Réglage : seulement les taux modifiés dans l'admin (écarts au barème de départ), pour qu'un barème de départ mis à
 * jour s'applique tout seul. Nouveau nom au passage au barème officiel d'Amazon.fr (l'ancien réglage gardait toute la
 * table, anciens taux compris).
 */
const KEY = (market: Market) => `commission:bareme${marketSuffix(market)}`;

/** « 4,5 », « 4.5 % » → 4,5 ; null si illisible ou hors de 0 à 50 %. */
export function parseRate(raw: unknown): number | null {
  const s = String(raw ?? '').replace(/[%\s]/g, '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= MAX_RATE ? Math.round(n * 100) / 100 : null;
}

/** Taux enregistrés complétés par les taux de départ (une ligne sans taux valable garde celui de départ). */
export function mergeRates(stored: unknown, market: Market = DEFAULT_MARKET): CommissionRates {
  const base = { ...DEFAULT_COMMISSION_RATES[market] };
  if (!stored || typeof stored !== 'object') return base;
  for (const k of RATE_KEYS) {
    const v = parseRate((stored as Record<string, unknown>)[k]);
    if (v !== null) base[k] = v;
  }
  return base;
}

export async function getCommissionRates(repo: Repo, market: Market = DEFAULT_MARKET): Promise<CommissionRates> {
  return mergeRates(await repo.getSetting(KEY(market)), market);
}

export async function setCommissionRates(repo: Repo, market: Market, rates: Partial<Record<RateKey, number>>): Promise<CommissionRates> {
  const next = mergeRates({ ...(await getCommissionRates(repo, market)), ...rates }, market);
  const defaults = DEFAULT_COMMISSION_RATES[market];
  await repo.setSetting(KEY(market), Object.fromEntries(RATE_KEYS.filter((k) => next[k] !== defaults[k]).map((k) => [k, next[k]])));
  return next;
}

function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'");
}

/** Ligne du barème qui s'applique au produit : rayon particulier reconnu, sinon sa catégorie Tagtout (« Autre » à défaut). */
export function rateKeyFor(product: Pick<Product, 'title' | 'category' | 'marketplace_category'>): RateKey {
  const category: Category = isCategory(product.category) ? product.category : 'Autre';
  const rayon = plain(product.marketplace_category ?? '').trim();
  const title = plain(product.title ?? '');
  for (const key of SPECIAL_RATES) {
    const rule = SPECIAL_RULES[key];
    if (rayon && rule.rayon.test(rayon)) return key;
    if (rule.title && (!rule.categories || rule.categories.includes(category)) && rule.title.test(title)) return key;
  }
  return category;
}

export interface GainEstimate {
  /** Gain estimé pour une vente, dans la devise du produit. */
  amount: number;
  /** Taux appliqué, en pour cent. */
  rate: number;
  /** Ligne du barème appliquée (catégorie Tagtout ou rayon particulier). */
  basis: RateKey;
}

/** Prix × taux ; null sans prix connu. Pur : testé. */
export function estimateGainPerSale(product: Pick<Product, 'price' | 'category' | 'title' | 'marketplace_category'>, rates: CommissionRates): GainEstimate | null {
  if (product.price === null || !(product.price > 0)) return null;
  const basis = rateKeyFor(product);
  const rate = rates[basis];
  return { amount: Math.round(product.price * rate) / 100, rate, basis };
}

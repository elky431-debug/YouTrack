import { addDays, parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { ChannelCandidate } from '@/lib/db/types';
import { fetchChannels, isYoutubeConfigured, SEARCH_UNITS, searchVideos } from '@/lib/data/youtube';
import { env } from '@/lib/env';
import { NICHES, type Niche } from '@/lib/competitors';
import { DEFAULT_MARKET, MARKET_INFO, marketSuffix, type Market } from '@/lib/markets';

/**
 * Découverte de chaînes (gratuite) : recherche YouTube Data par mots-clés (100 unités par recherche, dans la limite de
 * `YOUTUBE_SEARCH_DAILY_UNITS`, commune aux deux marchés). Les chaînes trouvées, absentes de la base, vont dans la liste
 * « candidates » de l'admin, rangées dans leur marché : jamais directement dans le scan Apify.
 * France : mots-clés français par niche. États-Unis : recherches de départ en anglais, puis par niche ; 100 candidates
 * au plus (liste de départ du test US).
 */

/** Mots-clés français par niche : ce que tapent les créateurs qui testent et taguent des produits. */
export const NICHE_KEYWORDS: Record<Niche, string[]> = {
  Cuisine: ['test air fryer', 'ustensiles cuisine amazon', 'robot cuisine test', 'gadgets cuisine'],
  Maison: ['pépites amazon maison', 'aspirateur robot test', 'rangement maison amazon', 'haul maison'],
  Bricolage: ['test outil bricolage', 'perceuse visseuse test', 'leroy merlin nouveautés', 'outils amazon bricolage'],
  Jardin: ['jardin amazon pépites', 'test tondeuse', 'aménagement jardin petit budget', 'outils jardin test'],
  Beauté: ['routine skincare', 'test maquillage', 'favoris beauté', 'haul beauté'],
  Santé: ['pistolet de massage test', 'brosse à dents électrique test', 'bien-être gadgets', 'santé produits amazon'],
  'High-tech': ['test écouteurs bluetooth', 'gadgets tech amazon', 'meilleur smartphone', 'unboxing high-tech'],
  Mode: ['haul vêtements', 'try on haul', 'tenues petit budget', 'sneakers test'],
  Sport: ['matériel musculation maison', 'test vélo électrique', 'équipement running', 'fitness amazon'],
  Enfants: ['jouets avis', 'indispensables bébé', 'idée cadeau enfant', 'test poussette'],
  Animaux: ['accessoires chien amazon', 'test croquettes', 'gadgets chat', 'indispensables chiot'],
  Auto: ['accessoires voiture amazon', 'test dashcam', 'nettoyage voiture produits', 'gadgets voiture'],
};

/** Mots-clés anglais par niche (marché US). */
export const NICHE_KEYWORDS_US: Record<Niche, string[]> = {
  Cuisine: ['best air fryer', 'kitchen gadgets review', 'amazon kitchen finds', 'cookware review'],
  Maison: ['amazon home finds', 'best robot vacuum', 'home organization amazon', 'cleaning gadgets review'],
  Bricolage: ['best power tools', 'cordless drill review', 'home depot tools review', 'diy tools amazon'],
  Jardin: ['garden gadgets amazon', 'best lawn mower', 'backyard finds', 'gardening tools review'],
  Beauté: ['skincare routine favorites', 'makeup review', 'beauty favorites', 'hair tools review'],
  Santé: ['massage gun review', 'electric toothbrush review', 'wellness gadgets', 'health products amazon'],
  'High-tech': ['tech gadgets', 'best wireless earbuds', 'tech unboxing', 'amazon tech finds'],
  Mode: ['clothing haul', 'try on haul', 'amazon fashion finds', 'sneaker review'],
  Sport: ['home gym equipment', 'fitness gadgets amazon', 'running gear review', 'best e-bike'],
  Enfants: ['toy review', 'baby must haves', 'gift ideas for kids', 'stroller review'],
  Animaux: ['dog products amazon', 'cat gadgets', 'pet must haves', 'best dog toys'],
  Auto: ['car accessories amazon', 'dash cam review', 'car cleaning products', 'car gadgets'],
};

/** Recherches de départ du marché US (liste donnée le 30 novembre 2026), avant les mots-clés par niche. */
export const US_STARTER_KEYWORDS = ['amazon finds', 'amazon must haves', 'product review', 'best air fryer', 'tech gadgets'];
/** Liste de départ US : 100 chaînes candidates au plus. */
export const US_CANDIDATES_MAX = 100;

/** Seuil du programme YouTube Shopping (France et États-Unis). */
export const MIN_SUBSCRIBERS = 500;
/** Un mot-clé n'est pas recherché deux fois en 7 jours. */
const KEYWORD_COOLDOWN_DAYS = 7;
/** Le quota YouTube repart à minuit, heure du Pacifique. */
function pacificDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
const UNITS_KEY = (now: Date) => `youtube:unites_recherche:${pacificDay(now)}`;
const KEYWORD_KEY = (k: string, m: Market) => `decouverte:mot${marketSuffix(m)}:${k}`;
const DAILY_KEY = (day: string) => `decouverte:jour:${day}`;

export async function searchUnitsToday(repo: Repo, now = new Date()): Promise<number> {
  const n = Number(await repo.getSetting(UNITS_KEY(now)));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Recherches encore possibles aujourd'hui dans la part du quota réservée à la découverte. */
export async function searchesLeft(repo: Repo, now = new Date()): Promise<number> {
  return Math.max(0, Math.floor((env.youtubeSearchDailyUnits - (await searchUnitsToday(repo, now))) / SEARCH_UNITS));
}

export interface DiscoverResult {
  searches: number;
  found: number;
  added: number;
  keywords: string[];
  message?: string;
}

export interface KeywordPick {
  niche: Niche | null;
  keyword: string;
}

/**
 * Mots-clés à chercher, par priorité : la niche demandée, sinon les niches des abonnés (les plus choisies d'abord), puis
 * les autres ; aux États-Unis, les recherches de départ d'abord. Jamais un mot-clé cherché depuis moins de 7 jours.
 * Pur sur ses entrées : testé.
 */
export function pickKeywords(options: {
  niche?: Niche;
  nicheCounts: Map<string, number>;
  lastSearched: Map<string, string>;
  today: string;
  max: number;
  market?: Market;
}): KeywordPick[] {
  const market = options.market ?? DEFAULT_MARKET;
  const table = market === 'US' ? NICHE_KEYWORDS_US : NICHE_KEYWORDS;
  const limit = addDays(options.today, -KEYWORD_COOLDOWN_DAYS);
  const fresh = (k: string) => {
    const last = options.lastSearched.get(k);
    return !last || last <= limit;
  };
  const out: KeywordPick[] = [];
  if (market === 'US' && !options.niche) {
    for (const keyword of US_STARTER_KEYWORDS) {
      if (out.length >= options.max) return out;
      if (fresh(keyword)) out.push({ niche: null, keyword });
    }
  }
  const niches = options.niche
    ? [options.niche]
    : [...NICHES].sort((a, b) => (options.nicheCounts.get(b) ?? 0) - (options.nicheCounts.get(a) ?? 0) || NICHES.indexOf(a) - NICHES.indexOf(b));
  // Un mot-clé par niche à chaque tour, pour couvrir toutes les niches avant d'en approfondir une.
  for (let round = 0; out.length < options.max && round < 4; round++) {
    for (const niche of niches) {
      const keyword = table[niche][round];
      if (!keyword || !fresh(keyword) || out.some((o) => o.keyword === keyword)) continue;
      out.push({ niche, keyword });
      if (out.length >= options.max) break;
    }
  }
  return out;
}

/** Chaîne retenue : du pays du marché ou sans pays déclaré, au moins 500 abonnés (ou nombre caché). Pur : testé. */
export function isCandidateChannel(c: { country: string | null; subscribers: number | null }, market: Market = DEFAULT_MARKET): boolean {
  return (c.country === null || c.country === MARKET_INFO[market].geo) && (c.subscribers === null || c.subscribers >= MIN_SUBSCRIBERS);
}

export async function discoverChannels(repo: Repo, options: { now?: Date; niche?: Niche; maxSearches?: number; market?: Market } = {}): Promise<DiscoverResult> {
  const now = options.now ?? new Date();
  const market = options.market ?? DEFAULT_MARKET;
  const info = MARKET_INFO[market];
  const result: DiscoverResult = { searches: 0, found: 0, added: 0, keywords: [] };
  if (!isYoutubeConfigured()) return { ...result, message: 'YOUTUBE_API_KEY absent : pas de découverte de chaînes.' };
  let room = Infinity;
  if (market === 'US') {
    room = US_CANDIDATES_MAX - (await repo.listCandidates({ market: 'US', limit: US_CANDIDATES_MAX + 1 })).length;
    if (room <= 0) return { ...result, message: `Liste de départ US complète (${US_CANDIDATES_MAX} chaînes candidates).` };
  }
  const left = Math.min(await searchesLeft(repo, now), options.maxSearches ?? Infinity);
  if (left <= 0) return { ...result, message: 'Part du quota YouTube réservée aux recherches épuisée aujourd’hui.' };

  const table = market === 'US' ? NICHE_KEYWORDS_US : NICHE_KEYWORDS;
  const keywords = [...new Set([...(market === 'US' ? US_STARTER_KEYWORDS : []), ...Object.values(table).flat()])];
  const lastSearched = new Map<string, string>();
  for (const k of keywords) {
    const v = await repo.getSetting(KEYWORD_KEY(k, market));
    if (typeof v === 'string') lastSearched.set(k, v);
  }
  const picks = pickKeywords({ niche: options.niche, nicheCounts: await repo.countNiches(), lastSearched, today: parisDay(now), max: left, market });
  if (!picks.length) return { ...result, message: 'Tous les mots-clés ont été cherchés ces 7 derniers jours.' };

  const known = new Set((await repo.listChannels()).map((c) => c.id));
  for (const c of await repo.listCandidates()) known.add(c.id);
  const found = new Map<string, KeywordPick>();
  const publishedAfter = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  for (const pick of picks) {
    let hits;
    try {
      hits = await searchVideos(pick.keyword, { publishedAfter, regionCode: info.geo, relevanceLanguage: info.language });
    } catch (error) {
      result.message = error instanceof Error ? error.message : String(error);
      break;
    }
    // Le quota est compté même si la recherche ne renvoie rien.
    await repo.setSetting(UNITS_KEY(now), (await searchUnitsToday(repo, now)) + SEARCH_UNITS);
    await repo.setSetting(KEYWORD_KEY(pick.keyword, market), parisDay(now));
    result.searches += 1;
    result.keywords.push(pick.keyword);
    for (const h of hits) if (!known.has(h.channelId) && !found.has(h.channelId)) found.set(h.channelId, pick);
  }
  result.found = found.size;
  if (!found.size) return result;

  // Détails des chaînes (1 unité pour 50) : pays et abonnés.
  const details = await fetchChannels([...found.keys()]).catch(() => []);
  const rows: Array<Omit<ChannelCandidate, 'status' | 'found_at' | 'decided_at'>> = details
    .filter((d) => isCandidateChannel(d, market))
    .slice(0, Number.isFinite(room) ? room : undefined)
    .map((d) => ({
      id: d.id,
      title: d.title,
      handle: d.handle,
      url: d.handle ? `https://www.youtube.com/${d.handle}` : `https://www.youtube.com/channel/${d.id}`,
      subscribers: d.subscribers,
      thumbnail_url: d.thumbnail,
      country: d.country,
      niche: found.get(d.id)?.niche ?? null,
      keyword: found.get(d.id)?.keyword ?? null,
      origin: 'recherche',
      market,
    }));
  result.added = await repo.addCandidates(rows, now.toISOString());
  return result;
}

/** Découverte quotidienne (tâche planifiée), à partir de 7 h (Paris) : France (6 recherches), puis États-Unis (4). */
export async function dailyDiscovery(repo: Repo, now = new Date()): Promise<DiscoverResult | null> {
  const day = parisDay(now);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(now));
  if (hour < 7 || (await repo.getSetting(DAILY_KEY(day)))) return null;
  await repo.setSetting(DAILY_KEY(day), now.toISOString());
  const fr = await discoverChannels(repo, { now, maxSearches: 6, market: 'FR' });
  const us = await discoverChannels(repo, { now, maxSearches: 4, market: 'US' });
  return {
    searches: fr.searches + us.searches,
    found: fr.found + us.found,
    added: fr.added + us.added,
    keywords: [...fr.keywords, ...us.keywords],
    message: [fr.message && `FR : ${fr.message}`, us.message && `US : ${us.message}`].filter(Boolean).join(' · ') || undefined,
  };
}

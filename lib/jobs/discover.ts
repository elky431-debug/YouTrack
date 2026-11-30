import { addDays, parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { ChannelCandidate } from '@/lib/db/types';
import { fetchChannels, isYoutubeConfigured, SEARCH_UNITS, searchVideos } from '@/lib/data/youtube';
import { env } from '@/lib/env';
import { NICHES, type Niche } from '@/lib/competitors';

/**
 * Découverte de chaînes (gratuite) : recherche YouTube Data par mots-clés de niche (100 unités par recherche, dans la
 * limite de `YOUTUBE_SEARCH_DAILY_UNITS`). Les chaînes françaises trouvées, absentes de la base, vont dans la liste
 * « candidates » de l'admin : jamais directement dans le scan Apify.
 */

/** Mots-clés par niche : ce que tapent les créateurs qui testent et taguent des produits. */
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

/** Seuil du programme YouTube Shopping en France. */
export const MIN_SUBSCRIBERS = 500;
/** Un mot-clé n'est pas recherché deux fois en 7 jours. */
const KEYWORD_COOLDOWN_DAYS = 7;
/** Le quota YouTube repart à minuit, heure du Pacifique. */
function pacificDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
const UNITS_KEY = (now: Date) => `youtube:unites_recherche:${pacificDay(now)}`;
const KEYWORD_KEY = (k: string) => `decouverte:mot:${k}`;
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

/**
 * Mots-clés à chercher, par priorité : la niche demandée, sinon les niches des abonnés (les plus choisies d'abord), puis
 * les autres ; jamais un mot-clé cherché depuis moins de 7 jours. Pur sur ses entrées : testé.
 */
export function pickKeywords(options: { niche?: Niche; nicheCounts: Map<string, number>; lastSearched: Map<string, string>; today: string; max: number }): Array<{ niche: Niche; keyword: string }> {
  const limit = addDays(options.today, -KEYWORD_COOLDOWN_DAYS);
  const niches = options.niche
    ? [options.niche]
    : [...NICHES].sort((a, b) => (options.nicheCounts.get(b) ?? 0) - (options.nicheCounts.get(a) ?? 0) || NICHES.indexOf(a) - NICHES.indexOf(b));
  const out: Array<{ niche: Niche; keyword: string }> = [];
  // Un mot-clé par niche à chaque tour, pour couvrir toutes les niches avant d'en approfondir une.
  for (let round = 0; out.length < options.max && round < 4; round++) {
    for (const niche of niches) {
      const keyword = NICHE_KEYWORDS[niche][round];
      if (!keyword) continue;
      const last = options.lastSearched.get(keyword);
      if (last && last > limit) continue;
      out.push({ niche, keyword });
      if (out.length >= options.max) break;
    }
  }
  return out;
}

/** Chaîne retenue : française ou sans pays déclaré, au moins 500 abonnés (ou nombre caché). Pur : testé. */
export function isCandidateChannel(c: { country: string | null; subscribers: number | null }): boolean {
  return (c.country === null || c.country === 'FR') && (c.subscribers === null || c.subscribers >= MIN_SUBSCRIBERS);
}

export async function discoverChannels(repo: Repo, options: { now?: Date; niche?: Niche; maxSearches?: number } = {}): Promise<DiscoverResult> {
  const now = options.now ?? new Date();
  const result: DiscoverResult = { searches: 0, found: 0, added: 0, keywords: [] };
  if (!isYoutubeConfigured()) return { ...result, message: 'YOUTUBE_API_KEY absent : pas de découverte de chaînes.' };
  const left = Math.min(await searchesLeft(repo, now), options.maxSearches ?? Infinity);
  if (left <= 0) return { ...result, message: 'Part du quota YouTube réservée aux recherches épuisée aujourd’hui.' };

  const keywords = Object.values(NICHE_KEYWORDS).flat();
  const lastSearched = new Map<string, string>();
  for (const k of keywords) {
    const v = await repo.getSetting(KEYWORD_KEY(k));
    if (typeof v === 'string') lastSearched.set(k, v);
  }
  const picks = pickKeywords({ niche: options.niche, nicheCounts: await repo.countNiches(), lastSearched, today: parisDay(now), max: left });
  if (!picks.length) return { ...result, message: 'Tous les mots-clés ont été cherchés ces 7 derniers jours.' };

  const known = new Set((await repo.listChannels()).map((c) => c.id));
  for (const c of await repo.listCandidates()) known.add(c.id);
  const found = new Map<string, { niche: Niche; keyword: string }>();
  const publishedAfter = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  for (const pick of picks) {
    let hits;
    try {
      hits = await searchVideos(pick.keyword, { publishedAfter });
    } catch (error) {
      result.message = error instanceof Error ? error.message : String(error);
      break;
    }
    // Le quota est compté même si la recherche ne renvoie rien.
    await repo.setSetting(UNITS_KEY(now), (await searchUnitsToday(repo, now)) + SEARCH_UNITS);
    await repo.setSetting(KEYWORD_KEY(pick.keyword), parisDay(now));
    result.searches += 1;
    result.keywords.push(pick.keyword);
    for (const h of hits) if (!known.has(h.channelId) && !found.has(h.channelId)) found.set(h.channelId, pick);
  }
  result.found = found.size;
  if (!found.size) return result;

  // Détails des chaînes (1 unité pour 50) : pays et abonnés.
  const details = await fetchChannels([...found.keys()]).catch(() => []);
  const rows: Array<Omit<ChannelCandidate, 'status' | 'found_at' | 'decided_at'>> = details.filter(isCandidateChannel).map((d) => ({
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
  }));
  result.added = await repo.addCandidates(rows, now.toISOString());
  return result;
}

/** Découverte quotidienne (tâche planifiée) : une fois par jour à partir de 7 h (Paris), 10 recherches au plus. */
export async function dailyDiscovery(repo: Repo, now = new Date()): Promise<DiscoverResult | null> {
  const day = parisDay(now);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(now));
  if (hour < 7 || (await repo.getSetting(DAILY_KEY(day)))) return null;
  await repo.setSetting(DAILY_KEY(day), now.toISOString());
  return discoverChannels(repo, { now, maxSearches: 10 });
}

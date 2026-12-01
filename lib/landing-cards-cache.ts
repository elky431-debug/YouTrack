import { unstable_cache } from 'next/cache';
import { getCatalog } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import type { Market } from '@/lib/markets';
import { loadLandingCards } from './landing-cards';

/** Cartes qui défilent derrière la vidéo de l'accueil : relues en base au plus une fois par heure et par marché. */
export const getCachedLandingCards = unstable_cache(async (market: Market) => loadLandingCards(getRepo(), await getCatalog(market), market), ['accueil-cartes-video'], {
  revalidate: 3600,
});

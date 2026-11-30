import type { Locale, PaidPlanId, PlanId } from '@/lib/db/types';
import { DEFAULT_MARKET, MARKETS, type Market } from '@/lib/markets';

/**
 * Offres : un seul abonnement mensuel avec toutes les fonctionnalités, et une offre fondateur au prix gardé à vie,
 * limitée à 100 ventes PAR MARCHÉ. Prix TTC : France en euros, États-Unis en dollars (test, 30 novembre 2026).
 */
export interface PlanInfo {
  id: PaidPlanId;
  /** Nombre de ventes possibles par marché (null : illimité). */
  seats: number | null;
}

export const PLANS: Record<PaidPlanId, PlanInfo> = {
  tagtout: { id: 'tagtout', seats: null },
  fondateur: { id: 'fondateur', seats: 100 },
};

export interface Offer {
  plan: PaidPlanId;
  market: Market;
  priceCents: number;
  currency: 'EUR' | 'USD';
  /** Identifiant de l'offre chez Whop (champ `sku` de la variante), créée par `npm run whop:setup`. */
  sku: string;
}

export const OFFERS: Record<Market, Record<PaidPlanId, Offer>> = {
  FR: {
    tagtout: { plan: 'tagtout', market: 'FR', priceCents: 2490, currency: 'EUR', sku: 'tagtout_mensuel' },
    fondateur: { plan: 'fondateur', market: 'FR', priceCents: 1490, currency: 'EUR', sku: 'fondateur_mensuel' },
  },
  US: {
    tagtout: { plan: 'tagtout', market: 'US', priceCents: 2900, currency: 'USD', sku: 'tagtout_monthly_usd' },
    fondateur: { plan: 'fondateur', market: 'US', priceCents: 1700, currency: 'USD', sku: 'founder_monthly_usd' },
  },
};

export const PAID_PLANS = Object.keys(PLANS) as PaidPlanId[];
export const ALL_OFFERS: Offer[] = MARKETS.flatMap((m) => PAID_PLANS.map((p) => OFFERS[m][p]));

export function isPaidPlan(value: unknown): value is PaidPlanId {
  return typeof value === 'string' && value in PLANS;
}

export function hasAccess(plan: PlanId | null | undefined): boolean {
  return plan === 'tagtout' || plan === 'fondateur';
}

export function offerFor(plan: PaidPlanId, market: Market = DEFAULT_MARKET): Offer {
  return OFFERS[market][plan];
}

export function offerFromSku(sku: string | null | undefined): Offer | null {
  return ALL_OFFERS.find((o) => o.sku === sku) ?? null;
}

export function planFromSku(sku: string | null | undefined): PaidPlanId | null {
  return offerFromSku(sku)?.plan ?? null;
}

/** « 24,90 € » en français, « $29 » en anglais (montant entier sans décimales). */
export function formatOfferPrice(offer: Offer, locale: Locale = 'fr'): string {
  const amount = offer.priceCents / 100;
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fr-FR', {
    style: 'currency',
    currency: offer.currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })
    .format(amount)
    .replace(/ /g, ' ');
}

/** Prix d'une offre française (CGV, compte) : « 24,90 € ». */
export function formatPlanPrice(plan: PaidPlanId, market: Market = DEFAULT_MARKET, locale: Locale = 'fr'): string {
  return formatOfferPrice(offerFor(plan, market), locale);
}

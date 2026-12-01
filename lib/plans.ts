import type { Locale, PaidPlanId, PlanId } from '@/lib/db/types';
import { DEFAULT_MARKET, MARKETS, type Market } from '@/lib/markets';

/**
 * Offres mensuelles (prix TTC, France en euros, États-Unis en dollars) :
 *  - Créateur (`tagtout`, identifiant historique gardé pour les abonnements existants) : 34,99 € / 39,99 $ ;
 *  - Offre fondateur (`fondateur`) : le niveau Créateur au prix de lancement, gardé à vie, 100 ventes par marché ;
 *  - Pro (`pro`) : 57,99 € / 64,99 $ ;
 *  - Marque (`marque`) : 149 € / 169 $.
 * Ce que chaque niveau débloque : `lib/entitlements.ts`.
 */
export interface PlanInfo {
  id: PaidPlanId;
  /** Nombre de ventes possibles par marché (null : illimité). */
  seats: number | null;
}

export const PLANS: Record<PaidPlanId, PlanInfo> = {
  tagtout: { id: 'tagtout', seats: null },
  fondateur: { id: 'fondateur', seats: 100 },
  pro: { id: 'pro', seats: null },
  marque: { id: 'marque', seats: null },
};

export interface Offer {
  plan: PaidPlanId;
  market: Market;
  priceCents: number;
  currency: 'EUR' | 'USD';
  /** Identifiant de l'offre chez Whop (champ `sku` de la variante), créée ou mise à jour par `npm run whop:setup`. */
  sku: string;
}

export const OFFERS: Record<Market, Record<PaidPlanId, Offer>> = {
  FR: {
    tagtout: { plan: 'tagtout', market: 'FR', priceCents: 3499, currency: 'EUR', sku: 'tagtout_mensuel' },
    fondateur: { plan: 'fondateur', market: 'FR', priceCents: 1490, currency: 'EUR', sku: 'fondateur_mensuel' },
    pro: { plan: 'pro', market: 'FR', priceCents: 5799, currency: 'EUR', sku: 'pro_mensuel' },
    marque: { plan: 'marque', market: 'FR', priceCents: 14900, currency: 'EUR', sku: 'marque_mensuel' },
  },
  US: {
    tagtout: { plan: 'tagtout', market: 'US', priceCents: 3999, currency: 'USD', sku: 'tagtout_monthly_usd' },
    fondateur: { plan: 'fondateur', market: 'US', priceCents: 1700, currency: 'USD', sku: 'founder_monthly_usd' },
    pro: { plan: 'pro', market: 'US', priceCents: 6499, currency: 'USD', sku: 'pro_monthly_usd' },
    marque: { plan: 'marque', market: 'US', priceCents: 16900, currency: 'USD', sku: 'brand_monthly_usd' },
  },
};

export const PAID_PLANS = Object.keys(PLANS) as PaidPlanId[];
export const ALL_OFFERS: Offer[] = MARKETS.flatMap((m) => PAID_PLANS.map((p) => OFFERS[m][p]));

/** Ordre d'affichage et de priorité (le plus haut niveau l'emporte quand un compte a plusieurs abonnements). */
export const PLAN_PRIORITY: PaidPlanId[] = ['marque', 'pro', 'fondateur', 'tagtout'];

export function isPaidPlan(value: unknown): value is PaidPlanId {
  return typeof value === 'string' && value in PLANS;
}

export function hasAccess(plan: PlanId | null | undefined): boolean {
  return isPaidPlan(plan);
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

/** « 34,99 € » ou « 149 € » en français, « $39.99 » ou « $169 » en anglais. */
export function formatOfferPrice(offer: Offer, locale: Locale = 'fr'): string {
  const amount = offer.priceCents / 100;
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fr-FR', {
    style: 'currency',
    currency: offer.currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })
    .format(amount)
    .replace(/ /g, ' ');
}

/** Prix d'une offre (CGV, compte) : « 34,99 € ». */
export function formatPlanPrice(plan: PaidPlanId, market: Market = DEFAULT_MARKET, locale: Locale = 'fr'): string {
  return formatOfferPrice(offerFor(plan, market), locale);
}

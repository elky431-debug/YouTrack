import type { PaidPlanId, PlanId } from '@/lib/db/types';

/**
 * Offres (cahier des charges, à caler sur Tracktout : voir RAPPORT.md). Un seul abonnement mensuel, toutes les
 * fonctionnalités de la version 1. L'offre fondateur est réservée aux 100 premiers abonnés et garde son prix à vie.
 */
export interface PlanInfo {
  id: PaidPlanId;
  name: string;
  priceCents: number;
  /** Identifiant de l'offre chez Whop (champ `sku` de la variante), créée par `npm run whop:setup`. */
  sku: string;
  description: string;
  /** Nombre de ventes possibles (null : illimité). */
  seats: number | null;
}

export const PLANS: Record<PaidPlanId, PlanInfo> = {
  tagtout: {
    id: 'tagtout',
    name: 'Tagtout',
    priceCents: 2490,
    sku: 'tagtout_mensuel',
    description: 'Toutes les fonctionnalités : mes concurrents, espion de chaînes, produits gagnants, suivi des gains.',
    seats: null,
  },
  fondateur: {
    id: 'fondateur',
    name: 'Offre fondateur',
    priceCents: 1490,
    sku: 'fondateur_mensuel',
    description: 'Le même accès, à ce prix tant que tu restes abonné. Limitée aux 100 premières ventes.',
    seats: 100,
  },
};

export const PAID_PLANS = Object.keys(PLANS) as PaidPlanId[];

export function isPaidPlan(value: unknown): value is PaidPlanId {
  return typeof value === 'string' && value in PLANS;
}

export function hasAccess(plan: PlanId | null | undefined): boolean {
  return plan === 'tagtout' || plan === 'fondateur';
}

export function planFromSku(sku: string | null | undefined): PaidPlanId | null {
  return PAID_PLANS.find((p) => PLANS[p].sku === sku) ?? null;
}

export function formatPlanPrice(plan: PaidPlanId): string {
  return `${(PLANS[plan].priceCents / 100).toFixed(2).replace('.', ',')} €`;
}

import type { PlanId } from '@/lib/db/types';

/**
 * Droits par niveau d'offre, vérifiés côté serveur (pages, actions, routes d'export, résumé quotidien).
 *  - Créateur (offres `tagtout` et `fondateur`) : mes concurrents, produits gagnants, espion 3 analyses par jour, gains,
 *    alertes de concurrents.
 *  - Pro : en plus, alertes « produit qui décolle », générateur de scripts Short (30 par mois), espion 10 par jour,
 *    export CSV des listes, « Monétise tes anciennes vidéos » (1 nouvelle chaîne par jour).
 *  - Marque : tout le Pro, plus le radar marque et la recherche de créateurs.
 * Admin : Marque. Accès offert (FREE_ACCESS_EMAILS, formateurs) : Pro.
 */
export type Tier = 'createur' | 'pro' | 'marque';
export const TIERS: Tier[] = ['createur', 'pro', 'marque'];
const RANK: Record<Tier, number> = { createur: 1, pro: 2, marque: 3 };

export interface Limits {
  spyPerDay: number;
  scriptsPerMonth: number;
  csvExport: boolean;
  trendAlerts: boolean;
  brandRadar: boolean;
  creatorSearch: boolean;
  /** « Monétise tes anciennes vidéos » : nouvelles analyses de chaîne par jour (0 = non incluse). */
  oldVideosPerDay: number;
}

export const LIMITS: Record<Tier, Limits> = {
  createur: { spyPerDay: 3, scriptsPerMonth: 0, csvExport: false, trendAlerts: false, brandRadar: false, creatorSearch: false, oldVideosPerDay: 0 },
  pro: { spyPerDay: 10, scriptsPerMonth: 30, csvExport: true, trendAlerts: true, brandRadar: false, creatorSearch: false, oldVideosPerDay: 1 },
  marque: { spyPerDay: 10, scriptsPerMonth: 30, csvExport: true, trendAlerts: true, brandRadar: true, creatorSearch: true, oldVideosPerDay: 1 },
};

/** Niveau débloqué par une offre (null : aucun abonnement). */
export function tierOfPlan(plan: PlanId | null | undefined): Tier | null {
  if (plan === 'tagtout' || plan === 'fondateur') return 'createur';
  if (plan === 'pro') return 'pro';
  if (plan === 'marque') return 'marque';
  return null;
}

/** Niveau d'un compte : admin = Marque, accès offert = Pro au moins, sinon celui de son offre. Pur : testé. */
export function accountTier(input: { plan: PlanId | null | undefined; isAdmin?: boolean; freeAccess?: boolean }): Tier | null {
  if (input.isAdmin) return 'marque';
  const fromPlan = tierOfPlan(input.plan);
  if (input.freeAccess) return fromPlan && RANK[fromPlan] > RANK.pro ? fromPlan : 'pro';
  return fromPlan;
}

export function atLeast(tier: Tier | null | undefined, wanted: Tier): boolean {
  return Boolean(tier) && RANK[tier as Tier] >= RANK[wanted];
}

export function limitsOf(tier: Tier | null | undefined): Limits {
  return LIMITS[tier ?? 'createur'];
}

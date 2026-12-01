import { getRepo, type Repo } from '@/lib/db';
import type { PaidPlanId, PlanId, Profile, Subscription } from '@/lib/db/types';
import { isLocalLoginAllowed, isWhopConfigured } from '@/lib/env';
import { DEFAULT_MARKET, type Market } from '@/lib/markets';
import { PLAN_PRIORITY, PLANS } from '@/lib/plans';
import { BillingUnavailableError, createWhopCheckout, whopManageUrl, WHOP_ORDERS_URL, type MembershipChange } from './whop';

export { BillingUnavailableError } from './whop';

const LIVE = ['active', 'trialing', 'past_due'];

export class SeatsFullError extends Error {
  constructor() {
    super('Les 100 places de l’offre fondateur de ce marché sont prises.');
    this.name = 'SeatsFullError';
  }
}

/**
 * Places restantes d'une offre limitée (null : illimitée), par marché. L'offre fondateur est limitée à 100 VENTES dans
 * chaque marché : un abonnement résilié ne libère pas sa place.
 */
export async function remainingSeats(plan: PaidPlanId, market: Market = DEFAULT_MARKET, repo: Repo = getRepo()): Promise<number | null> {
  const seats = PLANS[plan].seats;
  if (seats === null) return null;
  return Math.max(0, seats - (await repo.countPlanSales(plan, market)));
}

/**
 * Plan du compte d'après ses abonnements en cours : le plus haut niveau l'emporte (Marque, puis Pro) ; au niveau
 * Créateur, l'offre fondateur l'emporte (même accès, prix gardé).
 */
export function planFromSubscriptions(subs: Subscription[]): PlanId {
  const live = subs.filter((s) => LIVE.includes(s.status));
  return PLAN_PRIORITY.find((p) => live.some((s) => s.plan === p)) ?? 'aucun';
}

/** Enregistre un abonnement (webhook Whop, paiement simulé, accès offert) et met à jour le plan du compte. */
export async function applySubscription(sub: Subscription, repo: Repo = getRepo()): Promise<PlanId> {
  await repo.upsertSubscription(sub);
  const plan = planFromSubscriptions(await repo.listSubscriptions(sub.user_id));
  await repo.setProfilePlan(sub.user_id, plan);
  return plan;
}

/** Webhook Whop : retrouve le compte (métadonnées, sinon e-mail) et applique l'abonnement. */
export async function applyMembershipChange(change: MembershipChange, repo: Repo = getRepo()): Promise<{ userId: string | null; plan: PlanId | null }> {
  let userId = change.userId && (await repo.getProfile(change.userId)) ? change.userId : null;
  if (!userId && change.email) userId = (await repo.findProfileByEmail(change.email))?.id ?? null;
  if (!userId) return { userId: null, plan: null };
  const now = new Date().toISOString();
  const plan = await applySubscription({ ...change.subscription, user_id: userId, created_at: now, updated_at: now }, repo);
  return { userId, plan };
}

/**
 * Ouvre le paiement : Whop si sa clé est là ; en local sans clé, paiement simulé (abonnement actif tout de suite) ;
 * sinon, paiement indisponible. L'offre fondateur est refusée une fois les 100 places prises.
 */
/** `waivedAt` : date de la renonciation au droit de rétractation (case cochée), obligatoire pour ouvrir un paiement. */
export async function startCheckout(
  profile: Profile,
  plan: PaidPlanId,
  siteUrl: string,
  consent: { waivedAt: string },
  market: Market = DEFAULT_MARKET,
  repo: Repo = getRepo(),
): Promise<string> {
  const left = await remainingSeats(plan, market, repo);
  if (left !== null && left <= 0) throw new SeatsFullError();
  if (isWhopConfigured()) return createWhopCheckout(profile, plan, market, siteUrl, consent.waivedAt);
  if (!isLocalLoginAllowed()) throw new BillingUnavailableError();
  const now = new Date();
  await applySubscription(
    {
      id: `simule_${profile.id}_${plan}_${market}`,
      user_id: profile.id,
      plan,
      market,
      status: 'active',
      provider: 'simule',
      current_period_end: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
      cancel_at_period_end: false,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    },
    repo,
  );
  return '/app?paiement=simule';
}

/** Adresse de gestion de l'abonnement (portail Whop), ou null s'il n'y en a pas. */
export async function manageSubscriptionUrl(userId: string, repo: Repo = getRepo()): Promise<string | null> {
  const subs = (await repo.listSubscriptions(userId)).filter((s) => LIVE.includes(s.status) && s.provider === 'whop');
  if (!subs.length) return null;
  return isWhopConfigured() ? whopManageUrl(subs[0].id) : WHOP_ORDERS_URL;
}

/** Simulé (local) : résiliation immédiate. */
export async function cancelSimulated(userId: string, repo: Repo = getRepo()): Promise<void> {
  for (const s of (await repo.listSubscriptions(userId)).filter((x) => x.provider === 'simule' && LIVE.includes(x.status))) {
    await applySubscription({ ...s, status: 'canceled', updated_at: new Date().toISOString() }, repo);
  }
}

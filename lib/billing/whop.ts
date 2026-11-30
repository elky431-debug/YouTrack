import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PaidPlanId, Profile, Subscription } from '@/lib/db/types';
import { env } from '@/lib/env';
import { DEFAULT_MARKET, isMarket, type Market } from '@/lib/markets';
import { ALL_OFFERS, offerFor, offerFromSku, PAID_PLANS, type Offer } from '@/lib/plans';

/**
 * Whop, comme Tracktout (API https://api.whop.com/api/v1, version 2026-11-16-2). Tout le code Whop vit ici.
 *  - Paiement : `POST /checkout_configurations` (variante + `metadata` {user_id, email, plan, renonciation_retractation} recopiées par Whop sur
 *    l'abonnement), puis redirection vers sa `purchase_url`.
 *  - Abonnement Whop = « membership » (`mem_…`) ; offre = « variant », retrouvée par son `sku` (`npm run whop:setup`).
 *  - Gestion (carte, factures, résiliation) : `manage_url` de l'abonnement.
 *  - Webhooks au format Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature` v1 HMAC-SHA256).
 *  - Affiliation à 30 % des formateurs : programme d'affiliation Whop, réglé dans le tableau de bord Whop (aucun code ici).
 */

export const WHOP_API_VERSION = '2026-11-16-2';
export const WHOP_WEBHOOK_EVENTS = ['membership.activated', 'membership.deactivated', 'membership.updated', 'membership.cancel_at_period_end_changed'] as const;
export const WHOP_ORDERS_URL = 'https://whop.com/@me/settings/orders/';
const TOLERANCE_SECONDS = 5 * 60;

type Loose = Record<string, unknown>;
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

let fetchImpl: FetchLike | null = null;
export function setWhopFetchForTests(f: FetchLike | null) {
  fetchImpl = f;
  variantCache = null;
  accountCache = null;
}

export class WhopApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'WhopApiError';
  }
}

export class BillingUnavailableError extends Error {
  constructor() {
    super('Le paiement n’est pas encore configuré.');
    this.name = 'BillingUnavailableError';
  }
}

/** Appel de l'API Whop. La clé n'apparaît jamais dans un message d'erreur ni dans les journaux. */
export async function whopRequest<T = Loose>(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  options: { body?: Loose; query?: Record<string, string | number | string[] | undefined>; idempotencyKey?: string } = {},
): Promise<T> {
  const key = env.whopApiKey;
  if (!key && !fetchImpl) throw new BillingUnavailableError();
  const url = new URL(`${env.whopApiBase}${path}`);
  for (const [name, value] of Object.entries(options.query ?? {})) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value]) url.searchParams.append(name, String(v));
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, 'Api-Version-Date': WHOP_API_VERSION, Accept: 'application/json' };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
  const response = await (fetchImpl ?? fetch)(url.toString(), { method, headers, body: options.body ? JSON.stringify(options.body) : undefined, cache: 'no-store' });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const err = (json as Loose | null)?.error as Loose | string | undefined;
    const message = typeof err === 'string' ? err : ((err?.message as string | undefined) ?? text.slice(0, 200));
    throw new WhopApiError(response.status, `Whop ${method} ${path} : ${response.status} ${message}`);
  }
  return json as T;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const meta = (v: unknown): Record<string, string> =>
  v && typeof v === 'object' ? (Object.fromEntries(Object.entries(v as Loose).filter(([, x]) => typeof x === 'string')) as Record<string, string>) : {};

/** Montant Whop (nombre, texte « 24.90 » ou objet {amount}) en centimes. */
export function toCents(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 100) : null;
  if (typeof value === 'string') {
    const n = Number(value);
    return value.trim() && Number.isFinite(n) ? Math.round(n * 100) : null;
  }
  if (typeof value === 'object' && 'amount' in (value as Loose)) return toCents((value as Loose).amount);
  return null;
}

let accountCache: string | null = null;
export async function whopAccountId(): Promise<string> {
  if (accountCache) return accountCache;
  const account = await whopRequest('GET', '/accounts/me');
  const id = str(account.id);
  if (!id) throw new Error('Whop : compte introuvable pour cette clé.');
  accountCache = id;
  return id;
}

let variantCache: { at: number; bySku: Map<string, string>; byId: Map<string, Offer> } | null = null;

/** Variantes du compte retrouvées par leur sku, gardées 10 minutes. */
export async function whopVariants(force = false) {
  if (!force && variantCache && Date.now() - variantCache.at < 10 * 60_000) return variantCache;
  const account = await whopAccountId();
  const bySku = new Map<string, string>();
  const byId = new Map<string, Offer>();
  let after: string | undefined;
  for (let page = 0; page < 10; page++) {
    const list = await whopRequest<{ data?: Loose[]; page_info?: { has_next_page?: boolean; end_cursor?: string | null } }>('GET', '/variants', {
      query: { account_id: account, billing_types: ['renewal'], first: 100, after },
    });
    for (const v of list.data ?? []) {
      const offer = offerFromSku(str(v.sku));
      const id = str(v.id);
      if (!offer || !id) continue;
      if (!bySku.has(offer.sku)) bySku.set(offer.sku, id);
      byId.set(id, offer);
    }
    if (!list.page_info?.has_next_page || !list.page_info.end_cursor) break;
    after = list.page_info.end_cursor;
  }
  variantCache = { at: Date.now(), bySku, byId };
  return variantCache;
}

export async function whopVariantId(plan: PaidPlanId, market: Market = DEFAULT_MARKET): Promise<string> {
  const sku = offerFor(plan, market).sku;
  const id = (await whopVariants()).bySku.get(sku) ?? (await whopVariants(true)).bySku.get(sku);
  if (!id) throw new Error(`Offre Whop « ${sku} » introuvable : lance « npm run whop:setup ».`);
  return id;
}

/** Corps de `POST /checkout_configurations` (pur : testé). */
export function whopCheckoutBody(input: { accountId: string; variantId: string; profile: Pick<Profile, 'id' | 'email'>; plan: PaidPlanId; market: Market; siteUrl: string; waivedAt: string }) {
  return {
    account_id: input.accountId,
    variant_id: input.variantId,
    mode: 'payment',
    redirect_url: `${input.siteUrl}/app?paiement=ok`,
    // Trace de la renonciation au droit de rétractation (case cochée avant le paiement), gardée par Whop.
    metadata: { user_id: input.profile.id, email: input.profile.email, plan: input.plan, market: input.market, renonciation_retractation: input.waivedAt },
  };
}

export async function createWhopCheckout(profile: Profile, plan: PaidPlanId, market: Market, siteUrl: string, waivedAt: string): Promise<string> {
  const [accountId, variantId] = await Promise.all([whopAccountId(), whopVariantId(plan, market)]);
  const config = await whopRequest('POST', '/checkout_configurations', { body: whopCheckoutBody({ accountId, variantId, profile, plan, market, siteUrl, waivedAt }) });
  const url = str(config.purchase_url);
  if (!url) throw new Error('Whop n’a pas renvoyé d’adresse de paiement.');
  return url;
}

export async function whopManageUrl(membershipId: string): Promise<string> {
  try {
    const membership = await whopRequest('GET', `/memberships/${encodeURIComponent(membershipId)}`);
    return str(membership.manage_url) ?? WHOP_ORDERS_URL;
  } catch {
    return WHOP_ORDERS_URL;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------------------------------------------------

export class WhopSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WhopSignatureError';
  }
}

/** Signature Standard Webhooks : HMAC-SHA256 de `id.timestamp.corps`, clé = le secret `ws_…` tel quel. */
export function signWhopPayload(secret: string, id: string, timestamp: number | string, body: string): string {
  return createHmac('sha256', Buffer.from(secret, 'utf8')).update(`${id}.${timestamp}.${body}`).digest('base64');
}

export interface WhopEnvelope {
  id?: string;
  type: string;
  data: Loose;
}

export function verifyWhopWebhook(raw: string, headers: { get(name: string): string | null }, secret = env.whopWebhookSecret, now = Date.now()): { webhookId: string; envelope: WhopEnvelope } {
  if (!secret) throw new BillingUnavailableError();
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatures = headers.get('webhook-signature');
  if (!id || !timestamp || !signatures) throw new WhopSignatureError('en-têtes manquants');
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(now / 1000 - seconds) > TOLERANCE_SECONDS) throw new WhopSignatureError('horodatage');
  const expected = Buffer.from(signWhopPayload(secret, id, timestamp, raw), 'base64');
  const ok = signatures.split(' ').some((entry) => {
    const [version, value] = entry.split(',', 2);
    if (version !== 'v1' || !value) return false;
    const given = Buffer.from(value, 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!ok) throw new WhopSignatureError('signature');
  let envelope: WhopEnvelope;
  try {
    envelope = JSON.parse(raw) as WhopEnvelope;
  } catch {
    throw new WhopSignatureError('corps illisible');
  }
  if (!envelope || typeof envelope.type !== 'string' || !envelope.data || typeof envelope.data !== 'object') throw new WhopSignatureError('enveloppe');
  return { webhookId: id, envelope };
}

/** Statut Whop → statut interne : seuls active, trialing et past_due ouvrent l'accès. */
export function whopStatus(status: unknown): string {
  return status === 'active' || status === 'trialing' || status === 'past_due' ? status : 'canceled';
}

export interface MembershipChange {
  subscription: Omit<Subscription, 'user_id' | 'created_at' | 'updated_at'>;
  userId: string | null;
  email: string | null;
}

/** Abonnement Whop (membership) → abonnement Tagtout. Pur : testable sans réseau. */
export function normalizeWhopMembership(m: Loose, variants: Map<string, Offer> = new Map()): MembershipChange | null {
  const metadata = meta(m.metadata);
  const variantId = str(m.variant_id) ?? str((m.plan as Loose | undefined)?.id);
  const amount = toCents(m.renewal_price);
  const currency = str(m.currency)?.toUpperCase() ?? null;
  const byVariant = variantId ? (variants.get(variantId) ?? null) : null;
  const byAmount = ALL_OFFERS.find((o) => o.priceCents === amount && (!currency || o.currency === currency)) ?? null;
  const plan = PAID_PLANS.find((p) => p === metadata.plan) ?? byVariant?.plan ?? byAmount?.plan ?? null;
  const market: Market = isMarket(metadata.market) ? metadata.market : (byVariant?.market ?? byAmount?.market ?? DEFAULT_MARKET);
  if (!plan || !str(m.id)) return null;
  return {
    subscription: {
      id: String(m.id),
      plan,
      market,
      status: whopStatus(m.status),
      provider: 'whop',
      current_period_end: str(m.current_period_end),
      cancel_at_period_end: Boolean(m.cancel_at_period_end),
    },
    userId: metadata.user_id ?? null,
    email: metadata.email ?? str((m.user as Loose | undefined)?.email) ?? null,
  };
}

export async function whopVariantPlans(): Promise<Map<string, Offer>> {
  try {
    return (await whopVariants()).byId;
  } catch {
    return new Map();
  }
}

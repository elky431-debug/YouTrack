import { describe, expect, it } from 'vitest';
import { applyMembershipChange, planFromSubscriptions, remainingSeats, startCheckout } from '@/lib/billing';
import { formatOfferPrice, OFFERS, offerFromSku } from '@/lib/plans';
import { normalizeWhopMembership, signWhopPayload, verifyWhopWebhook, whopCheckoutBody, WhopSignatureError } from '@/lib/billing/whop';
import { LocalRepo } from '@/lib/db/local';
import type { Subscription } from '@/lib/db/types';

const SECRET = 'ws_test_secret';

function headers(id: string, ts: number, sig: string) {
  const h = new Map([
    ['webhook-id', id],
    ['webhook-timestamp', String(ts)],
    ['webhook-signature', sig],
  ]);
  return { get: (n: string) => h.get(n) ?? null };
}

describe('webhook Whop', () => {
  const body = JSON.stringify({ id: 'evt_1', type: 'membership.activated', data: { id: 'mem_1' } });
  const now = Date.now();
  const ts = Math.floor(now / 1000);

  it('accepte une signature valide', () => {
    const sig = `v1,${signWhopPayload(SECRET, 'msg_1', ts, body)}`;
    expect(verifyWhopWebhook(body, headers('msg_1', ts, sig), SECRET, now).envelope.type).toBe('membership.activated');
  });

  it('refuse une signature fausse ou trop ancienne', () => {
    expect(() => verifyWhopWebhook(body, headers('msg_1', ts, 'v1,AAAA'), SECRET, now)).toThrow(WhopSignatureError);
    const old = ts - 3600;
    const sig = `v1,${signWhopPayload(SECRET, 'msg_1', old, body)}`;
    expect(() => verifyWhopWebhook(body, headers('msg_1', old, sig), SECRET, now)).toThrow(WhopSignatureError);
  });

  it('abonnement Whop → abonnement Tagtout (métadonnées, variante, puis prix)', () => {
    expect(normalizeWhopMembership({ id: 'mem_1', status: 'active', metadata: { plan: 'fondateur', user_id: 'u1' } })).toMatchObject({
      subscription: { id: 'mem_1', plan: 'fondateur', status: 'active', provider: 'whop' },
      userId: 'u1',
    });
    expect(normalizeWhopMembership({ id: 'mem_2', status: 'expired', variant_id: 'plan_x' }, new Map([['plan_x', OFFERS.FR.tagtout]]))?.subscription).toMatchObject({ plan: 'tagtout', status: 'canceled', market: 'FR' });
    expect(normalizeWhopMembership({ id: 'mem_3', status: 'active', renewal_price: '14.90' })?.subscription).toMatchObject({ plan: 'fondateur', market: 'FR' });
    expect(normalizeWhopMembership({ id: 'mem_4', status: 'active', renewal_price: '99' })).toBeNull();
    // Offres en dollars (marché US) : par la variante, les métadonnées ou le prix et la devise.
    expect(normalizeWhopMembership({ id: 'mem_5', status: 'active', variant_id: 'plan_us' }, new Map([['plan_us', OFFERS.US.fondateur]]))?.subscription).toMatchObject({ plan: 'fondateur', market: 'US' });
    expect(normalizeWhopMembership({ id: 'mem_6', status: 'active', metadata: { plan: 'tagtout', market: 'US' } })?.subscription.market).toBe('US');
    expect(normalizeWhopMembership({ id: 'mem_7', status: 'active', renewal_price: '39.99', currency: 'usd' })?.subscription).toMatchObject({ plan: 'tagtout', market: 'US' });
    expect(normalizeWhopMembership({ id: 'mem_8', status: 'active', renewal_price: '149', currency: 'eur' })?.subscription).toMatchObject({ plan: 'marque', market: 'FR' });
    expect(normalizeWhopMembership({ id: 'mem_9', status: 'active', metadata: { plan: 'pro', market: 'US' } })?.subscription).toMatchObject({ plan: 'pro', market: 'US' });
  });

  it('corps du paiement : métadonnées recopiées par Whop', () => {
    expect(whopCheckoutBody({ accountId: 'biz_1', variantId: 'plan_1', profile: { id: 'u1', email: 'a@b.fr' }, plan: 'tagtout', market: 'US', siteUrl: 'https://x.fr', waivedAt: '2026-11-30T10:00:00.000Z' })).toEqual({
      account_id: 'biz_1',
      variant_id: 'plan_1',
      mode: 'payment',
      redirect_url: 'https://x.fr/app?paiement=ok',
      metadata: { user_id: 'u1', email: 'a@b.fr', plan: 'tagtout', market: 'US', renonciation_retractation: '2026-11-30T10:00:00.000Z' },
    });
  });
});

describe('accès', () => {
  const sub = (patch: Partial<Subscription>): Subscription => ({
    id: 's',
    user_id: 'u',
    plan: 'tagtout',
    status: 'active',
    provider: 'whop',
    market: 'FR',
    current_period_end: null,
    cancel_at_period_end: false,
    created_at: '',
    updated_at: '',
    ...patch,
  });

  it('plan déduit des abonnements en cours', () => {
    expect(planFromSubscriptions([])).toBe('aucun');
    expect(planFromSubscriptions([sub({ status: 'canceled' })])).toBe('aucun');
    expect(planFromSubscriptions([sub({}), sub({ id: 't', plan: 'fondateur', status: 'past_due' })])).toBe('fondateur');
  });

  it('webhook : retrouve le compte par l’e-mail et ouvre puis ferme l’accès', async () => {
    const repo = new LocalRepo(null);
    await repo.ensureProfile({ id: 'u1', email: 'eleve@exemple.fr' });
    const change = normalizeWhopMembership({ id: 'mem_9', status: 'active', metadata: { plan: 'tagtout', email: 'ELEVE@exemple.fr' } })!;
    expect(await applyMembershipChange(change, repo)).toEqual({ userId: 'u1', plan: 'tagtout' });
    expect((await repo.getProfile('u1'))?.plan).toBe('tagtout');
    const ended = normalizeWhopMembership({ id: 'mem_9', status: 'canceled', metadata: { plan: 'tagtout', user_id: 'u1' } })!;
    await applyMembershipChange(ended, repo);
    expect((await repo.getProfile('u1'))?.plan).toBe('aucun');
  });

  it('offre fondateur : 100 places PAR PAYS, puis refusée', async () => {
    const repo = new LocalRepo(null);
    for (let i = 0; i < 100; i++) await repo.upsertSubscription(sub({ id: `f${i}`, user_id: `u${i}`, plan: 'fondateur' }));
    expect(await remainingSeats('fondateur', 'FR', repo)).toBe(0);
    expect(await remainingSeats('fondateur', 'US', repo)).toBe(100);
    expect(await remainingSeats('tagtout', 'FR', repo)).toBeNull();
    const profile = await repo.ensureProfile({ id: 'nouveau', email: 'n@x.fr' });
    await expect(startCheckout(profile, 'fondateur', 'http://localhost:3000', { waivedAt: '2026-11-30T10:00:00.000Z' }, 'FR', repo)).rejects.toThrow(/100 places/);
    // Aux États-Unis, les 100 places sont encore libres.
    expect(await startCheckout(profile, 'fondateur', 'http://localhost:3000', { waivedAt: '2026-11-30T10:00:00.000Z' }, 'US', repo)).toBe('/app?paiement=simule');
    expect((await repo.listSubscriptions('nouveau'))[0]).toMatchObject({ plan: 'fondateur', market: 'US' });
  });

  it('prix par pays : euros en France, dollars aux États-Unis', () => {
    const plain = (s: string) => s.replace(/\s/g, ' ');
    expect(plain(formatOfferPrice(OFFERS.FR.tagtout, 'fr'))).toBe('34,99 €');
    expect(plain(formatOfferPrice(OFFERS.FR.fondateur, 'fr'))).toBe('14,90 €');
    expect(plain(formatOfferPrice(OFFERS.FR.pro, 'fr'))).toBe('57,99 €');
    expect(plain(formatOfferPrice(OFFERS.FR.marque, 'fr'))).toBe('149 €');
    expect(formatOfferPrice(OFFERS.US.tagtout, 'en')).toBe('$39.99');
    expect(formatOfferPrice(OFFERS.US.fondateur, 'en')).toBe('$17');
    expect(formatOfferPrice(OFFERS.US.pro, 'en')).toBe('$64.99');
    expect(formatOfferPrice(OFFERS.US.marque, 'en')).toBe('$169');
    expect(offerFromSku('founder_monthly_usd')).toMatchObject({ plan: 'fondateur', market: 'US', priceCents: 1700, currency: 'USD' });
    expect(offerFromSku('tagtout_mensuel')).toMatchObject({ plan: 'tagtout', market: 'FR', priceCents: 3499, currency: 'EUR' });
    expect(offerFromSku('brand_monthly_usd')).toMatchObject({ plan: 'marque', market: 'US', priceCents: 16900 });
  });

  it('paiement simulé en local : accès immédiat', async () => {
    const repo = new LocalRepo(null);
    const profile = await repo.ensureProfile({ id: 'u2', email: 'u2@x.fr' });
    expect(await startCheckout(profile, 'tagtout', 'http://localhost:3000', { waivedAt: '2026-11-30T10:00:00.000Z' }, 'FR', repo)).toBe('/app?paiement=simule');
    expect((await repo.getProfile('u2'))?.plan).toBe('tagtout');
  });
});

describe('renonciation au droit de rétractation', () => {
  it('texte exact, case obligatoire', async () => {
    const { hasWaiver, WAIVER_TEXT } = await import('@/lib/withdrawal');
    expect(WAIVER_TEXT).toBe('Je demande l’accès immédiat au service et je renonce expressément à mon droit de rétractation.');
    const form = new FormData();
    expect(hasWaiver(form)).toBe(false);
    form.set('renonciation', 'on');
    expect(hasWaiver(form)).toBe(false);
    form.set('renonciation', 'oui');
    expect(hasWaiver(form)).toBe(true);
  });
});

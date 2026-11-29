import './load-env';
import { BRAND } from '@/lib/brand';
import { toCents, whopAccountId, whopRequest, WHOP_API_VERSION, WHOP_WEBHOOK_EVENTS } from '@/lib/billing/whop';
import { env, isWhopConfigured } from '@/lib/env';
import { PAID_PLANS, PLANS } from '@/lib/plans';

/**
 * Crée chez Whop, sans doublon, le produit « Tagtout » et ses deux offres mensuelles (sku tagtout_mensuel et
 * fondateur_mensuel, prix TTC), et avec --webhook=https://… le webhook des abonnements. Ne modifie jamais une offre
 * existante : un écart est signalé. L'affiliation à 30 % se règle dans le tableau de bord Whop.
 */
type Loose = Record<string, unknown>;

async function main() {
  if (!isWhopConfigured()) throw new Error('WHOP_API_KEY manquant (.env.local).');
  const accountId = await whopAccountId();
  const products = await whopRequest<{ data?: Loose[] }>('GET', '/products', { query: { account_id: accountId, first: 100 } });
  let product: Loose | undefined = (products.data ?? []).find((p) => (p.metadata as Loose | null)?.tagtout === 'abonnement');
  if (!product) {
    product = await whopRequest('POST', '/products', {
      body: { account_id: accountId, title: BRAND, headline: 'Les produits YouTube Shopping qui font des vues', metadata: { tagtout: 'abonnement' } },
      idempotencyKey: 'tagtout-produit-abonnement',
    });
    console.log(`✓ Produit créé : ${String(product!.id)}`);
  } else console.log(`✓ Produit existant : ${String(product.id)}`);
  const productId = String(product!.id);

  const list = await whopRequest<{ data?: Loose[] }>('GET', '/variants', { query: { account_id: accountId, billing_types: ['renewal'], first: 100 } });
  const existing = new Map((list.data ?? []).filter((v) => typeof v.sku === 'string').map((v) => [String(v.sku), v]));
  for (const plan of PAID_PLANS) {
    const info = PLANS[plan];
    let variant: Loose | undefined = existing.get(info.sku);
    if (!variant) {
      variant = await whopRequest('POST', '/variants', {
        body: {
          product_id: productId,
          title: info.name,
          sku: info.sku,
          billing_type: 'renewal',
          billing_period: 30,
          currency: 'eur',
          initial_price: 0,
          renewal_price: info.priceCents / 100,
          override_tax_type: 'inclusive',
          metadata: { plan },
        },
        idempotencyKey: `tagtout-variante-${info.sku}`,
      });
      console.log(`✓ ${info.sku} créée : ${String(variant!.id)}`);
    }
    const v = variant!;
    const ok = toCents(v.renewal_price) === info.priceCents && String(v.currency) === 'eur';
    console.log(`${ok ? '✓' : '✗'} ${info.sku} · ${String(v.renewal_price)} ${String(v.currency)}${ok ? '' : ` (attendu ${info.priceCents / 100} eur)`}`);
  }

  const webhookArg = process.argv.find((a) => a.startsWith('--webhook='));
  if (webhookArg) {
    const site = webhookArg.slice('--webhook='.length).replace(/\/+$/, '');
    if (!/^https:\/\//.test(site)) throw new Error('--webhook demande une adresse publique https.');
    const url = `${site}/api/whop/webhook`;
    const hooks = await whopRequest<{ data?: Loose[] }>('GET', '/webhooks', { query: { account_id: accountId, first: 100 } });
    const hook: Loose =
      (hooks.data ?? []).find((h) => h.url === url) ??
      (await whopRequest('POST', '/webhooks', {
        body: { url, events: [...WHOP_WEBHOOK_EVENTS], api_version_date: WHOP_API_VERSION, enabled: true, resource_id: accountId, title: `${BRAND} – abonnements` },
      }));
    console.log(`✓ Webhook : ${url}`);
    if (typeof hook.webhook_secret === 'string') console.log('→ Recopie son secret (webhook_secret) dans WHOP_WEBHOOK_SECRET, depuis le tableau de bord Whop.');
  }
  console.log(`API : ${env.whopApiBase}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

import './load-env';
import { BRAND } from '@/lib/brand';
import { toCents, whopAccountId, whopRequest, WHOP_API_VERSION, WHOP_WEBHOOK_EVENTS } from '@/lib/billing/whop';
import { env, isWhopConfigured } from '@/lib/env';
import { ALL_OFFERS } from '@/lib/plans';

/**
 * Crée ou met à jour chez Whop, sans doublon, le produit « Tagtout » et ses huit offres mensuelles, prix TTC
 * (`lib/plans.ts`) :
 *  - France, en euros : tagtout_mensuel (Créateur, 34,99 €), fondateur_mensuel (14,90 €), pro_mensuel (57,99 €),
 *    marque_mensuel (149 €) ;
 *  - États-Unis, en dollars : tagtout_monthly_usd (Creator, 39,99 $), founder_monthly_usd (17 $), pro_monthly_usd
 *    (64,99 $), brand_monthly_usd (169 $).
 * Une offre existante dont le prix ou le nom a changé est mise à jour (les nouveaux paiements prennent le nouveau prix).
 * Avec --webhook=https://… : le webhook des abonnements. L'affiliation à 30 % se règle dans le tableau de bord Whop.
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
  const TITLES: Record<string, string> = {
    tagtout_mensuel: 'Créateur',
    fondateur_mensuel: 'Offre fondateur',
    pro_mensuel: 'Pro',
    marque_mensuel: 'Marque',
    tagtout_monthly_usd: 'Creator (US)',
    founder_monthly_usd: 'Founder offer (US)',
    pro_monthly_usd: 'Pro (US)',
    brand_monthly_usd: 'Brand (US)',
  };
  for (const info of ALL_OFFERS) {
    const currency = info.currency.toLowerCase();
    let variant: Loose | undefined = existing.get(info.sku);
    if (!variant) {
      variant = await whopRequest('POST', '/variants', {
        body: {
          product_id: productId,
          title: TITLES[info.sku] ?? info.sku,
          sku: info.sku,
          billing_type: 'renewal',
          billing_period: 30,
          currency,
          initial_price: 0,
          renewal_price: info.priceCents / 100,
          override_tax_type: 'inclusive',
          metadata: { plan: info.plan, market: info.market },
        },
        idempotencyKey: `tagtout-variante-${info.sku}`,
      });
      console.log(`✓ ${info.sku} créée : ${String(variant!.id)}`);
    }
    let v = variant!;
    const title = TITLES[info.sku] ?? info.sku;
    const samePrice = toCents(v.renewal_price) === info.priceCents && String(v.currency).toLowerCase() === currency;
    if (!samePrice || v.title !== title) {
      if (String(v.currency).toLowerCase() !== currency) {
        console.log(`✗ ${info.sku} : devise ${String(v.currency)} au lieu de ${currency}, à corriger dans le tableau de bord Whop.`);
        continue;
      }
      try {
        v = await whopRequest('PATCH', `/variants/${encodeURIComponent(String(v.id))}`, { body: { title, renewal_price: info.priceCents / 100, override_tax_type: 'inclusive' } });
        console.log(`✓ ${info.sku} mise à jour : ${title}, ${info.priceCents / 100} ${currency}`);
      } catch (error) {
        console.log(`✗ ${info.sku} : mise à jour refusée par Whop (${error instanceof Error ? error.message : String(error)}). Change le prix à ${info.priceCents / 100} ${currency} dans le tableau de bord Whop.`);
        continue;
      }
    }
    const ok = toCents(v.renewal_price) === info.priceCents && String(v.currency).toLowerCase() === currency;
    console.log(`${ok ? '✓' : '✗'} ${info.sku} · ${String(v.renewal_price)} ${String(v.currency)}${ok ? '' : ` (attendu ${info.priceCents / 100} ${currency})`}`);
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

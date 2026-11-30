import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isAllowedImageHost, remotePatterns } from '@/config/image-hosts.mjs';
import { categoryFromMarketplace } from '@/lib/categories';
import { categoryName, fetchAmazonDetails, parseAmazonDetail, setNexscopeFetchForTests } from '@/lib/data/nexscope';
import { LocalRepo } from '@/lib/db/local';
import { asinOf, enrichAmazonProducts } from '@/lib/jobs/enrich-amazon';
import { affordableProducts, getCreditsPerProduct, getSpentToday, setDailyCap } from '@/lib/nexscope-budget';
import { productViewsPerDay, viewsPerDay } from '@/lib/ranking';

/** Fiche au format de la réponse documentée (schemas/amazon-market-product-detail.response.json). */
function fiche(asin: string, patch: Record<string, unknown> = {}) {
  return {
    asin,
    title: 'Apple Lot de 4 AirTags',
    imageUrl: 'https://m.media-amazon.com/images/I/61abc.jpg',
    price: 119,
    rating: 4.7,
    ratings: 12543,
    category: ['High-Tech', '13921051'],
    salesRank: 42,
    offSale: false,
    ...patch,
  };
}

describe('lecture de la réponse Nexscope', () => {
  it('prix, note, avis, rayon, rang et photo', () => {
    expect(parseAmazonDetail(fiche('B0GJTMMWRS'))).toEqual({
      asin: 'B0GJTMMWRS',
      title: 'Apple Lot de 4 AirTags',
      price: 119,
      currency: 'EUR',
      rating: 4.7,
      reviews: 12543,
      category: 'High-Tech',
      salesRank: 42,
      imageUrl: 'https://m.media-amazon.com/images/I/61abc.jpg',
      offSale: false,
    });
  });

  it('valeurs absentes ou incohérentes = null, jamais inventées', () => {
    expect(parseAmazonDetail(fiche('B0GJTMMWRS', { rating: 5, ratings: 0 }))).toMatchObject({ rating: null, reviews: null });
    const d = parseAmazonDetail(fiche('B0GJTMMWRS', { price: -1, rating: 0, ratings: 0, category: [], salesRank: 0, imageUrl: 'http://x' }))!;
    expect([d.price, d.rating, d.reviews, d.category, d.salesRank, d.imageUrl]).toEqual([null, null, null, null, null, null]);
    expect(parseAmazonDetail({ asin: 'pas-un-asin' })).toBeNull();
  });

  it('rayon : [nom, NodeId], liste de listes, objets, ou bsrCategory', () => {
    expect(categoryName({ category: [['Cuisine et Maison', '57004031']] })).toBe('Cuisine et Maison');
    expect(categoryName({ category: [], bsrCategory: [{ nodeId: 1, name: 'Balances de cuisine', rank: 3 }] })).toBe('Balances de cuisine');
    expect(categoryFromMarketplace('Cuisine et Maison')).toBe('Maison');
    expect(categoryFromMarketplace('Informatique')).toBe('High-tech');
    expect(categoryFromMarketplace('Livres')).toBe('Autre');
    expect(categoryFromMarketplace('Rayon inconnu')).toBeNull();
  });
});

describe('appels Nexscope', () => {
  const bodies: Array<Record<string, unknown>> = [];
  beforeEach(() => {
    bodies.length = 0;
    setNexscopeFetchForTests(async (url, init) => {
      if (url.includes('/account/usage')) {
        const asins = bodies.at(-1)?.asin as string | undefined;
        const n = asins ? asins.split(',').length : 0;
        return Response.json({ code: 0, data: { calls: { records: [{ path: '/api/skill-api/v1/skills/amazon-market-product-detail/run', chargeStatus: 'CHARGED', chargedCredit: String(63 * n) }] } } });
      }
      const body = JSON.parse(String(init?.body)) as { asin: string };
      bodies.push(body);
      const products = body.asin.split(',').filter((a) => a !== 'B000INCONN').map((a) => fiche(a));
      return Response.json({ code: 0, msg: null, data: { total: products.length, products } });
    });
  });
  afterEach(() => setNexscopeFetchForTests(null));

  it('paquets de 10 ASIN, marché fr, sans historique', async () => {
    const asins = Array.from({ length: 12 }, (_, i) => `B0000000${String(i).padStart(2, '0')}`);
    const out = await fetchAmazonDetails(asins);
    expect(out.size).toBe(12);
    expect(bodies.map((b) => (b.asin as string).split(',').length)).toEqual([10, 2]);
    expect(bodies[0]).toMatchObject({ marketplace: 'fr', includeTrend: 2 });
  });

  it('erreur fatale (crédits épuisés) : message clair', async () => {
    setNexscopeFetchForTests(async () => Response.json({ code: 13011, msg: 'insufficient credits', data: null }));
    await expect(fetchAmazonDetails(['B0GJTMMWRS'])).rejects.toThrow(/crédits Nexscope épuisés/);
  });

  it('enrichit une fois, puis seulement au bout de 7 jours', async () => {
    const repo = new LocalRepo(null);
    const now = new Date('2026-11-30T10:00:00Z');
    const ids = await repo.upsertProducts(
      [
        { key: 'amazon:b0gjtmmwrs', title: 'AirTags', merchant: 'Amazon', category: 'Autre', url: 'https://www.amazon.fr/dp/B0GJTMMWRS' },
        { key: 'amazon:b000inconn', title: 'Inconnu', merchant: 'Amazon', category: 'Autre', url: 'https://www.amazon.fr/dp/B000INCONN' },
        { key: 'sharkninja:sl400eu', title: 'Air Fryer', merchant: 'SharkNinja', category: 'Cuisine' },
      ],
      now.toISOString(),
    );
    expect(await enrichAmazonProducts(repo, { now })).toEqual({ checked: 2, enriched: 1, notFound: 1, credits: 126 });
    expect(await getSpentToday(repo, now)).toBe(126);
    expect(await getCreditsPerProduct(repo)).toBe(63);
    const airtags = await repo.getProduct(ids.get('amazon:b0gjtmmwrs')!);
    expect(airtags).toMatchObject({ price: 119, currency: 'EUR', rating: 4.7, reviews_count: 12543, marketplace_category: 'High-Tech', category: 'High-tech', sales_rank: 42 });
    expect(airtags?.image_url).toBe('https://m.media-amazon.com/images/I/61abc.jpg');
    expect((await repo.getProduct(ids.get('sharkninja:sl400eu')!))?.enriched_at).toBeNull();
    // Le lendemain : rien à refaire. Huit jours plus tard : mise à jour hebdomadaire.
    expect((await enrichAmazonProducts(repo, { now: new Date('2026-12-01T10:00:00Z') })).checked).toBe(0);
    expect((await enrichAmazonProducts(repo, { now: new Date('2026-12-08T11:00:00Z') })).checked).toBe(2);
  });

  it('respecte le plafond de crédits du jour réglé dans l’admin', async () => {
    const repo = new LocalRepo(null);
    const now = new Date('2026-11-30T10:00:00Z');
    await repo.upsertProducts(
      ['B0AAAAAAA1', 'B0AAAAAAA2', 'B0AAAAAAA3'].map((a) => ({ key: `amazon:${a.toLowerCase()}`, title: a, merchant: 'Amazon' })),
      now.toISOString(),
    );
    await setDailyCap(repo, 130);
    expect((await enrichAmazonProducts(repo, { now })).checked).toBe(2); // 130 / 63 = 2 produits
    const blocked = await enrichAmazonProducts(repo, { now });
    expect(blocked.checked).toBe(0);
    expect(blocked.message).toMatch(/Plafond Nexscope du jour atteint \(126 \/ 130 crédits\)/);
    expect((await enrichAmazonProducts(repo, { now: new Date('2026-12-01T10:00:00Z') })).checked).toBe(1);
    expect(affordableProducts(500, 438, 62.5)).toBe(0);
  });

  it('ASIN tiré de la clé ou du lien', () => {
    expect(asinOf({ key: 'amazon:b0gjtmmwrs', url: null })).toBe('B0GJTMMWRS');
    expect(asinOf({ key: 'amazon:titre:x', url: 'https://www.amazon.fr/dp/B09GS2ZJDM' })).toBe('B09GS2ZJDM');
    expect(asinOf({ key: 'amazon:titre:x', url: null })).toBeNull();
  });
});

describe('sans clé Nexscope', () => {
  it('rien n’est appelé, rien n’est inventé', async () => {
    const r = await enrichAmazonProducts(new LocalRepo(null));
    expect(r).toMatchObject({ checked: 0, enriched: 0 });
    expect(r.message).toMatch(/NEXSCOPE_API_KEY/);
  });
});

describe('vues par jour et images', () => {
  const now = Date.parse('2026-11-30T00:00:00Z');
  it('vues ÷ jours depuis la publication (1 jour au moins)', () => {
    expect(viewsPerDay({ views: 1000, published_at: '2026-11-20T00:00:00Z' }, now)).toBe(100);
    expect(viewsPerDay({ views: 500, published_at: '2026-11-29T22:00:00Z' }, now)).toBe(500);
    expect(viewsPerDay({ views: 500, published_at: null }, now)).toBeNull();
    expect(productViewsPerDay([{ views: 1000, published_at: '2026-11-20T00:00:00Z' }, { views: 9, published_at: null }], now)).toBe(100);
    expect(productViewsPerDay([{ views: 9, published_at: null }], now)).toBeNull();
  });

  it('domaines d’images autorisés', () => {
    for (const host of ['m.media-amazon.com', 'images-eu.ssl-images-amazon.com', 'i.ytimg.com', 'i9.ytimg.com', 'yt3.ggpht.com', 'encrypted-tbn2.gstatic.com', 'www.sharkninja.fr']) {
      expect(isAllowedImageHost(host)).toBe(true);
    }
    expect(isAllowedImageHost('evil.com')).toBe(false);
    expect(isAllowedImageHost('ytimg.com.evil.com')).toBe(false);
    expect(remotePatterns()).toContainEqual({ protocol: 'https', hostname: '**.ytimg.com' });
  });
});

describe('courbe', () => {
  it('compte les jours de relevé réels, pas les points reportés', async () => {
    const { snapshotDays } = await import('@/lib/ranking');
    expect(snapshotDays([{ day: '2026-11-29' }, { day: '2026-11-29' }])).toBe(1);
    expect(snapshotDays([{ day: '2026-11-29' }, { day: '2026-11-30' }])).toBe(2);
  });
});

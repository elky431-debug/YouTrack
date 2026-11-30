import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isAllowedImageHost, remotePatterns } from '@/config/image-hosts.mjs';
import { categoryFromMarketplace } from '@/lib/categories';
import { categoryName, fetchAmazonDetails, parseAmazonDetail, setNexscopeFetchForTests } from '@/lib/data/nexscope';
import { LocalRepo } from '@/lib/db/local';
import { apifySpentToday, costSummary, monthlyBudgetLeft, recordApifyCost, recordNexscopeCredits } from '@/lib/costs';
import type { Product } from '@/lib/db/types';
import { asinOf, enrichAmazonProducts, planEnrichment, REFRESH_EVERY_DAYS, TOP_ENRICH, TOP_REFRESH } from '@/lib/jobs/enrich-amazon';
import { affordableCalls, getCreditsPerCall, getSpentToday, setDailyCap } from '@/lib/nexscope-budget';
import { productViewsPerDay, viewsPerDay } from '@/lib/ranking';
import { catalog, channel, product, tag, video } from './helpers';

/** Fiche au format de la route `amazon-product-history` (docs/data/amazon-product-history.md, réponse du 30/11/2026). */
function fiche(asin: string, patch: Record<string, unknown> = {}) {
  return {
    asin,
    title: 'Apple Lot de 4 AirTags',
    imageUrl: 'https://m.media-amazon.com/images/I/61abc.jpg',
    price: 119,
    currency: 'EUR',
    rating: 4.7,
    reviewCount: 12543,
    salesRank: 42,
    categoryTree: 'High-Tech:Accessoires:Localisateurs',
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
    expect(parseAmazonDetail(fiche('B0GJTMMWRS', { rating: 5, reviewCount: 0 }))).toMatchObject({ rating: null, reviews: null });
    const d = parseAmazonDetail(fiche('B0GJTMMWRS', { price: -1, rating: 0, reviewCount: 0, categoryTree: '', salesRank: 0, imageUrl: 'http://x' }))!;
    expect([d.price, d.rating, d.reviews, d.category, d.salesRank, d.imageUrl]).toEqual([null, null, null, null, null, null]);
    expect(parseAmazonDetail(fiche('B0GJTMMWRS', { reviewCount: undefined, ratings: 80 }))?.reviews).toBe(80);
    expect(parseAmazonDetail(fiche('B0GJTMMWRS', { currency: undefined }))?.currency).toBe('EUR');
    expect(parseAmazonDetail({ asin: 'pas-un-asin' })).toBeNull();
  });

  it('rayon : categoryTree, sinon [nom, NodeId], liste de listes, objets, ou bsrCategory', () => {
    expect(parseAmazonDetail(fiche('B0GJTMMWRS', { categoryTree: undefined, category: ['Cuisine et Maison', '57004031'] }))?.category).toBe('Cuisine et Maison');
    expect(categoryName({ category: [['Cuisine et Maison', '57004031']] })).toBe('Cuisine et Maison');
    expect(categoryName({ category: [], bsrCategory: [{ nodeId: 1, name: 'Balances de cuisine', rank: 3 }] })).toBe('Balances de cuisine');
    expect(categoryFromMarketplace('Cuisine et Maison')).toBe('Maison');
    expect(categoryFromMarketplace('Informatique')).toBe('High-tech');
    expect(categoryFromMarketplace('Livres')).toBe('Autre');
    expect(categoryFromMarketplace('Rayon inconnu')).toBeNull();
  });
});

const NOW = new Date('2026-11-30T10:00:00Z');

/**
 * Base locale : une vidéo récente par produit. `ranked` : tagués par une chaîne surveillée (classement 7 jours) ;
 * `unranked` : tagués seulement par une chaîne non surveillée (hors classement).
 */
async function seed(repo: LocalRepo, ranked: string[], unranked: string[] = []) {
  const nowIso = NOW.toISOString();
  await repo.upsertChannels([
    { id: 'UCchaine', title: 'Chaîne', url: 'https://www.youtube.com/channel/UCchaine', source: 'admin', watched: true },
    { id: 'UCautre', title: 'Autre', url: 'https://www.youtube.com/channel/UCautre', source: 'utilisateur', watched: false },
  ]);
  const all = [...ranked, ...unranked];
  const ids = await repo.upsertProducts(
    all.map((a) => ({ key: `amazon:${a.toLowerCase()}`, title: a, merchant: 'Amazon', category: 'Autre', url: `https://www.amazon.fr/dp/${a}` })),
    nowIso,
  );
  await repo.upsertVideos(
    all.map((a, i) => ({ id: `vid${i}`, channel_id: i < ranked.length ? 'UCchaine' : 'UCautre', title: a, url: `https://www.youtube.com/watch?v=vid${i}`, published_at: '2026-11-28T10:00:00Z', views: 1000 - i })),
    nowIso,
  );
  await repo.upsertTags(all.map((a, i) => ({ product_id: ids.get(`amazon:${a.toLowerCase()}`)!, video_id: `vid${i}` })), nowIso);
  return (asin: string) => ids.get(`amazon:${asin.toLowerCase()}`)!;
}

describe('appels Nexscope', () => {
  const bodies: Array<Record<string, unknown>> = [];
  beforeEach(() => {
    bodies.length = 0;
    setNexscopeFetchForTests(async (url, init) => {
      // Journal d'usage : 10 crédits par appel, quel que soit le nombre d'ASIN (mesuré le 30/11/2026).
      if (url.includes('/account/usage')) {
        return Response.json({ code: 0, data: { calls: { records: [{ path: '/api/skill-api/v1/skills/amazon-product-history/run', chargeStatus: 'CHARGED', chargedCredit: '10' }] } } });
      }
      expect(url).toContain('/skills/amazon-product-history/run');
      const body = JSON.parse(String(init?.body)) as { asin: string };
      bodies.push(body);
      const products = body.asin.split(',').filter((a) => a !== 'B000INCONN').map((a) => fiche(a));
      return Response.json({ code: 0, msg: null, data: { products } });
    });
  });
  afterEach(() => setNexscopeFetchForTests(null));

  it('paquets de 5 ASIN, domaine 4 (France), sans historique', async () => {
    const asins = Array.from({ length: 12 }, (_, i) => `B0000000${String(i).padStart(2, '0')}`);
    const out = await fetchAmazonDetails([...asins, asins[0]]);
    expect(out.size).toBe(12);
    expect(bodies.map((b) => (b.asin as string).split(',').length)).toEqual([5, 5, 2]);
    expect(bodies[0]).toEqual({ asin: asins.slice(0, 5).join(','), domain: 4, history: 0 });
  });

  it('erreur fatale (crédits épuisés) : message clair', async () => {
    setNexscopeFetchForTests(async () => Response.json({ code: 13011, msg: 'insufficient credits', data: null }));
    await expect(fetchAmazonDetails(['B0GJTMMWRS'])).rejects.toThrow(/crédits Nexscope épuisés/);
  });

  it('top 50 : chaque ASIN une seule fois, par lots de 5 ; les produits non classés attendent', async () => {
    const repo = new LocalRepo(null);
    const tagged = ['B0GJTMMWRS', 'B000INCONN', 'B0AAAAAAA1', 'B0AAAAAAA2', 'B0AAAAAAA3', 'B0AAAAAAA4', 'B0AAAAAAA5'];
    const id = await seed(repo, tagged, ['B0NONCLASS']);
    expect(await enrichAmazonProducts(repo, { now: NOW })).toEqual({ checked: 7, enriched: 6, notFound: 1, calls: 2, credits: 20 });
    expect(bodies.map((b) => (b.asin as string).split(',').length)).toEqual([5, 2]);
    expect(await getSpentToday(repo, NOW)).toBe(20);
    expect(await getCreditsPerCall(repo)).toBe(10);
    const airtags = await repo.getProduct(id('B0GJTMMWRS'));
    expect(airtags).toMatchObject({ price: 119, currency: 'EUR', rating: 4.7, reviews_count: 12543, marketplace_category: 'High-Tech', category: 'High-tech', sales_rank: 42 });
    expect(airtags?.image_url).toBe('https://m.media-amazon.com/images/I/61abc.jpg');
    // Inconnu de Nexscope : marqué comme fait, jamais redemandé. Hors classement : pas d'appel.
    expect((await repo.getProduct(id('B000INCONN')))?.enriched_at).toBe(NOW.toISOString());
    expect((await repo.getProduct(id('B0NONCLASS')))?.enriched_at).toBeNull();
    // Le lendemain et les jours suivants : rien à refaire.
    expect((await enrichAmazonProducts(repo, { now: new Date('2026-12-01T10:00:00Z') })).checked).toBe(0);
    expect((await enrichAmazonProducts(repo, { now: new Date('2026-12-20T10:00:00Z') })).checked).toBe(0);
    expect(bodies).toHaveLength(2);
  });

  it('produit ouvert ou enregistré : enrichi à la demande, après une heure d’attente d’un lot', async () => {
    const repo = new LocalRepo(null);
    const id = await seed(repo, [], ['B0NONCLASS']);
    await repo.requestEnrichment(id('B0NONCLASS'), NOW.toISOString());
    const waiting = await enrichAmazonProducts(repo, { now: new Date(NOW.getTime() + 10 * 60_000) });
    expect(waiting).toMatchObject({ checked: 0, message: expect.stringMatching(/en attente d’un lot de 5/) });
    expect(bodies).toHaveLength(0);
    expect(await enrichAmazonProducts(repo, { now: new Date(NOW.getTime() + 61 * 60_000) })).toMatchObject({ checked: 1, enriched: 1, calls: 1, credits: 10 });
  });

  it('respecte le plafond de crédits du jour réglé dans l’admin', async () => {
    const repo = new LocalRepo(null);
    await seed(repo, ['B0AAAAAAA1', 'B0AAAAAAA2', 'B0AAAAAAA3', 'B0AAAAAAA4', 'B0AAAAAAA5', 'B0AAAAAAA6']);
    await setDailyCap(repo, 15);
    expect(await enrichAmazonProducts(repo, { now: NOW })).toMatchObject({ checked: 5, calls: 1 }); // 15 / 10 = 1 appel
    const blocked = await enrichAmazonProducts(repo, { now: NOW, immediate: true });
    expect(blocked.checked).toBe(0);
    expect(blocked.message).toMatch(/Plafond Nexscope du jour atteint \(10 \/ 15 crédits\)/);
    expect((await enrichAmazonProducts(repo, { now: new Date('2026-12-01T10:00:00Z'), immediate: true })).checked).toBe(1);
    expect(affordableCalls(300, 295, 10)).toBe(0);
    expect(affordableCalls(300, 0, 10)).toBe(30);
  });

  it('plafond mensuel des coûts atteint : aucun appel', async () => {
    const repo = new LocalRepo(null);
    await seed(repo, ['B0AAAAAAA1']);
    await recordApifyCost(repo, 30, NOW);
    const r = await enrichAmazonProducts(repo, { now: NOW, immediate: true });
    expect(r).toMatchObject({ checked: 0, message: expect.stringMatching(/Plafond mensuel/) });
    expect(bodies).toHaveLength(0);
  });

  it('ASIN tiré de la clé ou du lien', () => {
    expect(asinOf({ key: 'amazon:b0gjtmmwrs', url: null })).toBe('B0GJTMMWRS');
    expect(asinOf({ key: 'amazon:titre:x', url: 'https://www.amazon.fr/dp/B09GS2ZJDM' })).toBe('B09GS2ZJDM');
    expect(asinOf({ key: 'amazon:titre:x', url: null })).toBeNull();
  });
});

describe('plan d’enrichissement', () => {
  /** 35 produits Amazon classés du n° 1 (p0) au n° 35 (p34). */
  function ranked(patch: (i: number) => Partial<Product> = () => ({})) {
    const products = Array.from({ length: 35 }, (_, i) => product(`p${i}`, { key: `amazon:b0aaaaaa${String(i).padStart(2, '0')}`, ...patch(i) }));
    const videos = products.map((_, i) => video(`v${i}`, 'UC1', { views_gain_7d: 10_000 - i }));
    return catalog({ channels: [channel('UC1')], products, videos, tags: products.map((p, i) => tag(p.id, `v${i}`)) });
  }

  it('demandes des abonnés d’abord, puis le top 50 jamais enrichi', () => {
    const c = ranked();
    c.products.push(product('hors', { key: 'amazon:b0hors0001', enrich_requested_at: '2026-11-30T09:00:00Z' }));
    const plan = planEnrichment(c, NOW);
    expect(plan.requested.map((p) => p.id)).toEqual(['hors']);
    expect(plan.top).toHaveLength(35);
    expect(plan.refresh).toHaveLength(0);
  });

  it('mise à jour une fois par mois, seulement pour le top 30', () => {
    // Tous enrichis il y a 40 jours, sauf p1 (il y a 10 jours).
    const c = ranked((i) => ({ enriched_at: i === 1 ? '2026-11-20T00:00:00Z' : '2026-10-21T00:00:00Z' }));
    const plan = planEnrichment(c, NOW);
    expect(plan.top).toHaveLength(0);
    expect(plan.refresh.map((p) => p.id)).toEqual(Array.from({ length: 30 }, (_, i) => `p${i}`).filter((x) => x !== 'p1'));
    expect([TOP_ENRICH, TOP_REFRESH, REFRESH_EVERY_DAYS]).toEqual([50, 30, 30]);
  });

  it('marchand autre qu’Amazon : jamais envoyé à Nexscope', () => {
    const c = ranked((i) => (i === 0 ? { merchant: 'SharkNinja', key: 'sharkninja:sl400eu' } : {}));
    expect(planEnrichment(c, NOW).top.map((p) => p.id)).not.toContain('p0');
  });
});

describe('registre des coûts', () => {
  it('jour, mois, projection de fin de mois, alerte et blocage à 30 $', async () => {
    const repo = new LocalRepo(null);
    const day10 = new Date('2026-11-10T10:00:00Z');
    await recordApifyCost(repo, 2, day10);
    await recordNexscopeCredits(repo, 2400, day10); // 2 400 × 19 / 24 000 = 1,90 $
    let s = await costSummary(repo, day10);
    expect(s).toMatchObject({ apifyToday: 2, apifyMonth: 2, nexscopeCreditsToday: 2400, nexscopeCreditsMonth: 2400, limit: 30, alert: false, blocked: false });
    expect(s.nexscopeUsdMonth).toBeCloseTo(1.9);
    expect(s.totalMonth).toBeCloseTo(3.9);
    expect(s.projectedMonth).toBeCloseTo(11.7); // 3,90 $ en 10 jours → 11,70 $ sur 30 jours
    // Le lendemain : le jour repart de zéro, le mois continue.
    const day11 = new Date('2026-11-11T10:00:00Z');
    await recordApifyCost(repo, 10, day11);
    s = await costSummary(repo, day11);
    expect([s.apifyToday, s.nexscopeCreditsToday, s.apifyMonth]).toEqual([10, 0, 12]);
    expect(s.alert).toBe(true); // 13,90 $ en 11 jours → 37,91 $ projetés
    expect(s.blocked).toBe(false);
    expect(await monthlyBudgetLeft(repo, day11)).toBeCloseTo(16.1);
    await recordApifyCost(repo, 20, day11);
    expect((await costSummary(repo, day11)).blocked).toBe(true);
    expect(await monthlyBudgetLeft(repo, day11)).toBe(0);
    // Nouveau mois : compteurs à zéro.
    expect((await costSummary(repo, new Date('2026-12-01T10:00:00Z'))).totalMonth).toBe(0);
    expect(await apifySpentToday(repo, day11)).toBe(30);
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

import { describe, expect, it } from 'vitest';
import { appearanceCurve, channelSummary, facets, productVideos, rankProducts } from '@/lib/ranking';
import { catalog, channel, product, tag, video } from './helpers';

const today = '2026-11-29';
const base = catalog({
  channels: [channel('A'), channel('B'), channel('X', { watched: false })],
  videos: [
    video('v1', 'A', { views_gain_7d: 1000, views_gain_30d: 5000, is_short: true }),
    video('v2', 'B', { views_gain_7d: 300, views_gain_30d: 300, is_short: false, published_at: '2026-10-01T00:00:00Z' }),
    video('v3', 'B', { views_gain_7d: 200, views_gain_30d: 9000, is_short: true }),
    video('v4', 'X', { views_gain_7d: 99999, views_gain_30d: 99999 }),
  ],
  products: [product('p1', { price: 25 }), product('p2', { merchant: 'Cdiscount', category: 'Cuisine', price: 80 }), product('p3')],
  tags: [tag('p1', 'v1'), tag('p1', 'v2'), tag('p2', 'v3'), tag('p3', 'v4')],
});

describe('rankProducts', () => {
  it('classe par vues gagnées sur la période, chaînes surveillées seulement', () => {
    const r = rankProducts(base, { period: 7, format: 'tous' }, today);
    expect(r.map((x) => x.product.id)).toEqual(['p1', 'p2']);
    expect(r[0]).toMatchObject({ periodViews: 1300, videoCount: 2, channelCount: 2 });
  });

  it('change d’ordre sur 30 jours', () => {
    expect(rankProducts(base, { period: 30, format: 'tous' }, today).map((x) => x.product.id)).toEqual(['p2', 'p1']);
  });

  it('filtre le format : ne compte que les Shorts', () => {
    const r = rankProducts(base, { period: 7, format: 'short' }, today);
    expect(r[0]).toMatchObject({ periodViews: 1000, videoCount: 1 });
    expect(rankProducts(base, { period: 7, format: 'long' }, today).map((x) => x.product.id)).toEqual(['p1']);
  });

  it('filtre marchand, catégorie, prix et recherche sans accents', () => {
    expect(rankProducts(base, { period: 7, format: 'tous', merchant: 'Cdiscount' }, today).map((x) => x.product.id)).toEqual(['p2']);
    expect(rankProducts(base, { period: 7, format: 'tous', category: 'Cuisine' }, today).map((x) => x.product.id)).toEqual(['p2']);
    expect(rankProducts(base, { period: 7, format: 'tous', priceMax: 50 }, today).map((x) => x.product.id)).toEqual(['p1']);
    expect(rankProducts(base, { period: 7, format: 'tous', q: 'PRODUIT P2' }, today).map((x) => x.product.id)).toEqual(['p2']);
  });

  it('tri par nombre de vidéos', () => {
    expect(rankProducts(base, { period: 30, format: 'tous', sort: 'videos' }, today)[0].product.id).toBe('p1');
  });

  it('facettes : marchands et catégories des chaînes surveillées', () => {
    expect(facets(base)).toEqual({ merchants: ['Amazon', 'Cdiscount'], categories: ['Cuisine', 'Maison'] });
  });
});

describe('fiche produit et espion', () => {
  it('liste les vidéos d’un produit, les plus vues d’abord', () => {
    const items = productVideos(base, 'p1');
    expect(items.map((i) => i.video.id)).toEqual(['v1', 'v2']);
    expect(items[0].channel?.id).toBe('A');
  });

  it('courbe d’apparition : vidéos cumulées et vues reportées', () => {
    const items = productVideos(
      catalog({ ...base, videos: [video('v1', 'A', { published_at: '2026-11-27T00:00:00Z' }), video('v2', 'B', { published_at: '2026-11-28T00:00:00Z' })] }),
      'p1',
    );
    const curve = appearanceCurve(items, [{ video_id: 'v1', day: '2026-11-27', views: 10 }, { video_id: 'v1', day: '2026-11-29', views: 30 }, { video_id: 'v2', day: '2026-11-28', views: 5 }], today);
    expect(curve).toEqual([
      { day: '2026-11-27', videos: 1, views: 10 },
      { day: '2026-11-28', videos: 2, views: 15 },
      { day: '2026-11-29', videos: 2, views: 35 },
    ]);
  });

  it('résumé d’une chaîne : produits et vidéos', () => {
    const s = channelSummary(base, 'B');
    expect(s.products.map((p) => p.product.id).sort()).toEqual(['p1', 'p2']);
    expect(s.videos).toHaveLength(2);
    expect(s.totalViews).toBe(2000);
  });
});

describe('tri par classement des ventes Amazon', () => {
  it('n° 1 d’abord, produits sans classement à la fin', () => {
    const c = catalog({
      channels: [channel('A')],
      videos: [video('v1', 'A'), video('v2', 'A'), video('v3', 'A')],
      products: [product('p1', { sales_rank: 900 }), product('p2', { sales_rank: null }), product('p3', { sales_rank: 12 })],
      tags: [tag('p1', 'v1'), tag('p2', 'v2'), tag('p3', 'v3')],
    });
    expect(rankProducts(c, { period: 7, format: 'tous', sort: 'classement' }, '2026-11-29').map((r) => r.product.id)).toEqual(['p3', 'p1', 'p2']);
  });
});

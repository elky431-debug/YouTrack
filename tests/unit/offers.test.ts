import { describe, expect, it } from 'vitest';
import { AiUnavailableError, buildScriptPrompt, disclosureFor, generateShortScript, simulatedScript, withDisclosure } from '@/lib/ai/scripts';
import { openaiCosts, openaiCostUsd, recordOpenaiCost } from '@/lib/costs';
import { planFromSubscriptions } from '@/lib/billing';
import { newRadarCreators, parseIdentifiers, radarGroup, trackerMatches } from '@/lib/brand-radar';
import { buildCreatorRows, searchCreators } from '@/lib/creators';
import { csvCell, toCsv } from '@/lib/csv-export';
import { LocalRepo } from '@/lib/db/local';
import type { BrandTracker, Subscription } from '@/lib/db/types';
import { renderCompetitorDigest } from '@/lib/email/competitor-digest';
import { accountTier, atLeast, limitsOf } from '@/lib/entitlements';
import { detectTrending } from '@/lib/trending';
import { catalog, channel, product, video } from './helpers';

const sub = (plan: Subscription['plan'], status = 'active'): Subscription => ({
  id: `s-${plan}`,
  user_id: 'u1',
  plan,
  market: 'FR',
  status,
  provider: 'whop',
  current_period_end: null,
  cancel_at_period_end: false,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
});

describe('droits par offre', () => {
  it('Créateur, Pro, Marque ; admin = Marque, accès offert = Pro', () => {
    expect(accountTier({ plan: 'tagtout' })).toBe('createur');
    expect(accountTier({ plan: 'fondateur' })).toBe('createur');
    expect(accountTier({ plan: 'pro' })).toBe('pro');
    expect(accountTier({ plan: 'marque' })).toBe('marque');
    expect(accountTier({ plan: 'aucun' })).toBeNull();
    expect(accountTier({ plan: 'aucun', isAdmin: true })).toBe('marque');
    expect(accountTier({ plan: 'aucun', freeAccess: true })).toBe('pro');
    expect(accountTier({ plan: 'marque', freeAccess: true })).toBe('marque');
    expect(limitsOf('createur')).toMatchObject({ spyPerDay: 3, scriptsPerMonth: 0, csvExport: false, trendAlerts: false, brandRadar: false });
    expect(limitsOf('pro')).toMatchObject({ spyPerDay: 10, scriptsPerMonth: 30, csvExport: true, trendAlerts: true, brandRadar: false, creatorSearch: false });
    expect(limitsOf('marque')).toMatchObject({ spyPerDay: 10, scriptsPerMonth: 30, csvExport: true, trendAlerts: true, brandRadar: true, creatorSearch: true });
    expect(atLeast('marque', 'pro')).toBe(true);
    expect(atLeast('createur', 'pro')).toBe(false);
  });

  it('plusieurs abonnements : le plus haut niveau l’emporte', () => {
    expect(planFromSubscriptions([sub('tagtout'), sub('pro')])).toBe('pro');
    expect(planFromSubscriptions([sub('pro'), sub('marque')])).toBe('marque');
    expect(planFromSubscriptions([sub('fondateur'), sub('tagtout')])).toBe('fondateur');
    expect(planFromSubscriptions([sub('marque', 'canceled'), sub('tagtout')])).toBe('tagtout');
  });
});

describe('produits qui décollent', () => {
  const now = new Date('2026-11-30T09:00:00Z');
  const recent = '2026-11-29T20:00:00Z';
  const old = '2026-11-20T10:00:00Z';

  it('3 créateurs atteints en 48 h, ou vues doublées (1 000 vues au moins avant)', () => {
    const c = catalog({
      channels: [channel('A'), channel('B'), channel('C')],
      videos: [video('va', 'A'), video('vb', 'B'), video('vc', 'C'), video('vd', 'A'), video('ve', 'B')],
      products: [product('monte'), product('double'), product('petit')],
      tags: [
        { product_id: 'monte', video_id: 'va', first_seen_at: old },
        { product_id: 'monte', video_id: 'vb', first_seen_at: recent },
        { product_id: 'monte', video_id: 'vc', first_seen_at: recent },
        { product_id: 'double', video_id: 'vd', first_seen_at: old },
        { product_id: 'petit', video_id: 've', first_seen_at: old },
      ],
    });
    const views = [
      { video_id: 'vd', day: '2026-11-28', views: 4000 },
      { video_id: 'vd', day: '2026-11-30', views: 9000 },
      { video_id: 've', day: '2026-11-28', views: 300 },
      { video_id: 've', day: '2026-11-30', views: 900 },
    ];
    const found = detectTrending(c, views, now);
    expect(found.map((x) => [x.product.id, x.reason])).toEqual([
      ['monte', 'createurs'],
      ['double', 'vues'],
    ]);
    expect(found[0]).toMatchObject({ channelsBefore: 1, channelsNow: 3 });
    expect(found[1]).toMatchObject({ viewsBefore: 4000, viewsNow: 9000 });
  });
});

describe('radar marque', () => {
  const tracker = (patch: Partial<BrandTracker> = {}): BrandTracker => ({
    id: 't1',
    user_id: 'u1',
    kind: 'marque',
    name: 'Ma marque',
    market: 'FR',
    asins: [],
    keywords: [],
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
    ...patch,
  });

  it('ASIN, liens Amazon et mots-clés ; mots entiers seulement', () => {
    expect(parseIdentifiers('B0ABCDE123, https://www.amazon.fr/dp/B0FGHIJ456?tag=x\nMoulinex ; https://exemple.fr')).toEqual({
      asins: ['B0ABCDE123', 'B0FGHIJ456'],
      keywords: ['Moulinex'],
    });
    const t = tracker({ asins: ['B0ABCDE123'], keywords: ['Moulinex'] });
    expect(trackerMatches(t, { key: 'amazon:B0ABCDE123', url: null, title: 'Autre chose' })).toBe(true);
    expect(trackerMatches(t, { key: 'x', url: null, title: 'Friteuse MOULINEX Easy Fry' })).toBe(true);
    expect(trackerMatches(t, { key: 'x', url: null, title: 'Friteuse Moulinexpro' })).toBe(false);
  });

  it('créateurs, vidéos, vues, nouveaux créateurs ; alerte du jour', () => {
    const c = catalog({
      channels: [channel('A'), channel('B')],
      videos: [video('v1', 'A', { views: 5000, views_gain_30d: 2000 }), video('v2', 'B', { views: 1000, views_gain_30d: 800 })],
      products: [product('p1', { title: 'Friteuse Moulinex Easy Fry' }), product('p2', { title: 'Grille-pain Seb' })],
      tags: [
        { product_id: 'p1', video_id: 'v1', first_seen_at: '2026-10-01T10:00:00Z' },
        { product_id: 'p1', video_id: 'v2', first_seen_at: '2026-11-29T10:00:00Z' },
        { product_id: 'p2', video_id: 'v2', first_seen_at: '2026-11-29T10:00:00Z' },
      ],
    });
    const t = tracker({ keywords: ['Moulinex'] });
    const g = radarGroup(c, t, new Date('2026-11-30T09:00:00Z'));
    expect(g.totals).toMatchObject({ products: 1, creators: 2, videos: 2, views: 6000, views30: 2800, newCreators30: 1 });
    expect(g.creators.map((x) => x.channel.id)).toEqual(['A', 'B']);
    const alerts = newRadarCreators(c, [t], '2026-11-28T00:00:00Z');
    expect(alerts.map((a) => a.channel.id)).toEqual(['B']);
  });
});

describe('recherche de créateurs', () => {
  it('filtres : niche, pays, vues moyennes, produits, marchand ; aucune adresse e-mail', () => {
    const c = catalog({
      channels: [channel('A', { country: 'FR' }), channel('B', { country: 'BE' })],
      videos: [video('v1', 'A', { views: 10000, title: 'Friteuse test' }), video('v2', 'A', { views: 20000 }), video('v3', 'B', { views: 500 })],
      products: [product('p1', { category: 'Cuisine', merchant: 'Amazon' }), product('p2', { category: 'Cuisine', merchant: 'Cdiscount' }), product('p3', { category: 'Mode' })],
      tags: [
        { product_id: 'p1', video_id: 'v1', first_seen_at: '2026-11-20T10:00:00Z' },
        { product_id: 'p2', video_id: 'v2', first_seen_at: '2026-11-20T10:00:00Z' },
        { product_id: 'p3', video_id: 'v3', first_seen_at: '2026-11-20T10:00:00Z' },
      ],
    });
    const rows = buildCreatorRows(c);
    const a = rows.find((r) => r.channel.id === 'A')!;
    expect(a).toMatchObject({ niche: 'Cuisine', videos: 2, avgViews: 15000, products: 2, merchants: ['Amazon', 'Cdiscount'] });
    expect(searchCreators(rows, { country: 'FR' }).map((r) => r.channel.id)).toEqual(['A']);
    expect(searchCreators(rows, { minAvgViews: 1000 }).map((r) => r.channel.id)).toEqual(['A']);
    expect(searchCreators(rows, { merchant: 'Cdiscount' }).map((r) => r.channel.id)).toEqual(['A']);
    expect(searchCreators(rows, { niche: 'Mode' }).map((r) => r.channel.id)).toEqual(['B']);
    expect(searchCreators(rows, { minProducts: 2 }).map((r) => r.channel.id)).toEqual(['A']);
    expect(JSON.stringify(rows)).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i);
  });

  it('listes : seulement les siennes', async () => {
    const repo = new LocalRepo(null);
    const mine = await repo.createCreatorList('u1', 'À contacter');
    await repo.setCreatorInList('u1', mine.id, 'UC1', true);
    await repo.setCreatorInList('u2', mine.id, 'UC2', true);
    expect((await repo.listCreatorLists('u1'))[0].items.map((i) => i.channel_id)).toEqual(['UC1']);
    await repo.deleteCreatorList('u2', mine.id);
    expect(await repo.listCreatorLists('u1')).toHaveLength(1);
  });
});

describe('export CSV', () => {
  it('séparateur selon la langue, guillemets, formules neutralisées', () => {
    expect(csvCell('a;b', ';')).toBe('"a;b"');
    expect(csvCell('dit "oui"', ',')).toBe('"dit ""oui"""');
    expect(csvCell('=HYPERLINK("x")', ';')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell(null, ';')).toBe('');
    const csv = toCsv(['Produit', 'Vues'], [['Friteuse', 1200]], 'fr');
    expect(csv.startsWith('﻿Produit;Vues\r\nFriteuse;1200')).toBe(true);
    expect(toCsv(['Product'], [['Fryer']], 'en')).toContain('Product\r\nFryer');
  });
});

describe('scripts Short', () => {
  const input = {
    product: product('p1', { title: 'Friteuse sans huile 6 L', price: 89.9 }),
    videos: [video('v1', 'A', { title: 'J’ai testé la friteuse la plus vendue', views: 120000, is_short: true })],
    locale: 'fr' as const,
    market: 'FR' as const,
  };

  it('consignes : mention publicité, aucun gain promis, vidéos qui marchent', () => {
    const { system, user } = buildScriptPrompt(input);
    expect(system).toContain(disclosureFor('FR', 'fr'));
    expect(system).toMatch(/Never promise earnings/);
    expect(user).toContain('Friteuse sans huile 6 L');
    expect(user).toContain('J’ai testé la friteuse la plus vendue');
    expect(disclosureFor('US', 'en')).toMatch(/#ad/);
  });

  it('mention ajoutée si absente, gardée si présente', () => {
    expect(withDisclosure('Mon avis', 'FR', 'fr').startsWith('Publicité')).toBe(true);
    expect(withDisclosure('Collaboration commerciale avec X', 'FR', 'fr')).toBe('Collaboration commerciale avec X');
    expect(withDisclosure('My take', 'US', 'en').startsWith('#ad')).toBe(true);
  });

  it('sans clé, en local : script d’exemple signalé', async () => {
    const r = await generateShortScript(input, new LocalRepo(null));
    expect(r.model).toBeNull();
    expect(r.content.simulated).toBe(true);
    expect(r.content.description).toMatch(/Publicité/);
    expect(simulatedScript({ ...input, locale: 'en', market: 'US' }).description).toMatch(/#ad/);
  });
});

describe('coûts OpenAI et plafond du mois', () => {
  it('coût = jetons × prix du modèle ; modèle inconnu au prix le plus haut', () => {
    expect(openaiCostUsd('gpt-6-luna', 1_300, 3_800)).toBeCloseTo(0.00203, 5);
    expect(openaiCostUsd('gpt-6-luna-2026-11-01', 1_000_000, 0)).toBeCloseTo(0.1, 5);
    expect(openaiCostUsd('modele-inconnu', 1_000_000, 1_000_000)).toBeCloseTo(35, 5);
  });

  it('plafond de 10 $ atteint : plus aucun appel jusqu’au 1er du mois', async () => {
    const repo = new LocalRepo(null);
    const now = new Date('2026-12-15T10:00:00Z');
    await recordOpenaiCost(repo, 4, now);
    expect(await openaiCosts(repo, now)).toMatchObject({ month: 4, budget: 10, blocked: false, alert: false });
    await recordOpenaiCost(repo, 6, now);
    expect((await openaiCosts(repo, now)).blocked).toBe(true);
    const previous = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = 'cle-de-test';
    try {
      const script = { product: product('p1', { title: 'Friteuse sans huile', price: 79 }), videos: [], locale: 'fr' as const, market: 'FR' as const };
      await expect(generateShortScript(script, repo, now)).rejects.toEqual(new AiUnavailableError('budget'));
    } finally {
      if (previous === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = previous;
    }
    expect((await openaiCosts(repo, new Date('2027-01-02T10:00:00Z'))).blocked).toBe(false);
  });
});

describe('e-mail du jour : sections Pro et Marque', () => {
  it('produits qui décollent et nouveaux créateurs, sans nouveautés de concurrents', () => {
    const p = product('p1', { title: 'Friteuse Moulinex' });
    const mail = renderCompetitorDigest(
      [],
      { siteUrl: 'https://tagtout.fr', unsubscribe: 'https://tagtout.fr/d' },
      'fr',
      {
        trending: [{ product: p, reason: 'createurs', channelsBefore: 1, channelsNow: 3, viewsBefore: null, viewsNow: null }],
        radar: [
          {
            tracker: { id: 't', user_id: 'u', kind: 'marque', name: 'Ma marque', market: 'FR', asins: [], keywords: ['Moulinex'], created_at: '', updated_at: '' },
            channel: channel('A', { title: 'Cuisine Facile' }),
            product: p,
            video: video('v1', 'A'),
            foundAt: '2026-11-30T06:00:00Z',
          },
        ],
      },
    );
    expect(mail.subject).toBe('1 produit qui décolle sur YouTube');
    expect(mail.html).toContain('Produits qui décollent');
    expect(mail.html).toContain('3 créateurs le taguent (1 il y a 48 h)');
    expect(mail.html).toContain('Cuisine Facile tague Friteuse Moulinex (Ma marque)');
    expect(mail.html).not.toMatch(/\bnull\b|undefined/);
  });
});

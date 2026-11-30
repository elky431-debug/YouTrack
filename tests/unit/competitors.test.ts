import { afterEach, describe, expect, it } from 'vitest';
import { competitorDetail, competitorNews, deduceNiche, progression, rankCompetitors, unseenNewsCount } from '@/lib/competitors';
import { LocalRepo } from '@/lib/db/local';
import { setYoutubeFetchForTests } from '@/lib/data/youtube';
import { discoverChannels, isCandidateChannel, NICHE_KEYWORDS, pickKeywords, searchesLeft } from '@/lib/jobs/discover';
import { catalog, channel, product, tag, video } from './helpers';

afterEach(() => setYoutubeFetchForTests(null));

describe('niche d’une chaîne', () => {
  it('produits tagués (×3) et titres de vidéos (×1)', () => {
    const g = deduceNiche({
      productCategories: ['Cuisine', 'Cuisine', 'Autre', null],
      titles: ['Test du meilleur casque bluetooth', 'Mon avis sur cette friteuse', 'Vlog du dimanche'],
    });
    expect(g.niche).toBe('Cuisine');
    expect(g.scores).toEqual({ Cuisine: 7, 'High-tech': 1 });
    expect([g.products, g.titles]).toEqual([2, 2]);
  });

  it('les titres seuls suffisent ; sans indice, pas de niche inventée', () => {
    expect(deduceNiche({ productCategories: [], titles: ['Ma routine skincare', 'Test du sérum', 'Haul maquillage'] }).niche).toBe('Beauté');
    expect(deduceNiche({ productCategories: ['Autre'], titles: ['Vlog'] })).toMatchObject({ niche: null, products: 0, titles: 0 });
  });
});

describe('progression', () => {
  it('7 derniers jours comparés aux 23 d’avant', () => {
    expect(progression(1400, 3700)).toBe(1); // 200 vues/j contre 100 avant : +100 %
    expect(progression(350, 2650)).toBe(-0.5); // 50 vues/j contre 100 : −50 %
    expect(progression(500, 500)).toBe('nouveau');
    expect(progression(0, 0)).toBeNull();
  });
});

/** Base : trois chaînes, niche Cuisine. */
function base() {
  const friteuse = product('friteuse', { category: 'Cuisine' });
  const poele = product('poele', { category: 'Cuisine' });
  const casque = product('casque', { category: 'High-tech' });
  const blender = product('blender', { category: 'Cuisine' });
  const videos = [
    video('v1', 'UCcuisine', { views: 50_000, views_gain_7d: 7_000, views_gain_30d: 30_000, published_at: '2026-11-20T10:00:00Z' }),
    video('v2', 'UCcuisine', { views: 8_000, views_gain_7d: 1_000, views_gain_30d: 8_000, published_at: '2026-11-25T10:00:00Z' }),
    video('v3', 'UCmontee', { views: 9_000, views_gain_7d: 9_000, views_gain_30d: 9_000, published_at: '2026-11-27T10:00:00Z' }),
    video('v4', 'UCtech', { views: 90_000, views_gain_7d: 10_000, views_gain_30d: 90_000 }),
    video('v5', 'UCmoi', { views: 500, views_gain_7d: 100, views_gain_30d: 500 }),
  ];
  return catalog({
    channels: [channel('UCcuisine'), channel('UCmontee', { watched: false }), channel('UCtech'), channel('UCmoi', { watched: false })],
    videos,
    products: [friteuse, poele, casque, blender],
    tags: [tag('friteuse', 'v1'), tag('poele', 'v1'), tag('blender', 'v2'), tag('poele', 'v3'), tag('casque', 'v4'), tag('poele', 'v5')],
  });
}

describe('classement des concurrents', () => {
  it('chaînes de la niche (surveillées ou non), par vues 30 j ou par progression, sans la chaîne de l’abonné', () => {
    const c = base();
    const byViews = rankCompetitors(c, 'Cuisine', { exclude: 'UCmoi' });
    expect(byViews.map((r) => r.channel.id)).toEqual(['UCcuisine', 'UCmontee']);
    expect(byViews[0]).toMatchObject({ views30: 38_000, views7: 8_000, nicheProducts: 3, products: 3, videos: 2, nicheVideos: 2 });
    expect(byViews[1].progression).toBe('nouveau');
    expect(rankCompetitors(c, 'Cuisine', { exclude: 'UCmoi', sort: 'progression' })[0].channel.id).toBe('UCmontee');
    expect(rankCompetitors(c, 'Cuisine').map((r) => r.channel.id)).toContain('UCmoi');
    expect(rankCompetitors(c, 'High-tech').map((r) => r.channel.id)).toEqual(['UCtech']);
    expect(rankCompetitors(c, 'Jardin')).toEqual([]);
  });

  it('fiche : produits (niche d’abord), meilleures vidéos, produits que l’abonné ne tague pas encore', () => {
    const c = base();
    const d = competitorDetail(c, 'UCcuisine', { niche: 'Cuisine', myChannelId: 'UCmoi' });
    expect(d.products.map((p) => p.product.id)).toEqual(['friteuse', 'poele', 'blender']);
    expect(d.topVideos.map((v) => v.video.id)).toEqual(['v1', 'v2']);
    expect(d.missing?.map((p) => p.product.id)).toEqual(['friteuse', 'blender']);
    // Chaîne de l'abonné inconnue de la base : pas de comparaison possible (null, jamais une liste inventée).
    expect(competitorDetail(c, 'UCcuisine', { niche: 'Cuisine', myChannelId: 'UCinconnue' }).missing).toBeNull();
    expect(competitorDetail(c, 'UCcuisine', { niche: 'Cuisine' }).missing).toBeNull();
  });
});

describe('nouveautés des concurrents surveillés', () => {
  it('vidéos avec produits publiées et relevées après la mise en surveillance ; non vues = pastille', () => {
    const c = base();
    c.tags = c.tags.map((t) => (t.video_id === 'v2' ? { ...t, first_seen_at: '2026-11-26T05:00:00Z' } : t));
    const watched = [{ user_id: 'u1', channel_id: 'UCcuisine', created_at: '2026-11-22T00:00:00Z', seen_at: '2026-11-22T00:00:00Z' }];
    const news = competitorNews(c, watched);
    // v1 : tag relevé avant la surveillance → pas une nouveauté. v2 : publiée et relevée après.
    expect(news.map((n) => n.video.id)).toEqual(['v2']);
    expect(news[0]).toMatchObject({ unseen: true, products: [expect.objectContaining({ id: 'blender' })] });
    expect(unseenNewsCount(c, watched)).toBe(1);
    expect(unseenNewsCount(c, [{ ...watched[0], seen_at: '2026-11-27T00:00:00Z' }])).toBe(0);
    expect(competitorNews(c, [])).toEqual([]);
  });
});

describe('base locale : concurrents et candidates', () => {
  it('surveillance, nouveautés vues, profil, candidates sans doublon', async () => {
    const repo = new LocalRepo(null);
    await repo.setWatchedCompetitor('u1', 'UCcuisine', true);
    await repo.setWatchedCompetitor('u1', 'UCcuisine', true);
    expect(await repo.listWatchedCompetitors('u1')).toHaveLength(1);
    await repo.markCompetitorsSeen('u1', '2026-12-01T00:00:00Z');
    expect((await repo.listWatchedCompetitors('u1'))[0].seen_at).toBe('2026-12-01T00:00:00Z');
    await repo.setWatchedCompetitor('u1', 'UCcuisine', false);
    expect(await repo.listWatchedCompetitors('u1')).toHaveLength(0);

    await repo.saveCompetitorProfile({ user_id: 'u1', channel_url: null, channel_id: null, channel_title: null, niche: 'Cuisine', niche_source: 'choix', niche_scores: {} });
    await repo.saveCompetitorProfile({ user_id: 'u2', channel_url: null, channel_id: null, channel_title: null, niche: 'Cuisine', niche_source: 'choix', niche_scores: {} });
    expect((await repo.countNiches()).get('Cuisine')).toBe(2);

    const row = { id: 'UCnouvelle', title: 'Nouvelle', handle: '@nouvelle', url: 'https://www.youtube.com/@nouvelle', subscribers: 2000, thumbnail_url: null, country: 'FR', niche: 'Cuisine', keyword: 'test air fryer', origin: 'recherche' as const, market: 'FR' as const };
    expect(await repo.addCandidates([row, row], '2026-11-30T07:00:00Z')).toBe(1);
    await repo.setCandidateStatus('UCnouvelle', 'ignoree', '2026-11-30T08:00:00Z');
    // Déjà candidate (même ignorée) : jamais reproposée.
    expect(await repo.addCandidates([row], '2026-12-01T07:00:00Z')).toBe(0);
    expect(await repo.listCandidates({ status: 'nouvelle' })).toHaveLength(0);
  });
});

describe('découverte de chaînes (API YouTube Data, gratuite)', () => {
  it('mots-clés : niches des abonnés d’abord, un par niche et par tour, jamais deux fois en 7 jours', () => {
    const picks = pickKeywords({ nicheCounts: new Map([['Beauté', 3], ['Cuisine', 1]]), lastSearched: new Map([['routine skincare', '2026-11-28']]), today: '2026-11-30', max: 3 });
    expect(picks).toEqual([
      { niche: 'Cuisine', keyword: 'test air fryer' },
      { niche: 'Maison', keyword: 'pépites amazon maison' },
      { niche: 'Bricolage', keyword: 'test outil bricolage' },
    ]);
    expect(pickKeywords({ niche: 'Beauté', nicheCounts: new Map(), lastSearched: new Map(), today: '2026-11-30', max: 2 }).map((p) => p.keyword)).toEqual(
      NICHE_KEYWORDS.Beauté.slice(0, 2),
    );
    expect(isCandidateChannel({ country: 'FR', subscribers: 800 })).toBe(true);
    expect(isCandidateChannel({ country: null, subscribers: null })).toBe(true);
    expect(isCandidateChannel({ country: 'US', subscribers: 80_000 })).toBe(false);
    expect(isCandidateChannel({ country: 'FR', subscribers: 300 })).toBe(false);
  });

  it('chaînes françaises inconnues → candidates de l’admin (jamais surveillées), quota compté', async () => {
    const repo = new LocalRepo(null);
    await repo.upsertChannels([{ id: 'UCdejaconnuexxxxxxxxxxxx', title: 'Connue', url: 'https://www.youtube.com/@connue', watched: true }]);
    const calls: string[] = [];
    setYoutubeFetchForTests(async (input) => {
      const url = new URL(input);
      const path = url.pathname.split('/').pop()!;
      calls.push(path);
      if (path === 'search') {
        return Response.json({
          items: [
            { id: { videoId: 'aaaaaaaaaaa' }, snippet: { channelId: 'UCdejaconnuexxxxxxxxxxxx', channelTitle: 'Connue' } },
            { id: { videoId: 'bbbbbbbbbbb' }, snippet: { channelId: 'UCnouvellefrxxxxxxxxxxxx', channelTitle: 'Nouvelle FR' } },
            { id: { videoId: 'ccccccccccc' }, snippet: { channelId: 'UCamericainexxxxxxxxxxxx', channelTitle: 'US' } },
          ],
        });
      }
      const ids = (url.searchParams.get('id') ?? '').split(',');
      return Response.json({
        items: ids.map((id) => ({
          id,
          snippet: { title: id, customUrl: `@${id.slice(2, 10)}`, country: id.includes('americaine') ? 'US' : 'FR' },
          statistics: { subscriberCount: '4200' },
        })),
      });
    });
    const now = new Date('2026-11-30T08:00:00Z');
    const r = await discoverChannels(repo, { now, niche: 'Cuisine', maxSearches: 2 });
    expect(r).toMatchObject({ searches: 2, found: 2, added: 1 });
    expect(calls.filter((c) => c === 'search')).toHaveLength(2);
    const candidates = await repo.listCandidates();
    expect(candidates).toEqual([expect.objectContaining({ id: 'UCnouvellefrxxxxxxxxxxxx', niche: 'Cuisine', status: 'nouvelle', origin: 'recherche', subscribers: 4200 })]);
    // Jamais ajoutée aux chaînes relevées (donc jamais scannée par Apify) sans l'admin.
    expect((await repo.listChannels()).map((c) => c.id)).toEqual(['UCdejaconnuexxxxxxxxxxxx']);
    // 2 recherches × 100 unités sur les 2 000 réservées.
    expect(await searchesLeft(repo, now)).toBe(18);
    // Le même jour : les mots-clés déjà cherchés sont sautés, les suivants prennent le relais.
    expect((await discoverChannels(repo, { now, niche: 'Cuisine', maxSearches: 2 })).keywords).toEqual(['robot cuisine test', 'gadgets cuisine']);
  });

  it('sans clé YouTube : rien', async () => {
    expect((await discoverChannels(new LocalRepo(null))).message).toMatch(/YOUTUBE_API_KEY/);
  });
});

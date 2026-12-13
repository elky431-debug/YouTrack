import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_COMMISSION_RATES } from '@/lib/commission';
import { setYoutubeFetchForTests } from '@/lib/data/youtube';
import { LocalRepo } from '@/lib/db/local';
import type { OldVideo } from '@/lib/db/types';
import { analyzeOldVideos, OldVideosError } from '@/lib/jobs/old-videos';
import { keywords, suggestProducts } from '@/lib/old-videos';
import { catalog, channel, product, tag, video } from './helpers';

afterEach(() => setYoutubeFetchForTests(null));

const ME = 'UCmachaine0000000000000a';
const oldVideo = (id: string, title: string, patch: Partial<OldVideo> = {}): OldVideo => ({
  id,
  title,
  description: '',
  tags: [],
  views: 1000,
  published_at: '2026-10-01T10:00:00Z',
  is_short: true,
  ...patch,
});

/** Base : friteuse taguée par 2 autres chaînes, mandoline par 1, balance par moi seul, cigarette électronique interdite. */
function base() {
  return catalog({
    channels: [channel(ME), channel('UCautre1'), channel('UCautre2')],
    videos: [
      video('v1', 'UCautre1', { views: 90_000 }),
      video('v2', 'UCautre2', { views: 40_000 }),
      video('v3', 'UCautre1', { views: 5_000 }),
      video('v4', ME, { views: 70_000 }),
      video('v5', 'UCautre2', { views: 300_000 }),
      video('v6', 'UCautre1', { views: 1_000 }),
    ],
    products: [
      product('friteuse', { title: 'Friteuse sans huile Ninja 6 L', category: 'Cuisine', price: 99.99 }),
      product('mandoline', { title: 'Mandoline de cuisine réglable', category: 'Cuisine', price: 20 }),
      product('balance', { title: 'Balance de cuisine connectée', category: 'Cuisine', price: 30 }),
      product('vape', { title: 'Cigarette électronique friteuse arôme', category: 'Autre', price: 25 }),
      product('lampe', { title: 'Lampe de bureau LED', category: 'Maison', price: 15 }),
      product('tapis', { title: 'Tapis de yoga épais', category: 'Sport', price: 25 }),
    ],
    tags: [tag('friteuse', 'v1'), tag('friteuse', 'v2'), tag('mandoline', 'v3'), tag('balance', 'v4'), tag('vape', 'v5'), tag('lampe', 'v6'), tag('tapis', 'v6')],
  });
}

describe('mots-clés', () => {
  it('sans accents, mots vides, liens, pseudos ni pluriels simples', () => {
    expect(keywords('Mes 3 FRITEUSES préférées ! https://amzn.to/xyz @moi #cuisine')).toEqual(['friteuse', 'preferee', 'cuisine']);
    expect(keywords('Test et avis : le meilleur unboxing')).toEqual([]);
  });
});

describe('produits proposés pour une vidéo', () => {
  it('3 produits au plus, qui collent au sujet, triés par vues chez les autres créateurs', () => {
    const rates = DEFAULT_COMMISSION_RATES.FR;
    const [row] = suggestProducts([oldVideo('x1', 'Ma friteuse et ma mandoline pour la cuisine du soir')], base(), { channelId: ME, rates, exclude: (p) => p.id === 'vape' });
    expect(row.suggestions.map((s) => s.product.id)).toEqual(['friteuse', 'mandoline']);
    expect(row.suggestions[0]).toMatchObject({ othersViews: 130_000, othersCreators: 2, gain: { amount: 5, rate: 5 } });
    expect(row.suggestions[0].matched).toContain('friteuse');
  });

  it('jamais un produit tagué seulement par la chaîne elle-même, ni déjà tagué sur la vidéo, ni interdit', () => {
    const cat = base();
    const rows = suggestProducts([oldVideo('v4', 'Balance de cuisine connectée et friteuse')], cat, {
      channelId: ME,
      exclude: (p) => p.id === 'vape',
    });
    const ids = rows[0].suggestions.map((s) => s.product.id);
    expect(ids).not.toContain('balance');
    expect(ids).not.toContain('vape');
    expect(ids).toContain('friteuse');
  });

  it('un mot de la description seule ne suffit pas, deux mots rares oui', () => {
    const cat = base();
    expect(suggestProducts([oldVideo('x2', 'Ma routine du matin', { description: 'Avec ma lampe' })], cat, { channelId: ME })[0].suggestions).toEqual([]);
    expect(suggestProducts([oldVideo('x3', 'Ma routine du matin', { description: 'Tapis de yoga au salon' })], cat, { channelId: ME })[0].suggestions.map((s) => s.product.id)).toEqual(['tapis']);
  });

  it('aucun produit quand rien ne colle au sujet', () => {
    expect(suggestProducts([oldVideo('x4', 'Visite de Lisbonne en trois jours')], base(), { channelId: ME })[0].suggestions).toEqual([]);
  });
});

describe('analyse de chaîne (API YouTube Data, gratuite)', () => {
  function fakeYoutube(calls: string[]) {
    setYoutubeFetchForTests(async (input) => {
      const url = new URL(input);
      const path = url.pathname.split('/').pop()!;
      calls.push(path);
      if (path === 'channels') {
        const handle = url.searchParams.get('forHandle') ?? '@machaine';
        const id = handle === '@autre' ? 'UCautrechaine00000000000' : ME;
        return Response.json({ items: [{ id, snippet: { title: handle.slice(1), customUrl: handle }, statistics: { subscriberCount: '1200' } }] });
      }
      if (path === 'playlistItems') {
        return Response.json({ items: [{ contentDetails: { videoId: 'aaaaaaaaaaa', videoPublishedAt: '2026-09-01T10:00:00Z' } }, { contentDetails: { videoId: 'bbbbbbbbbbb' } }] });
      }
      return Response.json({
        items: (url.searchParams.get('id') ?? '').split(',').map((id) => ({
          id,
          snippet: { title: `Ma friteuse ${id}`, description: 'Recette rapide', tags: ['air fryer'], publishedAt: '2026-09-01T10:00:00Z' },
          statistics: { viewCount: '4200' },
          contentDetails: { duration: 'PT45S' },
        })),
      });
    });
  }

  it('50 dernières vidéos avec description ; même chaîne rouverte sans compter ; 1 nouvelle chaîne par jour', async () => {
    const repo = new LocalRepo(null);
    const calls: string[] = [];
    fakeYoutube(calls);
    const now = new Date('2026-12-13T09:00:00Z');
    const input = { userId: 'u1', market: 'FR' as const, url: 'youtube.com/@machaine', perDay: 1, now };
    const first = await analyzeOldVideos(repo, input);
    expect(first.reused).toBe(false);
    expect(first.analysis.videos).toEqual([
      expect.objectContaining({ id: 'aaaaaaaaaaa', title: 'Ma friteuse aaaaaaaaaaa', description: 'Recette rapide', tags: ['air fryer'], views: 4200, is_short: true }),
      expect.objectContaining({ id: 'bbbbbbbbbbb' }),
    ]);
    expect(calls).toEqual(['channels', 'playlistItems', 'videos']);

    const again = await analyzeOldVideos(repo, { ...input, now: new Date('2026-12-14T09:00:00Z') });
    expect(again).toMatchObject({ reused: true, analysis: { id: first.analysis.id } });

    await expect(analyzeOldVideos(repo, { ...input, url: '@autre' })).rejects.toMatchObject({ code: 'quota' });
    const tomorrow = await analyzeOldVideos(repo, { ...input, url: '@autre', now: new Date('2026-12-14T09:00:00Z') });
    expect(tomorrow.analysis.channel_id).toBe('UCautrechaine00000000000');
  });

  it('chaîne analysée par un autre abonné depuis moins de 7 jours : reprise sans relire les vidéos', async () => {
    const repo = new LocalRepo(null);
    const calls: string[] = [];
    fakeYoutube(calls);
    const now = new Date('2026-12-13T09:00:00Z');
    await analyzeOldVideos(repo, { userId: 'u1', market: 'FR', url: '@machaine', perDay: 1, now });
    calls.length = 0;
    const other = await analyzeOldVideos(repo, { userId: 'u2', market: 'FR', url: '@machaine', perDay: 1, now: new Date('2026-12-15T09:00:00Z') });
    expect(calls).toEqual(['channels']);
    expect(other.analysis).toMatchObject({ user_id: 'u2', sample: false, fetched_at: now.toISOString() });
    expect(other.analysis.videos).toHaveLength(2);
  });

  it('panne de l’API YouTube : indisponible (pas « introuvable ») ; chaîne inexistante : introuvable', async () => {
    const repo = new LocalRepo(null);
    setYoutubeFetchForTests(async () => {
      throw new Error('réseau coupé');
    });
    await expect(analyzeOldVideos(repo, { userId: 'u1', market: 'FR', url: '@machaine', perDay: 1 })).rejects.toMatchObject({ code: 'indisponible' });
    setYoutubeFetchForTests(async () => Response.json({ items: [] }));
    await expect(analyzeOldVideos(repo, { userId: 'u1', market: 'FR', url: '@personne', perDay: 1 })).rejects.toMatchObject({ code: 'introuvable' });
  });

  it('adresse illisible refusée, offre sans la fonction bloquée', async () => {
    const repo = new LocalRepo(null);
    fakeYoutube([]);
    await expect(analyzeOldVideos(repo, { userId: 'u1', market: 'FR', url: 'pas une chaîne', perDay: 1 })).rejects.toBeInstanceOf(OldVideosError);
    await expect(analyzeOldVideos(repo, { userId: 'u1', market: 'FR', url: '@machaine', perDay: 0 })).rejects.toMatchObject({ code: 'quota' });
  });
});

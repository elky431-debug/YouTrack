import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setRepoForTests } from '@/lib/db';
import { LocalRepo } from '@/lib/db/local';
import { setProviderForTests } from '@/lib/data/provider';
import type { ScanState, ScrapedTag, ShoppingDataProvider } from '@/lib/data/types';
import { ingestTags } from '@/lib/jobs/ingest';
import { DAILY_JOB, tick } from '@/lib/jobs/refresh';
import { pollChannelScan, requestChannelScan, SPY_DAILY_LIMIT, SpyError } from '@/lib/jobs/spy';

const UC = 'UC1234567890123456789012';

function tagFor(videoId: string, views: number, productTitle: string, channel: Partial<ScrapedTag['video']['channel']> = {}): ScrapedTag {
  return {
    video: {
      id: videoId,
      url: `https://www.youtube.com/shorts/${videoId}`,
      title: `Vidéo ${videoId}`,
      publishedAt: '2026-11-27T10:00:00Z',
      views,
      isShort: true,
      thumbnail: null,
      channel: { id: UC, handle: '@lestests', title: 'Les tests', url: 'https://www.youtube.com/@lestests', subscribers: 1200, thumbnail: null, ...channel },
    },
    product: { externalId: null, title: productTitle, price: 30, currency: 'EUR', merchant: 'Amazon', url: `https://www.amazon.fr/dp/B0${productTitle.padEnd(8, 'X').slice(0, 8).toUpperCase()}`, image: null, category: null },
  };
}

/** Faux fournisseur : un passage reste « en cours » jusqu'à ce qu'on le termine. */
class FakeProvider implements ShoppingDataProvider {
  readonly name = 'apify' as const;
  runs = new Map<string, ScanState>();
  started: string[][] = [];
  async startScan(urls: string[]) {
    const id = `run_${this.started.length}`;
    this.started.push(urls);
    this.runs.set(id, { status: 'en_cours', tags: [], skipped: 0, costUsd: null });
    return id;
  }
  async getScan(id: string) {
    return this.runs.get(id)!;
  }
}

let repo: LocalRepo;
let provider: FakeProvider;

beforeEach(() => {
  repo = new LocalRepo(null);
  provider = new FakeProvider();
  setRepoForTests(repo);
  setProviderForTests(provider);
});

afterEach(() => {
  setRepoForTests(null);
  setProviderForTests(null);
});

describe('enregistrement des tags', () => {
  it('crée chaîne, vidéos, produits, tags et vues du jour ; le même produit n’est créé qu’une fois', async () => {
    const stats = await ingestTags(repo, [tagFor('aaaaaaaaaaa', 100, 'FRITEUSE'), tagFor('bbbbbbbbbbb', 50, 'FRITEUSE'), tagFor('bbbbbbbbbbb', 50, 'LAMPE')], {
      today: '2026-11-29',
      nowIso: '2026-11-29T05:00:00Z',
    });
    expect(stats).toEqual({ videos: 2, products: 2, tags: 3, withoutChannel: 0 });
    const d = repo.dump();
    expect(d.channels).toHaveLength(1);
    expect(d.channels[0]).toMatchObject({ id: UC, watched: false, title: 'Les tests' });
    expect(d.products.map((p) => p.category)).toEqual(['Cuisine', 'Maison']);
    expect(d.daily_views).toHaveLength(2);
  });

  it('une chaîne enregistrée sous son @pseudo prend son identifiant UC… et reste surveillée', async () => {
    await repo.upsertChannels([{ id: '@lestests', handle: '@lestests', title: 'lestests', url: 'https://www.youtube.com/@lestests', watched: true }]);
    await ingestTags(repo, [tagFor('aaaaaaaaaaa', 100, 'FRITEUSE')], { today: '2026-11-29', nowIso: '2026-11-29T05:00:00Z' });
    const d = repo.dump();
    expect(d.channels.map((c) => [c.id, c.watched])).toEqual([[UC, true]]);
    expect(d.videos[0].channel_id).toBe(UC);
  });
});

describe('relevé quotidien', () => {
  it('attend 5 h (Paris), lance, suit, enregistre puis calcule les gains', async () => {
    await repo.upsertChannels([{ id: UC, handle: '@lestests', title: 'Les tests', url: 'https://www.youtube.com/@lestests', watched: true }]);
    expect((await tick({ now: new Date('2026-11-29T02:00:00Z') })).daily).toBe('rien');
    expect((await tick({ now: new Date('2026-11-29T05:00:00Z') })).daily).toBe('lance');
    expect(provider.started).toEqual([['https://www.youtube.com/@lestests']]);
    expect((await tick({ now: new Date('2026-11-29T05:15:00Z') })).daily).toBe('en_cours');
    provider.runs.set('run_0', { status: 'termine', tags: [tagFor('aaaaaaaaaaa', 100, 'FRITEUSE')], skipped: 1, costUsd: 0.12 });
    expect((await tick({ now: new Date('2026-11-29T05:30:00Z') })).daily).toBe('ok');
    const run = (await repo.listCronRuns(5)).find((r) => r.job === DAILY_JOB)!;
    expect(run.status).toBe('ok');
    expect(repo.dump().videos[0]).toMatchObject({ views_gain_7d: 100, views_gain_30d: 100 });
    // Une seule fois par jour.
    expect((await tick({ now: new Date('2026-11-29T08:00:00Z') })).daily).toBe('rien');
    expect(provider.started).toHaveLength(1);
  });

  it('sans chaîne surveillée : terminé avec un message', async () => {
    expect((await tick({ now: new Date('2026-11-29T06:00:00Z') })).daily).toBe('ok');
  });
});

describe('espion de chaînes', () => {
  it('lance l’analyse, puis enregistre les résultats sous le vrai identifiant', async () => {
    const id = await requestChannelScan(repo, 'u1', 'https://www.youtube.com/@lestests');
    expect(id).toBe('@lestests');
    expect((await repo.getChannel(id))?.last_run_status).toBe('en_cours');
    provider.runs.set('run_0', { status: 'termine', tags: [tagFor('aaaaaaaaaaa', 100, 'FRITEUSE')], skipped: 0, costUsd: 0 });
    const done = await pollChannelScan(repo, id);
    expect(done).toMatchObject({ id: UC, last_run_status: 'termine', source: 'utilisateur', watched: false });
    // Déjà à jour : servie sans nouvelle analyse.
    expect(await requestChannelScan(repo, 'u1', '@lestests')).toBe(UC);
    expect(provider.started).toHaveLength(1);
  });

  it('refuse une adresse illisible et plafonne les analyses par jour', async () => {
    await expect(requestChannelScan(repo, 'u1', 'https://example.com')).rejects.toBeInstanceOf(SpyError);
    for (let i = 0; i < SPY_DAILY_LIMIT; i++) await requestChannelScan(repo, 'u1', `@chaine${i}`);
    await expect(requestChannelScan(repo, 'u1', '@encoreune')).rejects.toThrow(/ces dernières 24 heures/);
  });
});

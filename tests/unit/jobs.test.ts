import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setRepoForTests } from '@/lib/db';
import { LocalRepo } from '@/lib/db/local';
import { apifySpentToday } from '@/lib/costs';
import { setProviderForTests } from '@/lib/data/provider';
import type { ScanOptions, ScanState, ScrapedTag, ShoppingDataProvider } from '@/lib/data/types';
import { setYoutubeFetchForTests } from '@/lib/data/youtube';
import { ingestTags } from '@/lib/jobs/ingest';
import { DAILY_JOB, tick } from '@/lib/jobs/refresh';
import { pollChannelScan, requestChannelScan, SPY_DAILY_LIMIT, SpyError } from '@/lib/jobs/spy';
import { isActiveChannel } from '@/lib/jobs/video-scan';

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
  options: Array<ScanOptions | undefined> = [];
  async startScan(urls: string[], options?: ScanOptions) {
    const id = `run_${this.started.length}`;
    this.started.push(urls);
    this.options.push(options);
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
  setYoutubeFetchForTests(null);
});

/** Pseudo → identifiant UC… de 24 caractères. */
const ucOf = (handle: string) => `UC${handle.replace(/[^a-z0-9]/gi, '').padEnd(22, 'x').slice(0, 22)}`;

/**
 * Fausse API YouTube Data (gratuite) : chaînes retrouvées par @pseudo, dernières mises en ligne (`uploads`), vues des
 * vidéos. Garde la liste des appels.
 */
function fakeYoutube(uploads: Record<string, Array<{ id: string; at: string }>>, views: Record<string, number> = {}) {
  const calls: string[] = [];
  const known: Record<string, string> = { [UC]: '@lestests' };
  setYoutubeFetchForTests(async (input) => {
    const url = new URL(input);
    const path = url.pathname.split('/').pop()!;
    calls.push(`${path} ${url.searchParams.get('playlistId') ?? url.searchParams.get('forHandle') ?? url.searchParams.get('id') ?? ''}`);
    if (path === 'channels') {
      const handle = url.searchParams.get('forHandle');
      const ids = handle ? [handle === '@lestests' ? UC : ucOf(handle)] : (url.searchParams.get('id') ?? '').split(',');
      return Response.json({
        items: ids.map((id) => ({ id, snippet: { title: known[id] ?? handle ?? id, customUrl: known[id] ?? handle ?? undefined, country: 'FR' }, statistics: { subscriberCount: '1200' } })),
      });
    }
    if (path === 'playlistItems') {
      const channelId = `UC${url.searchParams.get('playlistId')!.slice(2)}`;
      return Response.json({ items: (uploads[channelId] ?? []).map((u) => ({ contentDetails: { videoId: u.id, videoPublishedAt: u.at } })) });
    }
    if (path === 'videos') {
      const ids = (url.searchParams.get('id') ?? '').split(',');
      return Response.json({
        items: ids.map((id) => ({ id, snippet: { channelId: UC, title: `Vidéo ${id}`, publishedAt: '2026-11-27T10:00:00Z' }, statistics: { viewCount: String(views[id] ?? 100) }, contentDetails: { duration: 'PT45S' } })),
      });
    }
    return Response.json({ items: [] });
  });
  return calls;
}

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
  const uploads = {
    [UC]: [
      { id: 'aaaaaaaaaaa', at: '2026-11-27T10:00:00Z' },
      { id: 'bbbbbbbbbbb', at: '2026-11-26T10:00:00Z' },
      { id: 'vieillevid0', at: '2026-09-01T10:00:00Z' }, // hors fenêtre de la première détection (14 jours)
    ],
  };

  it('détecte les nouvelles vidéos par YouTube, un seul passage Apify sur leurs adresses, puis plus jamais', async () => {
    const calls = fakeYoutube(uploads, { aaaaaaaaaaa: 150 });
    await repo.upsertChannels([{ id: UC, handle: '@lestests', title: 'Les tests', url: 'https://www.youtube.com/@lestests', watched: true }]);
    expect((await tick({ now: new Date('2026-11-29T02:00:00Z') })).daily).toBe('rien');
    expect((await tick({ now: new Date('2026-11-29T05:00:00Z') })).daily).toBe('lance');
    // Adresses de VIDÉOS (jamais la chaîne entière), les plus récentes d'abord, 20 produits au plus par vidéo.
    expect(provider.started).toEqual([['https://www.youtube.com/watch?v=aaaaaaaaaaa', 'https://www.youtube.com/watch?v=bbbbbbbbbbb']]);
    // Budget du jour (1 $) moins la réserve de l'espion (0,30 $).
    expect(provider.options[0]).toEqual({ maxProductsPerInput: 20, maxChargeUsd: 0.7 });
    expect(calls).toContain(`playlistItems UU${UC.slice(2)}`);
    expect((await tick({ now: new Date('2026-11-29T05:15:00Z') })).daily).toBe('en_cours');
    provider.runs.set('run_0', { status: 'termine', tags: [tagFor('aaaaaaaaaaa', 100, 'FRITEUSE')], skipped: 1, costUsd: 0.004 });
    expect((await tick({ now: new Date('2026-11-29T05:30:00Z') })).daily).toBe('ok');
    const run = (await repo.listCronRuns(5)).find((r) => r.job === DAILY_JOB)!;
    expect(run.status).toBe('ok');
    expect(run.details).toMatchObject({ detected: 2, activeChannels: 1, inactiveChannels: 0 });
    // Vues lues par l'API YouTube Data (150), pas par Apify (100).
    expect(repo.dump().videos[0]).toMatchObject({ id: 'aaaaaaaaaaa', views: 150, views_gain_7d: 150 });
    expect(await repo.countQueue()).toEqual({ todo: 0, done: 2 });
    expect(await apifySpentToday(repo, new Date('2026-11-29T05:30:00Z'))).toBe(0.004);
    // Une seule fois par jour.
    expect((await tick({ now: new Date('2026-11-29T08:00:00Z') })).daily).toBe('rien');
    // Le lendemain : mêmes vidéos, déjà scannées → aucun appel Apify, vues mises à jour gratuitement.
    fakeYoutube(uploads, { aaaaaaaaaaa: 400 });
    expect((await tick({ now: new Date('2026-11-30T05:00:00Z') })).daily).toBe('ok');
    expect(provider.started).toHaveLength(1);
    const day2 = (await repo.listCronRuns(5)).find((r) => r.job === DAILY_JOB && (r.details as { day?: string }).day === '2026-11-30')!;
    expect(day2.details).toMatchObject({ detected: 0, message: expect.stringMatching(/Aucune nouvelle vidéo/) });
    expect(repo.dump().videos[0].views).toBe(400);
  });

  it('passage coupé par son plafond : seules les vidéos avec produits sont marquées, les autres attendent', async () => {
    fakeYoutube(uploads);
    await repo.upsertChannels([{ id: UC, handle: '@lestests', title: 'Les tests', url: 'https://www.youtube.com/@lestests', watched: true }]);
    await tick({ now: new Date('2026-11-29T05:00:00Z') });
    provider.runs.set('run_0', { status: 'termine', tags: [tagFor('aaaaaaaaaaa', 100, 'FRITEUSE')], skipped: 0, costUsd: 0.7 });
    expect((await tick({ now: new Date('2026-11-29T05:15:00Z') })).daily).toBe('ok');
    expect(await repo.countQueue()).toEqual({ todo: 1, done: 1 });
    // Budget du jour épuisé : rien d'autre aujourd'hui, même relancé à la main.
    expect((await tick({ now: new Date('2026-11-29T09:00:00Z'), force: true })).daily).toBe('ok');
    expect(provider.started).toHaveLength(1);
  });

  it('chaîne sans produit tagué depuis 60 jours : plus détectée ni scannée ; vidéos d’une chaîne non suivie jamais prises', async () => {
    const calls = fakeYoutube({ ...uploads, [ucOf('@ancienne')]: [{ id: 'cccccccccc1', at: '2026-11-28T10:00:00Z' }] });
    await repo.upsertChannels([
      { id: ucOf('@ancienne'), handle: '@ancienne', title: 'Ancienne', url: 'https://www.youtube.com/@ancienne', watched: true },
    ]);
    // Ajoutée il y a 90 jours, aucun tag.
    const data = repo.dump();
    data.channels[0].created_at = '2026-08-31T00:00:00Z';
    repo.replaceAll(data);
    // Vidéo en file d'une chaîne analysée par l'espion (non suivie) : jamais dans le relevé.
    await repo.queueVideos([{ video_id: 'ddddddddddd', channel_id: 'UCautreautreautreautre12', published_at: '2026-11-28T10:00:00Z' }], '2026-11-28T10:00:00Z');
    expect((await tick({ now: new Date('2026-11-29T05:00:00Z') })).daily).toBe('ok');
    expect(calls.some((c) => c.startsWith('playlistItems'))).toBe(false);
    expect(provider.started).toHaveLength(0);
    expect(isActiveChannel({ id: 'x', created_at: '2026-08-31T00:00:00Z' }, '2026-10-15T10:00:00Z', new Date('2026-11-29T05:00:00Z'))).toBe(true);
    expect(isActiveChannel({ id: 'x', created_at: '2026-08-31T00:00:00Z' }, '2026-09-15T10:00:00Z', new Date('2026-11-29T05:00:00Z'))).toBe(false);
  });

  it('sans clé YouTube : aucun appel Apify', async () => {
    await repo.upsertChannels([{ id: UC, handle: '@lestests', title: 'Les tests', url: 'https://www.youtube.com/@lestests', watched: true }]);
    expect((await tick({ now: new Date('2026-11-29T06:00:00Z') })).daily).toBe('ok');
    expect(provider.started).toHaveLength(0);
    const run = (await repo.listCronRuns(5)).find((r) => r.job === DAILY_JOB)!;
    expect((run.details as { message?: string }).message).toMatch(/YOUTUBE_API_KEY/);
  });

  it('sans chaîne surveillée : terminé avec un message', async () => {
    fakeYoutube({});
    expect((await tick({ now: new Date('2026-11-29T06:00:00Z') })).daily).toBe('ok');
  });
});

describe('espion de chaînes', () => {
  const now = new Date('2026-11-29T10:00:00Z');

  it('lit les 10 dernières vidéos par YouTube, scanne seulement les nouvelles, sert la base pendant 7 jours', async () => {
    fakeYoutube({ [UC]: [{ id: 'aaaaaaaaaaa', at: '2026-11-27T10:00:00Z' }, { id: 'bbbbbbbbbbb', at: '2026-11-20T10:00:00Z' }] });
    const id = await requestChannelScan(repo, 'u1', 'https://www.youtube.com/@lestests', now);
    expect(id).toBe(UC);
    expect((await repo.getChannel(id))).toMatchObject({ last_run_status: 'en_cours', source: 'utilisateur', watched: false });
    expect(provider.started[0]).toEqual(['https://www.youtube.com/watch?v=aaaaaaaaaaa', 'https://www.youtube.com/watch?v=bbbbbbbbbbb']);
    expect(provider.options[0]).toEqual({ maxProductsPerInput: 20, maxChargeUsd: 0.16 }); // 2 vidéos × 0,08 $ au pire
    provider.runs.set('run_0', { status: 'termine', tags: [tagFor('aaaaaaaaaaa', 100, 'FRITEUSE')], skipped: 0, costUsd: 0.004 });
    const done = await pollChannelScan(repo, id, now);
    expect(done).toMatchObject({ id: UC, last_run_status: 'termine', source: 'utilisateur', watched: false });
    expect(repo.dump().products).toHaveLength(1);
    // Analysée il y a moins de 7 jours : servie depuis la base, sans appel ni quota.
    expect(await requestChannelScan(repo, 'u2', '@lestests', new Date('2026-12-03T10:00:00Z'))).toBe(UC);
    // Au bout de 8 jours : mêmes vidéos, déjà scannées → toujours aucun appel Apify.
    expect(await requestChannelScan(repo, 'u2', '@lestests', new Date('2026-12-07T10:00:00Z'))).toBe(UC);
    expect(provider.started).toHaveLength(1);
    expect(await repo.listChannelScans('u2', '2026-12-01T00:00:00Z')).toHaveLength(0);
  });

  it('refuse une adresse illisible et plafonne à 3 analyses payantes par jour', async () => {
    const uploads: Record<string, Array<{ id: string; at: string }>> = {};
    for (let i = 0; i < 5; i++) uploads[ucOf(`@chaine${i}`)] = [{ id: `vid${i}xxxxxxx`.slice(0, 11), at: '2026-11-28T10:00:00Z' }];
    fakeYoutube(uploads);
    await expect(requestChannelScan(repo, 'u1', 'https://example.com', now)).rejects.toBeInstanceOf(SpyError);
    // Chaîne sans nouvelle vidéo : gratuite, ne compte pas.
    await requestChannelScan(repo, 'u1', '@sansvideo', now);
    for (let i = 0; i < SPY_DAILY_LIMIT; i++) await requestChannelScan(repo, 'u1', `@chaine${i}`, now);
    expect(SPY_DAILY_LIMIT).toBe(3);
    await expect(requestChannelScan(repo, 'u1', '@chaine4', now)).rejects.toThrow(/ces dernières 24 heures/);
    expect(provider.started).toHaveLength(3);
  });

  it('sans clé YouTube avec Apify : indisponible plutôt que de scanner une chaîne entière', async () => {
    await expect(requestChannelScan(repo, 'u1', '@lestests', now)).rejects.toThrow(/momentanément indisponible/);
    expect(provider.started).toHaveLength(0);
  });
});

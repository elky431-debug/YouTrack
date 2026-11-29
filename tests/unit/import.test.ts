import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalRepo } from '@/lib/db/local';
import { setProviderForTests } from '@/lib/data/provider';
import { hasSampleData, SampleProvider, SAMPLE_CHANNELS, sampleChannelId, sampleVideosForChannel } from '@/lib/data/sample';
import { normalizeItem } from '@/lib/data/normalize';
import { ingestTags } from '@/lib/jobs/ingest';
import { importApifyItems, readExport } from '@/lib/jobs/import';
import { tick } from '@/lib/jobs/refresh';
import { requestChannelScan } from '@/lib/jobs/spy';
import { setRepoForTests } from '@/lib/db';
import { cleanProductUrl } from '@/lib/merchants';

const FIXTURE = readFileSync(path.join(import.meta.dirname, '../fixtures/apify-s-r-youtube-shopping.json'), 'utf8');
const NOW = new Date('2026-11-29T22:00:00Z');

describe('format de l’actor s-r/youtube-shopping-scraper', () => {
  it('lit vidéo, chaîne et produit (ASIN, lien final, marchand)', () => {
    const [laura, shark, ugreen] = readExport(FIXTURE);
    const [t] = normalizeItem(laura);
    expect(t.video).toMatchObject({ id: 'egGmmWXjefs', views: 53824, isShort: false, publishedAt: '2026-10-25T00:00:00.000Z' });
    expect(t.video.channel).toMatchObject({ id: 'UCjFd7smY3e9Eb9hT67NK2Ng', handle: '@LauraRytb', title: 'Laura R', subscribers: 415000 });
    expect(t.product).toMatchObject({ externalId: '229501817X', title: 'Cozy Stickers - Un automne tout en douceur', merchant: 'Amazon France', price: null });
    const [s] = normalizeItem(shark);
    expect(s.product).toMatchObject({ externalId: 'SL400EU', url: 'https://www.sharkninja.fr/air-fryer-ninja-doublestack-xl-verticale--9.5l-6-en-1-gris/SL400EU.html' });
    // product_id absent : l'ASIN suffit.
    expect(normalizeItem(ugreen)[0].product.externalId).toBe('B0F82HR8QZ');
  });

  it('nettoie les liens (tag d’affiliation de YouTube retiré)', () => {
    expect(cleanProductUrl('https://www.amazon.fr/dp/229501817X?ascsubtag=x&tag=ytadminfrance-21&linkCode=yt1')).toBe('https://www.amazon.fr/dp/229501817X');
    expect(cleanProductUrl('https://www.exemple.fr/p/1?utm_source=gmc&couleur=gris')).toBe('https://www.exemple.fr/p/1?couleur=gris');
  });

  it('lit aussi le JSON Lines et l’objet {items}', () => {
    expect(readExport('{"a":1}\n{"a":2}\n')).toHaveLength(2);
    expect(readExport('{"items":[{"a":1}]}')).toHaveLength(1);
    expect(() => readExport('pas du json')).toThrow(/Fichier illisible/);
  });
});

describe('import d’un export', () => {
  let repo: LocalRepo;
  beforeEach(() => {
    repo = new LocalRepo(null);
    setRepoForTests(repo);
    setProviderForTests(new SampleProvider(() => '2026-11-29'));
  });
  afterEach(() => {
    setRepoForTests(null);
    setProviderForTests(null);
  });

  it('importe produits, vidéos et chaînes, surveille les chaînes et retire les données d’exemple', async () => {
    const sample = SAMPLE_CHANNELS[0];
    await repo.upsertChannels([{ id: sampleChannelId(sample.handle), handle: sample.handle, title: sample.title, url: `https://www.youtube.com/${sample.handle}`, watched: true }]);
    await ingestTags(repo, sampleVideosForChannel({ url: `https://www.youtube.com/${sample.handle}` }, '2026-11-29').flatMap((v) => v.tag), { today: '2026-11-29', nowIso: NOW.toISOString() });
    expect(hasSampleData(await repo.loadCatalog())).toBe(true);

    const r = await importApifyItems(repo, readExport(FIXTURE), { now: NOW, source: 'test.json' });
    expect(r).toMatchObject({ items: 4, skipped: 0, tags: 4, videos: 3, products: 4, channels: { total: 3, added: 3, watched: 3 }, days: ['2026-11-29'] });
    expect(r.purged?.channels).toBe(1);

    const catalog = await repo.loadCatalog();
    expect(hasSampleData(catalog)).toBe(false);
    expect(catalog.channels.map((c) => [c.handle, c.watched]).sort()).toEqual([
      ['@LauraRytb', true],
      ['@LesTestsdeCyril', true],
      ['@laselecmedia', true],
    ]);
    const byTitle = Object.fromEntries(catalog.products.map((p) => [p.title.slice(0, 20), p]));
    expect(byTitle['Air Fryer Ninja Doub']).toMatchObject({ merchant: 'SharkNinja', category: 'Cuisine', key: 'sharkninja:sl400eu', price: null });
    expect(byTitle['Apple Lot de 4 AirTa']).toMatchObject({ merchant: 'Amazon', category: 'High-tech', url: 'https://www.amazon.fr/dp/B0GJTMMWRS' });
    // Vues datées du jour de l'export ; vidéo publiée dans la semaine = toutes ses vues comptent.
    expect(catalog.videos.find((v) => v.id === 'sAINcccwcnY')).toMatchObject({ views: 4013, views_gain_7d: 4013 });
    expect(catalog.videos.find((v) => v.id === 'egGmmWXjefs')?.views_gain_7d).toBe(0);
  });

  it('réimporter le même fichier ne crée aucun doublon', async () => {
    await importApifyItems(repo, readExport(FIXTURE), { now: NOW });
    const r = await importApifyItems(repo, readExport(FIXTURE), { now: NOW });
    expect(r.channels).toEqual({ total: 3, added: 0, watched: 0 });
    const d = repo.dump();
    expect([d.channels.length, d.videos.length, d.products.length, d.product_tags.length, d.daily_views.length]).toEqual([3, 3, 4, 4, 3]);
  });

  it('sans Apify, ni le relevé ni l’espion n’ajoutent de fausses vidéos aux vraies chaînes', async () => {
    await importApifyItems(repo, readExport(FIXTURE), { now: NOW });
    const result = await tick({ now: new Date('2026-11-30T06:00:00Z'), force: true });
    expect(result.daily).toBe('ok');
    expect(await requestChannelScan(repo, 'u1', 'https://www.youtube.com/@LauraRytb')).toBe('UCjFd7smY3e9Eb9hT67NK2Ng');
    expect(hasSampleData(await repo.loadCatalog())).toBe(false);
    expect(repo.dump().videos).toHaveLength(3);
  });
});

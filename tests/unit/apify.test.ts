import { afterEach, describe, expect, it } from 'vitest';
import { ApifyProvider, buildActorInput, setApifyFetchForTests } from '@/lib/data/apify';

afterEach(() => setApifyFetchForTests(null));

describe('Apify', () => {
  it('entrée par défaut et entrée réglée par APIFY_INPUT_JSON', () => {
    const input = buildActorInput(['https://www.youtube.com/@a'], 30, '', 'FR');
    expect(input).toMatchObject({ channelUrls: ['https://www.youtube.com/@a'], startUrls: [{ url: 'https://www.youtube.com/@a' }], country: 'FR', maxVideosPerChannel: 30 });
    expect(buildActorInput(['u1', 'u2'], 10, '{"channels":"{{urls}}","limit":"{{max}}","geo":"{{country}}"}', 'FR')).toEqual({ channels: ['u1', 'u2'], limit: 10, geo: 'FR' });
  });

  it('lance un passage, puis lit son jeu de données une fois terminé', async () => {
    const calls: string[] = [];
    let status = 'RUNNING';
    setApifyFetchForTests(async (url, init) => {
      calls.push(`${init?.method} ${url.replace('https://api.apify.com/v2', '')}`);
      if (url.includes('/runs?')) return Response.json({ data: { id: 'r1', status: 'READY', defaultDatasetId: 'd1' } });
      if (url.includes('/actor-runs/')) return Response.json({ data: { id: 'r1', status, defaultDatasetId: 'd1', usageTotalUsd: 0.4 } });
      return Response.json([{ videoId: 'abcdefghijk', channelId: 'UC1234567890123456789012', productTitle: 'Friteuse', price: 99, merchant: 'Amazon' }, { nope: true }]);
    });
    const p = new ApifyProvider();
    expect(await p.startScan(['https://www.youtube.com/@a'])).toBe('r1');
    expect((await p.getScan('r1')).status).toBe('en_cours');
    status = 'SUCCEEDED';
    const done = await p.getScan('r1');
    expect(done).toMatchObject({ status: 'termine', skipped: 1, costUsd: 0.4 });
    expect(done.tags[0].product.title).toBe('Friteuse');
    expect(calls[0]).toMatch(/^POST \/acts\/sentry~youtube-shopping-product-discovery\/runs\?maxTotalChargeUsd=50$/);
    status = 'FAILED';
    expect((await p.getScan('r1')).status).toBe('echec');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { ApifyProvider, buildActorInput, setApifyFetchForTests } from '@/lib/data/apify';

afterEach(() => setApifyFetchForTests(null));

describe('Apify', () => {
  it('entrée par défaut et entrée réglée par APIFY_INPUT_JSON', () => {
    const input = buildActorInput(['https://www.youtube.com/@a', 'test produit amazon'], 30, '', 'FR');
    expect(input).toEqual({
      queries: ['https://www.youtube.com/@a', 'test produit amazon'],
      max_videos_per_channel: 30,
      max_videos_per_search: 20,
      max_products_per_input: 20,
      include_store_tab: false,
      include_product_shelf: false,
      include_tagged_products: true,
      include_shorts: true,
      include_description_links: false,
      geo: 'FR',
      language: 'fr',
    });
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
    expect(calls[0]).toMatch(/^POST \/acts\/s-r~youtube-shopping-scraper\/runs\?maxTotalChargeUsd=1&timeout=3600$/);
    status = 'FAILED';
    expect((await p.getScan('r1')).status).toBe('echec');
  });
});

describe('budget du relevé quotidien', () => {
  it('nombre de nouvelles vidéos analysées selon le budget du jour', async () => {
    const { videosForBudget } = await import('@/lib/jobs/refresh');
    expect(videosForBudget(1, 0.01, 500)).toBe(100); // 1 $ / 0,01 $ par vidéo
    expect(videosForBudget(1, 0.01, 12)).toBe(12); // jamais plus que la file d'attente
    expect(videosForBudget(10, 0.001, 5000)).toBe(300); // plafond de sécurité par jour
    expect(videosForBudget(0.005, 0.01, 12)).toBe(1);
    expect(videosForBudget(0, 0.01, 12)).toBe(0);
    expect(videosForBudget(1, 0.01, 0)).toBe(0);
  });
});

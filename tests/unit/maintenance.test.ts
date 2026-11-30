import { afterEach, describe, expect, it } from 'vitest';
import { LocalRepo } from '@/lib/db/local';
import { env, isSupabaseConfigured } from '@/lib/env';
import { dailyMaintenance, databaseStatus, LAST_PRUNE_KEY, pruneDailyViews } from '@/lib/jobs/maintenance';

describe('historique de vues : 90 jours gardés', () => {
  it('supprime les lignes de plus de 90 jours, garde le reste et le total des vidéos', async () => {
    const repo = new LocalRepo(null);
    await repo.upsertDailyViews([
      { video_id: 'v1', day: '2026-08-01', views: 100 },
      { video_id: 'v1', day: '2026-09-01', views: 900 },
      { video_id: 'v1', day: '2026-11-29', views: 5000 },
    ]);
    const now = new Date('2026-11-30T10:00:00Z');
    const r = await pruneDailyViews(repo, now);
    expect(r).toMatchObject({ keepFrom: '2026-09-01', deleted: 1 });
    expect((await repo.listDailyViews({})).map((x) => x.day)).toEqual(['2026-09-01', '2026-11-29']);
    expect(await repo.getSetting(LAST_PRUNE_KEY)).toMatchObject({ deleted: 1 });
    // Une fois par jour.
    expect(await dailyMaintenance(repo, now)).not.toBeNull();
    expect(await dailyMaintenance(repo, new Date('2026-11-30T18:00:00Z'))).toBeNull();
    expect(await dailyMaintenance(repo, new Date('2026-12-01T10:00:00Z'))).not.toBeNull();
  });
});

describe('taille de la base', () => {
  it('alerte au-delà de 400 Mo sur 500', () => {
    const MB = 1024 * 1024;
    expect(databaseStatus({ bytes: 120 * MB, tables: [{ name: 'daily_views', bytes: 80 * MB }] }, 400, 500)).toMatchObject({
      mb: 120,
      ratio: 0.24,
      alert: false,
      tables: [{ name: 'daily_views', mb: 80 }],
    });
    expect(databaseStatus({ bytes: 401 * MB, tables: [] }, 400, 500).alert).toBe(true);
  });

  it('mode local : taille du fichier ou des données en mémoire', async () => {
    const repo = new LocalRepo(null);
    await repo.upsertDailyViews([{ video_id: 'v1', day: '2026-11-29', views: 5000 }]);
    const size = await repo.getDatabaseSize();
    expect(size.bytes).toBeGreaterThan(0);
    expect(size.tables[0]).toMatchObject({ name: expect.any(String) });
  });
});

describe('clés Supabase', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('nouvelles clés publishable / secret, anciennes clés en secours', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://exemple.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_x';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_x';
    expect(env.supabaseAnonKey).toBe('sb_publishable_x');
    expect(env.supabaseServiceKey).toBe('sb_secret_x');
    expect(isSupabaseConfigured()).toBe(true);
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = '';
    process.env.SUPABASE_SECRET_KEY = '';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'ancienne-anon';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'ancienne-service';
    expect(env.supabaseAnonKey).toBe('ancienne-anon');
    expect(env.supabaseServiceKey).toBe('ancienne-service');
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';
    expect(isSupabaseConfigured()).toBe(false);
  });

  it('historique gardé 35 jours au moins', () => {
    process.env.DAILY_VIEWS_RETENTION_DAYS = '10';
    expect(env.dailyViewsRetentionDays).toBe(35);
    process.env.DAILY_VIEWS_RETENTION_DAYS = '';
    expect(env.dailyViewsRetentionDays).toBe(90);
  });
});

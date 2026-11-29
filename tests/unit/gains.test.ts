import { describe, expect, it } from 'vitest';
import { computeGains, viewsGain } from '@/lib/gains';

const today = '2026-11-29';

describe('viewsGain', () => {
  it('soustrait le relevé du début de la période', () => {
    const snaps = [
      { video_id: 'v', day: '2026-11-20', views: 100 },
      { video_id: 'v', day: '2026-11-22', views: 300 },
      { video_id: 'v', day: '2026-11-29', views: 1000 },
    ];
    expect(viewsGain({ views: 1000, published_at: '2026-10-01T00:00:00Z' }, snaps, today, 7)).toBe(700);
  });

  it('compte toutes les vues d’une vidéo publiée pendant la période', () => {
    const snaps = [{ video_id: 'v', day: '2026-11-28', views: 400 }];
    expect(viewsGain({ views: 500, published_at: '2026-11-25T12:00:00Z' }, snaps, today, 7)).toBe(500);
  });

  it('suivi commencé en cours de période : vues gagnées depuis le premier relevé', () => {
    const snaps = [
      { video_id: 'v', day: '2026-11-27', views: 900 },
      { video_id: 'v', day: '2026-11-29', views: 1000 },
    ];
    expect(viewsGain({ views: 1000, published_at: '2026-09-01T00:00:00Z' }, snaps, today, 7)).toBe(100);
  });

  it('inconnu sans vues ni relevé', () => {
    expect(viewsGain({ views: null, published_at: null }, [], today, 30)).toBeNull();
  });

  it('jamais négatif (vues corrigées à la baisse par YouTube)', () => {
    const snaps = [{ video_id: 'v', day: '2026-11-20', views: 1200 }];
    expect(viewsGain({ views: 1000, published_at: '2026-10-01T00:00:00Z' }, snaps, today, 7)).toBe(0);
  });

  it('computeGains calcule 7 et 30 jours pour chaque vidéo', () => {
    const out = computeGains(
      [{ id: 'a', views: 50, published_at: '2026-11-28T00:00:00Z' }],
      [{ video_id: 'a', day: '2026-11-29', views: 50 }],
      today,
    );
    expect(out).toEqual([{ id: 'a', views_gain_7d: 50, views_gain_30d: 50 }]);
  });
});

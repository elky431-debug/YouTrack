import { addDays, dayOf } from '@/lib/dates';
import type { DailyView, Video } from '@/lib/db/types';

export const PERIODS = [7, 30] as const;
export type Period = (typeof PERIODS)[number];

/**
 * Vues gagnées par une vidéo sur les `period` derniers jours :
 *  - relevé au début de la période : vues actuelles − vues de ce relevé ;
 *  - vidéo publiée pendant la période : toutes ses vues ;
 *  - sinon (suivi commencé en cours de période) : vues gagnées depuis le premier relevé, la période est partielle ;
 *  - aucun relevé ni vues : null (inconnu, jamais inventé).
 */
export function viewsGain(
  video: Pick<Video, 'views' | 'published_at'>,
  snapshots: DailyView[],
  today: string,
  period: Period,
): number | null {
  const sorted = [...snapshots].sort((a, b) => a.day.localeCompare(b.day));
  const latest = sorted.at(-1);
  const current = video.views ?? latest?.views ?? null;
  if (current === null) return null;
  const cutoff = addDays(today, -period);
  let base: DailyView | undefined;
  for (const s of sorted) if (s.day <= cutoff) base = s;
  if (base) return Math.max(0, current - base.views);
  const published = dayOf(video.published_at);
  if (published && published >= cutoff) return current;
  const first = sorted[0];
  if (first) return Math.max(0, current - first.views);
  return null;
}

/** Recalcule les gains 7 et 30 jours de toutes les vidéos données. */
export function computeGains(
  videos: Array<Pick<Video, 'id' | 'views' | 'published_at'>>,
  history: DailyView[],
  today: string,
): Array<Pick<Video, 'id' | 'views_gain_7d' | 'views_gain_30d'>> {
  const byVideo = new Map<string, DailyView[]>();
  for (const row of history) {
    const list = byVideo.get(row.video_id) ?? [];
    list.push(row);
    byVideo.set(row.video_id, list);
  }
  return videos.map((v) => {
    const snaps = byVideo.get(v.id) ?? [];
    return { id: v.id, views_gain_7d: viewsGain(v, snaps, today, 7), views_gain_30d: viewsGain(v, snaps, today, 30) };
  });
}

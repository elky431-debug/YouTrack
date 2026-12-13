'use server';

import { redirect } from 'next/navigation';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import { messages } from '@/lib/i18n';
import { analyzeOldVideos, OldVideosError } from '@/lib/jobs/old-videos';

export interface OldVideosState {
  error?: string;
  url?: string;
}

/** Analyse (ou rouvre) la chaîne de l'abonné, puis affiche ses vidéos avec les produits proposés. Offre Pro, vérifiée ici. */
export async function analyzeChannel(_prev: OldVideosState, formData: FormData): Promise<OldVideosState> {
  const viewer = await requireSubscriber('/app/anciennes-videos');
  const t = messages(viewer.locale).oldVideos.errors;
  const url = String(formData.get('url') ?? '').trim().slice(0, 300);
  if (!viewer.limits.oldVideosPerDay) return { error: messages(viewer.locale).oldVideos.locked, url };
  if (!url) return { error: t.url };
  let id: string;
  try {
    const { analysis } = await analyzeOldVideos(getRepo(), {
      userId: viewer.user.id,
      market: viewer.market,
      url,
      perDay: viewer.limits.oldVideosPerDay,
      catalog: () => getCatalog(viewer.market),
    });
    id = analysis.id;
  } catch (error) {
    if (error instanceof OldVideosError) return { error: t[error.code], url };
    console.error('[anciennes vidéos]', error instanceof Error ? error.message : error);
    return { error: t.failed, url };
  }
  redirect(`/app/anciennes-videos?analyse=${encodeURIComponent(id)}`);
}

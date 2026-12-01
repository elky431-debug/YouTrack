'use server';

import { redirect } from 'next/navigation';
import { requireSubscriber } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { requestChannelScan, SpyError } from '@/lib/jobs/spy';
import { messages } from '@/lib/i18n';

export interface SpyState {
  error?: string;
  url?: string;
}

/** Lance (ou retrouve) l'analyse d'une chaîne puis ouvre sa page de résultats. */
export async function spyChannel(_prev: SpyState, formData: FormData): Promise<SpyState> {
  const viewer = await requireSubscriber('/app/espion');
  const url = String(formData.get('url') ?? '').trim();
  const t = messages(viewer.locale).spy.errors;
  if (!url) return { error: t.url };
  let id: string;
  try {
    id = await requestChannelScan(getRepo(), viewer.user.id, url, new Date(), viewer.market, viewer.limits.spyPerDay);
  } catch (error) {
    if (error instanceof SpyError) return { error: error.code === 'quota' ? t.quota(viewer.limits.spyPerDay) : t[error.code], url };
    console.error('[espion]', error instanceof Error ? error.message : error);
    return { error: t.failed, url };
  }
  redirect(`/app/espion/${encodeURIComponent(id)}`);
}

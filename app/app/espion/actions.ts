'use server';

import { redirect } from 'next/navigation';
import { requireSubscriber } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { requestChannelScan, SpyError } from '@/lib/jobs/spy';

export interface SpyState {
  error?: string;
  url?: string;
}

/** Lance (ou retrouve) l'analyse d'une chaîne puis ouvre sa page de résultats. */
export async function spyChannel(_prev: SpyState, formData: FormData): Promise<SpyState> {
  const viewer = await requireSubscriber('/app/espion');
  const url = String(formData.get('url') ?? '').trim();
  if (!url) return { error: 'Colle le lien d’une chaîne YouTube.' };
  let id: string;
  try {
    id = await requestChannelScan(getRepo(), viewer.user.id, url);
  } catch (error) {
    if (error instanceof SpyError) return { error: error.message, url };
    console.error('[espion]', error instanceof Error ? error.message : error);
    return { error: 'L’analyse n’a pas pu démarrer. Réessaie dans un instant.', url };
  }
  redirect(`/app/espion/${encodeURIComponent(id)}`);
}

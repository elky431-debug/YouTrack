'use server';

import { revalidatePath } from 'next/cache';
import { requireSubscriber } from '@/lib/auth/session';
import { MAX_COMPETITORS, parseIdentifiers } from '@/lib/brand-radar';
import { getRepo } from '@/lib/db';
import { messages } from '@/lib/i18n';

export interface TrackerState {
  status: 'idle' | 'ok' | 'error';
  message?: string;
}

/** Radar marque (offre Marque) : la marque elle-même (une par pays) ou un concurrent (5 au plus par pays). */
export async function saveTracker(_prev: TrackerState, formData: FormData): Promise<TrackerState> {
  const viewer = await requireSubscriber('/app/marque');
  const t = messages(viewer.locale).brand;
  if (!viewer.limits.brandRadar) return { status: 'error', message: t.errors.locked };
  const kind = formData.get('kind') === 'marque' ? 'marque' : 'concurrent';
  const id = String(formData.get('id') ?? '') || undefined;
  const name = String(formData.get('name') ?? '').trim().slice(0, 80);
  const { asins, keywords } = parseIdentifiers(String(formData.get('identifiers') ?? '').slice(0, 5000));
  if (!name) return { status: 'error', message: t.errors.name };
  if (!asins.length && !keywords.length) return { status: 'error', message: t.errors.identifiers };
  const repo = getRepo();
  const mine = (await repo.listBrandTrackers(viewer.user.id)).filter((x) => x.market === viewer.market);
  let targetId = id && mine.some((x) => x.id === id) ? id : undefined;
  if (kind === 'marque' && !targetId) targetId = mine.find((x) => x.kind === 'marque')?.id;
  if (kind === 'concurrent' && !targetId && mine.filter((x) => x.kind === 'concurrent').length >= MAX_COMPETITORS) {
    return { status: 'error', message: t.errors.max(MAX_COMPETITORS) };
  }
  await repo.saveBrandTracker({ id: targetId, user_id: viewer.user.id, kind, name, market: viewer.market, asins, keywords });
  revalidatePath('/app/marque');
  return { status: 'ok', message: t.saved };
}

export async function deleteTracker(formData: FormData) {
  const viewer = await requireSubscriber('/app/marque');
  if (!viewer.limits.brandRadar) return;
  const id = String(formData.get('id') ?? '');
  if (id) await getRepo().deleteBrandTracker(viewer.user.id, id);
  revalidatePath('/app/marque');
}

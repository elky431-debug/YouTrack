'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/session';
import { clearCatalogCache } from '@/lib/catalog';
import { addWatchedChannels } from '@/lib/channels';
import { getRepo } from '@/lib/db';
import { tick } from '@/lib/jobs/refresh';

export interface AdminState {
  status: 'idle' | 'ok' | 'error';
  message?: string;
}

export async function addChannels(_prev: AdminState, formData: FormData): Promise<AdminState> {
  await requireAdmin();
  const lines = String(formData.get('channels') ?? '').split(/\r?\n/).slice(0, 1000);
  try {
    const r = await addWatchedChannels(getRepo(), lines);
    clearCatalogCache();
    revalidatePath('/admin');
    return {
      status: r.invalid.length && !r.added ? 'error' : 'ok',
      message: `${r.added} ajoutée${r.added > 1 ? 's' : ''}, ${r.already} déjà surveillée${r.already > 1 ? 's' : ''}${r.invalid.length ? `, ${r.invalid.length} illisible${r.invalid.length > 1 ? 's' : ''} : ${r.invalid.slice(0, 5).join(' · ')}` : ''}.`,
    };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : 'Ajout impossible.' };
  }
}

export async function setWatched(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get('id') ?? '');
  const watched = formData.get('watched') === '1';
  if (id) await getRepo().updateChannel(id, { watched, ...(watched ? { source: 'admin' as const } : {}) });
  clearCatalogCache();
  revalidatePath('/admin');
}

export async function runRefresh(): Promise<void> {
  await requireAdmin();
  await tick({ force: true });
  clearCatalogCache();
  revalidatePath('/admin');
}

export async function pollRefresh(): Promise<void> {
  await requireAdmin();
  await tick();
  clearCatalogCache();
  revalidatePath('/admin');
}

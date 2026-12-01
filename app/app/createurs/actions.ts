'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireSubscriber } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { safeNextPath } from '@/lib/http';

/** Listes de créateurs (offre Marque) : chaînes publiques seulement. Droits vérifiés à chaque action. */
async function brandViewer() {
  const viewer = await requireSubscriber('/app/createurs');
  if (!viewer.limits.creatorSearch) redirect('/abonnement');
  return viewer;
}

export async function createList(formData: FormData) {
  const viewer = await brandViewer();
  const name = String(formData.get('name') ?? '').trim().slice(0, 80);
  if (name) await getRepo().createCreatorList(viewer.user.id, name);
  revalidatePath('/app/createurs/listes');
  revalidatePath('/app/createurs');
}

export async function deleteList(formData: FormData) {
  const viewer = await brandViewer();
  const id = String(formData.get('id') ?? '');
  if (id) await getRepo().deleteCreatorList(viewer.user.id, id);
  revalidatePath('/app/createurs/listes');
}

/** Ajoute (ou retire) une chaîne d'une liste, puis revient sur la page d'origine. */
export async function setInList(formData: FormData) {
  const viewer = await brandViewer();
  const listId = String(formData.get('list') ?? '');
  const channelId = String(formData.get('channel') ?? '');
  const inList = formData.get('remove') !== '1';
  if (listId && channelId) await getRepo().setCreatorInList(viewer.user.id, listId, channelId, inList);
  revalidatePath('/app/createurs/listes');
  redirect(safeNextPath(String(formData.get('back') ?? ''), '/app/createurs'));
}

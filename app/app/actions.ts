'use server';

import { revalidatePath } from 'next/cache';
import { requireSubscriber } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';

/** Enregistre un produit dans la liste de l'utilisateur (ou l'en retire). */
export async function toggleSavedProduct(formData: FormData) {
  const viewer = await requireSubscriber();
  const productId = String(formData.get('productId') ?? '');
  const save = formData.get('save') === '1';
  const repo = getRepo();
  if (!productId || !(await repo.getProduct(productId))) return;
  await repo.setSavedProduct(viewer.user.id, productId, save);
  revalidatePath('/app', 'layout');
}

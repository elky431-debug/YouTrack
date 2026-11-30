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
  const product = productId ? await repo.getProduct(productId) : null;
  if (!product) return;
  await repo.setSavedProduct(viewer.user.id, productId, save);
  // Produit enregistré : il passe dans la file d'enrichissement Amazon (une seule fois par produit).
  if (save && product.merchant === 'Amazon' && !product.enriched_at) await repo.requestEnrichment(productId, new Date().toISOString());
  revalidatePath('/app', 'layout');
}

'use server';

import { redirect } from 'next/navigation';
import { BillingUnavailableError, SeatsFullError, startCheckout } from '@/lib/billing';
import { requireViewer } from '@/lib/auth/session';
import { requestOrigin } from '@/lib/http';
import { isPaidPlan } from '@/lib/plans';

export async function choosePlan(formData: FormData) {
  const viewer = await requireViewer('/abonnement');
  const plan = formData.get('plan');
  if (!isPaidPlan(plan)) redirect('/abonnement?erreur=offre');
  let url: string;
  try {
    url = await startCheckout(viewer.profile, plan, requestOrigin());
  } catch (error) {
    if (error instanceof SeatsFullError) redirect('/abonnement?erreur=complet');
    if (error instanceof BillingUnavailableError) redirect('/abonnement?erreur=indisponible');
    console.error('[paiement]', error instanceof Error ? error.message : error);
    redirect('/abonnement?erreur=paiement');
  }
  redirect(url);
}

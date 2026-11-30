'use server';

import { redirect } from 'next/navigation';
import { BillingUnavailableError, SeatsFullError, startCheckout } from '@/lib/billing';
import { requireViewer } from '@/lib/auth/session';
import { requestOrigin } from '@/lib/http';
import { getRepo } from '@/lib/db';
import { isPaidPlan } from '@/lib/plans';
import { hasWaiver, WAIVER_KIND, WAIVER_TEXT } from '@/lib/withdrawal';

export async function choosePlan(formData: FormData) {
  const viewer = await requireViewer('/abonnement');
  const plan = formData.get('plan');
  if (!isPaidPlan(plan)) redirect('/abonnement?erreur=offre');
  // Renonciation au droit de rétractation : obligatoire, vérifiée ici (la case du navigateur ne suffit pas).
  if (!hasWaiver(formData)) redirect('/abonnement?erreur=renonciation');
  const waivedAt = new Date().toISOString();
  await getRepo().addConsent(viewer.profile.id, WAIVER_KIND, WAIVER_TEXT);
  let url: string;
  try {
    url = await startCheckout(viewer.profile, plan, requestOrigin(), { waivedAt });
  } catch (error) {
    if (error instanceof SeatsFullError) redirect('/abonnement?erreur=complet');
    if (error instanceof BillingUnavailableError) redirect('/abonnement?erreur=indisponible');
    console.error('[paiement]', error instanceof Error ? error.message : error);
    redirect('/abonnement?erreur=paiement');
  }
  redirect(url);
}

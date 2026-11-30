'use server';

import { redirect } from 'next/navigation';
import { BillingUnavailableError, SeatsFullError, startCheckout } from '@/lib/billing';
import { requireViewer } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { requestOrigin } from '@/lib/http';
import { isMarket } from '@/lib/markets';
import { isPaidPlan } from '@/lib/plans';
import { hasWaiver, WAIVER_KIND, WAIVER_TEXTS } from '@/lib/withdrawal';

export async function choosePlan(formData: FormData) {
  const viewer = await requireViewer('/abonnement');
  const plan = formData.get('plan');
  const asked = String(formData.get('pays') ?? '').toUpperCase();
  const market = isMarket(asked) ? asked : viewer.market;
  const back = `/abonnement?pays=${market}`;
  if (!isPaidPlan(plan)) redirect(`${back}&erreur=offre`);
  // Renonciation au droit de rétractation : obligatoire, vérifiée ici (la case du navigateur ne suffit pas).
  if (!hasWaiver(formData)) redirect(`${back}&erreur=renonciation`);
  const repo = getRepo();
  const waivedAt = new Date().toISOString();
  await repo.addConsent(viewer.profile.id, WAIVER_KIND, WAIVER_TEXTS[viewer.locale]);
  // Le pays de l'offre devient celui de l'abonné (chaînes, vidéos et produits affichés).
  await repo.setProfileSettings(viewer.profile.id, { market, locale: viewer.locale });
  let url: string;
  try {
    url = await startCheckout(viewer.profile, plan, requestOrigin(), { waivedAt }, market);
  } catch (error) {
    if (error instanceof SeatsFullError) redirect(`${back}&erreur=complet`);
    if (error instanceof BillingUnavailableError) redirect(`${back}&erreur=indisponible`);
    console.error('[paiement]', error instanceof Error ? error.message : error);
    redirect(`${back}&erreur=paiement`);
  }
  redirect(url);
}

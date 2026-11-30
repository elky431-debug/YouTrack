'use server';

import { redirect } from 'next/navigation';
import { requireViewer } from '@/lib/auth/session';
import { revalidatePath } from 'next/cache';
import { cancelSimulated, manageSubscriptionUrl } from '@/lib/billing';
import { getRepo } from '@/lib/db';
import { resubscribeCompetitorAlerts, unsubscribeCompetitorAlerts } from '@/lib/email/preferences';
import { isLocalLoginAllowed } from '@/lib/env';

export async function openManage() {
  const viewer = await requireViewer('/app/compte');
  const url = await manageSubscriptionUrl(viewer.user.id);
  redirect(url ?? '/app/compte?gestion=aucune');
}

/** Alertes e-mail des concurrents : activer ou couper. */
export async function setCompetitorAlerts(formData: FormData) {
  const viewer = await requireViewer('/app/compte');
  const repo = getRepo();
  if (formData.get('alertes') === '1') await resubscribeCompetitorAlerts(repo, viewer.user.id);
  else await unsubscribeCompetitorAlerts(repo, viewer.user.id);
  revalidatePath('/app/compte');
}

/** Mode local seulement : résilie l'abonnement simulé. */
export async function cancelLocal() {
  const viewer = await requireViewer('/app/compte');
  if (!isLocalLoginAllowed()) redirect('/app/compte');
  await cancelSimulated(viewer.user.id);
  redirect('/abonnement');
}

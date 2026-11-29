'use server';

import { redirect } from 'next/navigation';
import { requireViewer } from '@/lib/auth/session';
import { cancelSimulated, manageSubscriptionUrl } from '@/lib/billing';
import { isLocalLoginAllowed } from '@/lib/env';

export async function openManage() {
  const viewer = await requireViewer('/app/compte');
  const url = await manageSubscriptionUrl(viewer.user.id);
  redirect(url ?? '/app/compte?gestion=aucune');
}

/** Mode local seulement : résilie l'abonnement simulé. */
export async function cancelLocal() {
  const viewer = await requireViewer('/app/compte');
  if (!isLocalLoginAllowed()) redirect('/app/compte');
  await cancelSimulated(viewer.user.id);
  redirect('/abonnement');
}

'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { requireViewer } from '@/lib/auth/session';
import { cancelSimulated, manageSubscriptionUrl } from '@/lib/billing';
import { clearCatalogCache } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import { resubscribeCompetitorAlerts, unsubscribeCompetitorAlerts } from '@/lib/email/preferences';
import { isLocalLoginAllowed } from '@/lib/env';
import { isLocale, LOCALE_COOKIE } from '@/lib/i18n/config';
import { isMarket } from '@/lib/markets';

export async function openManage() {
  const viewer = await requireViewer('/app/compte');
  const url = await manageSubscriptionUrl(viewer.user.id);
  redirect(url ?? '/app/compte?gestion=aucune');
}

/** Pays (chaînes, vidéos et produits affichés) et langue (interface et e-mails). */
export async function savePreferences(formData: FormData) {
  const viewer = await requireViewer('/app/compte');
  const market = String(formData.get('pays') ?? '').toUpperCase();
  const locale = String(formData.get('langue') ?? '');
  await getRepo().setProfileSettings(viewer.user.id, {
    ...(isMarket(market) ? { market } : {}),
    ...(isLocale(locale) ? { locale } : {}),
  });
  if (isLocale(locale)) cookies().set(LOCALE_COOKIE, locale, { path: '/', maxAge: 365 * 86_400, sameSite: 'lax' });
  clearCatalogCache();
  revalidatePath('/app', 'layout');
  redirect('/app/compte?enregistre=1');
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

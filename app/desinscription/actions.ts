'use server';

import { redirect } from 'next/navigation';
import { getRepo } from '@/lib/db';
import { resubscribeCompetitorAlerts, unsubscribeCompetitorAlerts } from '@/lib/email/preferences';
import { isUnsubscribeList, verifyUnsubscribeToken } from '@/lib/unsubscribe';

/** Bouton de la page (le lien de l'e-mail n'agit pas tout seul : les antivirus de messagerie ouvrent les liens). */
export async function confirmUnsubscribe(formData: FormData) {
  const userId = String(formData.get('u') ?? '');
  const list = String(formData.get('l') ?? '');
  const token = String(formData.get('t') ?? '');
  if (!isUnsubscribeList(list) || !verifyUnsubscribeToken(userId, token, list)) redirect('/desinscription?erreur=1');
  const repo = getRepo();
  const query = `u=${encodeURIComponent(userId)}&l=${list}&t=${encodeURIComponent(token)}`;
  if (formData.get('action') === 'reinscrire') {
    await resubscribeCompetitorAlerts(repo, userId);
    redirect(`/desinscription?${query}&fait=reinscrit`);
  }
  await unsubscribeCompetitorAlerts(repo, userId);
  redirect(`/desinscription?${query}&fait=desinscrit`);
}

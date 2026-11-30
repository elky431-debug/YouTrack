import type { Repo } from '@/lib/db';

/** Désinscription des alertes des concurrents (lien de l'e-mail, en-tête en un clic, compte). */
export async function unsubscribeCompetitorAlerts(repo: Repo, userId: string, now = new Date()): Promise<void> {
  await repo.setEmailPreferences(userId, { competitor_alerts: false, unsubscribed_at: now.toISOString() });
}

/** Réinscription (compte ou page de désinscription). Une adresse en échec définitif reste coupée. */
export async function resubscribeCompetitorAlerts(repo: Repo, userId: string): Promise<void> {
  await repo.setEmailPreferences(userId, { competitor_alerts: true, unsubscribed_at: null });
}

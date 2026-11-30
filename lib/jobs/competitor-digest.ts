import { competitorNews } from '@/lib/competitors';
import { parisDay } from '@/lib/dates';
import type { Repo } from '@/lib/db';
import type { WatchedCompetitor } from '@/lib/db/types';
import { renderCompetitorDigest } from '@/lib/email/competitor-digest';
import { canSendEmail, sendEmail } from '@/lib/email/send';
import { env, hasFreeAccess, isAdminEmail, isLocalMode } from '@/lib/env';
import { hasAccess } from '@/lib/plans';
import { unsubscribeHeaders, unsubscribeUrls } from '@/lib/unsubscribe';

/**
 * Alertes e-mail des concurrents : UN résumé par abonné et par jour au plus, avec toutes les nouvelles vidéos avec
 * produits de ses concurrents surveillés relevées depuis son résumé précédent. Rien à dire = pas d'e-mail.
 * Garde-fous : ligne du jour réservée avant l'envoi (table `email_digests`, unique par abonné et par jour), clé
 * d'idempotence Resend, désinscription respectée, abonnement actif exigé.
 */
export const DIGEST_KIND = 'concurrents';
/** Heure d'envoi (Paris) : après le relevé de 5 h. */
export const DIGEST_HOUR_PARIS = 8;
const DONE_KEY = (day: string) => `alertes:concurrents:${day}`;

export interface DigestRunResult {
  users: number;
  sent: number;
  simulated: number;
  skipped: number;
  failed: number;
  message?: string;
}

function parisHour(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(now));
}

/** Un passage : tous les abonnés qui surveillent au moins un concurrent. `pauseMs` : attente entre deux envois (débit Resend). */
export async function sendCompetitorDigests(repo: Repo, options: { now?: Date; pauseMs?: number } = {}): Promise<DigestRunResult> {
  const now = options.now ?? new Date();
  const day = parisDay(now);
  const result: DigestRunResult = { users: 0, sent: 0, simulated: 0, skipped: 0, failed: 0 };
  if (!canSendEmail() && !isLocalMode()) return { ...result, message: 'RESEND_API_KEY ou EMAIL_FROM absent : alertes e-mail non envoyées.' };

  const watched = await repo.listAllWatchedCompetitors();
  const byUser = new Map<string, WatchedCompetitor[]>();
  for (const w of watched) byUser.set(w.user_id, [...(byUser.get(w.user_id) ?? []), w]);
  if (!byUser.size) return result;
  // Repère du résumé : tout ce qui est relevé après la lecture du catalogue partira dans le résumé suivant.
  const cutoff = new Date().toISOString();
  const catalog = await repo.loadCatalog({ channelIds: [...new Set(watched.map((w) => w.channel_id))] });
  const pause = options.pauseMs ?? (canSendEmail() ? 600 : 0);

  for (const [userId, list] of byUser) {
    result.users += 1;
    const [profile, prefs] = await Promise.all([repo.getProfile(userId), repo.getEmailPreferences(userId)]);
    const allowed = profile && (hasAccess(profile.plan) || hasFreeAccess(profile.email) || isAdminEmail(profile.email));
    if (!profile || !allowed || prefs?.competitor_alerts === false || prefs?.unsubscribed_at || prefs?.bounced_at) {
      result.skipped += 1;
      continue;
    }
    const since = await repo.lastDigestAt(userId, DIGEST_KIND);
    const news = competitorNews(catalog, list, 200).filter((n) => !since || n.foundAt > since);
    if (!news.length) {
      result.skipped += 1;
      continue;
    }
    // Réservation de la ligne du jour : si elle existe déjà (autre passage), on n'envoie rien.
    if (!(await repo.claimDigest(userId, DIGEST_KIND, day))) {
      result.skipped += 1;
      continue;
    }
    const sentAt = cutoff;
    const videoIds = news.map((n) => n.video.id);
    try {
      const locale = profile.locale === 'en' ? 'en' : 'fr';
      const mail = renderCompetitorDigest(news, { siteUrl: env.siteUrl, unsubscribe: unsubscribeUrls(userId, DIGEST_KIND).page }, locale);
      const r = await sendEmail({
        to: profile.email,
        ...mail,
        headers: unsubscribeHeaders(userId, DIGEST_KIND),
        idempotencyKey: `${DIGEST_KIND}-${userId}-${day}`,
        tags: [{ name: 'type', value: 'alertes_concurrents' }],
      });
      await repo.finishDigest(userId, DIGEST_KIND, day, { status: r.mode === 'resend' ? 'envoye' : 'simule', provider_id: r.id, video_ids: videoIds, sent_at: sentAt });
      if (r.mode === 'resend') result.sent += 1;
      else result.simulated += 1;
    } catch (error) {
      // Échec : la ligne du jour reste (pas de second essai aujourd'hui) ; ces vidéos partiront dans le résumé suivant.
      await repo.finishDigest(userId, DIGEST_KIND, day, { status: 'echec', video_ids: videoIds, message: error instanceof Error ? error.message.slice(0, 300) : String(error) });
      result.failed += 1;
    }
    if (pause) await new Promise((r) => setTimeout(r, pause));
  }
  return result;
}

/** Passage quotidien (tâche planifiée) : à partir de 8 h (Paris), une fois par jour. */
export async function dailyCompetitorDigests(repo: Repo, now = new Date()): Promise<DigestRunResult | null> {
  const day = parisDay(now);
  if (parisHour(now) < DIGEST_HOUR_PARIS || (await repo.getSetting(DONE_KEY(day)))) return null;
  const result = await sendCompetitorDigests(repo, { now });
  await repo.setSetting(DONE_KEY(day), { at: now.toISOString(), ...result });
  return result;
}

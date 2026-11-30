import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { env, isLocalMode } from '@/lib/env';

/**
 * Liens de désinscription en un clic, sans connexion (comme Tracktout) : jeton HMAC-SHA256 lié à l'abonné ET à la
 * liste. Clé : APP_SIGNING_SECRET, sinon CRON_SECRET, sinon le secret du mode local (local seulement), dérivée pour cet
 * usage. Un jeton ne coupe qu'une liste d'e-mails : il ne donne accès à rien d'autre.
 */
export const UNSUBSCRIBE_LISTS = ['concurrents'] as const;
export type UnsubscribeList = (typeof UNSUBSCRIBE_LISTS)[number];

export function isUnsubscribeList(value: unknown): value is UnsubscribeList {
  return (UNSUBSCRIBE_LISTS as readonly unknown[]).includes(value);
}

function key(): Buffer {
  const secret = process.env.APP_SIGNING_SECRET?.trim() || env.cronSecret;
  // Sans secret, la clé publique du mode local rendrait les liens falsifiables : refusé hors mode local.
  if (!secret && !isLocalMode()) throw new Error('APP_SIGNING_SECRET ou CRON_SECRET manquant : liens de désinscription désactivés.');
  return createHash('sha256').update(`desinscription:${secret || env.localAuthSecret}`).digest();
}

export function unsubscribeToken(userId: string, list: UnsubscribeList): string {
  return createHmac('sha256', key()).update(`${list}:${userId}`).digest('base64url');
}

export function verifyUnsubscribeToken(userId: string, token: string, list: UnsubscribeList): boolean {
  if (!userId || !token) return false;
  const expected = Buffer.from(unsubscribeToken(userId, list));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Page de désinscription (lien visible dans l'e-mail) et adresse de l'action en un clic (en-tête List-Unsubscribe). */
export function unsubscribeUrls(userId: string, list: UnsubscribeList, siteUrl: string = env.siteUrl) {
  const query = `u=${encodeURIComponent(userId)}&l=${list}&t=${unsubscribeToken(userId, list)}`;
  return { page: `${siteUrl}/desinscription?${query}`, oneClick: `${siteUrl}/api/desinscription?${query}` };
}

/** En-têtes RFC 8058 (doc Resend : List-Unsubscribe + List-Unsubscribe-Post), exigés par Gmail et Yahoo. */
export function unsubscribeHeaders(userId: string, list: UnsubscribeList, siteUrl: string = env.siteUrl): Record<string, string> {
  return {
    'List-Unsubscribe': `<${unsubscribeUrls(userId, list, siteUrl).oneClick}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

import { timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';

/** Vérifie l'en-tête `Authorization: Bearer <CRON_SECRET>` (comparaison à temps constant). Sans secret : refusé. */
export function isCronAuthorized(header: string | null | undefined, secret = env.cronSecret): boolean {
  if (!secret || !header) return false;
  const given = Buffer.from(header.replace(/^Bearer\s+/i, ''));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

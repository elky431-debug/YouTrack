import { getRepo } from '@/lib/db';
import { unsubscribeCompetitorAlerts } from '@/lib/email/preferences';
import { isUnsubscribeList, verifyUnsubscribeToken } from '@/lib/unsubscribe';

export const dynamic = 'force-dynamic';

/**
 * Désinscription en un clic depuis la messagerie (RFC 8058) : la messagerie envoie un POST sur l'adresse de l'en-tête
 * List-Unsubscribe. D'après la doc Resend, on répond 200 avec un corps vide. Jeton propre à l'abonné et à la liste.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get('u') ?? '';
  const list = url.searchParams.get('l');
  if (!isUnsubscribeList(list) || !verifyUnsubscribeToken(userId, url.searchParams.get('t') ?? '', list)) return new Response(null, { status: 400 });
  await unsubscribeCompetitorAlerts(getRepo(), userId);
  return new Response(null, { status: 200 });
}

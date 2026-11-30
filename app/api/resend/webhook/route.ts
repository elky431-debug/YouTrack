import { getRepo } from '@/lib/db';
import { eventRecipients, ResendWebhookError, verifyResendWebhook } from '@/lib/email/webhook';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

/**
 * Webhook Resend : un rebond définitif (`email.bounced`) ou une plainte pour spam (`email.complained`) coupe les alertes
 * de cette adresse, pour protéger la délivrabilité du domaine. Les autres événements sont ignorés.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  let event;
  try {
    event = verifyResendWebhook(raw, request.headers, env.resendWebhookSecret);
  } catch (error) {
    if (error instanceof ResendWebhookError) return Response.json({ ok: false }, { status: 400 });
    throw error;
  }
  if (event.type !== 'email.bounced' && event.type !== 'email.complained') return Response.json({ ok: true, ignored: event.type });
  const repo = getRepo();
  const now = new Date().toISOString();
  for (const email of eventRecipients(event)) {
    const profile = await repo.findProfileByEmail(email);
    if (!profile) continue;
    await repo.setEmailPreferences(profile.id, event.type === 'email.bounced' ? { bounced_at: now } : { competitor_alerts: false, unsubscribed_at: now });
  }
  return Response.json({ ok: true });
}

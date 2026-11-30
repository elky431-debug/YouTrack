import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signature des webhooks Resend (Svix) : HMAC-SHA256 de `${svix-id}.${svix-timestamp}.${corps}` avec la clé décodée du
 * secret `whsec_…` (base64), comparée aux signatures `v1,…` de l'en-tête svix-signature. Horodatage à 5 minutes près.
 */
const TOLERANCE_SECONDS = 5 * 60;

export class ResendWebhookError extends Error {
  constructor(reason: string) {
    super(`Webhook Resend refusé : ${reason}`);
    this.name = 'ResendWebhookError';
  }
}

export function signResendPayload(secret: string, id: string, timestamp: number | string, body: string): string {
  const key = Buffer.from(secret.startsWith('whsec_') ? secret.slice(6) : secret, 'base64');
  return createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
}

export interface ResendEvent {
  type: string;
  data: { email_id?: string; to?: string[] | string; tags?: Record<string, string> | Array<{ name: string; value: string }> };
}

export function verifyResendWebhook(raw: string, headers: { get(name: string): string | null }, secret: string, now = Date.now()): ResendEvent {
  if (!secret) throw new ResendWebhookError('RESEND_WEBHOOK_SECRET absent');
  const id = headers.get('svix-id');
  const timestamp = headers.get('svix-timestamp');
  const signatures = headers.get('svix-signature');
  if (!id || !timestamp || !signatures) throw new ResendWebhookError('en-têtes manquants');
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(now / 1000 - seconds) > TOLERANCE_SECONDS) throw new ResendWebhookError('horodatage');
  const expected = Buffer.from(signResendPayload(secret, id, timestamp, raw), 'base64');
  const ok = signatures.split(' ').some((entry) => {
    const [version, value] = entry.split(',', 2);
    if (version !== 'v1' || !value) return false;
    const given = Buffer.from(value, 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!ok) throw new ResendWebhookError('signature');
  try {
    const event = JSON.parse(raw) as ResendEvent;
    if (!event || typeof event.type !== 'string' || !event.data) throw new Error();
    return event;
  } catch {
    throw new ResendWebhookError('corps illisible');
  }
}

/** Adresses visées par un événement (rebond, plainte). */
export function eventRecipients(event: ResendEvent): string[] {
  const to = event.data.to;
  return (Array.isArray(to) ? to : to ? [to] : []).map((e) => e.trim().toLowerCase()).filter(Boolean);
}

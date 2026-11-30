import fs from 'node:fs';
import path from 'node:path';
import { env, isLocalMode, isResendConfigured } from '@/lib/env';

/**
 * Envoi par l'API Resend (POST https://api.resend.com/emails, « Authorization: Bearer », en-tête Idempotency-Key),
 * sans SDK : un seul appel, testable. Sans clé : en mode local, l'e-mail est rangé dans `.data/emails/` (à ouvrir dans
 * le navigateur) ; en production, rien n'est envoyé et l'appelant le sait (`mode: 'desactive'`).
 */

export const RESEND_API = 'https://api.resend.com/emails';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
let fetchImpl: FetchLike | null = null;
/** Tests : faux serveur Resend (vaut configuration). */
export function setEmailFetchForTests(f: FetchLike | null) {
  fetchImpl = f;
}

export function canSendEmail(): boolean {
  return isResendConfigured() || fetchImpl !== null;
}

export interface EmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** Clé d'idempotence Resend (24 h) : le même e-mail n'est jamais envoyé deux fois. */
  idempotencyKey?: string;
  tags?: Array<{ name: string; value: string }>;
}

export interface SendResult {
  id: string | null;
  mode: 'resend' | 'local' | 'desactive';
}

export class EmailError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'EmailError';
  }
}

function saveLocal(input: EmailInput): void {
  const dir = path.resolve('.data/emails');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, '-')}-${input.to.replace(/[^a-z0-9]+/gi, '_')}.html`;
  fs.writeFileSync(path.join(dir, name), `<!-- À : ${input.to} · Objet : ${input.subject} -->\n${input.html}`);
}

export async function sendEmail(input: EmailInput, attempt = 0): Promise<SendResult> {
  if (!canSendEmail()) {
    if (isLocalMode()) {
      // Destinataire et objet seulement en local ; en production, jamais d'adresse dans les journaux.
      console.info(`[e-mail local] À ${input.to} · ${input.subject}`);
      saveLocal(input);
      return { id: null, mode: 'local' };
    }
    return { id: null, mode: 'desactive' };
  }
  const response = await (fetchImpl ?? fetch)(RESEND_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      'Content-Type': 'application/json',
      ...(input.idempotencyKey ? { 'Idempotency-Key': input.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from: env.emailFrom,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
      ...(env.emailReplyTo ? { reply_to: env.emailReplyTo } : {}),
      ...(input.headers ? { headers: input.headers } : {}),
      ...(input.tags ? { tags: input.tags } : {}),
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
  // Débit limité par Resend (2 requêtes par seconde par défaut) : une nouvelle tentative après l'attente demandée.
  if (response.status === 429 && attempt === 0) {
    const wait = Math.min(10, Math.max(1, Number(response.headers.get('retry-after')) || 1));
    await new Promise((r) => setTimeout(r, wait * 1000));
    return sendEmail(input, 1);
  }
  const json = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
  if (!response.ok) throw new EmailError(`Resend : HTTP ${response.status}${json?.message ? ` ${json.message}` : ''}`, response.status);
  return { id: json?.id ?? null, mode: 'resend' };
}

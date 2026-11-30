import { NextResponse } from 'next/server';
import { applyMembershipChange } from '@/lib/billing';
import { BillingUnavailableError, normalizeWhopMembership, verifyWhopWebhook, whopVariantPlans } from '@/lib/billing/whop';
import { getRepo } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Webhooks Whop : signature vérifiée (5 minutes au plus), traitement idempotent (le même `webhook-id` revient à chaque
 * nouvel essai de Whop). Seuls les événements d'abonnement changent l'accès.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  let verified;
  try {
    verified = verifyWhopWebhook(raw, request.headers);
  } catch (error) {
    if (error instanceof BillingUnavailableError) return NextResponse.json({ error: 'Paiement non configuré.' }, { status: 503 });
    return NextResponse.json({ error: 'Signature invalide.' }, { status: 400 });
  }
  const { envelope, webhookId } = verified;
  try {
    if (!envelope.type.startsWith('membership.')) return NextResponse.json({ received: true, ignored: envelope.type });
    const repo = getRepo();
    const change = normalizeWhopMembership(envelope.data, await whopVariantPlans());
    if (!change) return NextResponse.json({ received: true, ignored: 'offre inconnue' });
    const result = await applyMembershipChange(change, repo);
    // Événement marqué traité seulement une fois appliqué : en cas d'erreur, Whop réessaie.
    await repo.recordBillingEvent(`whop_${envelope.id ?? webhookId}`, envelope.type);
    return NextResponse.json({ received: true, ...result });
  } catch (error) {
    console.error('[webhook whop]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Traitement impossible pour le moment.' }, { status: 500 });
  }
}

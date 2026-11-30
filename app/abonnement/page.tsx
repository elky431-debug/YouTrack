import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { Pricing } from '@/components/public/pricing';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';
import { requireViewer } from '@/lib/auth/session';
import { remainingSeats } from '@/lib/billing';
import { isWhopConfigured } from '@/lib/env';
import { choosePlan } from './actions';

export const metadata: Metadata = { title: 'Choisir mon abonnement' };
export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  offre: 'Offre inconnue. Choisis une des deux offres.',
  complet: 'Les 100 places de l’offre fondateur sont prises. L’offre Tagtout reste ouverte.',
  indisponible: 'Le paiement n’est pas encore ouvert sur ce site. Réessaie bientôt.',
  paiement: 'La page de paiement n’a pas pu s’ouvrir. Réessaie dans un instant.',
};

export default async function SubscribePage({ searchParams }: { searchParams: { erreur?: string } }) {
  const viewer = await requireViewer('/abonnement');
  if (viewer.hasAccess) redirect('/app');
  const foundersLeft = await remainingSeats('fondateur');
  const error = searchParams.erreur ? ERRORS[searchParams.erreur] : null;
  return (
    <main id="contenu" className="min-h-dvh bg-surface px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <form action="/auth/deconnexion" method="post">
            <button className="btn-ghost btn-sm text-muted">Me déconnecter</button>
          </form>
        </div>
        <h1 className="text-3xl font-bold">Choisis ton abonnement</h1>
        <p className="mb-8 mt-2 text-muted">
          Un seul abonnement mensuel, sans engagement, résiliable en un clic. Paiement sécurisé par Whop.
          {!isWhopConfigured() && ' (Mode local : le paiement est simulé.)'}
        </p>
        {error && (
          <div className="mb-6">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        <Pricing
          foundersLeft={foundersLeft}
          action={(plan, disabled) => (
            <form action={choosePlan}>
              <input type="hidden" name="plan" value={plan} />
              {disabled ? (
                <button type="button" className="btn-secondary w-full" disabled>
                  Complet
                </button>
              ) : (
                <SubmitButton pendingLabel="Ouverture du paiement…" className={plan === 'fondateur' ? 'btn-primary w-full' : 'btn-secondary w-full'}>
                  {plan === 'fondateur' ? 'Prendre l’offre fondateur' : 'Prendre Tagtout'}
                </SubmitButton>
              )}
            </form>
          )}
        />
        <p className="mt-6 text-center text-xs text-muted">
          En t’abonnant, tu acceptes les{' '}
          <Link href="/cgv" className="underline">
            conditions générales de vente
          </Link>{' '}
          et la{' '}
          <Link href="/confidentialite" className="underline">
            politique de confidentialité
          </Link>
          .
        </p>
        <p className="mt-2 text-center text-xs text-muted">
          Connecté avec {viewer.user.email}. <Link href="/" className="underline">Retour à l’accueil</Link>
        </p>
      </div>
    </main>
  );
}

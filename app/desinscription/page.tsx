import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';
import { isUnsubscribeList, verifyUnsubscribeToken } from '@/lib/unsubscribe';
import { confirmUnsubscribe } from './actions';

export const metadata: Metadata = { title: 'Alertes e-mail', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default function UnsubscribePage({ searchParams }: { searchParams: { u?: string; l?: string; t?: string; fait?: string; erreur?: string } }) {
  const { u = '', l = '', t = '' } = searchParams;
  const valid = isUnsubscribeList(l) && verifyUnsubscribeToken(u, t, l);
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center bg-surface px-4 py-10">
      <div className="card w-full max-w-md p-6">
        <div className="mb-6">
          <Logo />
        </div>
        <h1 className="text-xl font-bold">Alertes de tes concurrents</h1>
        {!valid || searchParams.erreur ? (
          <div className="mt-4 space-y-3">
            <Notice tone="error">Ce lien de désinscription n’est pas valide. Utilise le lien du dernier e-mail reçu, ou règle tes alertes dans ton compte.</Notice>
            <Link href="/app/compte" className="btn-secondary w-full">
              Ouvrir mon compte
            </Link>
          </div>
        ) : searchParams.fait === 'desinscrit' ? (
          <div className="mt-4 space-y-4">
            <Notice tone="success">C’est fait : tu ne recevras plus d’e-mail d’alerte sur tes concurrents. Les nouveautés restent visibles dans l’appli.</Notice>
            <form action={confirmUnsubscribe}>
              <input type="hidden" name="u" value={u} />
              <input type="hidden" name="l" value={l} />
              <input type="hidden" name="t" value={t} />
              <input type="hidden" name="action" value="reinscrire" />
              <SubmitButton className="btn-ghost w-full text-muted" pendingLabel="…">
                Finalement, je veux les recevoir
              </SubmitButton>
            </form>
          </div>
        ) : searchParams.fait === 'reinscrit' ? (
          <div className="mt-4">
            <Notice tone="success">C’est noté : tu recevras de nouveau un e-mail par jour au plus quand tes concurrents publient des vidéos avec produits.</Notice>
          </div>
        ) : (
          <form action={confirmUnsubscribe} className="mt-4 space-y-4">
            <p className="text-sm text-muted">
              Tu reçois au plus un e-mail par jour quand les concurrents que tu surveilles publient des vidéos avec produits tagués.
            </p>
            <input type="hidden" name="u" value={u} />
            <input type="hidden" name="l" value={l} />
            <input type="hidden" name="t" value={t} />
            <SubmitButton className="btn-primary w-full" pendingLabel="Désinscription…">
              Ne plus recevoir ces alertes
            </SubmitButton>
          </form>
        )}
      </div>
    </main>
  );
}

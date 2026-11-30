import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { Notice } from '@/components/ui/notice';
import { getSessionUser } from '@/lib/auth/session';
import { safeNextPath } from '@/lib/http';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Connexion' };
export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  lien: 'Ce lien de connexion est incomplet. Demande-en un nouveau.',
  'lien-expire': 'Ce lien de connexion a expiré ou a déjà servi. Demande-en un nouveau.',
  session: 'Connexion impossible pour le moment. Réessaie.',
};

export default async function LoginPage({ searchParams }: { searchParams: { suite?: string; erreur?: string } }) {
  const suite = safeNextPath(searchParams.suite, '/app');
  if (await getSessionUser()) redirect(suite);
  const error = searchParams.erreur ? ERRORS[searchParams.erreur] : null;
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center bg-surface px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="card p-6 shadow-sm">
          <h1 className="text-xl font-bold">Connexion</h1>
          <p className="mb-5 mt-1 text-sm text-muted">Pas de mot de passe : tu reçois un lien par e-mail. Pas encore de compte ? Il est créé au premier lien.</p>
          {error && (
            <div className="mb-4">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          <LoginForm suite={suite} />
        </div>
        <p className="mt-4 text-center text-xs text-muted">
          <Link href="/mentions-legales" className="hover:underline">
            Mentions légales
          </Link>
          {' · '}
          <Link href="/cgv" className="hover:underline">
            CGV
          </Link>
          {' · '}
          <Link href="/confidentialite" className="hover:underline">
            Confidentialité
          </Link>
        </p>
      </div>
    </main>
  );
}

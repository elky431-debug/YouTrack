import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { Notice } from '@/components/ui/notice';
import type { Messages } from '@/lib/i18n/messages/fr';

/** Cadre commun des pages de connexion, d'inscription et de mot de passe. */
export function AuthShell({ m, title, intro, error, children, footer }: { m: Messages; title: string; intro: string; error?: string | null; children: ReactNode; footer?: ReactNode }) {
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center bg-surface px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-2xl border border-line bg-bg p-7">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="mb-6 mt-1.5 text-sm text-muted">{intro}</p>
          {error && (
            <div className="mb-4">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          {children}
          {footer && <div className="mt-6 border-t border-line pt-5 text-center text-sm">{footer}</div>}
        </div>
        <p className="mt-4 text-center text-xs text-muted">
          <Link href="/mentions-legales" className="hover:underline">
            {m.site.footer.legal}
          </Link>
          {' · '}
          <Link href="/cgv" className="hover:underline">
            {m.site.footer.terms}
          </Link>
          {' · '}
          <Link href="/confidentialite" className="hover:underline">
            {m.site.footer.privacy}
          </Link>
        </p>
      </div>
    </main>
  );
}

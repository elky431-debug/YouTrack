import type { ReactNode } from 'react';
import { getRequestLocale, getSessionUser } from '@/lib/auth/session';
import type { Locale } from '@/lib/db/types';
import { SiteFooter, SiteHeader } from './site-chrome';

/** Champ à compléter par l'éditeur, bien visible (surligné). */
export function Todo({ children, locale = 'fr' }: { children: ReactNode; locale?: Locale }) {
  return (
    <mark className="rounded bg-warn-soft px-1 font-semibold text-warn">
      [{locale === 'en' ? 'TO COMPLETE' : 'À COMPLÉTER'} : {children}]
    </mark>
  );
}

/** Page légale au gabarit du site (Tracktout) : en-tête fixe, colonne de lecture, pied de page. */
export async function LegalPage({ title, updated, children, locale }: { title: string; updated: string; children: ReactNode; locale?: Locale }) {
  const lang = locale ?? getRequestLocale();
  const user = await getSessionUser().catch(() => null);
  return (
    <div className="min-h-dvh">
      <SiteHeader locale={lang} signedIn={Boolean(user)} />
      <main id="contenu">
        <article className="mx-auto max-w-3xl px-4 pb-16 pt-28 sm:px-6 lg:pb-24 lg:pt-36">
          <p className="eyebrow mb-3">Tagtout</p>
          <h1 className="text-4xl/tight font-bold tracking-tight sm:text-5xl/tight">{title}</h1>
          <p className="mt-3 text-sm text-muted">
            {lang === 'en' ? 'Last updated' : 'Dernière mise à jour'} : {updated}
          </p>
          <div className="mt-12 space-y-10 leading-relaxed text-fg/90 [&_a]:font-semibold [&_a]:text-fg [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-fg [&_li]:mt-1 [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
            {children}
          </div>
        </article>
      </main>
      <SiteFooter locale={lang} />
    </div>
  );
}

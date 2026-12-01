import Link from 'next/link';
import { Suspense } from 'react';
import { Logo } from '@/components/brand/logo';
import { LinkButton } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';
import type { Locale } from '@/lib/db/types';
import { messages } from '@/lib/i18n';
import { LanguageToggle } from './language-toggle';
import { HeaderFrame } from './header-frame';

/**
 * En-tête fixe du site (Tracktout) : logo, liens centrés, langue, puis « Se connecter » et « Commencer » ; un abonné
 * connecté voit « Ouvrir Tagtout ».
 */
export function SiteHeader({ locale, signedIn = false, links = true }: { locale: Locale; signedIn?: boolean; links?: boolean }) {
  const m = messages(locale);
  return (
    <HeaderFrame>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Logo />
        {links && (
          <nav aria-label={m.site.nav.siteNav} className="hidden items-center gap-8 text-sm md:flex">
            <Link href="/#concurrents" className="text-muted transition-colors hover:text-fg">
              {m.site.nav.competitors}
            </Link>
            <Link href="/#espion" className="text-muted transition-colors hover:text-fg">
              {m.site.nav.spy}
            </Link>
            <Link href="/marques" className="text-muted transition-colors hover:text-fg">
              {m.site.nav.brands}
            </Link>
            <Link href="/#offres" className="text-muted transition-colors hover:text-fg">
              {m.site.nav.pricing}
            </Link>
          </nav>
        )}
        <div className="flex items-center gap-2 sm:gap-3">
          <Suspense fallback={null}>
            <LanguageToggle locale={locale} labels={m.lang} />
          </Suspense>
          {signedIn ? (
            <LinkButton href="/app" size="sm" arrow>
              {m.common.openApp}
            </LinkButton>
          ) : (
            <>
              <Link href="/connexion" className="hidden px-2 py-2 text-sm text-fg/75 transition-colors hover:text-fg sm:inline">
                {m.site.nav.login}
              </Link>
              <LinkButton href="/inscription" size="sm" arrow>
                {m.site.nav.start}
              </LinkButton>
            </>
          )}
        </div>
      </div>
    </HeaderFrame>
  );
}

/** Pied de page sobre (Tracktout) : logo, liens, droits, avertissement d'indépendance. */
export function SiteFooter({ locale }: { locale: Locale }) {
  const m = messages(locale).site.footer;
  return (
    <footer className="border-t border-fg/[0.06] py-10">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row lg:px-10">
        <Logo />
        <nav aria-label={m.links} className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted">
          <Link href="/mentions-legales" className="transition-colors hover:text-fg">
            {m.legal}
          </Link>
          <Link href="/cgv" className="transition-colors hover:text-fg">
            {m.terms}
          </Link>
          <Link href="/confidentialite" className="transition-colors hover:text-fg">
            {m.privacy}
          </Link>
          <Link href="/marques" className="transition-colors hover:text-fg">
            {m.brands}
          </Link>
        </nav>
        <p className="text-xs text-subtle">
          © {new Date().getFullYear()} {BRAND}
        </p>
      </div>
      <p className="mx-auto mt-6 max-w-3xl px-4 text-center text-[11px] leading-relaxed text-subtle sm:px-6">{m.disclaimer}</p>
    </footer>
  );
}

import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { BRAND } from '@/lib/brand';

export function SiteHeader({ right }: { right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-2">
          {right ?? (
            <Link href="/connexion" className="btn-secondary btn-sm">
              Connexion
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© 2026 {BRAND}. Outil indépendant, non affilié à YouTube ni à Google. Aucune promesse de gains.</p>
        <nav aria-label="Informations légales" className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/mentions-legales" className="hover:text-fg hover:underline">
            Mentions légales
          </Link>
          <Link href="/cgv" className="hover:text-fg hover:underline">
            CGV
          </Link>
          <Link href="/confidentialite" className="hover:text-fg hover:underline">
            Confidentialité
          </Link>
        </nav>
      </div>
    </footer>
  );
}

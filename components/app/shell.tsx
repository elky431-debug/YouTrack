import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { BottomNav, SideNav } from './nav-links';

/** Coque de l'appli : menu latéral sur ordinateur, barre du bas sur téléphone, pleine largeur à côté du menu. */
export function AppShell({ children, email, isAdmin, sample, badges }: { children: ReactNode; email: string; isAdmin: boolean; sample: boolean; badges?: Record<string, number> }) {
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-bg px-4 py-5 lg:flex">
        <div className="mb-8 px-2">
          <Logo href="/app/produits" />
        </div>
        <SideNav isAdmin={isAdmin} badges={badges} />
        <div className="mt-auto border-t border-line pt-4">
          <p className="truncate px-2 text-xs text-muted" title={email}>
            {email}
          </p>
          <form action="/auth/deconnexion" method="post">
            <button type="submit" className="btn-ghost btn-sm mt-2 w-full justify-start text-muted">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Me déconnecter
            </button>
          </form>
        </div>
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-bg/95 px-4 backdrop-blur lg:hidden">
        <Logo href="/app/produits" />
      </header>
      {sample && (
        <div className="border-b border-warn/20 bg-warn-soft px-4 py-2 text-center text-xs font-medium text-warn sm:px-6 lg:px-8">
          Données d’exemple : la base contient des chaînes, vidéos et produits fictifs (npm run seed ou espion sans Apify).
        </div>
      )}
      <main id="contenu" className="px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12">
        {children}
      </main>
      <BottomNav isAdmin={isAdmin} badges={badges} />
    </div>
  );
}

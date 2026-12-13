import { Suspense, type ReactNode } from 'react';
import { LanguageToggle } from '@/components/public/language-toggle';
import type { Locale } from '@/lib/db/types';
import { messages } from '@/lib/i18n';
import type { Market } from '@/lib/markets';
import type { NavItem } from './nav';
import { AppSidebar, BottomNav, MobileHeader, type ShellUser } from './sidebar';

/**
 * Coque de l'appli (Tracktout) : menu latéral replié à gauche, barre haute de 44 px (pays et langue), pleine largeur à
 * côté du menu (marges 16 / 24 / 32 px) ; en-tête, tiroir et barre du bas sur téléphone.
 */
export function AppShell({
  children,
  user,
  isAdmin,
  sample,
  badges = {},
  locale,
  market,
  brandTools = false,
}: {
  /** Offre Marque : radar marque et recherche de créateurs dans le menu. */
  brandTools?: boolean;
  children: ReactNode;
  user: ShellUser;
  isAdmin: boolean;
  sample: boolean;
  badges?: Record<string, number>;
  locale: Locale;
  market: Market;
}) {
  const m = messages(locale);
  const items: NavItem[] = [
    { href: '/app/produits', icon: 'products', label: m.nav.products, short: m.nav.short.products, bottom: true },
    { href: '/app/concurrents', icon: 'competitors', label: m.nav.competitors, short: m.nav.short.competitors, bottom: true, badge: badges['/app/concurrents'] },
    { href: '/app/espion', icon: 'spy', label: m.nav.spy, short: m.nav.short.spy, bottom: true },
    { href: '/app/anciennes-videos', icon: 'oldVideos', label: m.nav.oldVideos, short: m.nav.short.oldVideos },
    { href: '/app/gains', icon: 'earnings', label: m.nav.earnings, short: m.nav.short.earnings, bottom: true },
    ...(brandTools
      ? [
          { href: '/app/marque', icon: 'brand' as const, label: m.nav.brand, short: m.nav.short.brand },
          { href: '/app/createurs', icon: 'creators' as const, label: m.nav.creators, short: m.nav.short.creators },
        ]
      : []),
    { href: '/app/enregistres', icon: 'saved', label: m.nav.saved, short: m.nav.saved },
    { href: '/app/compte', icon: 'account', label: m.nav.account, short: m.nav.short.account, bottom: !isAdmin },
    ...(isAdmin ? [{ href: '/admin', icon: 'admin' as const, label: m.nav.admin, short: m.nav.short.admin, admin: true, bottom: true }] : []),
  ];
  const marketBadge = (
    <a href="/app/compte#pays" className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-2.5 py-1 text-xs font-semibold text-fg/80 hover:bg-surface" title={m.market.label}>
      <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
      {m.market.data(m.market[market])}
    </a>
  );
  return (
    <div className="flex min-h-dvh bg-bg">
      <AppSidebar items={items} user={user} labels={{ appNav: m.nav.appNav, logout: m.common.logout, news: items.map((i) => (i.badge ? m.nav.news(i.badge) : '')) }} />
      <MobileHeader items={items} labels={{ menu: m.nav.menu, logout: m.common.logout, appNav: m.nav.appNav }} right={<span className="hidden min-[400px]:inline">{marketBadge}</span>} />
      <main id="contenu" className="menu-offset flex min-h-0 min-w-0 flex-1 flex-col bg-bg pb-16 pt-16 lg:pb-0 lg:pt-0">
        <div className="z-30 hidden h-11 shrink-0 items-center justify-end gap-3 border-b border-line-strong bg-bg/95 px-4 backdrop-blur-sm lg:flex lg:px-8">
          {marketBadge}
          <Suspense fallback={null}>
            <LanguageToggle locale={locale} labels={m.lang} />
          </Suspense>
        </div>
        {sample && <div className="border-b border-warn/20 bg-warn-soft px-4 py-2 text-center text-xs font-medium text-fg sm:px-6 lg:px-8">{m.common.sampleBanner}</div>}
        <div className="w-full flex-1 px-4 py-6 text-[15px] md:px-6 md:py-8 lg:px-8 lg:py-10">{children}</div>
      </main>
      <BottomNav items={items} label={m.nav.shortcuts} />
    </div>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV } from './nav';

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Pastille d'un lien (nouveautés des concurrents surveillés). */
function Badge({ count, className = '' }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={`rounded-full bg-accent px-1.5 text-[11px] font-semibold leading-5 text-on-accent ${className}`} aria-label={`${count} nouveauté${count > 1 ? 's' : ''}`}>
      {count > 9 ? '9+' : count}
    </span>
  );
}

export function SideNav({ isAdmin, badges = {} }: { isAdmin: boolean; badges?: Record<string, number> }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Menu principal" className="flex flex-col gap-1">
      {NAV.filter((item) => !item.admin || isAdmin).map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? 'bg-accent-soft text-accent-ink' : 'text-muted hover:bg-surface hover:text-fg'}`}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="flex-1">{item.label}</span>
            <Badge count={badges[item.href]} />
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ isAdmin, badges = {} }: { isAdmin: boolean; badges?: Record<string, number> }) {
  const pathname = usePathname();
  const items = NAV.filter((item) => (!item.admin || isAdmin) && item.href !== '/app/enregistres');
  return (
    <nav aria-label="Menu principal" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="flex">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active ? 'text-accent-ink' : 'text-muted'}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <Badge count={badges[item.href]} className="absolute right-[calc(50%-20px)] top-1.5" />
                {item.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

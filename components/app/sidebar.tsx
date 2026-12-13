'use client';

import { Bookmark, History, LogOut, Menu, Radar, ScanSearch, Shield, Swords, TrendingUp, UserRound, UsersRound, Wallet, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LogoMark } from '@/components/brand/logo';
import { BRAND_SPLIT } from '@/lib/brand';
import { isActivePath, type NavIcon, type NavItem } from './nav';

const ICONS: Record<NavIcon, LucideIcon> = {
  products: TrendingUp,
  competitors: Swords,
  spy: ScanSearch,
  oldVideos: History,
  brand: Radar,
  creators: UsersRound,
  earnings: Wallet,
  saved: Bookmark,
  account: UserRound,
  admin: Shield,
};

const itemBase =
  'relative flex w-full items-center gap-3 rounded-lg py-[7px] text-left text-sm font-medium transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const itemActive = 'bg-accent font-semibold text-on-accent';
const itemIdle = 'bg-transparent text-fg hover:bg-fg/5';
/** Libellé à largeur fixe, caché en fondu quand le menu est replié : rien ne saute pendant l'ouverture. */
const sideLabel = (collapsed: boolean) => `w-[10.75rem] shrink-0 truncate leading-snug transition-opacity duration-200 ${collapsed ? 'opacity-0' : 'opacity-100'}`;

function CountBubble({ count, className = '' }: { count: number; className?: string }) {
  return <span className={`flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent ring-2 ring-bg ${className}`}>{count > 9 ? '9+' : count}</span>;
}

export interface ShellUser {
  email: string;
  initial: string;
  plan: string;
}

export interface ShellLabels {
  appNav: string;
  shortcuts: string;
  menu: string;
  logout: string;
  news: (n: number) => string;
}

/**
 * Menu latéral (Tracktout, décision 342) : replié à 64 px (icônes), il se déplie à 256 px au survol de la souris ou quand
 * le clavier y entre, PAR-DESSUS le contenu (ombre douce, la page ne bouge pas), puis se replie peu après.
 */
export function AppSidebar({ items, user, labels }: { items: NavItem[]; user: ShellUser; labels: Pick<ShellLabels, 'appNav' | 'logout'> & { news: string[] } }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const asideRef = useRef<HTMLElement>(null);
  const schedule = (value: boolean, delay: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(value), delay);
  };
  useEffect(() => () => (timer.current ? clearTimeout(timer.current) : undefined), []);
  useEffect(() => setOpen(false), [pathname]);
  const collapsed = !open;
  return (
    <aside
      ref={asideRef}
      className="fixed left-0 top-0 z-40 hidden h-screen lg:flex"
      aria-label={labels.appNav}
      onMouseEnter={() => schedule(true, 60)}
      onMouseLeave={() => schedule(false, 280)}
      onFocus={() => schedule(true, 0)}
      onBlur={(e) => {
        if (!asideRef.current?.contains(e.relatedTarget as Node | null)) schedule(false, 0);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          schedule(false, 0);
          (document.activeElement as HTMLElement | null)?.blur();
        }
      }}
    >
      <div className={`sidebar relative flex h-full min-w-0 flex-col overflow-hidden border-r border-line-strong bg-bg transition-[width,box-shadow] duration-200 ease-out ${open ? 'w-64 shadow-[12px_0_32px_-16px_rgb(var(--fg)/0.28)]' : 'w-16'}`}>
        <div className="shrink-0 border-b border-line-strong px-4 py-3">
          <Link href="/app/produits" className="flex h-8 items-center gap-2" aria-label="Tagtout">
            <LogoMark className="h-8 w-8 shrink-0" />
            <span className={`text-lg font-bold tracking-tight transition-opacity duration-200 ${collapsed ? 'opacity-0' : 'opacity-100'}`}>
              {BRAND_SPLIT[0]}
              <span className="text-accent">{BRAND_SPLIT[1]}</span>
            </span>
          </Link>
        </div>
        <nav className="sidebar-scroll flex min-h-0 flex-1 flex-col space-y-0.5 overflow-y-auto overflow-x-hidden p-2">
          {items.map((item, i) => {
            const Icon = ICONS[item.icon];
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                aria-label={item.badge ? `${item.label}, ${labels.news[i]}` : undefined}
                className={`${itemBase} px-[14px] ${active ? itemActive : itemIdle} ${item.admin ? 'mt-3' : ''}`}
              >
                <Icon size={20} className="shrink-0" aria-hidden="true" />
                <span className={sideLabel(collapsed)}>{item.label}</span>
                {item.badge ? <CountBubble count={item.badge} className={collapsed ? 'absolute left-[30px] top-0.5' : 'absolute right-2 top-1/2 -translate-y-1/2'} /> : null}
              </Link>
            );
          })}
        </nav>
        <div className="shrink-0 space-y-0.5 border-t border-line-strong p-2">
          <Link href="/app/compte" className={`${itemBase} px-3 ${itemIdle}`} title={user.email}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-fg text-[11px] font-bold text-bg" aria-hidden="true">
              {user.initial}
            </span>
            <span className={`flex min-w-0 items-center gap-2 ${sideLabel(collapsed)}`}>
              <span className="truncate">{user.email}</span>
              <span className="shrink-0 rounded-full border border-line-strong px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-fg/70">{user.plan}</span>
            </span>
          </Link>
          <form action="/auth/deconnexion" method="post">
            <button type="submit" className={`${itemBase} px-[14px] ${itemIdle}`}>
              <LogOut size={20} className="shrink-0" aria-hidden="true" />
              <span className={sideLabel(collapsed)}>{labels.logout}</span>
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}

/** En-tête du téléphone (64 px) : logo, menu en tiroir par-dessus la page. */
export function MobileHeader({ items, labels, right }: { items: NavItem[]; labels: Pick<ShellLabels, 'menu' | 'logout' | 'appNav'>; right?: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="fixed inset-x-0 top-0 z-50 border-b border-line-strong bg-bg lg:hidden">
      {open && <div className="fixed inset-x-0 bottom-0 top-16 -z-10 bg-fg/25" aria-hidden="true" onClick={() => setOpen(false)} />}
      <div className="flex h-16 items-center justify-between gap-2 px-4">
        <Link href="/app/produits" className="flex items-center gap-2" aria-label="Tagtout">
          <LogoMark className="h-8 w-8" />
          <span className="text-lg font-bold tracking-tight">
            {BRAND_SPLIT[0]}
            <span className="text-accent">{BRAND_SPLIT[1]}</span>
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          {right}
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="tiroir-menu" className="rounded-lg p-2 text-fg hover:bg-fg/5">
            {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
            <span className="sr-only">{labels.menu}</span>
          </button>
        </div>
      </div>
      {open && (
        <div id="tiroir-menu" className="fixed bottom-16 left-0 top-16 w-[min(20rem,85vw)] overflow-y-auto border-r border-t border-line-strong bg-bg shadow-[12px_0_32px_-16px_rgb(var(--fg)/0.35)]">
          <nav className="space-y-1 p-4" aria-label={labels.appNav}>
            {items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActivePath(pathname, item.href);
              return (
                <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={`${itemBase} px-4 py-3 ${active ? itemActive : itemIdle}`}>
                  <Icon size={20} className="shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge ? <CountBubble count={item.badge} className="ml-auto" /> : null}
                </Link>
              );
            })}
            <form action="/auth/deconnexion" method="post" className="mt-4 border-t border-line-strong pt-4">
              <button type="submit" className={`${itemBase} px-4 py-3 ${itemIdle}`}>
                <LogOut size={20} className="shrink-0" aria-hidden="true" />
                {labels.logout}
              </button>
            </form>
          </nav>
        </div>
      )}
    </div>
  );
}

/** Barre du bas (téléphone, 64 px) : onglet actif en rouge avec un trait au-dessus (Tracktout). */
export function BottomNav({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-50 flex h-16 items-stretch border-t border-line-strong bg-bg/95 backdrop-blur-md lg:hidden" aria-label={label}>
      {items
        .filter((i) => i.bottom)
        .map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActivePath(pathname, item.href);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors ${active ? 'text-accent-dark' : 'text-fg/65 hover:text-fg'}`}>
              <Icon size={22} aria-hidden="true" />
              <span className="text-[10px] font-medium leading-none">{item.short}</span>
              {item.badge ? <CountBubble count={item.badge} className="absolute right-[calc(50%-22px)] top-1.5" /> : null}
              {active && <span className="absolute left-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-full bg-accent" />}
            </Link>
          );
        })}
    </nav>
  );
}

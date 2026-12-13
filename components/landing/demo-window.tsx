import { Bookmark, History, Lock, Radar, ScanSearch, Swords, TrendingUp, UserRound, UsersRound, Wallet, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { LogoMark } from '@/components/brand/logo';
import type { NavIcon } from '@/components/app/nav';
import { cx } from '@/lib/cx';

/** Mêmes icônes, même ordre que la barre latérale de l'appli (components/app/sidebar.tsx), repliée à 64 px. */
const NAV: Array<{ id: NavIcon; icon: LucideIcon; gap?: boolean; brand?: boolean }> = [
  { id: 'products', icon: TrendingUp },
  { id: 'competitors', icon: Swords },
  { id: 'spy', icon: ScanSearch },
  { id: 'oldVideos', icon: History },
  { id: 'brand', icon: Radar, gap: true, brand: true },
  { id: 'creators', icon: UsersRound, brand: true },
  { id: 'earnings', icon: Wallet, gap: true },
  { id: 'saved', icon: Bookmark },
  { id: 'account', icon: UserRound },
];

/**
 * Fenêtre d'appli de la vitrine (reprise de Tracktout) : barre de navigateur (adresse de l'écran), barre latérale repliée
 * et barre haute de l'appli, puis l'écran. Décorative (aria-hidden) : rien n'y est cliquable ; l'explication lisible est
 * sous la fenêtre. Étiquette « Données d'exemple » toujours visible, en bas à droite.
 */
export function DemoWindow({
  url,
  nav,
  plan,
  sample,
  brandTools,
  children,
}: {
  url: string;
  nav: NavIcon;
  plan: string;
  sample: string;
  /** Entrées de l'offre Marque visibles dans le menu (comme dans l'appli). */
  brandTools: boolean;
  children: ReactNode;
}) {
  const items = NAV.filter((item) => brandTools || !item.brand);
  return (
    <div aria-hidden="true" className="relative overflow-hidden rounded-2xl border border-line-strong bg-bg shadow-[0_24px_70px_-30px_rgba(15,15,15,0.35)]">
      {/* Barre du navigateur */}
      <div className="flex h-10 items-center gap-3 border-b border-line bg-surface px-3 sm:px-4">
        <span className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-fg/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-fg/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-fg/15" />
        </span>
        <span className="flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-bg px-2.5 text-[11px] text-muted sm:max-w-sm">
          <Lock className="h-3 w-3 shrink-0" />
          <span className="truncate text-fg">{url}</span>
        </span>
      </div>
      <div className="flex h-[32rem] sm:h-[34rem]">
        {/* Barre latérale de l'appli (repliée) */}
        <div className="hidden w-14 shrink-0 flex-col items-center gap-1 border-r border-line py-3 sm:flex">
          <LogoMark className="mb-2 h-7 w-7" />
          {items.map(({ id, icon: Icon, gap }) => (
            <span key={id} className={cx('flex h-9 w-9 items-center justify-center rounded-lg', gap && 'mt-2', id === nav ? 'bg-accent text-on-accent' : 'text-fg/60')}>
              <Icon className="h-[18px] w-[18px]" />
            </span>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Barre haute de l'appli */}
          <div className="flex h-10 shrink-0 items-center justify-end gap-3 border-b border-line px-4">
            {plan ? <span className="rounded-full border border-fg/15 bg-fg px-2.5 py-0.5 text-[11px] font-bold text-bg">{plan}</span> : null}
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-on-accent">L</span>
          </div>
          {/* En bas, la place de l'étiquette « Données d'exemple » (elle ne couvre jamais l'écran). */}
          <div className="relative min-h-0 flex-1 overflow-hidden px-4 pb-8 pt-4 sm:px-6 sm:pt-5">{children}</div>
        </div>
      </div>
      <span className="absolute bottom-2 right-3 rounded-full border border-line bg-bg/90 px-2 py-0.5 text-[10px] font-medium text-muted">{sample}</span>
    </div>
  );
}

/** En-tête d'un écran, comme `PageHeader` dans l'appli (étiquette de section, titre). */
export function DemoHeader({ eyebrow, title, aside }: { eyebrow: string; title: string; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-accent">{eyebrow}</p>
        <p className="mt-1 truncate text-lg font-bold leading-tight sm:text-xl">{title}</p>
      </div>
      {aside}
    </div>
  );
}

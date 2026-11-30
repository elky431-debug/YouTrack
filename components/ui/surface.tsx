import type { ComponentProps, ReactNode } from 'react';
import { cx } from '@/lib/cx';

/** Pastille d'icône (Tracktout) : rouge à 10 %, bordure rouge à 30 % ; `neutral` en gris. */
export function IconChip({ children, tone = 'accent', size = 'md', className }: { children: ReactNode; tone?: 'accent' | 'neutral' | 'ink'; size?: 'md' | 'lg'; className?: string }) {
  const tones = {
    accent: 'border-accent/30 bg-accent/10 text-accent-dark',
    neutral: 'border-fg/15 bg-fg/[0.04] text-fg',
    ink: 'border-fg bg-fg text-bg',
  };
  return (
    <span className={cx('flex shrink-0 items-center justify-center border', size === 'md' ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl', tones[tone], className)} aria-hidden="true">
      {children}
    </span>
  );
}

const badgeTones = {
  neutral: 'border-line-strong bg-fg/5 text-fg/80',
  accent: 'border-accent/30 bg-accent/10 text-accent-dark',
  gain: 'border-gain/25 bg-gain/10 text-gain',
  warn: 'border-warn/25 bg-warn/10 text-warn',
  ink: 'border-transparent bg-fg text-bg',
  danger: 'border-transparent bg-accent text-white',
};

export function Badge({ tone = 'neutral', className, ...props }: ComponentProps<'span'> & { tone?: keyof typeof badgeTones }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold', badgeTones[tone], className)} {...props} />;
}

/** Titre de bloc dans une carte (barre du haut bordée). */
export function CardTitle({ children, action, icon, id }: { children: ReactNode; action?: ReactNode; icon?: ReactNode; id?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
      <h2 id={id} className="flex items-center gap-2 text-base font-semibold">
        {icon}
        {children}
      </h2>
      {action}
    </div>
  );
}

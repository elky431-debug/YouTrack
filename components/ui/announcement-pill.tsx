import type { ReactNode } from 'react';

/** Pastille d'annonce au-dessus d'un titre : point rouge qui pulse doucement (Tracktout). */
export function AnnouncementPill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/[0.04] px-4 py-2 ${className}`}>
      <span className="h-1.5 w-1.5 shrink-0 animate-pulse-dot rounded-full bg-accent" aria-hidden="true" />
      <span className="text-xs font-medium text-fg/75">{children}</span>
    </span>
  );
}

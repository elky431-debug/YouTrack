import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * Encart (Callout de Tracktout) : neutre sur fond gris clair pour une information ou un avertissement (l'icône le
 * signale), rouge clair pour une erreur, vert clair pour une confirmation. Pas d'autre couleur.
 */
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'success'; children: ReactNode }) {
  const styles = {
    info: 'border-line bg-surface text-fg',
    warn: 'border-warn/25 bg-warn-soft text-fg',
    error: 'border-accent/30 bg-accent-light text-fg',
    success: 'border-gain/25 bg-gain-soft text-fg',
  }[tone];
  const icon = {
    info: <Info className="h-4 w-4 text-muted" />,
    warn: <CircleAlert className="h-4 w-4 text-warn" />,
    error: <CircleAlert className="h-4 w-4 text-accent-dark" />,
    success: <CircleCheck className="h-4 w-4 text-gain" />,
  }[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-relaxed ${styles}`}>
      <span className="mt-0.5 shrink-0" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

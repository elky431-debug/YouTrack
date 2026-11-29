import { CircleAlert, Info } from 'lucide-react';
import type { ReactNode } from 'react';

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'success'; children: ReactNode }) {
  const styles = {
    info: 'border-info/20 bg-info-soft text-info',
    warn: 'border-warn/20 bg-warn-soft text-warn',
    error: 'border-accent/25 bg-accent-soft text-accent-ink',
    success: 'border-gain/20 bg-gain-soft text-gain',
  }[tone];
  const Icon = tone === 'info' || tone === 'success' ? Info : CircleAlert;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${styles}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

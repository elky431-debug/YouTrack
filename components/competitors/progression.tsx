import { TrendingDown, TrendingUp } from 'lucide-react';
import type { Locale } from '@/lib/db/types';

/** Progression des vues (7 derniers jours comparés aux 23 d'avant). Inconnue : rien n'est affiché. */
export function Progression({ value, locale = 'fr', newLabel = 'Nouveau' }: { value: number | 'nouveau' | null; locale?: Locale; newLabel?: string }) {
  if (value === null) return null;
  if (value === 'nouveau') return <span className="inline-flex items-center rounded-full border border-gain/25 bg-gain-soft px-2.5 py-0.5 text-xs font-semibold text-gain">{newLabel}</span>;
  const pct = Math.round(value * 100);
  const up = pct >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  const n = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fr-FR').format(Math.abs(pct));
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-bold tabular-nums ${up ? 'text-gain' : 'text-muted'}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {up ? '+' : '−'}
      {n}
      {locale === 'en' ? '%' : ' %'}
    </span>
  );
}

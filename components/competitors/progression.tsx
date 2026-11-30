import { TrendingDown, TrendingUp } from 'lucide-react';

/** Progression des vues (7 derniers jours comparés aux 23 d'avant). Inconnue : rien n'est affiché. */
export function Progression({ value }: { value: number | 'nouveau' | null }) {
  if (value === null) return null;
  if (value === 'nouveau') return <span className="chip border-gain/30 bg-gain-soft text-gain">Nouveau</span>;
  const pct = Math.round(value * 100);
  const up = pct >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-semibold tabular-nums ${up ? 'text-gain' : 'text-muted'}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {up ? '+' : '−'}
      {Math.abs(pct).toLocaleString('fr-FR')} %
    </span>
  );
}

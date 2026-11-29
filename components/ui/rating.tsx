import { Star } from 'lucide-react';

const one = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const int = new Intl.NumberFormat('fr-FR');

/** Note sur 5 et nombre d'avis (rien si la note est inconnue). */
export function Rating({ value, count, size = 'sm' }: { value: number | null; count: number | null; size?: 'sm' | 'md' }) {
  if (value === null) return null;
  const label = `Note ${one.format(value)} sur 5${count !== null ? `, ${int.format(count)} avis` : ''}`;
  return (
    <span className={`inline-flex items-center gap-1 ${size === 'md' ? 'text-sm' : 'text-xs'}`} title={label} aria-label={label}>
      <Star className={`${size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5'} fill-amber-400 text-amber-400`} aria-hidden="true" />
      <span className="font-semibold text-fg">{one.format(value)}</span>
      {count !== null && <span className="text-muted">({int.format(count)} avis)</span>}
    </span>
  );
}

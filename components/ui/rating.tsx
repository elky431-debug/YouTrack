import { Star } from 'lucide-react';
import type { Locale } from '@/lib/db/types';
import { messages } from '@/lib/i18n';

/** Note sur 5 et nombre d'avis (rien si la note est inconnue). Étoile noire : pas d'autre couleur que rouge et noir. */
export function Rating({ value, count, size = 'sm', locale = 'fr' }: { value: number | null; count: number | null; size?: 'sm' | 'md'; locale?: Locale }) {
  if (value === null) return null;
  const tag = locale === 'en' ? 'en-US' : 'fr-FR';
  const v = new Intl.NumberFormat(tag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
  const c = count !== null ? new Intl.NumberFormat(tag).format(count).replace(/ /g, ' ') : null;
  const m = messages(locale).rating;
  return (
    <span className={`inline-flex items-center gap-1 ${size === 'md' ? 'text-sm' : 'text-xs'}`} title={m.label(v, c)} aria-label={m.label(v, c)}>
      <Star className={`${size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5'} fill-fg text-fg`} aria-hidden="true" />
      <span className="font-semibold text-fg">{v}</span>
      {c !== null && <span className="text-muted">{m.reviews(c)}</span>}
    </span>
  );
}

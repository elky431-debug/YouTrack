import { ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/surface';

/** Badge « Catégorie sensible » ; le rappel de la mention publicité est dans l'infobulle et lu par les lecteurs d'écran. */
export function SensitiveBadge({ label, title, reminder }: { label: string; title: string; reminder: string }) {
  return (
    <Badge tone="warn" title={`${title}. ${reminder}`}>
      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
      {label}
      <span className="sr-only">
        {' '}
        ({title}. {reminder})
      </span>
    </Badge>
  );
}

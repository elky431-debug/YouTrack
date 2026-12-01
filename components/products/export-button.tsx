import { Download, Lock } from 'lucide-react';
import Link from 'next/link';

/** Bouton d'export CSV (offres Pro et Marque) ; sinon, lien vers les offres. Le droit est revérifié par la route. */
export function ExportButton({ href, allowed, label, locked }: { href: string; allowed: boolean; label: string; locked: string }) {
  if (!allowed)
    return (
      <Link href="/abonnement" className="btn-ghost btn-sm text-muted" title={locked}>
        <Lock className="h-4 w-4" aria-hidden="true" />
        {locked}
      </Link>
    );
  return (
    <a href={href} className="btn-secondary btn-sm" download>
      <Download className="h-4 w-4" aria-hidden="true" />
      {label}
    </a>
  );
}

import { Lock } from 'lucide-react';
import { LinkButton } from '@/components/ui/button';

/** Fonction réservée à une offre supérieure : explication et lien vers les offres (aucune donnée affichée). */
export function LockedFeature({ text, cta }: { text: string; cta: string }) {
  return (
    <section className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-bg p-6 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-3 text-sm">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <span>{text}</span>
      </p>
      <LinkButton href="/abonnement" size="sm" arrow>
        {cta}
      </LinkButton>
    </section>
  );
}

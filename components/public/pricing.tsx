import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/db/types';
import { messages } from '@/lib/i18n';
import type { Market } from '@/lib/markets';
import { formatOfferPrice, offerFor } from '@/lib/plans';

/**
 * Les deux offres du marché (prix en euros ou en dollars), au style des cartes de prix de Tracktout : l'offre fondateur
 * mise en avant (bordure rouge, pastille). `action` : bouton de chaque offre (paiement dans l'appli, lien sur l'accueil).
 */
export function Pricing({
  foundersLeft,
  action,
  locale,
  market,
}: {
  foundersLeft: number | null;
  action: (plan: 'tagtout' | 'fondateur', disabled: boolean) => ReactNode;
  locale: Locale;
  market: Market;
}) {
  const m = messages(locale).pricing;
  const foundersOpen = foundersLeft === null || foundersLeft > 0;
  const card = (plan: 'tagtout' | 'fondateur', featured: boolean, badge: string | null, per: string) => (
    <article className={`relative flex flex-col rounded-2xl border bg-bg p-7 ${featured ? 'border-accent ring-1 ring-accent' : 'border-line'} ${plan === 'fondateur' && !foundersOpen ? 'opacity-75' : ''}`}>
      {badge && <span className="absolute -top-3 left-7 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-on-accent">{badge}</span>}
      <h3 className="text-lg font-bold">{m.plans[plan].name}</h3>
      <p className="mt-1 min-h-[2.5rem] text-sm text-muted">{m.plans[plan].description}</p>
      <p className="mt-5 flex items-baseline gap-1.5">
        <span className="text-5xl font-bold tracking-tight">{formatOfferPrice(offerFor(plan, market), locale)}</span>
        <span className="text-sm text-muted">{per}</span>
      </p>
      <ul className="mt-6 space-y-2.5 text-sm">
        {m.features.map((f) => (
          <li key={f} className="flex gap-2.5">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-7">{action(plan, plan === 'fondateur' && !foundersOpen)}</div>
    </article>
  );
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {card('fondateur', foundersOpen, foundersOpen ? (foundersLeft === null ? m.launch : m.seatsLeft(foundersLeft)) : m.full, m.perMonthForLife)}
      {card('tagtout', false, null, m.perMonth)}
    </div>
  );
}

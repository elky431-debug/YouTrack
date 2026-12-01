import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Locale, PaidPlanId } from '@/lib/db/types';
import { messages } from '@/lib/i18n';
import type { Market } from '@/lib/markets';
import { formatOfferPrice, offerFor } from '@/lib/plans';

export interface PricingAction {
  /** Offre complète (fondateur après 100 ventes) : bouton désactivé. */
  disabled: boolean;
  /** Bouton principal (rouge) : Pro et l'offre fondateur. */
  featured: boolean;
}

/**
 * Les trois offres du marché (euros ou dollars) au style des cartes de prix de Tracktout : Créateur (avec l'offre
 * fondateur tant qu'il reste des places), Pro mis en avant, Marque. `action` : bouton de chaque offre (paiement dans
 * l'appli, lien sur l'accueil et la page des marques).
 */
export function Pricing({
  foundersLeft,
  action,
  locale,
  market,
  only,
}: {
  foundersLeft: number | null;
  action: (plan: PaidPlanId, state: PricingAction) => ReactNode;
  locale: Locale;
  market: Market;
  /** Offres affichées (toutes par défaut). */
  only?: Array<'tagtout' | 'pro' | 'marque'>;
}) {
  const m = messages(locale).pricing;
  const foundersOpen = foundersLeft === null || foundersLeft > 0;
  const price = (plan: PaidPlanId) => formatOfferPrice(offerFor(plan, market), locale);
  const plans = only ?? ['tagtout', 'pro', 'marque'];

  const card = (plan: 'tagtout' | 'pro' | 'marque') => {
    const featured = plan === 'pro';
    const previous = plan === 'pro' ? m.plans.tagtout.name : plan === 'marque' ? m.plans.pro.name : null;
    return (
      <article key={plan} className={`relative flex flex-col rounded-2xl border bg-bg p-7 ${featured ? 'border-accent ring-1 ring-accent' : 'border-line'}`}>
        {featured && <span className="absolute -top-3 left-7 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-on-accent">{m.recommended}</span>}
        <h3 className="text-lg font-bold">{m.plans[plan].name}</h3>
        <p className="mt-1 min-h-[2.5rem] text-sm text-muted">{m.plans[plan].description}</p>
        <p className="mt-5 flex items-baseline gap-1.5">
          <span className="text-5xl font-bold tracking-tight">{price(plan)}</span>
          <span className="text-sm text-muted">{m.perMonth}</span>
        </p>
        {previous && <p className="mt-6 text-sm font-semibold">{m.everything(previous)}</p>}
        <ul className={`${previous ? 'mt-3' : 'mt-6'} space-y-2.5 text-sm`}>
          {m.features[plan].map((f) => (
            <li key={f} className="flex gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
        <div className="mt-auto space-y-3 pt-7">
          {plan === 'tagtout' && foundersOpen && (
            <div className="rounded-xl border border-accent/30 bg-accent-light p-3">
              <p className="text-sm font-semibold text-accent-dark">{m.founderBox(price('fondateur'))}</p>
              <p className="mb-3 mt-0.5 text-xs text-muted">{foundersLeft === null ? m.launch : m.seatsLeft(foundersLeft)}</p>
              {action('fondateur', { disabled: false, featured: true })}
            </div>
          )}
          {action(plan, { disabled: false, featured })}
        </div>
      </article>
    );
  };

  return <div className={`grid gap-5 ${plans.length === 3 ? 'lg:grid-cols-3' : plans.length === 2 ? 'md:grid-cols-2' : ''}`}>{plans.map(card)}</div>;
}

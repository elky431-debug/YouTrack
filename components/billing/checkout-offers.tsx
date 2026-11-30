'use client';

import { useId, useState } from 'react';
import { Pricing } from '@/components/public/pricing';
import { SubmitButton } from '@/components/ui/submit-button';
import { WAIVER_FIELD, WAIVER_TEXT, WAIVER_VALUE } from '@/lib/withdrawal';

/**
 * Les deux offres avec la case de renonciation au droit de rétractation : obligatoire, décochée au départ, les deux
 * boutons de paiement restent inactifs tant qu'elle n'est pas cochée (et le serveur refuse sans elle).
 */
export function CheckoutOffers({ foundersLeft, action }: { foundersLeft: number | null; action: (formData: FormData) => void | Promise<void> }) {
  const [waived, setWaived] = useState(false);
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="card mb-6 flex cursor-pointer items-start gap-3 p-4 text-sm">
        <input
          id={id}
          type="checkbox"
          checked={waived}
          onChange={(e) => setWaived(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--accent))]"
          aria-describedby={`${id}-aide`}
          required
        />
        <span>
          <span className="font-medium">{WAIVER_TEXT}</span>
          <span id={`${id}-aide`} className="mt-1 block text-xs text-muted">
            Obligatoire pour ouvrir le paiement : ton accès commence tout de suite après le paiement.
          </span>
        </span>
      </label>
      <Pricing
        foundersLeft={foundersLeft}
        action={(plan, disabled) => (
          <form action={action}>
            <input type="hidden" name="plan" value={plan} />
            {waived && <input type="hidden" name={WAIVER_FIELD} value={WAIVER_VALUE} />}
            {disabled ? (
              <button type="button" className="btn-secondary w-full" disabled>
                Complet
              </button>
            ) : waived ? (
              <SubmitButton pendingLabel="Ouverture du paiement…" className={plan === 'fondateur' ? 'btn-primary w-full' : 'btn-secondary w-full'}>
                {plan === 'fondateur' ? 'Prendre l’offre fondateur' : 'Prendre Tagtout'}
              </SubmitButton>
            ) : (
              <button type="button" className={`${plan === 'fondateur' ? 'btn-primary' : 'btn-secondary'} w-full`} disabled title="Coche d’abord la case au-dessus des offres">
                {plan === 'fondateur' ? 'Prendre l’offre fondateur' : 'Prendre Tagtout'}
              </button>
            )}
          </form>
        )}
      />
      {!waived && <p className="mt-3 text-center text-xs text-muted" aria-live="polite">Coche la case au-dessus des offres pour ouvrir le paiement.</p>}
    </>
  );
}

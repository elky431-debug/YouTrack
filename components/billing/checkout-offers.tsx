'use client';

import { LoaderCircle } from 'lucide-react';
import { createContext, useContext, useId, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { WAIVER_FIELD, WAIVER_VALUE } from '@/lib/withdrawal';

/**
 * Case de renonciation au droit de rétractation : obligatoire, décochée au départ ; les boutons de paiement restent
 * inactifs tant qu'elle n'est pas cochée (et le serveur refuse sans elle).
 */
const WaiverContext = createContext(false);

export function WaiverGate({ text, help, reminder, children }: { text: string; help: string; reminder: string; children: ReactNode }) {
  const [waived, setWaived] = useState(false);
  const id = useId();
  return (
    <WaiverContext.Provider value={waived}>
      <label htmlFor={id} className={`mb-6 flex cursor-pointer items-start gap-3 rounded-2xl border bg-bg p-4 text-sm transition-colors ${waived ? 'border-accent/40' : 'border-line-strong'}`}>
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
          <span className="font-semibold">{text}</span>
          <span id={`${id}-aide`} className="mt-1 block text-xs text-muted">
            {help}
          </span>
        </span>
      </label>
      {children}
      {!waived && (
        <p className="mt-4 text-center text-xs text-muted" aria-live="polite">
          {reminder}
        </p>
      )}
    </WaiverContext.Provider>
  );
}

/** Bouton d'une offre : inactif sans la case ; envoie la renonciation avec le formulaire. */
export function GatedSubmit({ label, pending, featured, hint }: { label: string; pending: string; featured: boolean; hint: string }) {
  const waived = useContext(WaiverContext);
  const { pending: busy } = useFormStatus();
  const cls = `${featured ? 'btn-primary' : 'btn-secondary'} w-full`;
  return (
    <>
      {waived && <input type="hidden" name={WAIVER_FIELD} value={WAIVER_VALUE} />}
      <button type={waived ? 'submit' : 'button'} className={cls} disabled={!waived || busy} aria-disabled={!waived || busy} title={waived ? undefined : hint}>
        {busy ? (
          <>
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            {pending}
          </>
        ) : (
          label
        )}
      </button>
    </>
  );
}

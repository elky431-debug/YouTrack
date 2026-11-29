import type { ReactNode } from 'react';

/** Chiffre clé. Valeur inconnue (null) : la carte n'est pas affichée, jamais de « — » ni de case vide. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode | null | undefined; hint?: ReactNode }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

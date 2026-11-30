import type { ReactNode } from 'react';

/** Chiffre clé (carte KPI de Tracktout). Valeur inconnue (null) : la carte n'est pas affichée, jamais « — ». */
export function Stat({ label, value, hint }: { label: string; value: ReactNode | null | undefined; hint?: ReactNode }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div className="animate-fade-up rounded-2xl border border-line bg-bg p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-2 text-[1.75rem] font-bold leading-none tracking-tight">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </div>
  );
}

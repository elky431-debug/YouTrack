/** Jour au format AAAA-MM-JJ, à l'heure de Paris (le relevé quotidien et les classements raisonnent en jours de Paris). */
export function parisDay(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Décale un jour AAAA-MM-JJ de `delta` jours. */
export function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Nombre de jours entre deux jours AAAA-MM-JJ (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Jour de Paris d'une date ISO (ou null). */
export function dayOf(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? parisDay(new Date(t)) : null;
}

/** Début du mois en cours, heure de Paris (à une heure près l'été) : quotas mensuels (scripts Short). */
export function monthStartIso(now = new Date()): string {
  return `${parisDay(now).slice(0, 7)}-01T00:00:00+01:00`;
}

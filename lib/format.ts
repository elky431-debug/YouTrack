const nf = new Intl.NumberFormat('fr-FR');
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

export function formatNumber(n: number | null | undefined): string {
  return typeof n === 'number' && Number.isFinite(n) ? nf.format(n) : '—';
}

/** 12 400 → « 12,4 k » ; 1 200 000 → « 1,2 M ». */
export function formatCompact(n: number | null | undefined): string {
  return typeof n === 'number' && Number.isFinite(n) ? compact.format(n) : '—';
}

export function formatPrice(n: number | null | undefined, currency: string | null = 'EUR'): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  if (!currency || currency === 'EUR') return eur.format(n);
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(n);
  } catch {
    return `${nf.format(n)} ${currency}`;
  }
}

export function formatEuros(n: number | null | undefined): string {
  return typeof n === 'number' && Number.isFinite(n) ? eur.format(n) : '—';
}

export function formatPercent(ratio: number | null | undefined, digits = 1): string {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '—';
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(ratio * 100)} %`;
}

/** « 12 nov. 2026 » à partir d'un jour AAAA-MM-JJ ou d'une date ISO. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return '—';
  const t = Date.parse(value.length === 10 ? `${value}T12:00:00Z` : value);
  if (!Number.isFinite(t)) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Paris' }).format(new Date(t));
}

/** « il y a 3 j », « aujourd'hui ». */
export function formatAgo(value: string | null | undefined, now = Date.now()): string {
  if (!value) return '—';
  const t = Date.parse(value.length === 10 ? `${value}T12:00:00Z` : value);
  if (!Number.isFinite(t)) return '—';
  const days = Math.floor((now - t) / 86_400_000);
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return 'hier';
  if (days < 30) return `il y a ${days} j`;
  const months = Math.floor(days / 30);
  if (months < 12) return `il y a ${months} mois`;
  return `il y a ${Math.floor(months / 12)} an${months >= 24 ? 's' : ''}`;
}

/** Prix à afficher dans une ligne de détail : null (rien) si le prix est inconnu, au lieu de « — ». */
export function priceOrNull(n: number | null | undefined, currency: string | null = 'EUR'): string | null {
  return typeof n === 'number' && Number.isFinite(n) ? formatPrice(n, currency) : null;
}

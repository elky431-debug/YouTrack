import type { Locale } from '@/lib/db/types';

/**
 * Formats de nombres, prix et dates, en français (défaut) ou en anglais. `—` n'est renvoyé que pour une valeur absente :
 * les écrans cachent la valeur ou affichent `Missing` à la place (jamais « — » à l'écran).
 */
const TAG: Record<Locale, string> = { fr: 'fr-FR', en: 'en-US' };
const cache = new Map<string, Intl.NumberFormat>();
function nf(locale: Locale, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(TAG[locale], options);
    cache.set(key, f);
  }
  return f;
}
const clean = (s: string) => s.replace(/ /g, ' ');
const ok = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

export function formatNumber(n: number | null | undefined, locale: Locale = 'fr'): string {
  return ok(n) ? clean(nf(locale).format(n)) : '—';
}

/** 12 400 → « 12,4 k » (fr) ou « 12.4K » (en). */
export function formatCompact(n: number | null | undefined, locale: Locale = 'fr'): string {
  return ok(n) ? clean(nf(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n)) : '—';
}

export function formatPrice(n: number | null | undefined, currency: string | null = 'EUR', locale: Locale = 'fr'): string {
  if (!ok(n)) return '—';
  try {
    return clean(nf(locale, { style: 'currency', currency: currency || 'EUR' }).format(n));
  } catch {
    return `${formatNumber(n, locale)} ${currency}`;
  }
}

export function formatEuros(n: number | null | undefined, locale: Locale = 'fr'): string {
  return formatPrice(n, 'EUR', locale);
}

export function formatPercent(ratio: number | null | undefined, digits = 1, locale: Locale = 'fr'): string {
  if (!ok(ratio)) return '—';
  const v = clean(nf(locale, { maximumFractionDigits: digits }).format(ratio * 100));
  return locale === 'fr' ? `${v} %` : `${v}%`;
}

function parse(value: string): number {
  return Date.parse(value.length === 10 ? `${value}T12:00:00Z` : value);
}

/** « 12 nov. 2026 » / « Nov 12, 2026 » à partir d'un jour AAAA-MM-JJ ou d'une date ISO. */
export function formatDay(value: string | null | undefined, locale: Locale = 'fr'): string {
  if (!value) return '—';
  const t = parse(value);
  if (!Number.isFinite(t)) return '—';
  return new Intl.DateTimeFormat(TAG[locale], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Paris' }).format(new Date(t));
}

/** « nov. 26 » / « Nov 26 » : mois court et année sur deux chiffres. */
export function formatMonth(month: string, locale: Locale = 'fr'): string {
  return new Intl.DateTimeFormat(TAG[locale], { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${month}-15T12:00:00Z`));
}

/** « il y a 3 j », « aujourd'hui » / « 3d ago », « today ». */
export function formatAgo(value: string | null | undefined, now = Date.now(), locale: Locale = 'fr'): string {
  if (!value) return '—';
  const t = parse(value);
  if (!Number.isFinite(t)) return '—';
  const days = Math.floor((now - t) / 86_400_000);
  const months = Math.floor(days / 30);
  if (locale === 'en') {
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return `${days}d ago`;
    if (months < 12) return `${months}mo ago`;
    return `${Math.floor(months / 12)}y ago`;
  }
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return 'hier';
  if (days < 30) return `il y a ${days} j`;
  if (months < 12) return `il y a ${months} mois`;
  return `il y a ${Math.floor(months / 12)} an${months >= 24 ? 's' : ''}`;
}

/** Prix à afficher dans une ligne de détail : null (rien) si le prix est inconnu, au lieu de « — ». */
export function priceOrNull(n: number | null | undefined, currency: string | null = 'EUR', locale: Locale = 'fr'): string | null {
  return ok(n) ? formatPrice(n, currency, locale) : null;
}

/** Les formats liés à une langue (pages). */
export function formatters(locale: Locale) {
  return {
    locale,
    number: (n: number | null | undefined) => formatNumber(n, locale),
    compact: (n: number | null | undefined) => formatCompact(n, locale),
    price: (n: number | null | undefined, currency: string | null = 'EUR') => formatPrice(n, currency, locale),
    priceOrNull: (n: number | null | undefined, currency: string | null = 'EUR') => priceOrNull(n, currency, locale),
    percent: (r: number | null | undefined, digits = 1) => formatPercent(r, digits, locale),
    day: (v: string | null | undefined) => formatDay(v, locale),
    month: (m: string) => formatMonth(m, locale),
    ago: (v: string | null | undefined, now = Date.now()) => formatAgo(v, now, locale),
  };
}
export type Formatters = ReturnType<typeof formatters>;

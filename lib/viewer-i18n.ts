import type { Viewer } from '@/lib/auth/session';
import { i18n } from '@/lib/i18n';
import { MARKET_INFO } from '@/lib/markets';

/** Textes, formats, marché et devise d'un abonné (pages de l'appli). */
export function viewerContext(viewer: Viewer) {
  const base = i18n(viewer.locale);
  const currency = MARKET_INFO[viewer.market].currency;
  return { ...base, market: viewer.market, currency, currencySymbol: currency === 'USD' ? '$' : '€' };
}

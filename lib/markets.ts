/**
 * Marchés de Tagtout : la France (principal) et les États-Unis (test à petit budget). Chaque abonné choisit le sien ; chaque
 * page n'affiche que les chaînes, vidéos et produits de ce marché. Les relevés, budgets et plafonds sont séparés par marché,
 * le plafond mensuel des coûts reste commun (`COST_MONTHLY_LIMIT_USD`).
 */
export const MARKETS = ['FR', 'US'] as const;
export type Market = (typeof MARKETS)[number];
export const DEFAULT_MARKET: Market = 'FR';

export interface MarketInfo {
  id: Market;
  /** Pays envoyé à Apify (`geo`) et à l'API YouTube (`regionCode`). */
  geo: string;
  /** Langue des vidéos recherchées (Apify `language`, YouTube `relevanceLanguage`). */
  language: 'fr' | 'en';
  /** Marché Amazon pour Nexscope (`domain` de la route amazon-product-history). */
  amazon: { host: string; nexscope: 'fr' | 'us' };
  currency: 'EUR' | 'USD';
  /** Préfixe des clés produit (aucun pour la France : les clés existantes ne changent pas). */
  keyPrefix: string;
}

export const MARKET_INFO: Record<Market, MarketInfo> = {
  FR: { id: 'FR', geo: 'FR', language: 'fr', amazon: { host: 'amazon.fr', nexscope: 'fr' }, currency: 'EUR', keyPrefix: '' },
  US: { id: 'US', geo: 'US', language: 'en', amazon: { host: 'amazon.com', nexscope: 'us' }, currency: 'USD', keyPrefix: 'us:' },
};

export function isMarket(value: unknown): value is Market {
  return typeof value === 'string' && (MARKETS as readonly string[]).includes(value);
}

/** Marché lu dans une valeur libre (« us », « US », « fr »), sinon la France. */
export function toMarket(value: unknown): Market {
  const v = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return isMarket(v) ? v : DEFAULT_MARKET;
}

/** Clé produit propre au marché : la même référence Amazon n'est pas le même produit sur amazon.fr et amazon.com. */
export function marketKey(key: string, market: Market): string {
  const prefix = MARKET_INFO[market].keyPrefix;
  return prefix && !key.startsWith(prefix) ? `${prefix}${key}` : key;
}

/** Clé sans le préfixe du marché (pour retrouver l'ASIN). */
export function baseKey(key: string): string {
  for (const m of MARKETS) {
    const prefix = MARKET_INFO[m].keyPrefix;
    if (prefix && key.startsWith(prefix)) return key.slice(prefix.length);
  }
  return key;
}

/** Suffixe des réglages et compteurs : rien pour la France (compatibilité), `:US` sinon. */
export function marketSuffix(market: Market): string {
  return market === DEFAULT_MARKET ? '' : `:${market}`;
}

import { env } from '@/lib/env';

/**
 * Nexscope : enrichissement des produits Amazon (prix, note, nombre d'avis, catégorie), comme le fait Tracktout pour
 * TikTok Shop. Documentation lue : dépôt officiel `nexscope-ai/nexscope-ecommerce-api` (contrat du 9 novembre 2026),
 * docs/data/amazon-market-product-detail.md et schemas/amazon-market-product-detail.*.json :
 *  - POST https://api.nexscope.ai/api/skill-api/v1/skills/amazon-market-product-detail/run, « Authorization: Bearer » ;
 *  - corps : `asin` (10 au plus, séparés par des virgules), `marketplace` (`fr`), `includeTrend` (2 = sans historique,
 *    l'historique au-delà de 15 jours double le coût) ;
 *  - réponse : `code` 0 = succès (un HTTP 200 ne suffit pas), produits dans `data.products` : `price` (prix de vente
 *    en monnaie locale), `rating` (0 à 5), `ratings` (nombre d'avis), `category` ([nom, NodeId]), `salesRank`,
 *    `imageUrl`, `title`, `offSale` ;
 *  - débit partagé par fenêtre d'1 s : HTTP 429 + code 13012 (débit) ou 13013 (concurrence), avec Retry-After.
 * La route `amazon-product-detail` (40 ASIN par appel) n'a pas de catégorie : non retenue.
 * Aucun appel réel n'a pu être fait depuis l'environnement de développement : la lecture est prudente (champ absent,
 * nul ou incohérent = null, jamais inventé).
 */

export const NEXSCOPE_SKILLS_BASE = 'https://api.nexscope.ai/api/skill-api/v1/skills';
export const AMAZON_DETAIL_SLUG = 'amazon-market-product-detail';
/** ASIN par appel (limite documentée). */
export const AMAZON_BATCH = 10;
const TIMEOUT_MS = 60_000;
const RATE_LIMIT_CODES = new Set([13012, 13013]);
const FATAL_MESSAGES: Record<number, string> = {
  11209: 'clé d’API refusée (NEXSCOPE_API_KEY)',
  13011: 'crédits Nexscope épuisés',
};

type Loose = Record<string, unknown>;
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

let fetchImpl: FetchLike | null = null;
/** Tests : faux serveur Nexscope. */
export function setNexscopeFetchForTests(f: FetchLike | null) {
  fetchImpl = f;
}

export function isNexscopeConfigured(): boolean {
  return Boolean(env.nexscopeApiKey) || fetchImpl !== null;
}

export class NexscopeError extends Error {
  constructor(
    message: string,
    /** Erreur qui arrête tout le passage (clé refusée, crédits épuisés). */
    readonly fatal = false,
  ) {
    super(message);
    this.name = 'NexscopeError';
  }
}

export interface AmazonDetail {
  asin: string;
  title: string | null;
  price: number | null;
  currency: string;
  rating: number | null;
  reviews: number | null;
  category: string | null;
  salesRank: number | null;
  imageUrl: string | null;
  offSale: boolean;
}

const MARKET_CURRENCY: Record<string, string> = { fr: 'EUR', de: 'EUR', it: 'EUR', es: 'EUR', gb: 'GBP', us: 'USD' };

function num(v: unknown): number | null {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

/** Nom de la catégorie principale : `category` = [nom, NodeId] (ou variantes), sinon la première de `bsrCategory`. */
export function categoryName(p: Loose): string | null {
  const pick = (v: unknown): string | null => {
    if (typeof v === 'string') return v.trim() && !/^\d+$/.test(v.trim()) ? v.trim() : null;
    if (Array.isArray(v)) {
      for (const x of v) {
        const found = pick(x);
        if (found) return found;
      }
      return null;
    }
    if (v && typeof v === 'object') return pick((v as Loose).name ?? (v as Loose).categoryName ?? (v as Loose).title);
    return null;
  };
  return pick(p.category) ?? pick(p.bsrCategory);
}

/** Une fiche de la réponse → données Tagtout. Pur : testé. */
export function parseAmazonDetail(p: unknown, marketplace = 'fr'): AmazonDetail | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Loose;
  const asin = typeof o.asin === 'string' ? o.asin.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{10}$/.test(asin)) return null;
  const price = num(o.price);
  const rating = num(o.rating);
  const reviews = num(o.ratings);
  const rank = num(o.salesRank);
  const image = typeof o.imageUrl === 'string' && /^https:\/\//.test(o.imageUrl) ? o.imageUrl : null;
  return {
    asin,
    title: typeof o.title === 'string' && o.title.trim() ? o.title.trim() : null,
    price: price !== null && price > 0 ? Math.round(price * 100) / 100 : null,
    currency: MARKET_CURRENCY[marketplace] ?? 'EUR',
    // Une note sans aucun avis ne veut rien dire (constaté : 5/5 pour 0 avis) : ni note ni nombre d'avis.
    rating: rating !== null && rating > 0 && rating <= 5 && (reviews ?? 0) > 0 ? Math.round(rating * 10) / 10 : null,
    reviews: reviews !== null && reviews > 0 ? Math.round(reviews) : null,
    category: categoryName(o),
    salesRank: rank !== null && rank > 0 ? Math.round(rank) : null,
    imageUrl: image,
    offSale: o.offSale === true,
  };
}

async function call(body: Loose, attempt = 0): Promise<Loose> {
  const response = await (fetchImpl ?? fetch)(`${NEXSCOPE_SKILLS_BASE}/${AMAZON_DETAIL_SLUG}/run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.nexscopeApiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  let json: Loose | null = null;
  try {
    json = text ? (JSON.parse(text) as Loose) : null;
  } catch {
    json = null;
  }
  const code = typeof json?.code === 'number' ? json.code : null;
  if ((response.status === 429 || (code !== null && RATE_LIMIT_CODES.has(code))) && attempt === 0) {
    const wait = Math.min(10, Math.max(1, Number(response.headers.get('retry-after')) || 1));
    await new Promise((r) => setTimeout(r, wait * 1000));
    return call(body, 1);
  }
  if (code !== null && FATAL_MESSAGES[code]) throw new NexscopeError(`Nexscope : ${FATAL_MESSAGES[code]}`, true);
  if (response.status === 401 || response.status === 403) throw new NexscopeError('Nexscope : clé d’API refusée (NEXSCOPE_API_KEY)', true);
  if (!response.ok || code !== 0) {
    const msg = typeof json?.msg === 'string' ? json.msg : text.slice(0, 160);
    throw new NexscopeError(`Nexscope ${AMAZON_DETAIL_SLUG} : HTTP ${response.status}, code ${code ?? '?'} ${msg}`.trim());
  }
  return json ?? {};
}

/** Fiches Amazon de ces ASIN (paquets de 10). Un ASIN inconnu de Nexscope est simplement absent du résultat. */
export async function fetchAmazonDetails(asins: string[], marketplace = 'fr'): Promise<Map<string, AmazonDetail>> {
  const out = new Map<string, AmazonDetail>();
  const unique = [...new Set(asins.map((a) => a.toUpperCase()).filter((a) => /^[A-Z0-9]{10}$/.test(a)))];
  for (let i = 0; i < unique.length; i += AMAZON_BATCH) {
    const json = await call({ asin: unique.slice(i, i + AMAZON_BATCH).join(','), marketplace, includeTrend: 2 });
    const data = (json.data ?? null) as Loose | null;
    const products = Array.isArray(data?.products) ? data.products : [];
    for (const p of products) {
      const detail = parseAmazonDetail(p, marketplace);
      if (detail) out.set(detail.asin, detail);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Compte : solde et crédits réellement facturés (routes gratuites, 60 lectures par minute ; doc account-credits et
// account-usage, comme Tracktout). Mesure réelle du 30 novembre 2026 : 63 crédits pour un appel d'un ASIN, alors que la
// réponse indiquait `requestConsumed: 5` — le coût se lit donc ici, pas dans la réponse.
// ---------------------------------------------------------------------------------------------------------------------

export const NEXSCOPE_ACCOUNT_BASE = 'https://api.nexscope.ai/api/skill-api/v1/account';

async function account(path: string): Promise<Loose> {
  const response = await (fetchImpl ?? fetch)(`${NEXSCOPE_ACCOUNT_BASE}${path}`, {
    headers: { Authorization: `Bearer ${env.nexscopeApiKey}`, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new NexscopeError(`Nexscope compte ${path.split('?')[0]} : HTTP ${response.status}`);
  return (await response.json()) as Loose;
}

/** Crédits disponibles (`netCredit`), ou null si illisible. */
export async function readNexscopeBalance(): Promise<number | null> {
  const end = Date.now();
  const json = await account(`/credits?startTime=${end - 3_600_000}&endTime=${end}`);
  return num((json.data as Loose | undefined)?.netCredit);
}

/** Crédits réellement facturés pour la route Amazon depuis `sinceMs` (journal d'usage), ou null si illisible. */
export async function readChargedCredits(sinceMs: number): Promise<number | null> {
  const end = Date.now();
  const json = await account(`/usage?startTime=${Math.floor(sinceMs)}&endTime=${end}&pageNum=1&pageSize=100`);
  const records = (((json.data as Loose | undefined)?.calls as Loose | undefined)?.records ?? []) as Loose[];
  if (!Array.isArray(records)) return null;
  return records
    .filter((r) => typeof r.path === 'string' && r.path.includes(AMAZON_DETAIL_SLUG) && r.chargeStatus === 'CHARGED')
    .reduce((sum, r) => sum + (num(r.chargedCredit) ?? 0), 0);
}

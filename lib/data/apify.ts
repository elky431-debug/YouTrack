import { env } from '@/lib/env';
import { normalizeItems } from './normalize';
import type { ScanOptions, ScanState, ShoppingDataProvider } from './types';

/**
 * Apify : API REST v2 (docs.apify.com/api/v2). On lance l'actor de façon asynchrone (`POST /acts/{actor}/runs`), on lit
 * son état (`GET /actor-runs/{id}`), puis les lignes de son jeu de données (`GET /datasets/{id}/items`). Le jeton passe
 * dans l'en-tête Authorization, jamais dans l'adresse ni dans les journaux.
 */

const API = 'https://api.apify.com/v2';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
let fetchImpl: FetchLike | null = null;

/** Tests : faux serveur Apify. */
export function setApifyFetchForTests(f: FetchLike | null) {
  fetchImpl = f;
}

export class ApifyError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApifyError';
  }
}

async function apify<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const response = await (fetchImpl ?? fetch)(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.apifyToken}`,
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const err = (json as { error?: { message?: string } } | null)?.error?.message ?? text.slice(0, 200);
    throw new ApifyError(response.status, `Apify ${method} ${path.split('?')[0]} : ${response.status} ${err}`);
  }
  return json as T;
}

/** Tarif publié de l'actor (pay per event) : 0,004 $ par produit trouvé. Sert à caler `max_products_per_input` sur un plafond. */
export const APIFY_PRICE_PER_PRODUCT_USD = 0.004;
/** Produits lus au plus par entrée (vidéo ou recherche) : 20, soit 0,08 $ au pire par vidéo. */
export const APIFY_MAX_PRODUCTS_PER_INPUT = 20;

/**
 * Entrée de l'actor `s-r/youtube-shopping-scraper`, d'après son schéma public (build du 2 octobre 2026, lu le 30 novembre
 * sur GET /v2/acts/s-r~youtube-shopping-scraper/builds/default) :
 *  - `queries` : adresses ou @pseudos de chaînes, vidéos, Shorts, ou phrases de recherche, une par entrée ;
 *  - `max_products_per_input` (100 par défaut), `max_videos_per_channel` (30), `max_videos_per_search` (20) ;
 *  - `include_store_tab`, `include_product_shelf`, `include_tagged_products`, `include_shorts`, `include_description_links` ;
 *  - `geo` (code pays du marché, US par défaut), `language` (simplement recopié dans la sortie).
 * Tagtout ne lit que les produits tagués dans les vidéos et les Shorts, 20 au plus par entrée. Tarif : 0,004 $ par produit trouvé (+ 0,0001 $ au démarrage).
 * APIFY_INPUT_JSON remplace tout, avec les marqueurs "{{urls}}" (= queries), "{{startUrls}}", "{{max}}" et {{country}}.
 */
export function buildActorInput(
  queries: string[],
  max: number,
  template = env.apifyInputTemplate,
  country = env.apifyCountry,
  options: { maxProductsPerInput?: number; maxVideosPerSearch?: number; language?: string } = {},
): Record<string, unknown> {
  if (template) {
    const filled = template
      .replace(/"\{\{urls\}\}"/g, JSON.stringify(queries))
      .replace(/"\{\{startUrls\}\}"/g, JSON.stringify(queries.map((url) => ({ url }))))
      .replace(/"\{\{max\}\}"/g, String(max))
      .replace(/\{\{country\}\}/g, country);
    return JSON.parse(filled) as Record<string, unknown>;
  }
  return {
    queries,
    max_videos_per_channel: max,
    max_videos_per_search: options.maxVideosPerSearch ?? 20,
    max_products_per_input: options.maxProductsPerInput ?? APIFY_MAX_PRODUCTS_PER_INPUT,
    // Seulement les produits tagués dans les vidéos et les Shorts : ni boutique de chaîne, ni étagère « merch »,
    // ni liens de description (règle des coûts du 30 novembre 2026).
    include_store_tab: false,
    include_product_shelf: false,
    include_tagged_products: true,
    include_shorts: true,
    include_description_links: false,
    geo: country,
    language: options.language ?? (country === 'US' ? 'en' : 'fr'),
  };
}


interface ApifyRun {
  id: string;
  status: 'READY' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'TIMING-OUT' | 'TIMED-OUT' | 'ABORTING' | 'ABORTED';
  defaultDatasetId: string;
  statusMessage?: string | null;
  usageTotalUsd?: number | null;
}

export class ApifyProvider implements ShoppingDataProvider {
  readonly name = 'apify' as const;

  async startScan(channelUrls: string[], options: ScanOptions = {}): Promise<string> {
    const max = options.maxVideosPerChannel ?? env.apifyMaxVideosPerChannel;
    const input = buildActorInput(channelUrls, max, env.apifyInputTemplate, options.country ?? env.apifyCountry, { maxProductsPerInput: options.maxProductsPerInput });
    return this.startRun(input, { maxChargeUsd: options.maxChargeUsd ?? env.apifyMaxChargeUsd, timeoutSecs: 3600 });
  }

  /**
   * Lance l'actor avec une entrée donnée. `maxChargeUsd` = plafond de dépense du passage (paramètre officiel
   * `maxTotalChargeUsd` des actors payés à l'événement) ; `timeoutSecs` remplace les 5 minutes par défaut de l'actor.
   */
  async startRun(input: Record<string, unknown>, options: { maxChargeUsd: number; timeoutSecs?: number }): Promise<string> {
    const query = new URLSearchParams({ maxTotalChargeUsd: String(options.maxChargeUsd) });
    if (options.timeoutSecs) query.set('timeout', String(options.timeoutSecs));
    const { data } = await apify<{ data: ApifyRun }>('POST', `/acts/${encodeURIComponent(env.apifyActorId)}/runs?${query}`, input);
    return data.id;
  }

  /** État brut d'un passage (statut, coût) sans lire ses lignes. */
  async runInfo(runId: string): Promise<{ status: string; costUsd: number | null; datasetId: string; message: string | null }> {
    const { data: run } = await apify<{ data: ApifyRun }>('GET', `/actor-runs/${encodeURIComponent(runId)}`);
    return { status: run.status, costUsd: typeof run.usageTotalUsd === 'number' ? run.usageTotalUsd : null, datasetId: run.defaultDatasetId, message: run.statusMessage ?? null };
  }

  /** Toutes les lignes du jeu de données d'un passage (pages de 1 000). */
  async allItems(runId: string): Promise<unknown[]> {
    const { datasetId } = await this.runInfo(runId);
    const items: unknown[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await apify<unknown[]>('GET', `/datasets/${encodeURIComponent(datasetId)}/items?clean=true&format=json&offset=${offset}&limit=1000`);
      items.push(...page);
      if (page.length < 1000 || items.length >= 200_000) break;
    }
    return items;
  }

  async getScan(runId: string): Promise<ScanState> {
    const { data: run } = await apify<{ data: ApifyRun }>('GET', `/actor-runs/${encodeURIComponent(runId)}`);
    const costUsd = typeof run.usageTotalUsd === 'number' ? run.usageTotalUsd : null;
    if (run.status === 'READY' || run.status === 'RUNNING') return { status: 'en_cours', tags: [], skipped: 0, costUsd };
    if (run.status !== 'SUCCEEDED') {
      return { status: 'echec', tags: [], skipped: 0, costUsd, message: `Passage Apify ${run.status.toLowerCase()}${run.statusMessage ? ` : ${run.statusMessage}` : ''}` };
    }
    const items: unknown[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await apify<unknown[]>('GET', `/datasets/${encodeURIComponent(run.defaultDatasetId)}/items?clean=true&format=json&offset=${offset}&limit=1000`);
      items.push(...page);
      if (page.length < 1000 || items.length >= 200_000) break;
    }
    const { tags, skipped } = normalizeItems(items);
    return { status: 'termine', tags, skipped, costUsd };
  }

  /** Lignes brutes d'un passage terminé (test sur 10 chaînes : voir les champs envoyés par l'actor). */
  async rawItems(runId: string, limit = 20): Promise<unknown[]> {
    const { data: run } = await apify<{ data: ApifyRun }>('GET', `/actor-runs/${encodeURIComponent(runId)}`);
    return apify<unknown[]>('GET', `/datasets/${encodeURIComponent(run.defaultDatasetId)}/items?clean=true&format=json&limit=${limit}`);
  }
}

import { env } from '@/lib/env';
import { normalizeItems } from './normalize';
import type { ScanState, ShoppingDataProvider } from './types';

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

/**
 * Entrée de l'actor. Par défaut, les noms de champs les plus courants des actors YouTube (adresses de chaînes, pays,
 * plafond de vidéos) ; un actor ignore les champs qu'il ne connaît pas. APIFY_INPUT_JSON remplace tout, avec les
 * marqueurs "{{urls}}", "{{startUrls}}" et "{{max}}".
 */
export function buildActorInput(channelUrls: string[], max: number, template = env.apifyInputTemplate, country = env.apifyCountry): Record<string, unknown> {
  if (template) {
    const filled = template
      .replace(/"\{\{urls\}\}"/g, JSON.stringify(channelUrls))
      .replace(/"\{\{startUrls\}\}"/g, JSON.stringify(channelUrls.map((url) => ({ url }))))
      .replace(/"\{\{max\}\}"/g, String(max))
      .replace(/\{\{country\}\}/g, country);
    return JSON.parse(filled) as Record<string, unknown>;
  }
  return {
    channelUrls,
    startUrls: channelUrls.map((url) => ({ url })),
    urls: channelUrls,
    maxVideosPerChannel: max,
    maxResults: max * channelUrls.length,
    country,
    countryCode: country,
    gl: country,
    hl: 'fr',
    includeShorts: true,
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

  async startScan(channelUrls: string[], options: { maxVideosPerChannel?: number } = {}): Promise<string> {
    const max = options.maxVideosPerChannel ?? env.apifyMaxVideosPerChannel;
    const query = new URLSearchParams({ maxTotalChargeUsd: String(env.apifyMaxChargeUsd) });
    const { data } = await apify<{ data: ApifyRun }>('POST', `/acts/${encodeURIComponent(env.apifyActorId)}/runs?${query}`, buildActorInput(channelUrls, max));
    return data.id;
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

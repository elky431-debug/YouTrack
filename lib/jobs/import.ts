import { clearCatalogCache } from '@/lib/catalog';
import { parisDay } from '@/lib/dates';
import { DEFAULT_MARKET, type Market } from '@/lib/markets';
import type { Repo } from '@/lib/db';
import { normalizeItems } from '@/lib/data/normalize';
import { ingestTags } from './ingest';
import { enrichAmazonProducts, type EnrichResult } from './enrich-amazon';
import { purgeSampleData, type PurgeResult } from './purge-sample';
import { recomputeGains } from './refresh';

export const IMPORT_JOB = 'import-apify';

export interface ImportOptions {
  /** Ajoute les chaînes du fichier à la liste surveillée (oui par défaut). */
  watch?: boolean;
  /** Garde les données d'exemple (retirées par défaut : on ne mélange pas fictif et réel). */
  keepSample?: boolean;
  /** Enrichit les produits Amazon par Nexscope juste après l'import (oui par défaut, si la clé est là). */
  enrich?: boolean;
  /** Nom du fichier, gardé dans l'historique des relevés. */
  source?: string;
  /** Marché de l'export (geo de l'actor) : FR par défaut. */
  market?: Market;
  now?: Date;
}

export interface ImportResult {
  items: number;
  skipped: number;
  tags: number;
  videos: number;
  products: number;
  channels: { total: number; added: number; watched: number };
  days: string[];
  purged: PurgeResult | null;
  /** Enrichissement Amazon (Nexscope) des produits importés. */
  enrich: EnrichResult | null;
}

/**
 * Lit un export Apify : tableau JSON (format « JSON » de la console Apify), objet {items: […]}, ou JSON Lines (une
 * ligne par élément). Lève une erreur lisible si le fichier n'est rien de tout ça.
 */
export function readExport(text: string): unknown[] {
  const clean = text.replace(/^﻿/, '').trim();
  if (!clean) throw new Error('Le fichier est vide.');
  try {
    const json = JSON.parse(clean) as unknown;
    if (Array.isArray(json)) return json;
    if (json && typeof json === 'object' && Array.isArray((json as { items?: unknown }).items)) return (json as { items: unknown[] }).items;
    return [json];
  } catch {
    const lines = clean.split(/\r?\n/).filter((l) => l.trim());
    try {
      return lines.map((l) => JSON.parse(l) as unknown);
    } catch {
      throw new Error('Fichier illisible : il faut l’export JSON (ou JSON Lines) d’un jeu de données Apify.');
    }
  }
}

function fetchedAt(item: unknown): string | null {
  if (!item || typeof item !== 'object') return null;
  const o = item as Record<string, unknown>;
  for (const key of ['fetched_at', 'fetchedAt', 'scraped_at', 'scrapedAt', 'timestamp']) {
    const v = o[key];
    if (typeof v === 'string' && Number.isFinite(Date.parse(v))) return new Date(v).toISOString();
  }
  return null;
}

/**
 * Importe un export Apify comme un relevé : chaînes, vidéos, produits, tags et vues du jour où l'export a été fait
 * (`fetched_at`), puis recalcule les vues gagnées. Idempotent : réimporter le même fichier ne crée pas de doublon.
 */
export async function importApifyItems(repo: Repo, items: unknown[], options: ImportOptions = {}): Promise<ImportResult> {
  const now = options.now ?? new Date();
  const purged = options.keepSample ? null : await purgeSampleData(repo);
  const run = await repo.startCronRun(IMPORT_JOB);
  const before = new Set((await repo.listChannels()).map((c) => c.id));

  // Un relevé par jour d'export : les vues sont datées du jour où Apify les a lues.
  const byDay = new Map<string, { items: unknown[]; last: string }>();
  for (const item of items) {
    const at = fetchedAt(item) ?? now.toISOString();
    const day = parisDay(new Date(at));
    const group = byDay.get(day) ?? { items: [], last: at };
    group.items.push(item);
    if (at > group.last) group.last = at;
    byDay.set(day, group);
  }

  let skipped = 0;
  let tags = 0;
  const videoIds = new Set<string>();
  const days = [...byDay.keys()].sort();
  for (const day of days) {
    const group = byDay.get(day)!;
    const read = normalizeItems(group.items);
    skipped += read.skipped;
    const stats = await ingestTags(repo, read.tags, { today: day, nowIso: group.last, newChannelSource: 'admin', market: options.market ?? DEFAULT_MARKET });
    skipped += stats.withoutChannel;
    tags += stats.tags;
    for (const t of read.tags) videoIds.add(t.video.id);
  }

  // Chaînes du fichier (identifiants définitifs, après un éventuel renommage @pseudo → UC…).
  const catalog = await repo.loadCatalog();
  const channelIds = [...new Set(catalog.videos.filter((v) => videoIds.has(v.id)).map((v) => v.channel_id))];
  let watched = 0;
  if (options.watch !== false) {
    for (const id of channelIds) {
      const channel = catalog.channels.find((c) => c.id === id);
      if (channel && !channel.watched) {
        await repo.updateChannel(id, { watched: true });
        watched += 1;
      }
    }
  }
  const productIds = new Set(catalog.tags.filter((t) => videoIds.has(t.video_id)).map((t) => t.product_id));

  await recomputeGains(repo, parisDay(now));
  const enrich = options.enrich === false ? null : await enrichAmazonProducts(repo, { now, market: options.market ?? DEFAULT_MARKET }).catch((error: unknown) => ({ checked: 0, enriched: 0, notFound: 0, message: String(error) }));
  clearCatalogCache();
  const result: ImportResult = {
    items: items.length,
    skipped,
    tags,
    videos: videoIds.size,
    products: productIds.size,
    channels: { total: channelIds.length, added: channelIds.filter((id) => !before.has(id)).length, watched },
    days,
    purged,
    enrich,
  };
  await repo.finishCronRun(run.id, 'ok', { provider: 'import', source: options.source ?? null, ...result });
  return result;
}

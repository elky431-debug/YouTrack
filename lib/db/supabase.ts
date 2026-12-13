import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import { newChannel } from './local';
import type { ChannelUpsert, ProductUpsert, Repo, VideoUpsert } from './repo';
import type { Market } from '@/lib/markets';
import type {
  CandidateStatus,
  Catalog,
  Channel,
  ChannelCandidate,
  ChannelScan,
  CompetitorProfile,
  EmailDigest,
  EmailPreferences,
  CronRun,
  DailyView,
  AiScript,
  VideoAnalysis,
  VideoAnalysisSummary,
  BrandTracker,
  CreatorList,
  CreatorListItem,
  DatabaseSize,
  Earning,
  EarningInput,
  PaidPlanId,
  PlanId,
  Product,
  ProductEnrichment,
  ProductTag,
  Profile,
  QueuedVideo,
  SavedProduct,
  Subscription,
  Video,
  WatchedCompetitor,
} from './types';

/**
 * Données dans Supabase, lues et écrites côté serveur avec la clé service_role (jamais envoyée au navigateur).
 * Chaque lecture d'un utilisateur filtre explicitement sur son identifiant.
 */

const PAGE = 1000;
const CHUNK = 500;
const LIVE = ['active', 'trialing', 'past_due'];

function fail(context: string, error: { message: string } | null): void {
  if (error) throw new Error(`[supabase] ${context} : ${error.message}`);
}

function chunks<T>(rows: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/** Valeur exacte pour `ilike` (insensible à la casse) : `_` et `%` y sont des jokers. */
const likeExact = (value: string) => value.trim().replace(/[\\%_]/g, (c) => `\\${c}`);

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

function toChannel(row: Record<string, unknown>): Channel {
  return { ...(row as unknown as Channel), subscribers: num(row.subscribers), market: (row.market as Market | undefined) ?? 'FR' };
}

function toVideo(row: Record<string, unknown>): Video {
  return {
    ...(row as unknown as Video),
    views: num(row.views),
    views_gain_7d: num(row.views_gain_7d),
    views_gain_30d: num(row.views_gain_30d),
  };
}

function toProduct(row: Record<string, unknown>): Product {
  return {
    ...(row as unknown as Product),
    price: num(row.price),
    rating: num(row.rating),
    reviews_count: num(row.reviews_count),
    sales_rank: num(row.sales_rank),
    marketplace_category: (row.marketplace_category as string | null | undefined) ?? null,
    enriched_at: (row.enriched_at as string | null | undefined) ?? null,
    enrich_requested_at: (row.enrich_requested_at as string | null | undefined) ?? null,
    market: (row.market as Market | undefined) ?? 'FR',
  };
}

function toEarning(row: Record<string, unknown>): Earning {
  return {
    ...(row as unknown as Earning),
    commission: Number(row.commission),
    sales_amount: num(row.sales_amount),
    quantity: num(row.quantity),
    kind: row.kind === 'indirect' ? 'indirect' : 'direct',
  };
}

export class SupabaseRepo implements Repo {
  private client: SupabaseClient;

  constructor() {
    this.client = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    });
  }

  /** Lit toutes les pages d'une requête (Supabase renvoie 1 000 lignes au plus par appel). */
  private async all<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, context: string): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await build(from, from + PAGE - 1);
      fail(context, error);
      const rows = (data ?? []) as T[];
      out.push(...rows);
      if (rows.length < PAGE) break;
    }
    return out;
  }

  /** Lit des lignes par paquets d'identifiants (filtre `in` limité par la longueur de l'adresse). */
  private async byIds<T>(table: string, column: string, ids: string[], select = '*', extra?: (q: any) => any): Promise<T[]> {
    const out: T[] = [];
    for (const part of chunks([...new Set(ids)], 150)) {
      const rows = await this.all<T>((from, to) => {
        let q = this.client.from(table).select(select).in(column, part);
        if (extra) q = extra(q);
        return q.range(from, to);
      }, `${table} par ${column}`);
      out.push(...rows);
    }
    return out;
  }

  // Comptes ------------------------------------------------------------------------------------------------------

  async ensureProfile(user: { id: string; email: string }): Promise<Profile> {
    const existing = await this.getProfile(user.id);
    if (existing) return existing;
    const { data, error } = await this.client
      .from('profiles')
      .upsert({ id: user.id, email: user.email.toLowerCase() }, { onConflict: 'id', ignoreDuplicates: true })
      .select()
      .maybeSingle();
    fail('création du profil', error);
    return (data as Profile | null) ?? (await this.getProfile(user.id))!;
  }

  async getProfile(id: string) {
    const { data, error } = await this.client.from('profiles').select('*').eq('id', id).maybeSingle();
    fail('lecture du profil', error);
    return (data as Profile | null) ?? null;
  }

  async findProfileByEmail(email: string) {
    const { data, error } = await this.client.from('profiles').select('*').ilike('email', likeExact(email)).limit(1).maybeSingle();
    fail('profil par e-mail', error);
    return (data as Profile | null) ?? null;
  }

  async setProfilePlan(id: string, plan: PlanId) {
    const { error } = await this.client.from('profiles').update({ plan }).eq('id', id);
    fail('plan du profil', error);
  }

  async setProfileSettings(id: string, patch: Partial<Pick<Profile, 'market' | 'locale'>>) {
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    if (!Object.keys(clean).length) return;
    const { error } = await this.client.from('profiles').update(clean).eq('id', id);
    fail('réglages du profil', error);
  }

  async listProfiles() {
    return this.all<Profile>((from, to) => this.client.from('profiles').select('*').order('created_at').range(from, to), 'profils');
  }

  async listAllSubscriptions() {
    return this.all<Subscription>((from, to) => this.client.from('subscriptions').select('*').order('created_at').range(from, to), 'abonnements');
  }

  async upsertSubscription(sub: Subscription) {
    const { created_at: _created, ...rest } = sub;
    const { error } = await this.client.from('subscriptions').upsert(rest, { onConflict: 'id' });
    fail('abonnement', error);
  }

  async listSubscriptions(userId: string) {
    const { data, error } = await this.client.from('subscriptions').select('*').eq('user_id', userId);
    fail('abonnements', error);
    return (data ?? []) as Subscription[];
  }

  async countPlanSales(plan: PaidPlanId, market?: Market) {
    let q = this.client.from('subscriptions').select('id', { count: 'exact', head: true }).eq('plan', plan).neq('provider', 'admin');
    if (market) q = q.eq('market', market);
    const { count, error } = await q;
    fail('places de l’offre', error);
    return count ?? 0;
  }

  async recordBillingEvent(id: string, type: string) {
    const { data, error } = await this.client.from('billing_events').upsert({ id, type }, { onConflict: 'id', ignoreDuplicates: true }).select('id');
    fail('événement de paiement', error);
    return (data ?? []).length > 0;
  }

  // Chaînes ------------------------------------------------------------------------------------------------------

  async listChannels(options: { watched?: boolean; market?: Market } = {}) {
    const rows = await this.all<Record<string, unknown>>((from, to) => {
      let q = this.client.from('channels').select('*');
      if (options.watched !== undefined) q = q.eq('watched', options.watched);
      if (options.market) q = q.eq('market', options.market);
      return q.order('created_at').range(from, to);
    }, 'chaînes');
    return rows.map(toChannel);
  }

  async getChannel(id: string) {
    const { data, error } = await this.client.from('channels').select('*').eq('id', id).maybeSingle();
    fail('chaîne', error);
    return data ? toChannel(data) : null;
  }

  async findChannelByHandle(handle: string) {
    const { data, error } = await this.client.from('channels').select('*').ilike('handle', likeExact(handle)).limit(1).maybeSingle();
    fail('chaîne par pseudo', error);
    return data ? toChannel(data) : null;
  }

  async upsertChannels(rows: ChannelUpsert[]) {
    if (!rows.length) return;
    const existing = new Set((await this.byIds<{ id: string }>('channels', 'id', rows.map((r) => r.id), 'id')).map((r) => r.id));
    const fresh = rows.filter((r) => !existing.has(r.id)).map((r) => {
      const { created_at: _c, ...c } = newChannel(r);
      return c;
    });
    for (const part of chunks(fresh)) {
      const { error } = await this.client.from('channels').upsert(part, { onConflict: 'id' });
      fail('nouvelles chaînes', error);
    }
    for (const row of rows.filter((r) => existing.has(r.id))) await this.updateChannel(row.id, row);
  }

  async updateChannel(id: string, patch: Partial<Omit<Channel, 'id' | 'created_at'>>) {
    const clean = Object.fromEntries(Object.entries(patch).filter(([k, v]) => v !== undefined && k !== 'id' && k !== 'created_at'));
    if (!Object.keys(clean).length) return;
    const { error } = await this.client.from('channels').update(clean).eq('id', id);
    fail('mise à jour de la chaîne', error);
  }

  async renameChannel(oldId: string, newId: string) {
    if (oldId === newId) return;
    const target = await this.getChannel(newId);
    if (!target) {
      // Clés étrangères en « on update cascade » : vidéos et analyses suivent.
      const { error } = await this.client.from('channels').update({ id: newId }).eq('id', oldId);
      fail('identifiant de la chaîne', error);
      return;
    }
    const old = await this.getChannel(oldId);
    for (const table of ['videos', 'channel_scans']) {
      const { error } = await this.client.from(table).update({ channel_id: newId }).eq('channel_id', oldId);
      fail(`fusion des chaînes (${table})`, error);
    }
    if (old?.watched && !target.watched) await this.updateChannel(newId, { watched: true });
    // Concurrents surveillés : reportés sur la chaîne gardée (sans doublon), avant la suppression de l'ancienne.
    const { data: watchers, error: wErr } = await this.client.from('user_watched_competitors').select('*').eq('channel_id', oldId);
    fail('concurrents surveillés', wErr);
    if (watchers?.length) {
      const moved = (watchers as WatchedCompetitor[]).map((w) => ({ ...w, channel_id: newId }));
      const { error: mErr } = await this.client.from('user_watched_competitors').upsert(moved, { onConflict: 'user_id,channel_id', ignoreDuplicates: true });
      fail('concurrents surveillés', mErr);
    }
    const { error } = await this.client.from('channels').delete().eq('id', oldId);
    fail('fusion des chaînes', error);
  }

  // Vidéos, produits, tags, vues -----------------------------------------------------------------------------------

  async upsertVideos(rows: VideoUpsert[], seenAt: string) {
    const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
    for (const part of chunks(unique)) {
      const payload = part.map((r) => ({ ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)), last_seen_at: seenAt }));
      // Champs absents d'une ligne : PostgREST met null aux colonnes manquantes d'un upsert groupé ; on regroupe donc par forme.
      for (const group of groupByShape(payload)) {
        const { error } = await this.client.from('videos').upsert(group, { onConflict: 'id', defaultToNull: false });
        fail('vidéos', error);
      }
    }
  }

  async upsertProducts(rows: ProductUpsert[], seenAt: string) {
    const unique = [...new Map(rows.map((r) => [r.key, r])).values()];
    const out = new Map<string, string>();
    for (const part of chunks(unique)) {
      const payload = part.map((r) => ({ ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)), updated_at: seenAt }));
      for (const group of groupByShape(payload)) {
        const { data, error } = await this.client.from('products').upsert(group, { onConflict: 'key', defaultToNull: false }).select('id, key');
        fail('produits', error);
        for (const row of (data ?? []) as Array<{ id: string; key: string }>) out.set(row.key, row.id);
      }
    }
    return out;
  }

  async upsertTags(rows: Array<Pick<ProductTag, 'product_id' | 'video_id'>>, seenAt: string) {
    const unique = [...new Map(rows.map((r) => [`${r.product_id}|${r.video_id}`, r])).values()];
    for (const part of chunks(unique)) {
      const { error } = await this.client
        .from('product_tags')
        .upsert(part.map((r) => ({ ...r, first_seen_at: seenAt })), { onConflict: 'product_id,video_id', ignoreDuplicates: true });
      fail('tags', error);
    }
  }

  async upsertDailyViews(rows: DailyView[]) {
    const unique = [...new Map(rows.map((r) => [`${r.video_id}|${r.day}`, r])).values()];
    for (const part of chunks(unique)) {
      const { error } = await this.client.from('daily_views').upsert(part, { onConflict: 'video_id,day' });
      fail('vues du jour', error);
    }
  }

  async listDailyViews(options: { videoIds?: string[]; sinceDay?: string }) {
    const extra = (q: any) => (options.sinceDay ? q.gte('day', options.sinceDay) : q);
    const rows = options.videoIds
      ? await this.byIds<Record<string, unknown>>('daily_views', 'video_id', options.videoIds, '*', extra)
      : await this.all<Record<string, unknown>>((from, to) => extra(this.client.from('daily_views').select('*')).order('day').range(from, to), 'vues du jour');
    return rows.map((r) => ({ video_id: String(r.video_id), day: String(r.day), views: Number(r.views) }));
  }

  async addAiScript(row: Omit<AiScript, 'id' | 'created_at'>) {
    const { data, error } = await this.client.from('ai_scripts').insert(row).select('*').single();
    fail('script', error);
    return data as AiScript;
  }

  async listAiScripts(userId: string, options: { productId?: string; limit?: number } = {}) {
    let q = this.client.from('ai_scripts').select('*').eq('user_id', userId);
    if (options.productId) q = q.eq('product_id', options.productId);
    const { data, error } = await q.order('created_at', { ascending: false }).limit(options.limit ?? 50);
    fail('scripts', error);
    return (data ?? []) as AiScript[];
  }

  async countAiScripts(userId: string, sinceIso: string) {
    const { count, error } = await this.client.from('ai_scripts').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', sinceIso);
    fail('scripts du mois', error);
    return count ?? 0;
  }

  async addVideoAnalysis(row: Omit<VideoAnalysis, 'id' | 'created_at'>) {
    const { data, error } = await this.client.from('video_analyses').insert(row).select('*').single();
    fail('analyse des anciennes vidéos', error);
    return data as VideoAnalysis;
  }

  async listVideoAnalyses(userId: string, sinceIso: string) {
    const { data, error } = await this.client
      .from('video_analyses')
      .select('id, user_id, market, channel_id, channel_title, channel_url, channel_thumbnail, fetched_at, sample, created_at')
      .eq('user_id', userId)
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false });
    fail('analyses des anciennes vidéos', error);
    return (data ?? []) as VideoAnalysisSummary[];
  }

  async getVideoAnalysis(id: string) {
    const { data, error } = await this.client.from('video_analyses').select('*').eq('id', id).maybeSingle();
    fail('analyse des anciennes vidéos', error);
    return (data as VideoAnalysis | null) ?? null;
  }

  async findChannelVideoAnalysis(channelId: string, sinceIso: string) {
    const { data, error } = await this.client
      .from('video_analyses')
      .select('*')
      .eq('channel_id', channelId)
      .eq('sample', false)
      .gte('fetched_at', sinceIso)
      .order('fetched_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    fail('cache des anciennes vidéos', error);
    return (data as VideoAnalysis | null) ?? null;
  }

  async deleteVideoAnalysesBefore(beforeIso: string) {
    const { count, error } = await this.client.from('video_analyses').delete({ count: 'exact' }).lt('created_at', beforeIso);
    fail('nettoyage des anciennes vidéos', error);
    return count ?? 0;
  }

  async listBrandTrackers(userId: string) {
    const { data, error } = await this.client.from('brand_trackers').select('*').eq('user_id', userId).order('created_at');
    fail('radar marque', error);
    return (data ?? []) as BrandTracker[];
  }

  async listAllBrandTrackers() {
    const out: BrandTracker[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.client.from('brand_trackers').select('*').range(from, from + 999);
      fail('radar marque', error);
      out.push(...((data ?? []) as BrandTracker[]));
      if (!data || data.length < 1000) return out;
    }
  }

  async saveBrandTracker(row: Omit<BrandTracker, 'id' | 'created_at' | 'updated_at'> & { id?: string }) {
    const now = new Date().toISOString();
    const { id, ...fields } = row;
    if (id) {
      const { data, error } = await this.client.from('brand_trackers').update({ ...fields, updated_at: now }).eq('id', id).eq('user_id', row.user_id).select('*').single();
      fail('radar marque', error);
      return data as BrandTracker;
    }
    const { data, error } = await this.client.from('brand_trackers').insert({ ...fields, updated_at: now }).select('*').single();
    fail('radar marque', error);
    return data as BrandTracker;
  }

  async deleteBrandTracker(userId: string, id: string) {
    const { error } = await this.client.from('brand_trackers').delete().eq('user_id', userId).eq('id', id);
    fail('radar marque', error);
  }

  async listCreatorLists(userId: string) {
    const { data, error } = await this.client.from('creator_lists').select('*').eq('user_id', userId).order('created_at');
    fail('listes de créateurs', error);
    const lists = (data ?? []) as CreatorList[];
    if (!lists.length) return [];
    const { data: items, error: itemsError } = await this.client.from('creator_list_items').select('*').in('list_id', lists.map((l) => l.id));
    fail('listes de créateurs', itemsError);
    const all = (items ?? []) as CreatorListItem[];
    return lists.map((l) => ({ ...l, items: all.filter((i) => i.list_id === l.id) }));
  }

  async createCreatorList(userId: string, name: string) {
    const { data, error } = await this.client.from('creator_lists').insert({ user_id: userId, name }).select('*').single();
    fail('liste de créateurs', error);
    return data as CreatorList;
  }

  async deleteCreatorList(userId: string, listId: string) {
    const { error } = await this.client.from('creator_lists').delete().eq('user_id', userId).eq('id', listId);
    fail('liste de créateurs', error);
  }

  async setCreatorInList(userId: string, listId: string, channelId: string, inList: boolean) {
    // La liste doit appartenir à l'abonné (les listes des autres ne sont jamais touchées).
    const { data, error } = await this.client.from('creator_lists').select('id').eq('id', listId).eq('user_id', userId).maybeSingle();
    fail('liste de créateurs', error);
    if (!data) return;
    if (inList) {
      const { error: e } = await this.client.from('creator_list_items').upsert({ list_id: listId, channel_id: channelId }, { onConflict: 'list_id,channel_id', ignoreDuplicates: true });
      fail('liste de créateurs', e);
    } else {
      const { error: e } = await this.client.from('creator_list_items').delete().eq('list_id', listId).eq('channel_id', channelId);
      fail('liste de créateurs', e);
    }
  }

  async deleteDailyViewsBefore(day: string) {
    const { count, error } = await this.client.from('daily_views').delete({ count: 'exact' }).lt('day', day);
    fail('nettoyage des vues', error);
    return count ?? 0;
  }

  async getDatabaseSize(): Promise<DatabaseSize | null> {
    // Fonction de la migration 0009 (exécutable par la clé serveur seulement).
    const { data, error } = await this.client.rpc('tagtout_database_size');
    if (error || !data || typeof data !== 'object') return null;
    const raw = data as { total?: unknown; tables?: unknown };
    const bytes = Number(raw.total);
    if (!Number.isFinite(bytes)) return null;
    const tables = Array.isArray(raw.tables)
      ? raw.tables.map((t: { name?: unknown; bytes?: unknown }) => ({ name: String(t.name ?? ''), bytes: Number(t.bytes) || 0 })).filter((t) => t.name)
      : [];
    return { bytes, tables };
  }

  async updateVideoGains(rows: Array<Pick<Video, 'id' | 'views_gain_7d' | 'views_gain_30d'>>) {
    // Mise à jour ligne par ligne, en parallèle limité (pas d'upsert : il exigerait toutes les colonnes obligatoires).
    for (const part of chunks(rows, 25)) {
      const results = await Promise.all(
        part.map((r) => this.client.from('videos').update({ views_gain_7d: r.views_gain_7d, views_gain_30d: r.views_gain_30d }).eq('id', r.id)),
      );
      for (const { error } of results) fail('gains de vues', error);
    }
  }

  async getTrackingStart() {
    const { data, error } = await this.client.from('daily_views').select('day').order('day').limit(1).maybeSingle();
    fail('début du suivi', error);
    return (data as { day: string } | null)?.day ?? null;
  }

  async getProduct(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { data, error } = await this.client.from('products').select('*').eq('id', id).maybeSingle();
    fail('produit', error);
    return data ? toProduct(data) : null;
  }

  async listProductsToEnrich(options: { merchant: string; olderThanIso: string; limit: number }) {
    const { data, error } = await this.client
      .from('products')
      .select('*')
      .eq('merchant', options.merchant)
      .or(`enriched_at.is.null,enriched_at.lt.${options.olderThanIso}`)
      .order('enriched_at', { ascending: true, nullsFirst: true })
      .limit(options.limit);
    fail('produits à enrichir', error);
    return (data ?? []).map(toProduct);
  }

  async updateProductEnrichment(rows: ProductEnrichment[]) {
    for (const part of chunks(rows, 25)) {
      const results = await Promise.all(
        part.map(({ id, ...patch }) => this.client.from('products').update(Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined))).eq('id', id)),
      );
      for (const { error } of results) fail('enrichissement des produits', error);
    }
  }

  async requestEnrichment(productId: string, atIso: string) {
    const { error } = await this.client.from('products').update({ enrich_requested_at: atIso }).eq('id', productId).is('enrich_requested_at', null);
    fail('demande d’enrichissement', error);
  }

  async knownVideoIds(ids: string[]) {
    const out = new Set<string>();
    for (const r of await this.byIds<{ id: string }>('videos', 'id', ids, 'id')) out.add(r.id);
    for (const r of await this.byIds<{ video_id: string }>('video_queue', 'video_id', ids, 'video_id')) out.add(r.video_id);
    return out;
  }

  async queueVideos(rows: Array<Pick<QueuedVideo, 'video_id' | 'channel_id' | 'published_at'>>, atIso: string) {
    let added = 0;
    for (const part of chunks(rows)) {
      const { data, error } = await this.client
        .from('video_queue')
        .upsert(part.map((r) => ({ ...r, detected_at: atIso })), { onConflict: 'video_id', ignoreDuplicates: true })
        .select('video_id');
      fail('file des vidéos', error);
      added += (data ?? []).length;
    }
    return added;
  }

  async listQueue(options: { limit: number; channelIds?: string[] }) {
    let q = this.client.from('video_queue').select('*').is('scanned_at', null).is('run_id', null);
    if (options.channelIds) q = q.in('channel_id', options.channelIds);
    const { data, error } = await q.order('published_at', { ascending: false, nullsFirst: false }).limit(options.limit);
    fail('file des vidéos', error);
    return (data ?? []) as QueuedVideo[];
  }

  async assignRun(videoIds: string[], runId: string | null) {
    for (const part of chunks(videoIds, 150)) {
      const { error } = await this.client.from('video_queue').update({ run_id: runId }).in('video_id', part);
      fail('file des vidéos', error);
    }
  }

  async listQueueByRun(runId: string) {
    const { data, error } = await this.client.from('video_queue').select('*').eq('run_id', runId);
    fail('file des vidéos', error);
    return (data ?? []) as QueuedVideo[];
  }

  async markScanned(rows: Array<{ video_id: string; products_found: number }>, runId: string, atIso: string) {
    for (const part of chunks(rows, 25)) {
      const results = await Promise.all(
        part.map((r) => this.client.from('video_queue').update({ scanned_at: atIso, run_id: runId, products_found: r.products_found }).eq('video_id', r.video_id)),
      );
      for (const { error } of results) fail('vidéos scannées', error);
    }
  }

  async countQueue() {
    const todo = await this.client.from('video_queue').select('video_id', { count: 'exact', head: true }).is('scanned_at', null);
    const done = await this.client.from('video_queue').select('video_id', { count: 'exact', head: true }).not('scanned_at', 'is', null);
    fail('file des vidéos', todo.error ?? done.error);
    return { todo: todo.count ?? 0, done: done.count ?? 0 };
  }

  async addConsent(userId: string, kind: string, text: string) {
    const { error } = await this.client.from('user_consents').insert({ user_id: userId, kind, text });
    fail('consentement', error);
  }

  /** Clés étrangères en « on delete cascade » (vidéos, tags, vues, enregistrements) ou « set null » (gains). */
  private async deleteIn(table: string, ids: string[]) {
    for (const part of chunks([...new Set(ids)], 150)) {
      const { error } = await this.client.from(table).delete().in('id', part);
      fail(`suppression (${table})`, error);
    }
  }

  async deleteChannels(ids: string[]) {
    await this.deleteIn('channels', ids);
  }

  async deleteVideos(ids: string[]) {
    await this.deleteIn('videos', ids);
  }

  async deleteProducts(ids: string[]) {
    await this.deleteIn('products', ids);
  }

  async loadCatalog(options: { channelIds?: string[]; market?: Market } = {}): Promise<Catalog> {
    if (options.market && !options.channelIds) {
      // Un marché : ses chaînes, puis seulement leurs vidéos, tags et produits.
      const ids = (await this.listChannels({ market: options.market })).map((c) => c.id);
      if (!ids.length) return { channels: [], videos: [], products: [], tags: [] };
      return this.loadCatalog({ channelIds: ids, market: options.market });
    }
    const channels = options.channelIds
      ? (await this.byIds<Record<string, unknown>>('channels', 'id', options.channelIds)).map(toChannel).filter((c) => !options.market || c.market === options.market)
      : await this.listChannels();
    const videos = options.channelIds
      ? (await this.byIds<Record<string, unknown>>('videos', 'channel_id', options.channelIds)).map(toVideo)
      : (await this.all<Record<string, unknown>>((from, to) => this.client.from('videos').select('*').order('id').range(from, to), 'vidéos')).map(toVideo);
    const tags = options.channelIds
      ? await this.byIds<ProductTag>('product_tags', 'video_id', videos.map((v) => v.id))
      : await this.all<ProductTag>((from, to) => this.client.from('product_tags').select('*').order('video_id').range(from, to), 'tags');
    const productIds = [...new Set(tags.map((t) => t.product_id))];
    const products = options.channelIds
      ? (await this.byIds<Record<string, unknown>>('products', 'id', productIds)).map(toProduct)
      : (await this.all<Record<string, unknown>>((from, to) => this.client.from('products').select('*').order('id').range(from, to), 'produits')).map(toProduct);
    return { channels, videos, products, tags };
  }

  // Données de l'utilisateur ---------------------------------------------------------------------------------------

  async listSavedProducts(userId: string) {
    const { data, error } = await this.client.from('user_saved_products').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    fail('produits enregistrés', error);
    return (data ?? []) as SavedProduct[];
  }

  async setSavedProduct(userId: string, productId: string, saved: boolean) {
    if (saved) {
      const { error } = await this.client
        .from('user_saved_products')
        .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id', ignoreDuplicates: true });
      fail('enregistrement', error);
    } else {
      const { error } = await this.client.from('user_saved_products').delete().eq('user_id', userId).eq('product_id', productId);
      fail('retrait', error);
    }
  }

  async listEarnings(userId: string) {
    const rows = await this.all<Record<string, unknown>>(
      (from, to) => this.client.from('user_earnings').select('*').eq('user_id', userId).order('day', { ascending: false }).range(from, to),
      'gains',
    );
    return rows.map(toEarning);
  }

  async addEarnings(rows: EarningInput[]) {
    for (const part of chunks(rows)) {
      let { error } = await this.client.from('user_earnings').insert(part);
      // Migration 0008 pas encore lancée : on enregistre sans le type plutôt que de perdre la saisie.
      if (error && /kind/.test(error.message ?? '') && part.every((r) => r.kind === 'direct')) {
        ({ error } = await this.client.from('user_earnings').insert(part.map(({ kind: _kind, ...r }) => r)));
      }
      fail('ajout de gains', error);
    }
    return rows.length;
  }

  async deleteEarning(userId: string, id: string) {
    const { error } = await this.client.from('user_earnings').delete().eq('user_id', userId).eq('id', id);
    fail('suppression d’un gain', error);
  }

  async deleteAllEarnings(userId: string) {
    const { data, error } = await this.client.from('user_earnings').delete().eq('user_id', userId).select('id');
    fail('suppression des gains', error);
    return (data ?? []).length;
  }

  async addChannelScan(userId: string, channelId: string) {
    const { error } = await this.client.from('channel_scans').insert({ user_id: userId, channel_id: channelId });
    fail('analyse de chaîne', error);
  }

  async listChannelScans(userId: string, sinceIso: string) {
    const { data, error } = await this.client.from('channel_scans').select('*').eq('user_id', userId).gte('created_at', sinceIso);
    fail('analyses de chaînes', error);
    return (data ?? []) as ChannelScan[];
  }

  // Réglages -------------------------------------------------------------------------------------------------------

  // Mes concurrents ------------------------------------------------------------------------------------------------

  async getCompetitorProfile(userId: string) {
    const { data, error } = await this.client.from('user_competitor_profiles').select('*').eq('user_id', userId).maybeSingle();
    fail('profil concurrents', error);
    return (data ?? null) as CompetitorProfile | null;
  }

  async saveCompetitorProfile(row: Omit<CompetitorProfile, 'updated_at'>) {
    const { error } = await this.client.from('user_competitor_profiles').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    fail('profil concurrents', error);
  }

  async countNiches() {
    const { data, error } = await this.client.from('user_competitor_profiles').select('niche').not('niche', 'is', null);
    fail('niches', error);
    const out = new Map<string, number>();
    for (const r of (data ?? []) as Array<{ niche: string }>) out.set(r.niche, (out.get(r.niche) ?? 0) + 1);
    return out;
  }

  async listWatchedCompetitors(userId: string) {
    const { data, error } = await this.client.from('user_watched_competitors').select('*').eq('user_id', userId);
    fail('concurrents surveillés', error);
    return (data ?? []) as WatchedCompetitor[];
  }

  async setWatchedCompetitor(userId: string, channelId: string, watched: boolean) {
    if (watched) {
      const now = new Date().toISOString();
      const { error } = await this.client
        .from('user_watched_competitors')
        .upsert({ user_id: userId, channel_id: channelId, created_at: now, seen_at: now }, { onConflict: 'user_id,channel_id', ignoreDuplicates: true });
      fail('concurrents surveillés', error);
      return;
    }
    const { error } = await this.client.from('user_watched_competitors').delete().eq('user_id', userId).eq('channel_id', channelId);
    fail('concurrents surveillés', error);
  }

  async markCompetitorsSeen(userId: string, atIso: string, channelId?: string) {
    let q = this.client.from('user_watched_competitors').update({ seen_at: atIso }).eq('user_id', userId);
    if (channelId) q = q.eq('channel_id', channelId);
    const { error } = await q;
    fail('concurrents surveillés', error);
  }

  async listCandidates(options: { status?: CandidateStatus; limit?: number; market?: Market } = {}) {
    let q = this.client.from('channel_candidates').select('*');
    if (options.status) q = q.eq('status', options.status);
    if (options.market) q = q.eq('market', options.market);
    const { data, error } = await q.order('found_at', { ascending: false }).limit(options.limit ?? 500);
    fail('chaînes candidates', error);
    return (data ?? []) as ChannelCandidate[];
  }

  async addCandidates(rows: Array<Omit<ChannelCandidate, 'status' | 'found_at' | 'decided_at'>>, atIso: string) {
    const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
    if (!unique.length) return 0;
    const { data, error } = await this.client
      .from('channel_candidates')
      .upsert(unique.map((r) => ({ ...r, found_at: atIso })), { onConflict: 'id', ignoreDuplicates: true })
      .select('id');
    fail('chaînes candidates', error);
    return (data ?? []).length;
  }

  async setCandidateStatus(id: string, status: CandidateStatus, atIso: string) {
    const { error } = await this.client.from('channel_candidates').update({ status, decided_at: atIso }).eq('id', id);
    fail('chaînes candidates', error);
  }

  async listAllWatchedCompetitors() {
    const out: WatchedCompetitor[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.client.from('user_watched_competitors').select('*').range(from, from + 999);
      fail('concurrents surveillés', error);
      out.push(...((data ?? []) as WatchedCompetitor[]));
      if (!data || data.length < 1000) return out;
    }
  }

  // E-mails ------------------------------------------------------------------------------------------------------------

  async getEmailPreferences(userId: string) {
    const { data, error } = await this.client.from('email_preferences').select('*').eq('user_id', userId).maybeSingle();
    fail('préférences e-mail', error);
    return (data ?? null) as EmailPreferences | null;
  }

  async setEmailPreferences(userId: string, patch: Partial<Pick<EmailPreferences, 'competitor_alerts' | 'unsubscribed_at' | 'bounced_at'>>) {
    const { error } = await this.client.from('email_preferences').upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    fail('préférences e-mail', error);
  }

  async claimDigest(userId: string, kind: string, day: string) {
    const { data, error } = await this.client
      .from('email_digests')
      .upsert({ user_id: userId, kind, day, status: 'en_cours' }, { onConflict: 'user_id,kind,day', ignoreDuplicates: true })
      .select('id');
    fail('résumés e-mail', error);
    return (data ?? []).length > 0;
  }

  async finishDigest(userId: string, kind: string, day: string, patch: Partial<Pick<EmailDigest, 'status' | 'video_ids' | 'provider_id' | 'message' | 'sent_at'>>) {
    const { error } = await this.client.from('email_digests').update(patch).eq('user_id', userId).eq('kind', kind).eq('day', day);
    fail('résumés e-mail', error);
  }

  async lastDigestAt(userId: string, kind: string) {
    const { data, error } = await this.client
      .from('email_digests')
      .select('sent_at')
      .eq('user_id', userId)
      .eq('kind', kind)
      .in('status', ['envoye', 'simule'])
      .not('sent_at', 'is', null)
      .order('sent_at', { ascending: false })
      .limit(1);
    fail('résumés e-mail', error);
    return ((data ?? [])[0] as { sent_at: string } | undefined)?.sent_at ?? null;
  }

  async listDigests(options: { sinceDay: string }) {
    const { data, error } = await this.client.from('email_digests').select('*').gte('day', options.sinceDay).order('created_at', { ascending: false }).limit(2000);
    fail('résumés e-mail', error);
    return (data ?? []) as EmailDigest[];
  }

  async getSetting(key: string) {
    const { data, error } = await this.client.from('app_settings').select('value').eq('key', key).maybeSingle();
    fail('réglage', error);
    return (data as { value: unknown } | null)?.value ?? null;
  }

  async setSetting(key: string, value: unknown) {
    const { error } = await this.client.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    fail('réglage', error);
  }

  // Tâches planifiées ----------------------------------------------------------------------------------------------

  async startCronRun(job: string) {
    const { data, error } = await this.client.from('cron_runs').insert({ job, status: 'en_cours' }).select().single();
    fail('début de tâche', error);
    return data as CronRun;
  }

  async updateCronRun(id: string, details: Record<string, unknown>) {
    const { error } = await this.client.from('cron_runs').update({ details }).eq('id', id);
    fail('suivi de tâche', error);
  }

  async finishCronRun(id: string, status: CronRun['status'], details: Record<string, unknown>) {
    const { error } = await this.client.from('cron_runs').update({ status, details, finished_at: new Date().toISOString() }).eq('id', id);
    fail('fin de tâche', error);
  }

  async listCronRuns(limit: number) {
    const { data, error } = await this.client.from('cron_runs').select('*').order('started_at', { ascending: false }).limit(limit);
    fail('tâches', error);
    return (data ?? []) as CronRun[];
  }
}

/** Regroupe des lignes par ensemble de colonnes (un upsert groupé exige les mêmes colonnes partout). */
function groupByShape<T extends object>(rows: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const shape = Object.keys(row).sort().join(',');
    const list = groups.get(shape) ?? [];
    list.push(row);
    groups.set(shape, list);
  }
  return [...groups.values()];
}

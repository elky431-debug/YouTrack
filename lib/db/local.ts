import fs from 'node:fs';
import path from 'node:path';
import type { ChannelUpsert, ProductUpsert, Repo, VideoUpsert } from './repo';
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
import type { Market } from '@/lib/markets';
import { randomId, randomToken } from '@/lib/utils';
import { hashLocalPassword, verifyLocalPassword } from '@/lib/auth/password';

/**
 * Base de données locale (fichier JSON) utilisée quand Supabase n'est pas configuré.
 * Pensée pour le développement et les tests : un seul processus, écritures atomiques.
 */

interface LocalUser {
  id: string;
  email: string;
  created_at: string;
  /** Empreinte scrypt du mot de passe (mode local) ; absente pour les comptes de démo du seed. */
  password_hash?: string;
}

export type LocalAuthResult = { ok: true; user: { id: string; email: string } } | { ok: false; reason: 'exists' | 'invalidCredentials' };

interface MagicToken {
  token: string;
  email: string;
  expires_at: string;
  used: boolean;
}

export interface LocalData {
  version: 1;
  users: LocalUser[];
  magic_tokens: MagicToken[];
  profiles: Profile[];
  subscriptions: Subscription[];
  billing_events: Array<{ id: string; type: string; created_at: string }>;
  channels: Channel[];
  videos: Video[];
  products: Product[];
  product_tags: ProductTag[];
  daily_views: DailyView[];
  user_saved_products: SavedProduct[];
  user_earnings: Earning[];
  channel_scans: ChannelScan[];
  cron_runs: CronRun[];
  settings: Record<string, unknown>;
  video_queue: QueuedVideo[];
  user_consents: Array<{ id: string; user_id: string; kind: string; text: string; created_at: string }>;
  user_competitor_profiles: CompetitorProfile[];
  user_watched_competitors: WatchedCompetitor[];
  channel_candidates: ChannelCandidate[];
  email_preferences: EmailPreferences[];
  email_digests: EmailDigest[];
  ai_scripts: AiScript[];
  video_analyses: VideoAnalysis[];
  brand_trackers: BrandTracker[];
  creator_lists: CreatorList[];
  creator_list_items: CreatorListItem[];
}

export function emptyLocalData(): LocalData {
  return {
    version: 1,
    users: [],
    magic_tokens: [],
    profiles: [],
    subscriptions: [],
    billing_events: [],
    channels: [],
    videos: [],
    products: [],
    product_tags: [],
    daily_views: [],
    user_saved_products: [],
    user_earnings: [],
    channel_scans: [],
    cron_runs: [],
    settings: {},
    video_queue: [],
    user_consents: [],
    user_competitor_profiles: [],
    user_watched_competitors: [],
    channel_candidates: [],
    email_preferences: [],
    email_digests: [],
    ai_scripts: [],
    video_analyses: [],
    brand_trackers: [],
    creator_lists: [],
    creator_list_items: [],
  };
}

const LIVE = ['active', 'trialing', 'past_due'];
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

type Store = { data: LocalData; mtimeMs: number };
const stores = new Map<string, Store>();

export class LocalRepo implements Repo {
  private readonly file: string | null;
  private memory: LocalData | null = null;

  /** `file` null : base en mémoire (tests). */
  constructor(file: string | null) {
    this.file = file ? path.resolve(file) : null;
  }

  private load(): LocalData {
    if (!this.file) {
      this.memory ??= emptyLocalData();
      return this.memory;
    }
    let mtimeMs = -1;
    try {
      mtimeMs = fs.statSync(this.file).mtimeMs;
    } catch {
      mtimeMs = -1;
    }
    const cached = stores.get(this.file);
    if (cached && cached.mtimeMs === mtimeMs) return cached.data;
    let data = emptyLocalData();
    if (mtimeMs >= 0) {
      try {
        data = { ...emptyLocalData(), ...(JSON.parse(fs.readFileSync(this.file, 'utf8')) as Partial<LocalData>) };
        const blank = { rating: null, reviews_count: null, marketplace_category: null, sales_rank: null, enriched_at: null, enrich_requested_at: null };
        data.products = data.products.map((p) => ({ ...blank, ...p, market: p.market ?? 'FR' }) as Product);
        // Fichiers d'avant le multi-pays : tout est français.
        data.channels = data.channels.map((c) => ({ ...c, market: c.market ?? 'FR' }));
        data.subscriptions = data.subscriptions.map((s) => ({ ...s, market: s.market ?? 'FR' }));
        data.channel_candidates = data.channel_candidates.map((c) => ({ ...c, market: c.market ?? 'FR' }));
      } catch {
        data = emptyLocalData();
      }
    }
    stores.set(this.file, { data, mtimeMs });
    return data;
  }

  private save(data: LocalData): void {
    if (!this.file) {
      this.memory = data;
      return;
    }
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, this.file);
    stores.set(this.file, { data, mtimeMs: fs.statSync(this.file).mtimeMs });
  }

  private read<T>(fn: (data: LocalData) => T): T {
    return clone(fn(this.load()));
  }

  private write<T>(fn: (data: LocalData) => T): T {
    const data = this.load();
    const result = fn(data);
    this.save(data);
    return clone(result);
  }

  /** Remplace toute la base (seed, tests). */
  replaceAll(data: LocalData): void {
    this.save(clone(data));
  }

  dump(): LocalData {
    return this.read((d) => d);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Connexion du mode local (lien affiché à l'écran)
  // ---------------------------------------------------------------------------------------------------------------

  async createMagicToken(email: string): Promise<string> {
    const token = randomToken();
    this.write((d) => {
      d.magic_tokens = d.magic_tokens.filter((t) => !t.used && Date.parse(t.expires_at) > Date.now());
      d.magic_tokens.push({ token, email: email.toLowerCase(), expires_at: new Date(Date.now() + 15 * 60_000).toISOString(), used: false });
    });
    return token;
  }

  async consumeMagicToken(token: string): Promise<LocalUser | null> {
    return this.write((d) => {
      const entry = d.magic_tokens.find((t) => t.token === token);
      if (!entry || entry.used || Date.parse(entry.expires_at) < Date.now()) return null;
      entry.used = true;
      let user = d.users.find((u) => u.email === entry.email);
      if (!user) {
        user = { id: randomId(), email: entry.email, created_at: new Date().toISOString() };
        d.users.push(user);
      }
      return user;
    });
  }

  /** Inscription du mode local : compte créé et actif tout de suite. */
  async localSignUp(email: string, password: string): Promise<LocalAuthResult> {
    const normalized = email.trim().toLowerCase();
    return this.write((d) => {
      if (d.users.some((u) => u.email === normalized)) return { ok: false, reason: 'exists' } as const;
      const user = { id: randomId(), email: normalized, created_at: new Date().toISOString(), password_hash: hashLocalPassword(password) };
      d.users.push(user);
      return { ok: true, user: { id: user.id, email: user.email } } as const;
    });
  }

  /** Connexion du mode local : e-mail et mot de passe. */
  async localSignIn(email: string, password: string): Promise<LocalAuthResult> {
    const normalized = email.trim().toLowerCase();
    const user = this.read((d) => d.users.find((u) => u.email === normalized) ?? null);
    if (!user || !verifyLocalPassword(password, user.password_hash)) return { ok: false, reason: 'invalidCredentials' };
    return { ok: true, user: { id: user.id, email: user.email } };
  }

  async localSetPassword(userId: string, password: string): Promise<boolean> {
    return this.write((d) => {
      const user = d.users.find((u) => u.id === userId);
      if (!user) return false;
      user.password_hash = hashLocalPassword(password);
      return true;
    });
  }

  /** Compte local de cette adresse (mot de passe oublié : lien affiché à l'écran seulement s'il existe). */
  async localUserExists(email: string): Promise<boolean> {
    const normalized = email.trim().toLowerCase();
    return this.read((d) => d.users.some((u) => u.email === normalized));
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Comptes
  // ---------------------------------------------------------------------------------------------------------------

  async ensureProfile(user: { id: string; email: string }): Promise<Profile> {
    return this.write((d) => {
      let profile = d.profiles.find((p) => p.id === user.id);
      if (!profile) {
        profile = { id: user.id, email: user.email.toLowerCase(), plan: 'aucun', created_at: new Date().toISOString() };
        d.profiles.push(profile);
      }
      return profile;
    });
  }

  async getProfile(id: string) {
    return this.read((d) => d.profiles.find((p) => p.id === id) ?? null);
  }

  async findProfileByEmail(email: string) {
    const e = email.trim().toLowerCase();
    return this.read((d) => d.profiles.find((p) => p.email === e) ?? null);
  }

  async setProfilePlan(id: string, plan: PlanId) {
    this.write((d) => {
      const p = d.profiles.find((x) => x.id === id);
      if (p) p.plan = plan;
    });
  }

  async setProfileSettings(id: string, patch: Partial<Pick<Profile, 'market' | 'locale'>>) {
    this.write((d) => {
      const p = d.profiles.find((x) => x.id === id);
      if (p) Object.assign(p, stripUndefined(patch));
    });
  }

  async listProfiles() {
    return this.read((d) => d.profiles);
  }

  async listAllSubscriptions() {
    return this.read((d) => d.subscriptions);
  }

  async upsertSubscription(sub: Subscription) {
    this.write((d) => {
      const i = d.subscriptions.findIndex((s) => s.id === sub.id);
      if (i >= 0) d.subscriptions[i] = { ...d.subscriptions[i], ...sub, created_at: d.subscriptions[i].created_at };
      else d.subscriptions.push(sub);
    });
  }

  async listSubscriptions(userId: string) {
    return this.read((d) => d.subscriptions.filter((s) => s.user_id === userId));
  }

  async countPlanSales(plan: PaidPlanId, market?: Market) {
    return this.read((d) => d.subscriptions.filter((s) => s.plan === plan && s.provider !== 'admin' && (!market || (s.market ?? 'FR') === market)).length);
  }

  async recordBillingEvent(id: string, type: string) {
    return this.write((d) => {
      if (d.billing_events.some((e) => e.id === id)) return false;
      d.billing_events.push({ id, type, created_at: new Date().toISOString() });
      return true;
    });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Chaînes
  // ---------------------------------------------------------------------------------------------------------------

  async listChannels(options: { watched?: boolean; market?: Market } = {}) {
    return this.read((d) => d.channels.filter((c) => (options.watched === undefined || c.watched === options.watched) && (!options.market || c.market === options.market)));
  }

  async getChannel(id: string) {
    return this.read((d) => d.channels.find((c) => c.id === id) ?? null);
  }

  async findChannelByHandle(handle: string) {
    const h = handle.toLowerCase();
    return this.read((d) => d.channels.find((c) => c.handle?.toLowerCase() === h) ?? null);
  }

  async upsertChannels(rows: ChannelUpsert[]) {
    this.write((d) => {
      for (const row of rows) {
        const existing = d.channels.find((c) => c.id === row.id);
        if (existing) Object.assign(existing, stripUndefined(row));
        else d.channels.push(newChannel(row));
      }
    });
  }

  async updateChannel(id: string, patch: Partial<Omit<Channel, 'id' | 'created_at'>>) {
    this.write((d) => {
      const c = d.channels.find((x) => x.id === id);
      if (c) Object.assign(c, stripUndefined(patch));
    });
  }

  async renameChannel(oldId: string, newId: string) {
    if (oldId === newId) return;
    this.write((d) => {
      const old = d.channels.find((c) => c.id === oldId);
      const target = d.channels.find((c) => c.id === newId);
      if (old && target) {
        // La chaîne existait déjà sous son vrai identifiant : on garde la plus surveillée.
        target.watched = target.watched || old.watched;
        d.channels = d.channels.filter((c) => c.id !== oldId);
      } else if (old) {
        old.id = newId;
      }
      for (const v of d.videos) if (v.channel_id === oldId) v.channel_id = newId;
      for (const s of d.channel_scans) if (s.channel_id === oldId) s.channel_id = newId;
      for (const w of d.user_watched_competitors) if (w.channel_id === oldId) w.channel_id = newId;
      // Même abonné qui surveillait la chaîne sous ses deux identifiants : une seule ligne.
      const seen = new Set<string>();
      d.user_watched_competitors = d.user_watched_competitors.filter((w) => {
        const k = `${w.user_id}|${w.channel_id}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Vidéos, produits, tags, vues
  // ---------------------------------------------------------------------------------------------------------------

  async upsertVideos(rows: VideoUpsert[], seenAt: string) {
    this.write((d) => {
      const byId = new Map(d.videos.map((v) => [v.id, v]));
      for (const row of rows) {
        const existing = byId.get(row.id);
        if (existing) Object.assign(existing, stripUndefined(row), { last_seen_at: seenAt });
        else {
          const video: Video = {
            published_at: null,
            is_short: null,
            thumbnail_url: null,
            views: null,
            ...(stripUndefined(row) as VideoUpsert),
            views_gain_7d: null,
            views_gain_30d: null,
            last_seen_at: seenAt,
            created_at: seenAt,
          };
          d.videos.push(video);
          byId.set(video.id, video);
        }
      }
    });
  }

  async upsertProducts(rows: ProductUpsert[], seenAt: string) {
    return new Map(
      this.write((d) => {
        const byKey = new Map(d.products.map((p) => [p.key, p]));
        const out: Array<[string, string]> = [];
        for (const row of rows) {
          let product = byKey.get(row.key);
          if (product) Object.assign(product, stripUndefined(row), { updated_at: seenAt });
          else {
            product = {
              id: randomId(),
              merchant: null,
              category: null,
              price: null,
              currency: null,
              url: null,
              image_url: null,
              rating: null,
              reviews_count: null,
              marketplace_category: null,
              sales_rank: null,
              enriched_at: null,
              enrich_requested_at: null,
              market: 'FR',
              ...stripUndefined(row),
              first_seen_at: seenAt,
              updated_at: seenAt,
            } as Product;
            d.products.push(product);
            byKey.set(row.key, product);
          }
          out.push([row.key, product.id]);
        }
        return out;
      }),
    );
  }

  async upsertTags(rows: Array<Pick<ProductTag, 'product_id' | 'video_id'>>, seenAt: string) {
    this.write((d) => {
      const seen = new Set(d.product_tags.map((t) => `${t.product_id}|${t.video_id}`));
      for (const row of rows) {
        const k = `${row.product_id}|${row.video_id}`;
        if (seen.has(k)) continue;
        seen.add(k);
        d.product_tags.push({ ...row, first_seen_at: seenAt });
      }
    });
  }

  async upsertDailyViews(rows: DailyView[]) {
    this.write((d) => {
      const index = new Map(d.daily_views.map((r, i) => [`${r.video_id}|${r.day}`, i]));
      for (const row of rows) {
        const i = index.get(`${row.video_id}|${row.day}`);
        if (i === undefined) {
          index.set(`${row.video_id}|${row.day}`, d.daily_views.length);
          d.daily_views.push(row);
        } else d.daily_views[i] = row;
      }
    });
  }

  async listDailyViews(options: { videoIds?: string[]; sinceDay?: string }) {
    const ids = options.videoIds ? new Set(options.videoIds) : null;
    return this.read((d) => d.daily_views.filter((r) => (!ids || ids.has(r.video_id)) && (!options.sinceDay || r.day >= options.sinceDay)));
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Offre Pro : scripts Short ; offre Marque : radar et listes de créateurs
  // ---------------------------------------------------------------------------------------------------------------

  async addAiScript(row: Omit<AiScript, 'id' | 'created_at'>) {
    const script: AiScript = { ...row, id: randomId(), created_at: new Date().toISOString() };
    this.write((d) => {
      d.ai_scripts.push(script);
    });
    return script;
  }

  async listAiScripts(userId: string, options: { productId?: string; limit?: number } = {}) {
    return this.read((d) =>
      d.ai_scripts
        .filter((s) => s.user_id === userId && (!options.productId || s.product_id === options.productId))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, options.limit ?? 50),
    );
  }

  async countAiScripts(userId: string, sinceIso: string) {
    return this.read((d) => d.ai_scripts.filter((s) => s.user_id === userId && s.created_at >= sinceIso).length);
  }

  async addVideoAnalysis(row: Omit<VideoAnalysis, 'id' | 'created_at'>) {
    const analysis: VideoAnalysis = { ...row, id: randomId(), created_at: new Date().toISOString() };
    this.write((d) => {
      d.video_analyses.push(analysis);
    });
    return analysis;
  }

  async listVideoAnalyses(userId: string, sinceIso: string) {
    return this.read((d) =>
      d.video_analyses
        .filter((a) => a.user_id === userId && a.created_at >= sinceIso)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(({ videos: _videos, ...summary }) => summary),
    );
  }

  async getVideoAnalysis(id: string) {
    return this.read((d) => d.video_analyses.find((a) => a.id === id) ?? null);
  }

  async findChannelVideoAnalysis(channelId: string, sinceIso: string) {
    return this.read(
      (d) =>
        d.video_analyses
          .filter((a) => a.channel_id === channelId && !a.sample && a.fetched_at >= sinceIso)
          .sort((a, b) => b.fetched_at.localeCompare(a.fetched_at))[0] ?? null,
    );
  }

  async deleteVideoAnalysesBefore(beforeIso: string) {
    return this.write((d) => {
      const before = d.video_analyses.length;
      d.video_analyses = d.video_analyses.filter((a) => a.created_at >= beforeIso);
      return before - d.video_analyses.length;
    });
  }

  async listBrandTrackers(userId: string) {
    return this.read((d) => d.brand_trackers.filter((t) => t.user_id === userId).sort((a, b) => a.created_at.localeCompare(b.created_at)));
  }

  async listAllBrandTrackers() {
    return this.read((d) => [...d.brand_trackers]);
  }

  async saveBrandTracker(row: Omit<BrandTracker, 'id' | 'created_at' | 'updated_at'> & { id?: string }) {
    const now = new Date().toISOString();
    return this.write((d) => {
      const existing = row.id ? d.brand_trackers.find((t) => t.id === row.id && t.user_id === row.user_id) : undefined;
      if (existing) {
        Object.assign(existing, { name: row.name, market: row.market, asins: row.asins, keywords: row.keywords, kind: row.kind, updated_at: now });
        return { ...existing };
      }
      const created: BrandTracker = { ...row, id: randomId(), created_at: now, updated_at: now };
      d.brand_trackers.push(created);
      return created;
    });
  }

  async deleteBrandTracker(userId: string, id: string) {
    this.write((d) => {
      d.brand_trackers = d.brand_trackers.filter((t) => !(t.user_id === userId && t.id === id));
    });
  }

  async listCreatorLists(userId: string) {
    return this.read((d) =>
      d.creator_lists
        .filter((l) => l.user_id === userId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((l) => ({ ...l, items: d.creator_list_items.filter((i) => i.list_id === l.id) })),
    );
  }

  async createCreatorList(userId: string, name: string) {
    const list: CreatorList = { id: randomId(), user_id: userId, name, created_at: new Date().toISOString() };
    this.write((d) => {
      d.creator_lists.push(list);
    });
    return list;
  }

  async deleteCreatorList(userId: string, listId: string) {
    this.write((d) => {
      const owned = d.creator_lists.some((l) => l.id === listId && l.user_id === userId);
      if (!owned) return;
      d.creator_lists = d.creator_lists.filter((l) => l.id !== listId);
      d.creator_list_items = d.creator_list_items.filter((i) => i.list_id !== listId);
    });
  }

  async setCreatorInList(userId: string, listId: string, channelId: string, inList: boolean) {
    this.write((d) => {
      if (!d.creator_lists.some((l) => l.id === listId && l.user_id === userId)) return;
      d.creator_list_items = d.creator_list_items.filter((i) => !(i.list_id === listId && i.channel_id === channelId));
      if (inList) d.creator_list_items.push({ list_id: listId, channel_id: channelId, added_at: new Date().toISOString() });
    });
  }

  async deleteDailyViewsBefore(day: string) {
    return this.write((d) => {
      const before = d.daily_views.length;
      d.daily_views = d.daily_views.filter((r) => r.day >= day);
      return before - d.daily_views.length;
    });
  }

  async getDatabaseSize(): Promise<DatabaseSize> {
    const data = this.read((d) => d);
    const tables = Object.entries(data)
      .filter(([, rows]) => Array.isArray(rows))
      .map(([name, rows]) => ({ name, bytes: Buffer.byteLength(JSON.stringify(rows)) }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 8);
    const bytes = this.file && fs.existsSync(this.file) ? fs.statSync(this.file).size : Buffer.byteLength(JSON.stringify(data));
    return { bytes, tables };
  }

  async updateVideoGains(rows: Array<Pick<Video, 'id' | 'views_gain_7d' | 'views_gain_30d'>>) {
    this.write((d) => {
      const byId = new Map(rows.map((r) => [r.id, r]));
      for (const v of d.videos) {
        const r = byId.get(v.id);
        if (r) {
          v.views_gain_7d = r.views_gain_7d;
          v.views_gain_30d = r.views_gain_30d;
        }
      }
    });
  }

  async getTrackingStart() {
    return this.read((d) => d.daily_views.reduce<string | null>((min, r) => (min === null || r.day < min ? r.day : min), null));
  }

  async getProduct(id: string) {
    return this.read((d) => d.products.find((p) => p.id === id) ?? null);
  }

  async listProductsToEnrich(options: { merchant: string; olderThanIso: string; limit: number }) {
    return this.read((d) =>
      d.products
        .filter((p) => p.merchant === options.merchant && (!p.enriched_at || p.enriched_at < options.olderThanIso))
        .sort((a, b) => (a.enriched_at ?? '').localeCompare(b.enriched_at ?? ''))
        .slice(0, options.limit),
    );
  }

  async updateProductEnrichment(rows: ProductEnrichment[]) {
    this.write((d) => {
      const byId = new Map(rows.map((r) => [r.id, r]));
      for (const p of d.products) {
        const r = byId.get(p.id);
        if (r) Object.assign(p, stripUndefined(r));
      }
    });
  }

  async requestEnrichment(productId: string, atIso: string) {
    this.write((d) => {
      const p = d.products.find((x) => x.id === productId);
      if (p && !p.enrich_requested_at) p.enrich_requested_at = atIso;
    });
  }

  async knownVideoIds(ids: string[]) {
    const wanted = new Set(ids);
    return this.read((d) => {
      const out = new Set<string>();
      for (const v of d.videos) if (wanted.has(v.id)) out.add(v.id);
      for (const q of d.video_queue) if (wanted.has(q.video_id)) out.add(q.video_id);
      return [...out];
    }).reduce((set, id) => set.add(id), new Set<string>());
  }

  async queueVideos(rows: Array<Pick<QueuedVideo, 'video_id' | 'channel_id' | 'published_at'>>, atIso: string) {
    return this.write((d) => {
      const known = new Set(d.video_queue.map((q) => q.video_id));
      let added = 0;
      for (const r of rows) {
        if (known.has(r.video_id)) continue;
        known.add(r.video_id);
        d.video_queue.push({ ...r, detected_at: atIso, scanned_at: null, run_id: null, products_found: null });
        added += 1;
      }
      return added;
    });
  }

  async listQueue(options: { limit: number; channelIds?: string[] }) {
    const only = options.channelIds ? new Set(options.channelIds) : null;
    return this.read((d) =>
      d.video_queue
        .filter((q) => !q.scanned_at && !q.run_id && (!only || only.has(q.channel_id)))
        .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''))
        .slice(0, options.limit),
    );
  }

  async assignRun(videoIds: string[], runId: string | null) {
    const ids = new Set(videoIds);
    this.write((d) => {
      for (const q of d.video_queue) if (ids.has(q.video_id)) q.run_id = runId;
    });
  }

  async listQueueByRun(runId: string) {
    return this.read((d) => d.video_queue.filter((q) => q.run_id === runId));
  }

  async markScanned(rows: Array<{ video_id: string; products_found: number }>, runId: string, atIso: string) {
    const byId = new Map(rows.map((r) => [r.video_id, r.products_found]));
    this.write((d) => {
      for (const q of d.video_queue) {
        if (!byId.has(q.video_id)) continue;
        Object.assign(q, { scanned_at: atIso, run_id: runId, products_found: byId.get(q.video_id) });
      }
    });
  }

  async countQueue() {
    return this.read((d) => ({ todo: d.video_queue.filter((q) => !q.scanned_at).length, done: d.video_queue.filter((q) => q.scanned_at).length }));
  }

  async addConsent(userId: string, kind: string, text: string) {
    this.write((d) => {
      d.user_consents.push({ id: randomId(), user_id: userId, kind, text, created_at: new Date().toISOString() });
    });
  }

  async deleteChannels(ids: string[]) {
    const gone = new Set(ids);
    if (!gone.size) return;
    const videoIds = this.read((d) => d.videos.filter((v) => gone.has(v.channel_id)).map((v) => v.id));
    await this.deleteVideos(videoIds);
    this.write((d) => {
      d.channels = d.channels.filter((c) => !gone.has(c.id));
      d.user_watched_competitors = d.user_watched_competitors.filter((w) => !gone.has(w.channel_id));
      d.channel_scans = d.channel_scans.filter((s) => !gone.has(s.channel_id));
    });
  }

  async deleteVideos(ids: string[]) {
    const gone = new Set(ids);
    if (!gone.size) return;
    this.write((d) => {
      d.videos = d.videos.filter((v) => !gone.has(v.id));
      d.product_tags = d.product_tags.filter((t) => !gone.has(t.video_id));
      d.daily_views = d.daily_views.filter((r) => !gone.has(r.video_id));
      for (const e of d.user_earnings) if (e.video_id && gone.has(e.video_id)) e.video_id = null;
    });
  }

  async deleteProducts(ids: string[]) {
    const gone = new Set(ids);
    if (!gone.size) return;
    this.write((d) => {
      d.products = d.products.filter((p) => !gone.has(p.id));
      d.product_tags = d.product_tags.filter((t) => !gone.has(t.product_id));
      d.user_saved_products = d.user_saved_products.filter((s) => !gone.has(s.product_id));
      for (const e of d.user_earnings) if (e.product_id && gone.has(e.product_id)) e.product_id = null;
    });
  }

  async loadCatalog(options: { channelIds?: string[]; market?: Market } = {}): Promise<Catalog> {
    return this.read((d) => {
      const channelIds = options.channelIds ? new Set(options.channelIds) : null;
      const channels = d.channels.filter((c) => (!channelIds || channelIds.has(c.id)) && (!options.market || c.market === options.market));
      const kept = new Set(channels.map((c) => c.id));
      const videos = channelIds || options.market ? d.videos.filter((v) => kept.has(v.channel_id)) : d.videos;
      const videoIds = new Set(videos.map((v) => v.id));
      const tags = d.product_tags.filter((t) => videoIds.has(t.video_id));
      const productIds = new Set(tags.map((t) => t.product_id));
      const products = d.products.filter((p) => productIds.has(p.id));
      return { channels, videos, products, tags };
    });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Données de l'utilisateur
  // ---------------------------------------------------------------------------------------------------------------

  async listSavedProducts(userId: string) {
    return this.read((d) => d.user_saved_products.filter((s) => s.user_id === userId));
  }

  async setSavedProduct(userId: string, productId: string, saved: boolean) {
    this.write((d) => {
      d.user_saved_products = d.user_saved_products.filter((s) => !(s.user_id === userId && s.product_id === productId));
      if (saved) d.user_saved_products.push({ user_id: userId, product_id: productId, created_at: new Date().toISOString() });
    });
  }

  async listEarnings(userId: string) {
    return this.read((d) => d.user_earnings.filter((e) => e.user_id === userId).map((e) => ({ ...e, kind: e.kind ?? 'direct' })));
  }

  async addEarnings(rows: EarningInput[]) {
    const now = new Date().toISOString();
    return this.write((d) => {
      for (const row of rows) d.user_earnings.push({ ...row, id: randomId(), created_at: now });
      return rows.length;
    });
  }

  async deleteEarning(userId: string, id: string) {
    this.write((d) => {
      d.user_earnings = d.user_earnings.filter((e) => !(e.user_id === userId && e.id === id));
    });
  }

  async deleteAllEarnings(userId: string) {
    return this.write((d) => {
      const before = d.user_earnings.length;
      d.user_earnings = d.user_earnings.filter((e) => e.user_id !== userId);
      return before - d.user_earnings.length;
    });
  }

  async addChannelScan(userId: string, channelId: string) {
    this.write((d) => {
      d.channel_scans.push({ id: randomId(), user_id: userId, channel_id: channelId, created_at: new Date().toISOString() });
    });
  }

  async listChannelScans(userId: string, sinceIso: string) {
    return this.read((d) => d.channel_scans.filter((s) => s.user_id === userId && s.created_at >= sinceIso));
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Réglages
  // ---------------------------------------------------------------------------------------------------------------

  // Mes concurrents ---------------------------------------------------------------------------------------------------

  async getCompetitorProfile(userId: string) {
    return this.read((d) => d.user_competitor_profiles.find((p) => p.user_id === userId) ?? null);
  }

  async saveCompetitorProfile(row: Omit<CompetitorProfile, 'updated_at'>) {
    this.write((d) => {
      const next = { ...row, updated_at: new Date().toISOString() };
      const i = d.user_competitor_profiles.findIndex((p) => p.user_id === row.user_id);
      if (i >= 0) d.user_competitor_profiles[i] = next;
      else d.user_competitor_profiles.push(next);
    });
  }

  async countNiches() {
    return this.read((d) => d.user_competitor_profiles.map((p) => p.niche).filter((n): n is string => Boolean(n))).reduce(
      (m, n) => m.set(n, (m.get(n) ?? 0) + 1),
      new Map<string, number>(),
    );
  }

  async listWatchedCompetitors(userId: string) {
    return this.read((d) => d.user_watched_competitors.filter((w) => w.user_id === userId));
  }

  async setWatchedCompetitor(userId: string, channelId: string, watched: boolean) {
    this.write((d) => {
      const exists = d.user_watched_competitors.some((w) => w.user_id === userId && w.channel_id === channelId);
      if (watched && !exists) {
        const now = new Date().toISOString();
        d.user_watched_competitors.push({ user_id: userId, channel_id: channelId, created_at: now, seen_at: now });
      }
      if (!watched) d.user_watched_competitors = d.user_watched_competitors.filter((w) => !(w.user_id === userId && w.channel_id === channelId));
    });
  }

  async markCompetitorsSeen(userId: string, atIso: string, channelId?: string) {
    this.write((d) => {
      for (const w of d.user_watched_competitors) if (w.user_id === userId && (!channelId || w.channel_id === channelId)) w.seen_at = atIso;
    });
  }

  async listCandidates(options: { status?: CandidateStatus; limit?: number; market?: Market } = {}) {
    return this.read((d) =>
      d.channel_candidates
        .filter((c) => (!options.status || c.status === options.status) && (!options.market || c.market === options.market))
        .sort((a, b) => b.found_at.localeCompare(a.found_at))
        .slice(0, options.limit ?? 500),
    );
  }

  async addCandidates(rows: Array<Omit<ChannelCandidate, 'status' | 'found_at' | 'decided_at'>>, atIso: string) {
    return this.write((d) => {
      const known = new Set(d.channel_candidates.map((c) => c.id));
      let added = 0;
      for (const r of rows) {
        if (known.has(r.id)) continue;
        known.add(r.id);
        d.channel_candidates.push({ ...r, status: 'nouvelle', found_at: atIso, decided_at: null });
        added += 1;
      }
      return added;
    });
  }

  async setCandidateStatus(id: string, status: CandidateStatus, atIso: string) {
    this.write((d) => {
      const c = d.channel_candidates.find((x) => x.id === id);
      if (c) Object.assign(c, { status, decided_at: atIso });
    });
  }

  async listAllWatchedCompetitors() {
    return this.read((d) => d.user_watched_competitors);
  }

  // E-mails ------------------------------------------------------------------------------------------------------------

  async getEmailPreferences(userId: string) {
    return this.read((d) => d.email_preferences.find((p) => p.user_id === userId) ?? null);
  }

  async setEmailPreferences(userId: string, patch: Partial<Pick<EmailPreferences, 'competitor_alerts' | 'unsubscribed_at' | 'bounced_at'>>) {
    this.write((d) => {
      const now = new Date().toISOString();
      const row = d.email_preferences.find((p) => p.user_id === userId);
      if (row) Object.assign(row, patch, { updated_at: now });
      else d.email_preferences.push({ user_id: userId, competitor_alerts: true, unsubscribed_at: null, bounced_at: null, ...patch, updated_at: now });
    });
  }

  async claimDigest(userId: string, kind: string, day: string) {
    return this.write((d) => {
      if (d.email_digests.some((x) => x.user_id === userId && x.kind === kind && x.day === day)) return false;
      d.email_digests.push({ id: randomId(), user_id: userId, kind, day, status: 'en_cours', video_ids: [], provider_id: null, message: null, created_at: new Date().toISOString(), sent_at: null });
      return true;
    });
  }

  async finishDigest(userId: string, kind: string, day: string, patch: Partial<Pick<EmailDigest, 'status' | 'video_ids' | 'provider_id' | 'message' | 'sent_at'>>) {
    this.write((d) => {
      const row = d.email_digests.find((x) => x.user_id === userId && x.kind === kind && x.day === day);
      if (row) Object.assign(row, patch);
    });
  }

  async lastDigestAt(userId: string, kind: string) {
    return this.read((d) =>
      d.email_digests
        .filter((x) => x.user_id === userId && x.kind === kind && (x.status === 'envoye' || x.status === 'simule') && x.sent_at)
        .map((x) => x.sent_at as string)
        .sort()
        .at(-1) ?? null,
    );
  }

  async listDigests(options: { sinceDay: string }) {
    return this.read((d) => d.email_digests.filter((x) => x.day >= options.sinceDay));
  }

  async getSetting(key: string) {
    return this.read((d) => (key in d.settings ? d.settings[key] : null));
  }

  async setSetting(key: string, value: unknown) {
    this.write((d) => {
      d.settings[key] = value;
    });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Tâches planifiées
  // ---------------------------------------------------------------------------------------------------------------

  async startCronRun(job: string) {
    return this.write((d) => {
      const run: CronRun = { id: randomId(), job, started_at: new Date().toISOString(), finished_at: null, status: 'en_cours', details: {} };
      d.cron_runs.push(run);
      d.cron_runs = d.cron_runs.slice(-200);
      return run;
    });
  }

  async updateCronRun(id: string, details: Record<string, unknown>) {
    this.write((d) => {
      const run = d.cron_runs.find((r) => r.id === id);
      if (run) run.details = details;
    });
  }

  async finishCronRun(id: string, status: CronRun['status'], details: Record<string, unknown>) {
    this.write((d) => {
      const run = d.cron_runs.find((r) => r.id === id);
      if (run) Object.assign(run, { status, details, finished_at: new Date().toISOString() });
    });
  }

  async listCronRuns(limit: number) {
    return this.read((d) => [...d.cron_runs].sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, limit));
  }
}

function stripUndefined<T extends object>(row: T): Partial<T> {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function newChannel(row: ChannelUpsert): Channel {
  return {
    handle: null,
    subscribers: null,
    thumbnail_url: null,
    country: null,
    market: 'FR',
    watched: false,
    source: 'admin',
    last_scraped_at: null,
    last_run_id: null,
    last_run_status: null,
    last_run_started_at: null,
    ...(stripUndefined(row) as ChannelUpsert),
    created_at: new Date().toISOString(),
  } as Channel;
}

import type {
  CandidateStatus,
  Catalog,
  Channel,
  ChannelCandidate,
  CompetitorProfile,
  EmailDigest,
  EmailPreferences,
  ChannelScan,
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
import type { Market } from '@/lib/markets';

export type ChannelUpsert = Pick<Channel, 'id' | 'title' | 'url'> & Partial<Omit<Channel, 'id' | 'title' | 'url' | 'created_at'>>;
export type VideoUpsert = Pick<Video, 'id' | 'channel_id' | 'title' | 'url'> &
  Partial<Pick<Video, 'published_at' | 'is_short' | 'thumbnail_url' | 'views'>>;
export type ProductUpsert = Pick<Product, 'key' | 'title'> &
  Partial<Pick<Product, 'merchant' | 'category' | 'price' | 'currency' | 'url' | 'image_url' | 'market'>>;

/**
 * Point d'accès unique aux données : Supabase (production) ou fichier JSON (mode local). Toutes les lectures
 * d'un utilisateur prennent son identifiant : le code serveur ne renvoie jamais les données d'un autre.
 */
export interface Repo {
  // Comptes
  ensureProfile(user: { id: string; email: string }): Promise<Profile>;
  getProfile(id: string): Promise<Profile | null>;
  findProfileByEmail(email: string): Promise<Profile | null>;
  setProfilePlan(id: string, plan: PlanId): Promise<void>;
  /** Marché et langue choisis par l'abonné. */
  setProfileSettings(id: string, patch: Partial<Pick<Profile, 'market' | 'locale'>>): Promise<void>;
  /** Admin : tous les profils et tous les abonnements (comparaison des marchés). */
  listProfiles(): Promise<Profile[]>;
  listAllSubscriptions(): Promise<Subscription[]>;
  upsertSubscription(sub: Subscription): Promise<void>;
  listSubscriptions(userId: string): Promise<Subscription[]>;
  /** Ventes d'une offre : tous ses abonnements payés, en cours ou terminés (hors accès offerts), tous comptes confondus. */
  countPlanSales(plan: PaidPlanId, market?: Market): Promise<number>;
  /** Enregistre un événement de paiement ; false s'il a déjà été traité (idempotence des webhooks). */
  recordBillingEvent(id: string, type: string): Promise<boolean>;

  // Chaînes
  listChannels(options?: { watched?: boolean; market?: Market }): Promise<Channel[]>;
  getChannel(id: string): Promise<Channel | null>;
  findChannelByHandle(handle: string): Promise<Channel | null>;
  upsertChannels(rows: ChannelUpsert[]): Promise<void>;
  updateChannel(id: string, patch: Partial<Omit<Channel, 'id' | 'created_at'>>): Promise<void>;
  /** Remplace l'identifiant provisoire `@pseudo` par le vrai `UC…` (vidéos comprises). */
  renameChannel(oldId: string, newId: string): Promise<void>;

  // Vidéos, produits, tags, vues
  upsertVideos(rows: VideoUpsert[], seenAt: string): Promise<void>;
  /** Crée ou met à jour les produits, renvoie clé → identifiant. */
  upsertProducts(rows: ProductUpsert[], seenAt: string): Promise<Map<string, string>>;
  upsertTags(rows: Array<Pick<ProductTag, 'product_id' | 'video_id'>>, seenAt: string): Promise<void>;
  upsertDailyViews(rows: DailyView[]): Promise<void>;
  listDailyViews(options: { videoIds?: string[]; sinceDay?: string }): Promise<DailyView[]>;
  updateVideoGains(rows: Array<Pick<Video, 'id' | 'views_gain_7d' | 'views_gain_30d'>>): Promise<void>;
  /** Premier jour de relevé des vues (null : aucun relevé). */
  getTrackingStart(): Promise<string | null>;
  /** Supprime l'historique de vues quotidien antérieur à `day` (exclu) ; renvoie le nombre de lignes supprimées. */
  deleteDailyViewsBefore(day: string): Promise<number>;
  /** Taille de la base ; null si elle n'est pas lisible (migration 0009 pas encore lancée). */
  getDatabaseSize(): Promise<DatabaseSize | null>;
  getProduct(id: string): Promise<Product | null>;
  /** Produits à enrichir : jamais enrichis, ou enrichis avant `olderThanIso` (les jamais enrichis d'abord). */
  listProductsToEnrich(options: { merchant: string; olderThanIso: string; limit: number }): Promise<Product[]>;
  updateProductEnrichment(rows: ProductEnrichment[]): Promise<void>;
  /** Marque un produit comme demandé (ouvert ou enregistré) s'il ne l'est pas déjà. */
  requestEnrichment(productId: string, atIso: string): Promise<void>;

  // File des nouvelles vidéos (Apify ne lit que celles-ci, une seule fois)
  /** Identifiants déjà connus : vidéos en base ou déjà dans la file. */
  knownVideoIds(ids: string[]): Promise<Set<string>>;
  queueVideos(rows: Array<Pick<QueuedVideo, 'video_id' | 'channel_id' | 'published_at'>>, atIso: string): Promise<number>;
  /** Vidéos jamais scannées, les plus récentes d'abord (`channelIds` : seulement ces chaînes). */
  listQueue(options: { limit: number; channelIds?: string[] }): Promise<QueuedVideo[]>;
  markScanned(rows: Array<{ video_id: string; products_found: number }>, runId: string, atIso: string): Promise<void>;
  /** Marque des vidéos de la file comme lancées dans un passage (pas encore scannées). */
  assignRun(videoIds: string[], runId: string | null): Promise<void>;
  listQueueByRun(runId: string): Promise<QueuedVideo[]>;
  countQueue(): Promise<{ todo: number; done: number }>;

  // Consentements
  addConsent(userId: string, kind: string, text: string): Promise<void>;
  /** Suppressions (données d'exemple) : tags, vues et enregistrements suivent ; les gains saisis gardent leur libellé. */
  deleteChannels(ids: string[]): Promise<void>;
  deleteVideos(ids: string[]): Promise<void>;
  deleteProducts(ids: string[]): Promise<void>;
  /** Catalogue : produits, tags, vidéos et chaînes. `channelIds` limite aux chaînes données. */
  loadCatalog(options?: { channelIds?: string[]; market?: Market }): Promise<Catalog>;

  // Données de l'utilisateur
  listSavedProducts(userId: string): Promise<SavedProduct[]>;
  setSavedProduct(userId: string, productId: string, saved: boolean): Promise<void>;
  listEarnings(userId: string): Promise<Earning[]>;
  addEarnings(rows: EarningInput[]): Promise<number>;
  deleteEarning(userId: string, id: string): Promise<void>;
  deleteAllEarnings(userId: string): Promise<number>;
  addChannelScan(userId: string, channelId: string): Promise<void>;
  listChannelScans(userId: string, sinceIso: string): Promise<ChannelScan[]>;

  // Mes concurrents (aucune dépense : base existante + API YouTube Data)
  getCompetitorProfile(userId: string): Promise<CompetitorProfile | null>;
  saveCompetitorProfile(row: Omit<CompetitorProfile, 'updated_at'>): Promise<void>;
  /** Niches choisies ou déduites des abonnés, avec leur nombre (priorité de la découverte de chaînes). */
  countNiches(): Promise<Map<string, number>>;
  listWatchedCompetitors(userId: string): Promise<WatchedCompetitor[]>;
  setWatchedCompetitor(userId: string, channelId: string, watched: boolean): Promise<void>;
  /** Nouveautés vues : `seen_at` de tous ses concurrents surveillés (ou d'un seul). */
  markCompetitorsSeen(userId: string, atIso: string, channelId?: string): Promise<void>;
  listCandidates(options?: { status?: CandidateStatus; limit?: number; market?: Market }): Promise<ChannelCandidate[]>;
  /** Ajoute les candidates inconnues (une chaîne déjà candidate garde sa décision) ; renvoie le nombre ajouté. */
  addCandidates(rows: Array<Omit<ChannelCandidate, 'status' | 'found_at' | 'decided_at'>>, atIso: string): Promise<number>;
  setCandidateStatus(id: string, status: CandidateStatus, atIso: string): Promise<void>;

  /** Tous les concurrents surveillés, tous abonnés confondus (résumés e-mail). */
  listAllWatchedCompetitors(): Promise<WatchedCompetitor[]>;

  // Offre Pro : scripts Short générés par IA
  addAiScript(row: Omit<AiScript, 'id' | 'created_at'>): Promise<AiScript>;
  listAiScripts(userId: string, options?: { productId?: string; limit?: number }): Promise<AiScript[]>;
  /** Scripts générés depuis `sinceIso` (quota du mois). */
  countAiScripts(userId: string, sinceIso: string): Promise<number>;

  // Offre Pro : « Monétise tes anciennes vidéos »
  addVideoAnalysis(row: Omit<VideoAnalysis, 'id' | 'created_at'>): Promise<VideoAnalysis>;
  /** Analyses de l'abonné depuis `sinceIso`, les plus récentes d'abord (sans les vidéos). */
  listVideoAnalyses(userId: string, sinceIso: string): Promise<VideoAnalysisSummary[]>;
  getVideoAnalysis(id: string): Promise<VideoAnalysis | null>;
  /** Analyse réelle la plus récente d'une chaîne depuis `sinceIso`, tous abonnés confondus (cache de 7 jours). */
  findChannelVideoAnalysis(channelId: string, sinceIso: string): Promise<VideoAnalysis | null>;
  deleteVideoAnalysesBefore(beforeIso: string): Promise<number>;

  // Offre Marque : radar marque et listes de créateurs
  listBrandTrackers(userId: string): Promise<BrandTracker[]>;
  listAllBrandTrackers(): Promise<BrandTracker[]>;
  saveBrandTracker(row: Omit<BrandTracker, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<BrandTracker>;
  deleteBrandTracker(userId: string, id: string): Promise<void>;
  listCreatorLists(userId: string): Promise<Array<CreatorList & { items: CreatorListItem[] }>>;
  createCreatorList(userId: string, name: string): Promise<CreatorList>;
  deleteCreatorList(userId: string, listId: string): Promise<void>;
  /** Ajoute ou retire une chaîne d'une liste de l'abonné (sans effet sur la liste d'un autre). */
  setCreatorInList(userId: string, listId: string, channelId: string, inList: boolean): Promise<void>;

  // E-mails (alertes des concurrents)
  getEmailPreferences(userId: string): Promise<EmailPreferences | null>;
  setEmailPreferences(userId: string, patch: Partial<Pick<EmailPreferences, 'competitor_alerts' | 'unsubscribed_at' | 'bounced_at'>>): Promise<void>;
  /** Réserve le résumé du jour ; false s'il existe déjà (un e-mail par jour au plus, même si deux passages se croisent). */
  claimDigest(userId: string, kind: string, day: string): Promise<boolean>;
  finishDigest(userId: string, kind: string, day: string, patch: Partial<Pick<EmailDigest, 'status' | 'video_ids' | 'provider_id' | 'message' | 'sent_at'>>): Promise<void>;
  /** Date du dernier résumé envoyé (ou simulé en local) : les vidéos relevées après lui vont dans le suivant. */
  lastDigestAt(userId: string, kind: string): Promise<string | null>;
  listDigests(options: { sinceDay: string }): Promise<EmailDigest[]>;

  // Réglages (admin) et compteurs
  getSetting(key: string): Promise<unknown | null>;
  setSetting(key: string, value: unknown): Promise<void>;

  // Tâches planifiées
  startCronRun(job: string): Promise<CronRun>;
  updateCronRun(id: string, details: Record<string, unknown>): Promise<void>;
  finishCronRun(id: string, status: CronRun['status'], details: Record<string, unknown>): Promise<void>;
  listCronRuns(limit: number): Promise<CronRun[]>;
}

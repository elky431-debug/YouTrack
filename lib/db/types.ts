/** Types des tables (voir supabase/migrations/0001_init.sql). Champ inconnu = null, jamais inventé. */

import type { Market } from '@/lib/markets';

export type PlanId = 'aucun' | 'tagtout' | 'fondateur' | 'pro' | 'marque';
export type PaidPlanId = Exclude<PlanId, 'aucun'>;

export type Locale = 'fr' | 'en';

export interface Profile {
  id: string;
  email: string;
  plan: PlanId;
  /** Marché choisi par l'abonné (null : pas encore choisi, déduit de la langue). */
  market?: Market | null;
  /** Langue de l'interface et des e-mails (null : langue du navigateur). */
  locale?: Locale | null;
  created_at: string;
}

export interface Subscription {
  /** Identifiant Whop (`mem_…`), `simule_…` en local, `admin_…` pour un accès offert. */
  id: string;
  user_id: string;
  plan: PaidPlanId;
  status: string;
  provider: 'whop' | 'simule' | 'admin';
  /** Marché de l'offre payée (prix en euros ou en dollars). */
  market: Market;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export type ChannelSource = 'admin' | 'utilisateur';
export type RunStatus = 'en_cours' | 'termine' | 'echec';

export interface Channel {
  /** Identifiant YouTube (`UC…`), ou `@pseudo` tant que l'identifiant n'est pas connu. */
  id: string;
  handle: string | null;
  title: string;
  url: string;
  subscribers: number | null;
  thumbnail_url: string | null;
  country: string | null;
  /** Marché où la chaîne est suivie (FR ou US) : ses vidéos et produits n'apparaissent que dans ce marché. */
  market: Market;
  /** Chaîne de la liste surveillée chaque jour (elle compte dans les produits gagnants). */
  watched: boolean;
  source: ChannelSource;
  last_scraped_at: string | null;
  last_run_id: string | null;
  last_run_status: RunStatus | null;
  last_run_started_at: string | null;
  created_at: string;
}

export interface Video {
  /** Identifiant YouTube de la vidéo (11 caractères). */
  id: string;
  channel_id: string;
  title: string;
  url: string;
  published_at: string | null;
  /** Short (true), vidéo longue (false), inconnu (null). */
  is_short: boolean | null;
  thumbnail_url: string | null;
  views: number | null;
  /** Vues gagnées sur 7 et 30 jours, recalculées après chaque relevé (lib/gains.ts). */
  views_gain_7d: number | null;
  views_gain_30d: number | null;
  last_seen_at: string;
  created_at: string;
}

export interface Product {
  id: string;
  /** Clé stable : marchand + identifiant du produit chez lui (ASIN…), sinon adresse nettoyée. */
  key: string;
  title: string;
  merchant: string | null;
  category: string | null;
  price: number | null;
  currency: string | null;
  url: string | null;
  image_url: string | null;
  /** Note sur 5 et nombre d'avis chez le marchand (Amazon, par Nexscope). */
  rating: number | null;
  reviews_count: number | null;
  /** Catégorie chez le marchand (« Cuisine et Maison »…), distincte de la catégorie Tagtout des filtres. */
  marketplace_category: string | null;
  /** Rang des ventes dans la catégorie principale (Amazon). */
  sales_rank: number | null;
  /** Dernier enrichissement (Nexscope) ; null : jamais. */
  enriched_at: string | null;
  /** Demande d'enrichissement (produit ouvert ou enregistré par un abonné) ; null : aucune. */
  enrich_requested_at: string | null;
  first_seen_at: string;
  updated_at: string;
  /** Marché du produit (amazon.fr ou amazon.com…). */
  market: Market;
}

/** Ce que l'enrichissement écrit sur un produit (champ absent : inchangé). */
export type ProductEnrichment = Pick<Product, 'id' | 'enriched_at'> &
  Partial<Pick<Product, 'price' | 'currency' | 'rating' | 'reviews_count' | 'marketplace_category' | 'sales_rank' | 'image_url' | 'category'>>;

export interface ProductTag {
  product_id: string;
  video_id: string;
  first_seen_at: string;
}

export interface DailyView {
  video_id: string;
  /** Jour de Paris, AAAA-MM-JJ. */
  day: string;
  views: number;
}

export interface SavedProduct {
  user_id: string;
  product_id: string;
  created_at: string;
}

export type EarningSource = 'manuel' | 'csv';
/** Direct : le produit tagué dans la vidéo ; indirect : un autre produit acheté après un clic sur le lien. */
export type EarningKind = 'direct' | 'indirect';
export const EARNING_KINDS: EarningKind[] = ['direct', 'indirect'];

export interface Earning {
  id: string;
  user_id: string;
  day: string;
  product_id: string | null;
  product_label: string;
  video_id: string | null;
  video_label: string | null;
  merchant: string | null;
  commission: number;
  sales_amount: number | null;
  quantity: number | null;
  kind: EarningKind;
  source: EarningSource;
  created_at: string;
}

export type EarningInput = Omit<Earning, 'id' | 'created_at'>;

export interface ChannelScan {
  id: string;
  user_id: string;
  channel_id: string;
  created_at: string;
}

/** Taille de la base (Supabase : `pg_database_size` ; mode local : taille du fichier JSON). */
export interface DatabaseSize {
  bytes: number;
  /** Tables les plus lourdes, index compris. */
  tables: Array<{ name: string; bytes: number }>;
}

export interface CronRun {
  id: string;
  job: string;
  started_at: string;
  finished_at: string | null;
  status: 'en_cours' | 'ok' | 'echec';
  details: Record<string, unknown>;
}

/** Vidéo détectée par l'API YouTube Data, à scanner une seule fois par Apify. */
export interface QueuedVideo {
  video_id: string;
  channel_id: string;
  published_at: string | null;
  detected_at: string;
  scanned_at: string | null;
  run_id: string | null;
  products_found: number | null;
}

/** Catalogue complet servi aux calculs (classement, fiches, espion). */
export interface Catalog {
  channels: Channel[];
  videos: Video[];
  products: Product[];
  tags: ProductTag[];
}

/** Chaîne et niche d'un abonné (« Mes concurrents »). */
export interface CompetitorProfile {
  user_id: string;
  channel_url: string | null;
  channel_id: string | null;
  channel_title: string | null;
  niche: string | null;
  /** `chaine` : niche déduite de sa chaîne ; `choix` : choisie dans la liste. */
  niche_source: 'chaine' | 'choix';
  /** Poids de chaque catégorie dans la déduction (produits tagués, titres de vidéos). */
  niche_scores: Record<string, number>;
  updated_at: string;
}

/** Concurrent surveillé par un abonné. `seen_at` : dernière fois qu'il a vu ses nouveautés. */
export interface WatchedCompetitor {
  user_id: string;
  channel_id: string;
  created_at: string;
  seen_at: string;
}

export type CandidateStatus = 'nouvelle' | 'ajoutee' | 'ignoree';

/** Chaîne trouvée par recherche YouTube (ou demandée par un abonné), en attente de la décision de l'admin. */
export interface ChannelCandidate {
  id: string;
  title: string;
  handle: string | null;
  url: string;
  subscribers: number | null;
  thumbnail_url: string | null;
  country: string | null;
  niche: string | null;
  keyword: string | null;
  origin: 'recherche' | 'abonne';
  market: Market;
  status: CandidateStatus;
  found_at: string;
  decided_at: string | null;
}

/** Préférences e-mail d'un abonné. Absentes = alertes activées. */
export interface EmailPreferences {
  user_id: string;
  competitor_alerts: boolean;
  unsubscribed_at: string | null;
  bounced_at: string | null;
  updated_at: string;
}

export type DigestStatus = 'en_cours' | 'envoye' | 'simule' | 'echec';

/** Résumé envoyé (une ligne par abonné, type et jour : réservée avant l'envoi). */
export interface EmailDigest {
  id: string;
  user_id: string;
  kind: string;
  day: string;
  status: DigestStatus;
  video_ids: string[];
  provider_id: string | null;
  message: string | null;
  created_at: string;
  sent_at: string | null;
}

/** Script Short généré par IA (offre Pro). */
export interface ScriptBeat {
  /** Repère de temps, par exemple « 0-3 s ». */
  time: string;
  text: string;
}
export interface AiScriptContent {
  hook: string;
  beats: ScriptBeat[];
  description: string;
  /** Exemple sans IA (mode local sans clé). */
  simulated?: boolean;
}
export interface AiScript {
  id: string;
  user_id: string;
  product_id: string | null;
  product_title: string;
  locale: Locale;
  content: AiScriptContent;
  model: string | null;
  created_at: string;
}

/** Radar marque (offre Marque) : la marque elle-même ou un concurrent, reconnus par ASIN ou mot-clé. */
export type BrandTrackerKind = 'marque' | 'concurrent';
export interface BrandTracker {
  id: string;
  user_id: string;
  kind: BrandTrackerKind;
  name: string;
  market: Market;
  asins: string[];
  keywords: string[];
  created_at: string;
  updated_at: string;
}

/** Liste de créateurs (offre Marque) : chaînes publiques seulement. */
export interface CreatorList {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}
export interface CreatorListItem {
  list_id: string;
  channel_id: string;
  added_at: string;
}

/** Vidéo d'une chaîne lue par l'API YouTube Data pour « Monétise tes anciennes vidéos » (données publiques). */
export interface OldVideo {
  id: string;
  title: string;
  /** Début de la description (1 000 caractères au plus). */
  description: string;
  tags: string[];
  views: number | null;
  published_at: string | null;
  is_short: boolean | null;
}

/** Analyse « Anciennes vidéos » (offre Pro) : les 50 dernières vidéos d'une chaîne, gardées 7 jours. */
export interface VideoAnalysis {
  id: string;
  user_id: string;
  market: Market;
  channel_id: string;
  channel_title: string;
  channel_url: string;
  channel_thumbnail: string | null;
  videos: OldVideo[];
  /** Lecture de l'API YouTube (celle d'une analyse récente de la même chaîne si elle est réutilisée). */
  fetched_at: string;
  /** Vidéos d'exemple (mode local sans clé YouTube), toujours signalées. */
  sample: boolean;
  created_at: string;
}

export type VideoAnalysisSummary = Omit<VideoAnalysis, 'videos'>;

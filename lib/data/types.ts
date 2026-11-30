/** Forme commune des données lues par un fournisseur (Apify ou données d'exemple), avant enregistrement. */

export interface ScrapedChannel {
  /** `UC…` si le fournisseur le donne. */
  id: string | null;
  handle: string | null;
  title: string | null;
  url: string | null;
  subscribers: number | null;
  thumbnail: string | null;
}

export interface ScrapedVideo {
  id: string;
  url: string;
  title: string | null;
  publishedAt: string | null;
  views: number | null;
  isShort: boolean | null;
  thumbnail: string | null;
  channel: ScrapedChannel;
}

export interface ScrapedProduct {
  externalId: string | null;
  title: string;
  price: number | null;
  currency: string | null;
  merchant: string | null;
  url: string | null;
  image: string | null;
  category: string | null;
}

export interface ScrapedTag {
  video: ScrapedVideo;
  product: ScrapedProduct;
}

export type ScanStatus = 'en_cours' | 'termine' | 'echec';

export interface ScanState {
  status: ScanStatus;
  /** Lignes lues (seulement quand le passage est terminé). */
  tags: ScrapedTag[];
  /** Lignes du fournisseur qu'on n'a pas su lire. */
  skipped: number;
  /** Coût annoncé par le fournisseur, en dollars, si connu. */
  costUsd: number | null;
  message?: string;
}

export interface ScanOptions {
  /** Vidéos récentes lues par chaîne. */
  maxVideosPerChannel?: number;
  /** Produits lus au plus par chaîne (le coût Apify est par produit). */
  maxProductsPerInput?: number;
  /** Plafond de dépense du passage, en dollars. */
  maxChargeUsd?: number;
  /** Pays du passage (geo Apify) : FR ou US. */
  country?: string;
}

/**
 * Fournisseur des produits tagués. Un passage est asynchrone : on le lance, puis on lit son état jusqu'à la fin
 * (un passage Apify sur des centaines de chaînes dure plusieurs minutes).
 */
export interface ShoppingDataProvider {
  readonly name: 'apify' | 'exemple';
  /** Lance la lecture des produits tagués sur ces chaînes ; renvoie l'identifiant du passage. */
  startScan(channelUrls: string[], options?: ScanOptions): Promise<string>;
  getScan(runId: string): Promise<ScanState>;
}

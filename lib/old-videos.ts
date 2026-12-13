import { estimateGainPerSale, type CommissionRates, type GainEstimate } from '@/lib/commission';
import type { Catalog, OldVideo, Product } from '@/lib/db/types';

/**
 * « Monétise tes anciennes vidéos » (offre Pro, `DECISIONS.md` 89-90) : pour chaque vidéo d'une chaîne, 3 produits de la
 * base qui correspondent à son sujet, triés par les vues qu'ils font chez les autres créateurs. Pur : testé.
 *
 * Sujet d'une vidéo = mots-clés de son titre (poids 3), de ses mots-clés YouTube (poids 2) et du début de sa description
 * (poids 1). Un produit correspond s'il partage au moins un mot rare de la base (présent dans peu de produits) tiré du
 * titre ou des mots-clés de la vidéo, ou deux mots rares de la description. Seuls les produits déjà tagués par au moins un
 * autre créateur sont proposés (ce sont leurs vues qui servent au tri), jamais ceux déjà tagués sur la vidéo.
 */

/** Mots vides français et anglais, et mots trop courants dans les titres YouTube pour dire le sujet d'une vidéo. */
const STOPWORDS = new Set(
  `
  les des une un le la de du et en au aux avec pour par sur dans pas plus que qui quoi mon ma mes ton ta tes son sa ses
  notre nos votre vos leur leurs ce cet cette ces est sont etait ete etre avoir fait faire tout tous toute toutes tres
  bien aussi mais donc car comme quand alors cest ici voici voila moi toi lui elle elles nous vous ils sans sous entre
  vers chez avant apres pendant depuis encore deja jamais toujours rien chose choses vraiment trop peu beaucoup meme
  quel quelle quels quelles comment pourquoi combien ou the and for with your you this that from are was have has
  what how why when best new all our out get got can will just its it's into more most than then them they their
  test tests teste testee review reviews avis unboxing deballage haul vlog shorts short video videos youtube chaine
  abonne abonnes abonnez like likes partage commentaire commentaires lien liens description amazon achat achete acheter
  produit produits nouveau nouvelle nouveaux top meilleur meilleure meilleurs vs versus partie episode live officiel
  officielle pack lot kit set edition version modele taille couleur noir blanc gris rouge bleu vert rose black white
  avant apres jour jours semaine mois annee ans fois premier premiere derniere dernier gratuit promo code reduction
  `
    .split(/\s+/)
    .filter(Boolean),
);

/** Texte → mots-clés : minuscules sans accents, sans liens ni pseudos, mots de 3 lettres et plus, pluriels simples retirés. */
export function keywords(text: string): string[] {
  const plain = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/@\S+/g, ' ');
  const out: string[] = [];
  for (const raw of plain.split(/[^a-z0-9]+/)) {
    if (raw.length < 3 || /^\d+$/.test(raw) || STOPWORDS.has(raw)) continue;
    const word = raw.length > 4 && /[^s]s$/.test(raw) ? raw.slice(0, -1) : raw;
    if (!STOPWORDS.has(word)) out.push(word);
  }
  return out;
}

export interface ProductSuggestion {
  product: Product;
  /** Vues totales des vidéos des autres créateurs qui taguent le produit. */
  othersViews: number;
  othersCreators: number;
  /** Mots communs à la vidéo et au produit (pour dire pourquoi il est proposé). */
  matched: string[];
  score: number;
  gain: GainEstimate | null;
}

export interface VideoSuggestions {
  video: OldVideo;
  suggestions: ProductSuggestion[];
}

interface IndexedProduct {
  product: Product;
  words: Set<string>;
  othersViews: number;
  othersCreators: number;
}

export interface SuggestionOptions {
  /** Chaîne analysée : ses propres vidéos ne comptent pas dans les vues « chez les autres ». */
  channelId: string;
  rates?: CommissionRates;
  /** Produits à ne jamais proposer (promotion interdite en France). */
  exclude?: (product: Product) => boolean;
  perVideo?: number;
}

/** Index des produits proposables : mots-clés du titre, vues et créateurs chez les autres chaînes. */
function indexProducts(catalog: Catalog, options: SuggestionOptions) {
  const videoById = new Map(catalog.videos.map((v) => [v.id, v]));
  const others = new Map<string, { views: number; channels: Set<string> }>();
  const taggedOn = new Map<string, Set<string>>();
  for (const tag of catalog.tags) {
    const video = videoById.get(tag.video_id);
    if (!video) continue;
    taggedOn.set(tag.video_id, (taggedOn.get(tag.video_id) ?? new Set()).add(tag.product_id));
    if (video.channel_id === options.channelId) continue;
    const entry = others.get(tag.product_id) ?? { views: 0, channels: new Set<string>() };
    entry.views += video.views ?? 0;
    entry.channels.add(video.channel_id);
    others.set(tag.product_id, entry);
  }
  const products: IndexedProduct[] = [];
  const df = new Map<string, number>();
  for (const product of catalog.products) {
    const o = others.get(product.id);
    if (!o || options.exclude?.(product)) continue;
    const words = new Set(keywords(product.title));
    if (!words.size) continue;
    for (const w of words) df.set(w, (df.get(w) ?? 0) + 1);
    products.push({ product, words, othersViews: o.views, othersCreators: o.channels.size });
  }
  // Mot rare : présent dans au plus 15 % des produits proposables (2 au moins, pour une petite base).
  const rareMax = Math.max(2, Math.floor(products.length * 0.15));
  return { products, df, rareMax, taggedOn, count: products.length };
}

/** Suggestions pour chaque vidéo, dans l'ordre des vidéos. */
export function suggestProducts(videos: OldVideo[], catalog: Catalog, options: SuggestionOptions): VideoSuggestions[] {
  const index = indexProducts(catalog, options);
  const perVideo = options.perVideo ?? 3;
  const idf = (w: string) => Math.log((index.count + 1) / ((index.df.get(w) ?? 0) + 1)) + 0.1;
  return videos.map((video) => {
    const weights = new Map<string, number>();
    const add = (text: string, weight: number) => {
      for (const w of keywords(text)) weights.set(w, Math.max(weights.get(w) ?? 0, weight));
    };
    add(video.description.slice(0, 1000), 1);
    add(video.tags.join(' '), 2);
    add(video.title, 3);
    const already = index.taggedOn.get(video.id);
    const candidates: ProductSuggestion[] = [];
    for (const item of index.products) {
      if (already?.has(item.product.id)) continue;
      let score = 0;
      let strong = 0;
      let weakRare = 0;
      const matched: string[] = [];
      for (const w of item.words) {
        const weight = weights.get(w);
        if (!weight) continue;
        matched.push(w);
        score += weight * idf(w);
        const rare = (index.df.get(w) ?? 0) <= index.rareMax;
        if (rare && weight >= 2) strong += 1;
        else if (rare) weakRare += 1;
      }
      if (strong === 0 && weakRare < 2) continue;
      candidates.push({
        product: item.product,
        othersViews: item.othersViews,
        othersCreators: item.othersCreators,
        matched: matched.sort((a, b) => (weights.get(b) ?? 0) - (weights.get(a) ?? 0)).slice(0, 4),
        score,
        gain: options.rates ? estimateGainPerSale(item.product, options.rates) : null,
      });
    }
    candidates.sort((a, b) => b.othersViews - a.othersViews || b.score - a.score || a.product.id.localeCompare(b.product.id));
    return { video, suggestions: candidates.slice(0, perVideo) };
  });
}

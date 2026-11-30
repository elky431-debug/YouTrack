import type { Repo } from '@/lib/db';
import type { Product } from '@/lib/db/types';
import type { Market } from '@/lib/markets';

/**
 * Catégories sensibles (santé, compléments, nicotine, finance, médicaments) : badge « Catégorie sensible » et rappel de
 * la mention publicité / collaboration commerciale (loi du 9 juin 2023 ; règles de la FTC aux États-Unis). Liste
 * modifiable dans l'admin (réglage `categories_sensibles`), une ligne par catégorie : « Nom : mot, mot, … ». Le nom
 * compte aussi comme mot-clé ; s'il est celui d'une catégorie Tagtout (« Santé »), tous ses produits sont signalés.
 * Recherche dans le titre et le rayon du marchand, en français et en anglais. Aucun appel payant.
 */
export interface SensitiveRule {
  label: string;
  keywords: string[];
}

export const DEFAULT_SENSITIVE_RULES: SensitiveRule[] = [
  {
    label: 'Santé',
    keywords: ['health', 'tensiomètre', 'oxymètre', 'glucomètre', 'test de grossesse', 'blood pressure monitor', 'pulse oximeter', 'glucose meter', 'pregnancy test'],
  },
  {
    label: 'Compléments alimentaires',
    keywords: [
      'complément alimentaire',
      'vitamine',
      'gélules',
      'collagène',
      'magnésium',
      'oméga 3',
      'probiotique',
      'whey',
      'créatine',
      'brûleur de graisse',
      'mélatonine',
      'supplement',
      'vitamin',
      'gummies',
      'collagen',
      'magnesium',
      'omega 3',
      'probiotic',
      'creatine',
      'fat burner',
      'melatonin',
    ],
  },
  {
    label: 'Nicotine',
    keywords: ['cigarette électronique', 'e-cigarette', 'e-liquide', 'e-liquid', 'vapoteuse', 'vape', 'snus', 'tabac', 'tobacco', 'chicha', 'hookah'],
  },
  {
    label: 'Finance',
    keywords: ['crypto', 'cryptomonnaie', 'bitcoin', 'ethereum', 'forex', 'investissement', 'investir', 'ledger nano', 'trezor', 'hardware wallet', 'cryptocurrency', 'investing'],
  },
  {
    label: 'Médicaments',
    keywords: [
      'médicament',
      'paracétamol',
      'ibuprofène',
      'doliprane',
      'aspirine',
      'antidouleur',
      'sirop contre la toux',
      'homéopathie',
      'medicine',
      'medication',
      'acetaminophen',
      'ibuprofen',
      'aspirin',
      'pain relief',
      'cough syrup',
      'antihistamine',
    ],
  },
];

export const SENSITIVE_KEY = 'categories_sensibles';

function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
}

function clean(rules: unknown): SensitiveRule[] | null {
  if (!Array.isArray(rules)) return null;
  const out: SensitiveRule[] = [];
  for (const r of rules) {
    const label = typeof r?.label === 'string' ? r.label.trim().slice(0, 60) : '';
    if (!label) continue;
    const raw: unknown[] = Array.isArray(r.keywords) ? r.keywords : [];
    const keywords = raw.filter((k): k is string => typeof k === 'string' && k.trim() !== '').map((k) => k.trim().slice(0, 60));
    out.push({ label, keywords: [...new Set(keywords)].slice(0, 80) });
  }
  return out;
}

/** « Nom : mot, mot » par ligne → règles. Lignes vides ignorées. Pur : testé. */
export function parseSensitiveRules(text: string): SensitiveRule[] {
  const rules: SensitiveRule[] = [];
  for (const line of text.split(/\r?\n/).slice(0, 40)) {
    const [head, ...rest] = line.split(':');
    const label = head.trim();
    if (!label) continue;
    const keywords = rest.join(':').split(',').map((k) => k.trim()).filter(Boolean);
    rules.push({ label, keywords });
  }
  return clean(rules) ?? [];
}

export function formatSensitiveRules(rules: SensitiveRule[]): string {
  return rules.map((r) => (r.keywords.length ? `${r.label} : ${r.keywords.join(', ')}` : r.label)).join('\n');
}

export async function getSensitiveRules(repo: Repo): Promise<SensitiveRule[]> {
  return clean(await repo.getSetting(SENSITIVE_KEY)) ?? DEFAULT_SENSITIVE_RULES;
}

export async function setSensitiveRules(repo: Repo, rules: SensitiveRule[]): Promise<void> {
  await repo.setSetting(SENSITIVE_KEY, clean(rules) ?? []);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Règles compilées une fois (les pages testent des centaines de produits). */
export function compileSensitiveRules(rules: SensitiveRule[]): Array<{ label: string; category: string; pattern: RegExp | null }> {
  return rules.map((r) => {
    const words = [...new Set([r.label, ...r.keywords].map(plain).filter(Boolean))];
    return {
      label: r.label,
      category: plain(r.label),
      pattern: words.length ? new RegExp(`(?:^|[^a-z0-9])(?:${words.map(escape).join('|')})s?(?:[^a-z0-9]|$)`) : null,
    };
  });
}

export type CompiledSensitiveRules = ReturnType<typeof compileSensitiveRules>;

/** Nom de la catégorie sensible du produit, ou null. Pur : testé. */
export function sensitiveCategory(product: Pick<Product, 'title' | 'category' | 'marketplace_category'>, rules: CompiledSensitiveRules): string | null {
  const category = product.category ? plain(product.category) : '';
  const text = plain(`${product.title} ${product.marketplace_category ?? ''}`);
  for (const r of rules) {
    if (category && category === r.category) return r.label;
    if (r.pattern?.test(text)) return r.label;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Promotion interdite en France (loi du 9 juin 2023 sur l'influence commerciale)
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Produits dont la promotion par un influenceur est interdite en France : badge rouge « Promotion interdite en France »,
 * produit toujours visible (fiche, espion, concurrents, enregistrés) mais exclu des produits gagnants français et de leur
 * tri par gain estimé (et de l'enrichissement Nexscope du top). Même format que les catégories sensibles, réglage
 * `promotion_interdite_fr`, modifiable dans l'admin. Aux États-Unis : seulement le rappel FTC (catégorie sensible).
 * Pas de « cigarette » ni de « tabac » seuls : « allume-cigarette » (chargeur de voiture) et les parfums « tabac »
 * seraient exclus à tort.
 */
export const PROHIBITED_FR_KEY = 'promotion_interdite_fr';

export const DEFAULT_PROHIBITED_FR_RULES: SensitiveRule[] = [
  {
    label: 'Nicotine',
    keywords: [
      'cigarette électronique',
      'e-cigarette',
      'e-liquide',
      'e-liquid',
      'liquide pour cigarette électronique',
      'vapoteuse',
      'vape',
      'puff jetable',
      'pod jetable',
      'sachets de nicotine',
      'nicotine pouches',
      'snus',
      'iqos',
      'tabac à chauffer',
      'heated tobacco',
      'electronic cigarette',
      'vaping',
    ],
  },
];

export async function getProhibitedRules(repo: Repo): Promise<SensitiveRule[]> {
  return clean(await repo.getSetting(PROHIBITED_FR_KEY)) ?? DEFAULT_PROHIBITED_FR_RULES;
}

export async function setProhibitedRules(repo: Repo, rules: SensitiveRule[]): Promise<void> {
  await repo.setSetting(PROHIBITED_FR_KEY, clean(rules) ?? []);
}

export interface FlagRules {
  sensitive: CompiledSensitiveRules;
  prohibited: CompiledSensitiveRules;
}

/** Les deux listes, compilées une fois par page. */
export async function getFlagRules(repo: Repo): Promise<FlagRules> {
  const [sensitive, prohibited] = await Promise.all([getSensitiveRules(repo), getProhibitedRules(repo)]);
  return { sensitive: compileSensitiveRules(sensitive), prohibited: compileSensitiveRules(prohibited) };
}

export interface ProductFlags {
  /** Nom de la catégorie à la promotion interdite (France seulement), ou null. */
  prohibited: string | null;
  /** Nom de la catégorie sensible, ou null (jamais en plus d'une interdiction : le badge rouge suffit). */
  sensitive: string | null;
}

type FlaggedProduct = Pick<Product, 'title' | 'category' | 'marketplace_category'>;

/** Pur : testé. */
export function productFlags(product: FlaggedProduct, market: Market, rules: FlagRules): ProductFlags {
  const prohibited = market === 'FR' ? sensitiveCategory(product, rules.prohibited) : null;
  return { prohibited, sensitive: prohibited ? null : sensitiveCategory(product, rules.sensitive) };
}

/** Exclu des produits gagnants du marché (France seulement). */
export function isPromotionBanned(product: FlaggedProduct, market: Market, rules: Pick<FlagRules, 'prohibited'>): boolean {
  return market === 'FR' && sensitiveCategory(product, rules.prohibited) !== null;
}

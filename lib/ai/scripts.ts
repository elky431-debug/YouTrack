import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import * as z from 'zod/v4';
import { openaiCosts, openaiCostUsd, recordOpenaiCost } from '@/lib/costs';
import type { Repo } from '@/lib/db';
import type { AiScriptContent, Locale, Product, Video } from '@/lib/db/types';
import { env, isLocalMode } from '@/lib/env';
import type { Market } from '@/lib/markets';

/**
 * Générateur de scripts Short (offre Pro, 30 par mois) : un appel à l'API OpenAI par script (SDK officiel `openai`,
 * Responses API, sortie JSON stricte tirée du schéma Zod : accroche, déroulé, description avec la mention publicité).
 * S'appuie sur le produit et les titres des vidéos qui marchent le mieux avec lui. Aucune promesse de gains, aucun
 * chiffre inventé. `store: false` : la demande n'est pas gardée chez OpenAI.
 * Coût réel de chaque appel (jetons × prix du modèle) inscrit au registre ; plafond du mois (OPENAI_MONTHLY_BUDGET_USD,
 * 10 $) atteint : plus aucun appel jusqu'au 1er. Sans clé : script d'exemple signalé en local, indisponible en ligne.
 */

export const SCRIPT_SCHEMA = z.object({
  hook: z.string().describe('Accroche des 2 premières secondes, une phrase parlée.'),
  beats: z
    .array(z.object({ time: z.string().describe('Repère de temps, par exemple « 0-3 s ».'), text: z.string().describe('Ce que tu dis et montres.') }))
    .describe('Déroulé du Short, de 4 à 6 étapes, 30 à 45 secondes au total.'),
  description: z.string().describe('Description YouTube prête à coller, avec la mention publicité en première ligne.'),
});

export class AiUnavailableError extends Error {
  constructor(readonly reason: 'config' | 'refusal' | 'invalid' | 'budget') {
    super(reason);
    this.name = 'AiUnavailableError';
  }
}

export function isAiConfigured(): boolean {
  return Boolean(env.openaiApiKey);
}

/** Mention obligatoire en tête de description : loi du 9 juin 2023 (France), règles de la FTC (États-Unis). */
export function disclosureFor(market: Market, locale: Locale): string {
  if (market === 'FR') return locale === 'en' ? 'Publicité · affiliate link' : 'Publicité · lien affilié';
  return '#ad · affiliate link';
}

/** Ajoute la mention si l'IA l'a oubliée. Pur : testé. */
export function withDisclosure(description: string, market: Market, locale: Locale): string {
  const mention = disclosureFor(market, locale);
  const has = market === 'FR' ? /publicit[ée]|collaboration commerciale/i.test(description) : /#ad\b|advertisement|paid partnership/i.test(description);
  return has ? description.trim() : `${mention}\n\n${description.trim()}`;
}

export interface ScriptInput {
  product: Pick<Product, 'title' | 'merchant' | 'price' | 'currency' | 'category' | 'marketplace_category' | 'rating' | 'reviews_count'>;
  /** Vidéos qui taguent le produit, les plus vues d'abord. */
  videos: Array<Pick<Video, 'title' | 'views' | 'is_short'>>;
  locale: Locale;
  market: Market;
}

/** Consignes et données envoyées au modèle. Pur : testé. */
export function buildScriptPrompt(input: ScriptInput): { system: string; user: string } {
  const { product, videos, locale, market } = input;
  const lang = locale === 'en' ? 'English (US)' : 'français, au tutoiement';
  const rules = [
    `You write YouTube Shorts scripts for affiliate creators. Write in ${lang}.`,
    'The creator films the product themselves and tags it with YouTube Shopping.',
    'Base the angle on what works in the top videos listed (their titles), without copying them word for word.',
    'Never promise earnings, results or savings; never invent prices, reviews, ratings, figures or features that are not in the data given.',
    'If the price is given you may mention it; otherwise do not state any price.',
    `The description must start with this exact disclosure line: "${disclosureFor(market, locale)}".`,
    market === 'FR'
      ? 'French law (9 June 2023) requires the "publicité" disclosure to be clear; keep it as the first line.'
      : 'FTC rules require a clear and conspicuous disclosure; keep it as the first line.',
    'Hook: one spoken sentence for the first 2 seconds. Beats: 4 to 6 steps with time markers, 30 to 45 seconds in total. Description: 2 to 4 short lines after the disclosure, plus 3 relevant hashtags.',
  ];
  const facts = [
    `Product: ${product.title}`,
    product.merchant ? `Merchant: ${product.merchant}` : null,
    product.price !== null ? `Price: ${product.price} ${product.currency ?? ''}`.trim() : 'Price: unknown',
    product.marketplace_category || product.category ? `Category: ${product.marketplace_category ?? product.category}` : null,
    product.rating !== null ? `Rating: ${product.rating}/5${product.reviews_count ? ` (${product.reviews_count} reviews)` : ''}` : null,
  ].filter(Boolean);
  const top = videos.slice(0, 8).map((v, i) => `${i + 1}. "${v.title}"${v.views !== null ? ` — ${v.views} views` : ''}${v.is_short === true ? ' (Short)' : v.is_short === false ? ' (long video)' : ''}`);
  return {
    system: rules.join('\n'),
    user: [facts.join('\n'), '', top.length ? `Top videos tagging this product:\n${top.join('\n')}` : 'No video data yet: rely on the product only.'].join('\n'),
  };
}

/** Script d'exemple sans IA (mode local sans clé), signalé comme tel. */
export function simulatedScript(input: ScriptInput): AiScriptContent {
  const name = input.product.title.split(/[,|(–-]/)[0].trim().slice(0, 60);
  const fr = input.locale !== 'en';
  return {
    simulated: true,
    hook: fr ? `Tu cherches ${name.toLowerCase()} ? Regarde ça avant d’acheter.` : `Looking for ${name.toLowerCase()}? Watch this before you buy.`,
    beats: fr
      ? [
          { time: '0-3 s', text: 'Le produit en main, gros plan.' },
          { time: '3-12 s', text: 'Le problème qu’il règle, montré en vrai.' },
          { time: '12-25 s', text: 'Deux usages concrets, filmés chez toi.' },
          { time: '25-35 s', text: 'Ce qui t’a plu et ce qui t’a moins plu, honnêtement.' },
          { time: '35-40 s', text: 'Le produit est tagué sous la vidéo.' },
        ]
      : [
          { time: '0-3 s', text: 'Product in hand, close-up.' },
          { time: '3-12 s', text: 'The problem it solves, shown for real.' },
          { time: '12-25 s', text: 'Two concrete uses, filmed at home.' },
          { time: '25-35 s', text: 'What you liked and what you liked less, honestly.' },
          { time: '35-40 s', text: 'The product is tagged below the video.' },
        ],
    description: withDisclosure(fr ? `${name} : mon avis après utilisation.\n#youtubeshopping #avis #test` : `${name}: my honest take.\n#youtubeshopping #review #test`, input.market, input.locale),
  };
}

let client: OpenAI | null = null;

/**
 * Génère un script. Lève `AiUnavailableError` sans clé (en ligne), plafond du mois atteint, refus ou sortie invalide.
 * `repo` : registre des coûts (plafond vérifié avant, coût réel inscrit après).
 */
export async function generateShortScript(input: ScriptInput, repo: Repo, now = new Date()): Promise<{ content: AiScriptContent; model: string | null }> {
  if (!isAiConfigured()) {
    if (isLocalMode()) return { content: simulatedScript(input), model: null };
    throw new AiUnavailableError('config');
  }
  if ((await openaiCosts(repo, now)).blocked) throw new AiUnavailableError('budget');
  client ??= new OpenAI({ apiKey: env.openaiApiKey, maxRetries: 2, timeout: 60_000 });
  const { system, user } = buildScriptPrompt(input);
  let response;
  try {
    response = await client.responses.parse({
      model: env.openaiModel,
      instructions: system,
      input: user,
      max_output_tokens: 8_000,
      store: false,
      ...(env.openaiReasoningEffort ? { reasoning: { effort: env.openaiReasoningEffort } } : {}),
      text: { format: zodTextFormat(SCRIPT_SCHEMA, 'script_short') },
    });
  } catch (error) {
    // JSON hors schéma : sortie invalide (nouvel essai possible), pas une panne.
    if (error instanceof Error && !(error instanceof OpenAI.APIError) && (error.name === 'ZodError' || error instanceof SyntaxError)) throw new AiUnavailableError('invalid');
    if (error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError || error instanceof OpenAI.NotFoundError) {
      console.error('[script] OpenAI', error.status, error.message);
      throw new AiUnavailableError('config');
    }
    throw error;
  }
  // Coût réel (jetons de raisonnement compris dans la sortie), même si le script est refusé ou incomplet.
  await recordOpenaiCost(repo, openaiCostUsd(response.model ?? env.openaiModel, response.usage?.input_tokens ?? 0, response.usage?.output_tokens ?? 0), now);
  const refused = response.output.some((item) => item.type === 'message' && item.content.some((part) => part.type === 'refusal'));
  if (refused) throw new AiUnavailableError('refusal');
  const parsed = response.output_parsed;
  if (!parsed || !parsed.hook || !parsed.beats?.length || !parsed.description) throw new AiUnavailableError('invalid');
  return {
    content: {
      hook: parsed.hook.trim(),
      beats: parsed.beats.slice(0, 8).map((b) => ({ time: b.time.trim(), text: b.text.trim() })),
      description: withDisclosure(parsed.description, input.market, input.locale),
    },
    model: response.model ?? env.openaiModel,
  };
}

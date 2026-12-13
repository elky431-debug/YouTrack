'use server';

import { revalidatePath } from 'next/cache';
import { AiUnavailableError, generateShortScript } from '@/lib/ai/scripts';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { monthStartIso } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import type { AiScript } from '@/lib/db/types';
import { messages } from '@/lib/i18n';
import { toMarket } from '@/lib/markets';
import { productVideos } from '@/lib/ranking';
import { getFlagRules, isPromotionBanned } from '@/lib/sensitive';

export interface ScriptState {
  status: 'idle' | 'ok' | 'error';
  message?: string;
  script?: AiScript;
}

/** Script Short par IA (offre Pro) : quota mensuel vérifié ici, jamais seulement dans le navigateur. */
export async function generateScript(_prev: ScriptState, formData: FormData): Promise<ScriptState> {
  const productId = String(formData.get('productId') ?? '');
  const viewer = await requireSubscriber(`/app/produits/${productId}`);
  const t = messages(viewer.locale).scripts.errors;
  const limit = viewer.limits.scriptsPerMonth;
  if (limit <= 0) return { status: 'error', message: t.locked };
  const repo = getRepo();
  const product = await repo.getProduct(productId);
  if (!product) return { status: 'error', message: t.product };
  const market = toMarket(product.market ?? viewer.market);
  if (isPromotionBanned(product, market, await getFlagRules(repo))) return { status: 'error', message: t.banned };
  if ((await repo.countAiScripts(viewer.user.id, new Date(monthStartIso()).toISOString())) >= limit) return { status: 'error', message: t.quota(limit) };

  const catalog = await getCatalog(market);
  const videos = productVideos(catalog, product.id)
    .map((i) => i.video)
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  try {
    const { content, model } = await generateShortScript({ product, videos, locale: viewer.locale, market }, repo);
    const script = await repo.addAiScript({ user_id: viewer.user.id, product_id: product.id, product_title: product.title, locale: viewer.locale, content, model });
    revalidatePath(`/app/produits/${product.id}`);
    return { status: 'ok', script };
  } catch (error) {
    if (error instanceof AiUnavailableError) return { status: 'error', message: t[error.reason] };
    console.error('[script]', error instanceof Error ? error.message : error);
    return { status: 'error', message: t.unknown };
  }
}

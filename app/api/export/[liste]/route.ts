import { radarGroup } from '@/lib/brand-radar';
import { subscribedApiViewer } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getCommissionRates } from '@/lib/commission';
import { isNiche, rankCompetitors } from '@/lib/competitors';
import { buildCreatorRows, searchCreators, type CreatorRow } from '@/lib/creators';
import { toCsv, type Cell } from '@/lib/csv-export';
import { parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import type { Product } from '@/lib/db/types';
import { env } from '@/lib/env';
import { readRankingFilters, type SearchParams } from '@/lib/filters';
import { readCreatorFilters } from '@/lib/creator-filters';
import { messages } from '@/lib/i18n';
import { productVideos, rankProducts } from '@/lib/ranking';
import { getFlagRules, isPromotionBanned } from '@/lib/sensitive';

export const dynamic = 'force-dynamic';

const LISTS = ['produits', 'enregistres', 'concurrents', 'createurs', 'liste', 'radar'] as const;
type ListName = (typeof LISTS)[number];
const MARQUE_ONLY: ListName[] = ['createurs', 'liste', 'radar'];

/**
 * Export CSV des listes de l'appli. Pro et Marque : produits gagnants (filtres de l'adresse), enregistrés, concurrents ;
 * Marque seulement : recherche de créateurs, une liste de créateurs, radar marque. Droits vérifiés ici.
 * Créateurs : liens publics des chaînes uniquement, aucune adresse e-mail.
 */
export async function GET(request: Request, { params }: { params: { liste: string } }) {
  const { viewer, response } = await subscribedApiViewer();
  if (!viewer) return response;
  const liste = params.liste as ListName;
  if (!LISTS.includes(liste)) return Response.json({ ok: false, message: 'Liste inconnue.' }, { status: 404 });
  const m = messages(viewer.locale);
  if (!viewer.limits.csvExport || (MARQUE_ONLY.includes(liste) && !viewer.limits.creatorSearch)) {
    return Response.json({ ok: false, message: m.exports.locked, redirect: '/abonnement' }, { status: 403 });
  }
  const h = m.exports.headers;
  const url = new URL(request.url);
  const search: SearchParams = Object.fromEntries(url.searchParams.entries());
  const repo = getRepo();
  const market = viewer.market;
  const catalog = await getCatalog(market);
  const site = env.siteUrl;
  const page = (p: Product) => `${site}/app/produits/${p.id}`;
  const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);
  const prog = (p: CreatorRow['progression']) => (p === 'nouveau' ? m.exports.newLabel : typeof p === 'number' ? `${Math.round(p * 100)} %` : null);
  let headers: string[] = [];
  let rows: Cell[][] = [];

  if (liste === 'produits') {
    const [rates, flags] = await Promise.all([getCommissionRates(repo, market), getFlagRules(repo)]);
    const filters = { ...readRankingFilters(search), rates, exclude: (p: Product) => isPromotionBanned(p, market, flags) };
    const ranked = rankProducts(catalog, filters, parisDay()).slice(0, 2000);
    headers = [h.rank, h.product, h.merchant, h.category, h.price, h.currency, h.gain, h.views, h.videos, h.channels, h.lastVideo, h.productUrl, h.page];
    rows = ranked.map((r, i) => [
      i + 1,
      r.product.title,
      r.product.merchant,
      r.product.marketplace_category ?? r.product.category,
      r.product.price,
      r.product.currency,
      r.gain?.amount ?? null,
      r.periodViews,
      r.videoCount,
      r.channelCount,
      day(r.lastPublishedAt),
      r.product.url,
      page(r.product),
    ]);
  } else if (liste === 'enregistres') {
    const saved = await repo.listSavedProducts(viewer.user.id);
    const byId = new Map(catalog.products.map((p) => [p.id, p]));
    headers = [h.product, h.merchant, h.price, h.currency, h.views7, h.videos, h.savedAt, h.productUrl, h.page];
    rows = saved.flatMap((s) => {
      const p = byId.get(s.product_id);
      if (!p) return [];
      const videos = productVideos(catalog, p.id);
      return [[p.title, p.merchant, p.price, p.currency, videos.reduce((n, v) => n + (v.video.views_gain_7d ?? 0), 0), videos.length, day(s.created_at), p.url, page(p)]];
    });
  } else if (liste === 'concurrents') {
    const profile = await repo.getCompetitorProfile(viewer.user.id);
    const niche = isNiche(profile?.niche) ? profile.niche : null;
    headers = [h.rank, h.channel, h.channelUrl, h.subscribers, h.views30, h.views7, h.progression, h.products, h.videos, h.lastVideo];
    rows = niche
      ? rankCompetitors(catalog, niche, { exclude: profile?.channel_id, sort: search.tri === 'progression' ? 'progression' : 'vues' }).map((r, i) => [
          i + 1,
          r.channel.title,
          r.channel.url,
          r.channel.subscribers,
          r.views30,
          r.views7,
          prog(r.progression),
          r.products,
          r.videos,
          day(r.lastTaggedAt),
        ])
      : [];
  } else if (liste === 'createurs' || liste === 'liste') {
    let creators = buildCreatorRows(catalog);
    if (liste === 'liste') {
      const lists = await repo.listCreatorLists(viewer.user.id);
      const list = lists.find((l) => l.id === search.id);
      if (!list) return Response.json({ ok: false, message: 'Liste introuvable.' }, { status: 404 });
      const ids = new Set(list.items.map((i) => i.channel_id));
      creators = creators.filter((c) => ids.has(c.channel.id));
    } else creators = searchCreators(creators, readCreatorFilters(search));
    headers = [h.channel, h.channelUrl, h.niche, h.country, h.subscribers, h.avgViews, h.products, h.merchants, h.views30, h.progression, h.videos, h.lastVideo];
    rows = creators.map((c) => [
      c.channel.title,
      c.channel.url,
      c.niche ? (m.categories[c.niche] ?? c.niche) : null,
      c.channel.country,
      c.channel.subscribers,
      c.avgViews,
      c.products,
      c.merchants.join(', '),
      c.views30,
      prog(c.progression),
      c.videos,
      day(c.lastVideoAt),
    ]);
  } else if (liste === 'radar') {
    const trackers = (await repo.listBrandTrackers(viewer.user.id)).filter((t) => t.market === market);
    headers = [h.group, h.channel, h.channelUrl, h.subscribers, h.videos, h.totalViews, h.products, h.firstTag];
    const now = new Date();
    rows = trackers.flatMap((t) =>
      radarGroup(catalog, t, now).creators.map((c) => [t.name, c.channel.title, c.channel.url, c.channel.subscribers, c.videos, c.views, c.products, day(c.firstTagAt)]),
    );
  }

  return new Response(toCsv(headers, rows, viewer.locale), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="tagtout-${liste}-${parisDay()}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

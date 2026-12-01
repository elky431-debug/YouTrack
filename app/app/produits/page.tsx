import { Flame, PackageSearch } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { RankingFiltersBar } from '@/components/products/filters';
import { SaveButton } from '@/components/products/save-button';
import { ExportButton } from '@/components/products/export-button';
import { ProductFlagBadge } from '@/components/products/product-flags';
import { EmptyState } from '@/components/ui/empty-state';
import { Missing } from '@/components/ui/missing';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { Rating } from '@/components/ui/rating';
import { ProductThumb } from '@/components/ui/thumb';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getCommissionRates } from '@/lib/commission';
import { parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import { hrefWith, readRankingFilters, type SearchParams } from '@/lib/filters';
import { completeOn, getFreshness } from '@/lib/freshness';
import { messages } from '@/lib/i18n';
import { MARKET_INFO } from '@/lib/markets';
import { facets, rankProducts } from '@/lib/ranking';
import { getFlagRules, isPromotionBanned, productFlags } from '@/lib/sensitive';
import type { Product } from '@/lib/db/types';
import { viewerContext } from '@/lib/viewer-i18n';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').nav.products };
}

export default async function WinningProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireSubscriber('/app/produits');
  const { m, f, locale, market, currencySymbol } = viewerContext(viewer);
  const t = m.products;
  const repo = getRepo();
  const [catalog, saved, freshness, rates, flagRules] = await Promise.all([
    getCatalog(market),
    repo.listSavedProducts(viewer.user.id),
    getFreshness(),
    getCommissionRates(repo, market),
    getFlagRules(repo),
  ]);
  // Promotion interdite en France : produits retirés du classement (et donc du tri par gain), visibles ailleurs.
  const banned = (p: Product) => isPromotionBanned(p, market, flagRules);
  const hasBanned = market === 'FR' && catalog.products.some(banned);
  const filters = { ...readRankingFilters(searchParams), rates, exclude: hasBanned ? banned : undefined };
  const savedIds = new Set(saved.map((s) => s.product_id));
  const today = parisDay();
  const ranked = rankProducts(catalog, filters, today);
  const hiddenCount = hasBanned ? rankProducts(catalog, { ...filters, exclude: undefined }, today).length - ranked.length : 0;
  const flagBadge = (p: Product) => <ProductFlagBadge flags={productFlags(p, market, flagRules)} market={market} m={m} />;
  const store = MARKET_INFO[market].amazon.host.replace(/^a/, 'A');
  const gainText = (r: (typeof ranked)[number]) => (r.gain ? `≈ ${f.price(r.gain.amount, r.product.currency)}` : null);
  const shown = ranked.slice(0, filters.limit);
  const { merchants, categories } = facets(catalog);
  const partialUntil = completeOn(freshness, filters.period);
  // Colonnes Prix et Classement seulement si au moins un produit affiché en a un ; sinon des cases vides.
  const showPrice = shown.some((r) => r.product.price !== null);
  const showRank = shown.some((r) => r.product.sales_rank !== null);
  const cat = (p: { marketplace_category: string | null; category: string | null }) => p.marketplace_category ?? (p.category ? (m.categories[p.category] ?? p.category) : null);
  const save = { save: m.save.save, saved: m.save.saved };
  const nc = (label: string) => <Missing label={label} text={m.common.nc} />;

  return (
    <>
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={
          <>
            {t.description(filters.period, t.countryAdj[market])} {freshness.lastRefreshAt ? t.lastRefresh(f.ago(freshness.lastRefreshAt)) : t.firstRefresh}
          </>
        }
      />
      {searchParams.paiement && (
        <div className="mb-4">
          <Notice tone="success">{t.welcome}</Notice>
        </div>
      )}
      {partialUntil && (
        <div className="mb-4">
          <Notice tone="info">{t.partial(f.day(freshness.trackingStart), filters.period, f.day(partialUntil))}</Notice>
        </div>
      )}
      <RankingFiltersBar filters={filters} params={searchParams} merchants={merchants} categories={categories} m={m} currencySymbol={currencySymbol} />

      {shown.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title={t.emptyTitle}
          action={
            <Link href="/app/produits" className="btn-secondary">
              {t.clearFilters}
            </Link>
          }
        >
          {catalog.products.length === 0 ? t.emptyNoData : t.emptyFilters}
        </EmptyState>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {t.count(f.number(ranked.length), ranked.length)}
              {ranked.length > shown.length ? ` · ${t.shown(shown.length)}` : ''}
            </p>
            <ExportButton
              href={`/api/export/produits?${new URLSearchParams(Object.entries(searchParams).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))).toString()}`}
              allowed={viewer.limits.csvExport}
              label={m.exports.button}
              locked={m.exports.locked}
            />
          </div>
          {/* Tableau (ordinateur) */}
          <div className="hidden overflow-hidden rounded-2xl border border-line bg-bg md:block">
            <table className="w-full">
              <thead className="border-b border-line bg-surface">
                <tr>
                  <th className="table-head w-12">#</th>
                  <th className="table-head">{t.col.product}</th>
                  {showPrice && <th className="table-head text-right">{t.col.price}</th>}
                  {showPrice && (
                    <th className="table-head text-right" title={t.col.gainHint}>
                      {t.col.gain}
                    </th>
                  )}
                  {showRank && (
                    <th className="table-head text-right" title={t.col.rankHint}>
                      {t.col.rank}
                    </th>
                  )}
                  <th className="table-head text-right">{t.col.views(filters.period)}</th>
                  <th className="table-head text-right">{t.col.videos}</th>
                  <th className="table-head text-right">{t.col.channels}</th>
                  <th className="table-head">{t.col.last}</th>
                  <th className="table-head w-12">
                    <span className="sr-only">{t.col.save}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((r, i) => (
                  <tr key={r.product.id} className="transition-colors hover:bg-surface/70">
                    <td className="table-cell font-semibold text-muted">{i + 1}</td>
                    <td className="table-cell">
                      <Link href={`/app/produits/${r.product.id}?periode=${filters.period}`} className="group flex items-center gap-3">
                        <ProductThumb src={r.product.image_url} merchant={r.product.merchant} size="sm" />
                        <span className="min-w-0">
                          <span className="line-clamp-2 font-semibold group-hover:text-accent-dark group-hover:underline">{r.product.title}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
                            <span>{[r.product.merchant, cat(r.product)].filter(Boolean).join(' · ')}</span>
                            <Rating value={r.product.rating} count={r.product.reviews_count} locale={locale} />
                            {flagBadge(r.product)}
                          </span>
                        </span>
                      </Link>
                    </td>
                    {showPrice && <td className="table-cell text-right">{r.product.price !== null ? f.price(r.product.price, r.product.currency) : nc(t.missing.price)}</td>}
                    {showPrice && (
                      <td className="table-cell text-right font-semibold" title={r.gain ? t.col.gainHint : undefined}>
                        {gainText(r) ?? nc(t.missing.gain)}
                      </td>
                    )}
                    {showRank && (
                      <td className="table-cell text-right" title={r.product.marketplace_category ?? undefined}>
                        {r.product.sales_rank !== null ? t.rankValue(f.number(r.product.sales_rank)) : nc(r.product.merchant === 'Amazon' ? t.missing.rankPending : t.missing.rankNone)}
                      </td>
                    )}
                    <td className="table-cell text-right font-bold">
                      <span className="inline-flex items-center gap-1">
                        {i < 3 && r.periodViews > 0 && <Flame className="h-3.5 w-3.5 text-accent" aria-label={t.top3} />}
                        {f.compact(r.periodViews)}
                      </span>
                    </td>
                    <td className="table-cell text-right">
                      {r.videoCount}
                      {r.newVideoCount > 0 && <span className="ml-1 text-xs font-semibold text-gain">+{r.newVideoCount}</span>}
                    </td>
                    <td className="table-cell text-right">{r.channelCount}</td>
                    <td className="table-cell text-muted">{r.lastPublishedAt ? f.ago(r.lastPublishedAt) : nc(t.missing.date)}</td>
                    <td className="table-cell">
                      <SaveButton productId={r.product.id} saved={savedIds.has(r.product.id)} compact labels={save} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Cartes (téléphone) */}
          <ul className="space-y-3 md:hidden">
            {shown.map((r, i) => (
              <li key={r.product.id} className="rounded-2xl border border-line bg-bg p-4">
                <div className="flex gap-3">
                  <ProductThumb src={r.product.image_url} merchant={r.product.merchant} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/produits/${r.product.id}?periode=${filters.period}`} className="line-clamp-2 font-semibold hover:underline">
                      <span className="text-muted">{i + 1}. </span>
                      {r.product.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      {[r.product.merchant, cat(r.product), f.priceOrNull(r.product.price, r.product.currency), r.product.sales_rank !== null ? t.rankOfSales(f.number(r.product.sales_rank)) : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {r.gain && (
                      <p className="mt-0.5 text-xs font-semibold">
                        {t.col.gain} : {gainText(r)}
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Rating value={r.product.rating} count={r.product.reviews_count} locale={locale} />
                      {flagBadge(r.product)}
                    </div>
                  </div>
                  <SaveButton productId={r.product.id} saved={savedIds.has(r.product.id)} compact labels={save} />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-surface p-2">
                    <dt className="text-[11px] text-muted">{t.col.views(filters.period)}</dt>
                    <dd className="font-bold">{f.compact(r.periodViews)}</dd>
                  </div>
                  <div className="rounded-xl bg-surface p-2">
                    <dt className="text-[11px] text-muted">{t.col.videos}</dt>
                    <dd className="font-bold">{r.videoCount}</dd>
                  </div>
                  <div className="rounded-xl bg-surface p-2">
                    <dt className="text-[11px] text-muted">{t.col.channels}</dt>
                    <dd className="font-bold">{r.channelCount}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          {showPrice && <p className="mt-3 text-xs text-muted">{t.gainNote(store)}</p>}
          {hiddenCount > 0 && <p className="mt-1 text-xs text-muted">{m.product.prohibited.hidden(hiddenCount)}</p>}
          {ranked.length > shown.length && (
            <div className="mt-6 text-center">
              <Link href={hrefWith('/app/produits', searchParams, { limite: String(filters.limit + 50) })} className="btn-secondary" scroll={false}>
                {t.more}
              </Link>
            </div>
          )}
        </>
      )}
    </>
  );
}

import { Flame, PackageSearch } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { RankingFiltersBar } from '@/components/products/filters';
import { SaveButton } from '@/components/products/save-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { Missing } from '@/components/ui/missing';
import { Rating } from '@/components/ui/rating';
import { ProductThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import { hrefWith, readRankingFilters, type SearchParams } from '@/lib/filters';
import { formatAgo, formatCompact, formatDay, formatNumber, formatPrice, priceOrNull } from '@/lib/format';
import { completeOn, getFreshness } from '@/lib/freshness';
import { facets, rankProducts } from '@/lib/ranking';

export const metadata: Metadata = { title: 'Produits gagnants' };

export default async function WinningProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireSubscriber('/app/produits');
  const filters = readRankingFilters(searchParams);
  const [catalog, saved, freshness] = await Promise.all([getCatalog(), getRepo().listSavedProducts(viewer.user.id), getFreshness()]);
  const savedIds = new Set(saved.map((s) => s.product_id));
  const ranked = rankProducts(catalog, filters, parisDay());
  const shown = ranked.slice(0, filters.limit);
  const { merchants, categories } = facets(catalog);
  const partialUntil = completeOn(freshness, filters.period);
  const periodLabel = `${filters.period} j`;
  // Colonne Prix seulement si au moins un produit affiché a un prix ; sinon elle ne serait que des cases vides.
  const showPrice = shown.some((r) => r.product.price !== null);
  const showRank = shown.some((r) => r.product.sales_rank !== null);

  return (
    <>
      <PageHeader
        eyebrow="Produits gagnants"
        title="Les produits qui font des vues"
        description={
          <>
            Les produits tagués par les chaînes françaises que Tagtout surveille, classés par vues gagnées sur {filters.period} jours par les vidéos qui
            les taguent. {freshness.lastRefreshAt ? `Dernier relevé : ${formatAgo(freshness.lastRefreshAt)}.` : 'Premier relevé à venir.'}
          </>
        }
      />
      {searchParams.paiement && (
        <div className="mb-4">
          <Notice tone="success">Bienvenue ! Ton abonnement est actif.</Notice>
        </div>
      )}
      {partialUntil && (
        <div className="mb-4">
          <Notice tone="info">
            Tagtout mesure les vues depuis le {formatDay(freshness.trackingStart)} : le classement sur {filters.period} jours sera complet le {formatDay(partialUntil)}.
            D’ici là, il compte les vues gagnées depuis le début du suivi.
          </Notice>
        </div>
      )}
      <RankingFiltersBar filters={filters} params={searchParams} merchants={merchants} categories={categories} />

      {shown.length === 0 ? (
        <EmptyState icon={PackageSearch} title="Aucun produit pour ces filtres" action={<Link href="/app/produits" className="btn-secondary">Retirer les filtres</Link>}>
          {catalog.products.length === 0
            ? 'Le premier relevé des chaînes surveillées n’a pas encore eu lieu.'
            : 'Élargis la période, change de format ou retire un filtre.'}
        </EmptyState>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">
            {formatNumber(ranked.length)} produit{ranked.length > 1 ? 's' : ''}
            {ranked.length > shown.length ? ` · ${shown.length} affichés` : ''}
          </p>
          {/* Tableau (ordinateur) */}
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full">
              <thead className="border-b border-line bg-surface">
                <tr>
                  <th className="table-head w-12">#</th>
                  <th className="table-head">Produit</th>
                  {showPrice && <th className="table-head text-right">Prix</th>}
                  {showRank && (
                    <th className="table-head text-right" title="Best Sellers Rank : rang des ventes Amazon dans la catégorie principale">
                      Classement Amazon
                    </th>
                  )}
                  <th className="table-head text-right">Vues {periodLabel}</th>
                  <th className="table-head text-right">Vidéos</th>
                  <th className="table-head text-right">Chaînes</th>
                  <th className="table-head">Dernière vidéo</th>
                  <th className="table-head w-12">
                    <span className="sr-only">Enregistrer</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((r, i) => (
                  <tr key={r.product.id} className="hover:bg-surface/60">
                    <td className="table-cell font-semibold text-muted">{i + 1}</td>
                    <td className="table-cell">
                      <Link href={`/app/produits/${r.product.id}?periode=${filters.period}`} className="group flex items-center gap-3">
                        <ProductThumb src={r.product.image_url} merchant={r.product.merchant} size="sm" />
                        <span className="min-w-0">
                          <span className="line-clamp-2 font-medium group-hover:text-accent-ink group-hover:underline">{r.product.title}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
                            <span>{[r.product.merchant, r.product.marketplace_category ?? r.product.category].filter(Boolean).join(' · ')}</span>
                            <Rating value={r.product.rating} count={r.product.reviews_count} />
                          </span>
                        </span>
                      </Link>
                    </td>
                    {showPrice && <td className="table-cell text-right">{r.product.price !== null ? formatPrice(r.product.price, r.product.currency) : <Missing label="Prix non communiqué" />}</td>}
                    {showRank && (
                      <td className="table-cell text-right" title={r.product.marketplace_category ? `en ${r.product.marketplace_category}` : undefined}>
                        {r.product.sales_rank !== null ? `n° ${formatNumber(r.product.sales_rank)}` : <Missing label={r.product.merchant === 'Amazon' ? 'Classement pas encore relevé' : 'Pas de classement hors Amazon'} />}
                      </td>
                    )}
                    <td className="table-cell text-right font-semibold">
                      <span className="inline-flex items-center gap-1">
                        {i < 3 && r.periodViews > 0 && <Flame className="h-3.5 w-3.5 text-accent" aria-label="Dans le top 3" />}
                        {formatCompact(r.periodViews)}
                      </span>
                    </td>
                    <td className="table-cell text-right">
                      {r.videoCount}
                      {r.newVideoCount > 0 && <span className="ml-1 text-xs text-gain">+{r.newVideoCount}</span>}
                    </td>
                    <td className="table-cell text-right">{r.channelCount}</td>
                    <td className="table-cell text-muted">{r.lastPublishedAt ? formatAgo(r.lastPublishedAt) : <Missing label="Date de publication inconnue" />}</td>
                    <td className="table-cell">
                      <SaveButton productId={r.product.id} saved={savedIds.has(r.product.id)} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Cartes (téléphone) */}
          <ul className="space-y-3 md:hidden">
            {shown.map((r, i) => (
              <li key={r.product.id} className="card p-4">
                <div className="flex gap-3">
                  <ProductThumb src={r.product.image_url} merchant={r.product.merchant} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/produits/${r.product.id}?periode=${filters.period}`} className="line-clamp-2 font-medium hover:underline">
                      <span className="text-muted">{i + 1}. </span>
                      {r.product.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      {[
                        r.product.merchant,
                        r.product.marketplace_category ?? r.product.category,
                        priceOrNull(r.product.price, r.product.currency),
                        r.product.sales_rank !== null ? `n° ${formatNumber(r.product.sales_rank)} des ventes` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <Rating value={r.product.rating} count={r.product.reviews_count} />
                  </div>
                  <SaveButton productId={r.product.id} saved={savedIds.has(r.product.id)} compact />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-surface p-2">
                    <dt className="text-[11px] text-muted">Vues {periodLabel}</dt>
                    <dd className="font-semibold">{formatCompact(r.periodViews)}</dd>
                  </div>
                  <div className="rounded-lg bg-surface p-2">
                    <dt className="text-[11px] text-muted">Vidéos</dt>
                    <dd className="font-semibold">{r.videoCount}</dd>
                  </div>
                  <div className="rounded-lg bg-surface p-2">
                    <dt className="text-[11px] text-muted">Chaînes</dt>
                    <dd className="font-semibold">{r.channelCount}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          {ranked.length > shown.length && (
            <div className="mt-5 text-center">
              <Link href={hrefWith('/app/produits', searchParams, { limite: String(filters.limit + 50) })} className="btn-secondary" scroll={false}>
                Voir 50 produits de plus
              </Link>
            </div>
          )}
        </>
      )}
    </>
  );
}

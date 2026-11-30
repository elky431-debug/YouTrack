import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppearanceChart } from '@/components/charts/appearance-chart';
import { SaveButton } from '@/components/products/save-button';
import { FormatBadge } from '@/components/ui/format-badge';
import { Rating } from '@/components/ui/rating';
import { Stat } from '@/components/ui/stat';
import { ProductThumb, VideoThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { addDays, dayOf, parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import { formatCompact, formatDay, formatNumber, formatPrice } from '@/lib/format';
import { appearanceCurve, productVideos, productViewsPerDay, snapshotDays, viewsPerDay } from '@/lib/ranking';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const product = await getRepo().getProduct(params.id);
  return { title: product?.title ?? 'Produit' };
}

export default async function ProductPage({ params, searchParams }: { params: { id: string }; searchParams: { periode?: string } }) {
  const viewer = await requireSubscriber(`/app/produits/${params.id}`);
  const repo = getRepo();
  const product = await repo.getProduct(params.id);
  if (!product) notFound();
  // Fiche ouverte par un abonné : le produit Amazon passe dans la file d'enrichissement (une seule fois par produit).
  const awaitingAmazon = product.merchant === 'Amazon' && !product.enriched_at;
  if (awaitingAmazon && !product.enrich_requested_at) await repo.requestEnrichment(product.id, new Date().toISOString());
  const today = parisDay();
  const [catalog, saved] = await Promise.all([getCatalog(), repo.listSavedProducts(viewer.user.id)]);
  const items = productVideos(catalog, product.id);
  const history = await repo.listDailyViews({ videoIds: items.map((i) => i.video.id), sinceDay: addDays(today, -90) });
  const curve = appearanceCurve(items, history, today);
  const gain7 = items.reduce((s, i) => s + (i.video.views_gain_7d ?? 0), 0);
  const gain30 = items.reduce((s, i) => s + (i.video.views_gain_30d ?? 0), 0);
  const totalViews = items.reduce((s, i) => s + (i.video.views ?? 0), 0);
  const channels = new Set(items.map((i) => i.video.channel_id));
  const firstSeen = items.map((i) => dayOf(i.video.published_at) ?? dayOf(i.taggedSince)).filter((d): d is string => Boolean(d)).sort()[0] ?? null;
  const back = searchParams.periode === '30' ? '/app/produits?periode=30' : '/app/produits';
  const now = Date.now();
  const perDay = productViewsPerDay(items.map((i) => i.video), now);
  const showCurve = snapshotDays(history) >= 2;
  const category = product.marketplace_category ?? product.category;

  return (
    <>
      <Link href={back} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Produits gagnants
      </Link>
      <header className="card mb-5 flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <ProductThumb src={product.image_url} merchant={product.merchant} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-1">{[product.merchant, category].filter(Boolean).join(' · ') || 'Produit'}</p>
          <h1 className="text-xl font-bold sm:text-2xl">{product.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            {product.price !== null && <span className="text-lg font-semibold">{formatPrice(product.price, product.currency)}</span>}
            <Rating value={product.rating} count={product.reviews_count} size="md" />
          </div>
          {awaitingAmazon && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-info-soft px-2.5 py-0.5 text-xs font-medium text-info">
              Prix, note et classement Amazon en cours de récupération (moins d’une heure)
            </p>
          )}
          <p className="mt-1.5 text-xs text-muted">
            {product.enriched_at
              ? `Données ${product.merchant ?? 'du marchand'} du ${formatDay(product.enriched_at)}, mises à jour chaque semaine. `
              : product.price === null
                ? 'Prix à voir chez le marchand. '
                : ''}
            Commission fixée par le marchand.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-col">
          <SaveButton productId={product.id} saved={saved.some((s) => s.product_id === product.id)} />
          {product.url && (
            <a href={product.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary">
              Voir chez {product.merchant ?? 'le marchand'}
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Vues sur 7 jours" value={formatCompact(gain7)} />
        <Stat label="Vues sur 30 jours" value={formatCompact(gain30)} />
        <Stat label="Vues totales" value={formatCompact(totalViews)} />
        <Stat label="Vidéos qui le taguent" value={formatNumber(items.length)} hint={`${channels.size} chaîne${channels.size > 1 ? 's' : ''}`} />
        <Stat label="Première apparition" value={firstSeen ? formatDay(firstSeen) : null} />
        <Stat
          label="Classement des ventes Amazon"
          value={product.sales_rank !== null ? `n° ${formatNumber(product.sales_rank)}` : null}
          hint={product.marketplace_category ? `en ${product.marketplace_category} (Best Sellers Rank)` : 'Best Sellers Rank'}
        />
      </section>

      {showCurve ? (
        <section className="card mb-5 p-5">
          <h2 className="text-base font-semibold">Courbe d’apparition</h2>
          <p className="mb-4 text-sm text-muted">Nombre de vidéos qui taguent le produit et leurs vues cumulées, jour par jour (90 derniers jours au plus).</p>
          <AppearanceChart points={curve} />
        </section>
      ) : (
        perDay !== null && (
          <section className="card mb-5 flex flex-col gap-1 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold">Vues par jour</h2>
              <p className="text-sm text-muted">Vues de chaque vidéo divisées par les jours écoulés depuis sa publication, additionnées.</p>
            </div>
            <p className="text-3xl font-bold tracking-tight">
              ≈ {formatCompact(Math.round(perDay))}
              <span className="ml-1 text-base font-medium text-muted">vues / jour</span>
            </p>
          </section>
        )
      )}

      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 text-base font-semibold">Les vidéos qui le taguent</h2>
        <ul className="divide-y divide-line">
          {items.map(({ video, channel }) => (
            <li key={video.id} className="flex items-center gap-3 px-5 py-3">
              <VideoThumb videoId={video.id} isShort={video.is_short} />
              <div className="min-w-0 flex-1">
                <a href={video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-medium hover:underline">
                  {video.title}
                </a>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  {channel && (
                    <Link href={`/app/espion/${encodeURIComponent(channel.id)}`} className="font-medium text-fg hover:underline">
                      {channel.title}
                    </Link>
                  )}
                  {video.published_at && <span>{formatDay(video.published_at)}</span>}
                  <FormatBadge isShort={video.is_short} />
                </p>
              </div>
              {video.views !== null && (
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold">{formatCompact(video.views)} vues</p>
                  <p className="text-xs text-muted">
                    {showCurve && video.views_gain_7d
                      ? `+${formatCompact(video.views_gain_7d)} en 7 j`
                      : viewsPerDay(video, now) !== null
                        ? `≈ ${formatCompact(Math.round(viewsPerDay(video, now)!))} / jour`
                        : null}
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

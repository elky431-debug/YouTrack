import { ArrowLeft, ExternalLink, LoaderCircle, PackageSearch } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ScanPoller } from '@/components/spy/scan-poller';
import { SpyForm } from '@/components/spy/spy-form';
import { ProductFlagBadge } from '@/components/products/product-flags';
import { EmptyState } from '@/components/ui/empty-state';
import { FormatBadge } from '@/components/ui/format-badge';
import { Notice } from '@/components/ui/notice';
import { Rating } from '@/components/ui/rating';
import { Stat } from '@/components/ui/stat';
import { CardTitle } from '@/components/ui/surface';
import { ChannelAvatar, ProductThumb, VideoThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { toMarket } from '@/lib/markets';
import { channelSummary } from '@/lib/ranking';
import { getFlagRules, productFlags } from '@/lib/sensitive';
import { viewerContext } from '@/lib/viewer-i18n';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const channel = await getRepo().getChannel(decodeURIComponent(params.id));
  return { title: channel?.title ?? 'Tagtout' };
}

export default async function ChannelSpyPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const viewer = await requireSubscriber(`/app/espion/${params.id}`);
  const { m, f, locale } = viewerContext(viewer);
  const t = m.spy;
  const d = t.detail;
  const repo = getRepo();
  const channel = await repo.getChannel(id);
  if (!channel) {
    // Ancien lien en @pseudo : la chaîne a pris son identifiant UC… depuis.
    const renamed = id.startsWith('@') ? await repo.findChannelByHandle(id) : null;
    if (renamed) redirect(`/app/espion/${encodeURIComponent(renamed.id)}`);
    notFound();
  }
  const [catalog, flagRules] = await Promise.all([repo.loadCatalog({ channelIds: [channel.id] }), getFlagRules(repo)]);
  const market = toMarket(channel.market);
  const summary = channelSummary(catalog, channel.id);
  const running = channel.last_run_status === 'en_cours';
  const failed = channel.last_run_status === 'echec';
  const fmt = { short: m.common.short, long: m.common.long };

  return (
    <>
      <Link href="/app/espion" className="-ml-2 mb-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-muted transition-colors hover:bg-fg/5 hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {d.back}
      </Link>
      <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-line bg-bg p-6 sm:flex-row sm:items-center">
        <ChannelAvatar src={channel.thumbnail_url} title={channel.title} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-1.5">{channel.watched ? d.watched : d.spied}</p>
          <h1 className="truncate text-2xl font-bold tracking-tight">{channel.title}</h1>
          <p className="mt-0.5 text-sm text-muted">
            {[channel.handle, channel.subscribers !== null ? m.common.subscribers(f.number(channel.subscribers)) : null, channel.last_scraped_at ? d.analysed(f.ago(channel.last_scraped_at)) : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <a href={channel.url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
          {d.open}
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </header>

      {running && (
        <div className="mb-6">
          <ScanPoller channelId={channel.id} />
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-bg p-5" role="status">
            <LoaderCircle className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
            <div>
              <p className="font-semibold">{d.running}</p>
              <p className="text-sm text-muted">{d.runningText}</p>
            </div>
          </div>
        </div>
      )}
      {failed && (
        <div className="mb-6 space-y-3">
          <Notice tone="error">{d.failed}</Notice>
          <SpyForm defaultUrl={channel.url} labels={{ label: t.label, placeholder: t.placeholder, submit: t.relaunch, analysing: t.analysing }} />
        </div>
      )}

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={d.videos} value={f.number(summary.videos.length)} />
        <Stat label={d.products} value={f.number(summary.products.length)} />
        <Stat label={d.views} value={f.compact(summary.totalViews)} />
        <Stat label={d.shorts} value={f.number(summary.videos.filter((v) => v.video.is_short).length)} hint={d.shortsHint(summary.videos.length)} />
      </section>

      {summary.products.length === 0 ? (
        !running && (
          <EmptyState icon={PackageSearch} title={d.emptyTitle}>
            {d.emptyText}
          </EmptyState>
        )
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <section className="overflow-hidden rounded-2xl border border-line bg-bg">
            <CardTitle>{d.productsTitle}</CardTitle>
            <ul className="divide-y divide-line">
              {summary.products.map((p) => (
                <li key={p.product.id} className="flex items-center gap-3 px-5 py-3">
                  <ProductThumb src={p.product.image_url} merchant={p.product.merchant} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/produits/${p.product.id}`} className="line-clamp-2 text-sm font-semibold hover:underline">
                      {p.product.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      {[p.product.merchant, f.priceOrNull(p.product.price, p.product.currency), m.common.videos(p.videos.length), p.lastPublishedAt ? d.lastOne(f.ago(p.lastPublishedAt)) : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Rating value={p.product.rating} count={p.product.reviews_count} locale={locale} />
                      <ProductFlagBadge flags={productFlags(p.product, market, flagRules)} market={market} m={m} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold">{f.compact(p.totalViews)}</p>
                    <p className="text-xs text-muted">{m.common.views}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="overflow-hidden rounded-2xl border border-line bg-bg">
            <CardTitle>{d.videosTitle}</CardTitle>
            <ul className="divide-y divide-line">
              {summary.videos.map(({ video, products }) => (
                <li key={video.id} className="px-5 py-3">
                  <div className="flex items-start gap-3">
                    <VideoThumb videoId={video.id} isShort={video.is_short} />
                    <div className="min-w-0 flex-1">
                      <a href={video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-semibold hover:underline">
                        {video.title}
                      </a>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {video.published_at && <span>{f.day(video.published_at)}</span>}
                        {video.views !== null && <span>{m.product.viewsCount(f.compact(video.views))}</span>}
                        <FormatBadge isShort={video.is_short} labels={fmt} />
                      </p>
                      <p className="mt-1.5 flex flex-wrap gap-1.5">
                        {products.map((p) => (
                          <Link key={p.id} href={`/app/produits/${p.id}`} className="chip max-w-full truncate hover:text-fg">
                            {p.title}
                          </Link>
                        ))}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}

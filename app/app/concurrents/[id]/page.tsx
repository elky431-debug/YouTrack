import { ArrowLeft, ExternalLink, PackagePlus, PackageSearch, PlaySquare } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Progression } from '@/components/competitors/progression';
import { WatchButton } from '@/components/competitors/watch-button';
import { ProductFlagBadge } from '@/components/products/product-flags';
import { EmptyState } from '@/components/ui/empty-state';
import { FormatBadge } from '@/components/ui/format-badge';
import { Notice } from '@/components/ui/notice';
import { Rating } from '@/components/ui/rating';
import { Stat } from '@/components/ui/stat';
import { CardTitle } from '@/components/ui/surface';
import { ChannelAvatar, ProductThumb, VideoThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { competitorDetail, isNiche, type CompetitorProduct } from '@/lib/competitors';
import { getRepo } from '@/lib/db';
import type { Formatters } from '@/lib/format';
import type { Messages } from '@/lib/i18n';
import type { Locale } from '@/lib/db/types';
import { toMarket, type Market } from '@/lib/markets';
import { getFlagRules, productFlags, type FlagRules } from '@/lib/sensitive';
import { viewerContext } from '@/lib/viewer-i18n';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const channel = await getRepo().getChannel(decodeURIComponent(params.id));
  return { title: channel?.title ?? 'Tagtout' };
}

function ProductList({ items, m, f, locale, market, flagRules }: { items: CompetitorProduct[]; m: Messages; f: Formatters; locale: Locale; market: Market; flagRules: FlagRules }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((p) => (
        <li key={p.product.id} className="flex items-center gap-3 px-5 py-3">
          <ProductThumb src={p.product.image_url} merchant={p.product.merchant} size="sm" />
          <div className="min-w-0 flex-1">
            <Link href={`/app/produits/${p.product.id}`} className="line-clamp-2 text-sm font-semibold hover:underline">
              {p.product.title}
            </Link>
            <p className="mt-0.5 text-xs text-muted">
              {[
                p.product.merchant,
                p.product.category ? (m.categories[p.product.category] ?? p.product.category) : null,
                f.priceOrNull(p.product.price, p.product.currency),
                m.common.videos(p.videos),
                p.lastPublishedAt ? m.spy.detail.lastOne(f.ago(p.lastPublishedAt)) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <Rating value={p.product.rating} count={p.product.reviews_count} locale={locale} />
              <ProductFlagBadge flags={productFlags(p.product, market, flagRules)} market={market} m={m} />
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-bold">{f.compact(p.views)}</p>
            <p className="text-xs text-muted">{m.common.views}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function CompetitorPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const viewer = await requireSubscriber(`/app/concurrents/${params.id}`);
  const { m, f, locale } = viewerContext(viewer);
  const t = m.competitors;
  const d = t.detail;
  const repo = getRepo();
  const channel = await repo.getChannel(id);
  if (!channel) {
    const renamed = id.startsWith('@') ? await repo.findChannelByHandle(id) : null;
    if (renamed) redirect(`/app/concurrents/${encodeURIComponent(renamed.id)}`);
    notFound();
  }
  const [profile, watchedList, flagRules] = await Promise.all([repo.getCompetitorProfile(viewer.user.id), repo.listWatchedCompetitors(viewer.user.id), getFlagRules(repo)]);
  const market = toMarket(channel.market);
  const niche = isNiche(profile?.niche) ? profile.niche : null;
  const nicheLabel = niche ? (m.categories[niche] ?? niche) : '';
  const myChannelId = profile?.channel_id ?? null;
  const catalog = await repo.loadCatalog({ channelIds: myChannelId && myChannelId !== channel.id ? [channel.id, myChannelId] : [channel.id] });
  const detail = competitorDetail(catalog, channel.id, { niche, myChannelId: myChannelId === channel.id ? null : myChannelId });
  const watched = watchedList.some((w) => w.channel_id === channel.id);
  // Nouveautés de ce concurrent vues en ouvrant sa fiche.
  if (watched) await repo.markCompetitorsSeen(viewer.user.id, new Date().toISOString(), channel.id);
  const nicheCount = detail.products.filter((p) => p.inNiche).length;
  const videoCount = catalog.videos.filter((v) => v.channel_id === channel.id && catalog.tags.some((tg) => tg.video_id === v.id)).length;
  const watchLabels = { watch: t.watch, watchShort: t.watchShort, unwatch: t.unwatch, adding: t.adding, stopping: t.stopping };
  const fmt = { short: m.common.short, long: m.common.long };

  return (
    <>
      <Link href="/app/concurrents" className="-ml-2 mb-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-muted transition-colors hover:bg-fg/5 hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {d.back}
      </Link>
      <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-line bg-bg p-6 sm:flex-row sm:items-center">
        <ChannelAvatar src={channel.thumbnail_url} title={channel.title} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-1.5">{niche ? `${d.eyebrow} · ${nicheLabel}` : d.eyebrow}</p>
          <h1 className="truncate text-2xl font-bold tracking-tight">{channel.title}</h1>
          <p className="mt-0.5 text-sm text-muted">{[channel.handle, channel.subscribers !== null ? m.common.subscribers(f.number(channel.subscribers)) : null].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <WatchButton channelId={channel.id} watched={watched} labels={watchLabels} />
          <a href={channel.url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            {m.common.youtube}
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </header>

      {watched && !channel.watched && (
        <div className="mb-6">
          <Notice tone="info">{d.notTracked}</Notice>
        </div>
      )}

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={d.views30} value={f.compact(detail.views30)} hint={d.views30Hint} />
        <Stat label={d.progression} value={detail.progression === null ? null : <Progression value={detail.progression} locale={locale} newLabel={t.nouveau} />} hint={d.progressionHint} />
        <Stat label={d.products} value={f.number(detail.products.length)} hint={niche ? d.productsHint(nicheCount, nicheLabel) : undefined} />
        <Stat label={d.videos} value={f.number(videoCount)} />
      </section>

      {detail.products.length === 0 ? (
        <EmptyState icon={PackageSearch} title={d.emptyTitle}>
          {d.emptyText}
        </EmptyState>
      ) : (
        <>
          <section className="mb-6 overflow-hidden rounded-2xl border border-accent bg-bg ring-1 ring-accent" aria-labelledby="manquants">
            <div className="border-b border-line bg-accent-light/60 px-5 py-4">
              <h2 id="manquants" className="flex items-center gap-2 text-base font-bold">
                <PackagePlus className="h-5 w-5 text-accent" aria-hidden="true" />
                {d.missingTitle}
              </h2>
              {detail.missing === null && (
                <p className="mt-1 text-sm text-fg/80">
                  {myChannelId ? (
                    <>
                      {d.notInBase}
                      <Link href="/app/espion" className="font-semibold underline">
                        {t.spyLink}
                      </Link>
                      {d.notInBaseEnd}
                    </>
                  ) : (
                    <>
                      <Link href="/app/concurrents?modifier=1" className="font-semibold underline">
                        {d.giveChannel}
                      </Link>
                      {d.giveChannelEnd}
                    </>
                  )}
                </p>
              )}
            </div>
            {(detail.missing ?? detail.products).length ? (
              <ProductList items={detail.missing ?? detail.products} m={m} f={f} locale={locale} market={market} flagRules={flagRules} />
            ) : (
              <p className="px-5 py-4 text-sm text-muted">{d.allTagged}</p>
            )}
          </section>

          <section className="mb-6 overflow-hidden rounded-2xl border border-line bg-bg" aria-labelledby="top-videos">
            <CardTitle id="top-videos" icon={<PlaySquare className="h-5 w-5 text-muted" aria-hidden="true" />}>
              {d.topVideos}
            </CardTitle>
            <ul className="divide-y divide-line">
              {detail.topVideos.map(({ video, products }) => (
                <li key={video.id} className="flex items-start gap-3 px-5 py-3">
                  <VideoThumb videoId={video.id} isShort={video.is_short} />
                  <div className="min-w-0 flex-1">
                    <a href={video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-semibold hover:underline">
                      {video.title}
                    </a>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                      {video.published_at && <span>{f.day(video.published_at)}</span>}
                      {video.views !== null && <span>{m.product.viewsCount(f.compact(video.views))}</span>}
                      {(video.views_gain_30d ?? 0) > 0 && <span>{d.in30(f.compact(video.views_gain_30d))}</span>}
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
                </li>
              ))}
            </ul>
          </section>

          {detail.missing !== null && detail.missing.length < detail.products.length && (
            <section className="overflow-hidden rounded-2xl border border-line bg-bg" aria-labelledby="tous">
              <CardTitle id="tous">{d.allProducts(detail.products.length)}</CardTitle>
              <ProductList items={detail.products} m={m} f={f} locale={locale} market={market} flagRules={flagRules} />
            </section>
          )}
        </>
      )}
    </>
  );
}

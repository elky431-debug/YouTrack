import { ArrowLeft, ExternalLink, PackagePlus, PackageSearch, PlaySquare } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Progression } from '@/components/competitors/progression';
import { WatchButton } from '@/components/competitors/watch-button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormatBadge } from '@/components/ui/format-badge';
import { Notice } from '@/components/ui/notice';
import { Rating } from '@/components/ui/rating';
import { Stat } from '@/components/ui/stat';
import { ChannelAvatar, ProductThumb, VideoThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { competitorDetail, isNiche, type CompetitorProduct } from '@/lib/competitors';
import { getRepo } from '@/lib/db';
import { formatAgo, formatCompact, formatDay, formatNumber, priceOrNull } from '@/lib/format';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const channel = await getRepo().getChannel(decodeURIComponent(params.id));
  return { title: channel ? `Concurrent · ${channel.title}` : 'Mes concurrents' };
}

function ProductList({ items }: { items: CompetitorProduct[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((p) => (
        <li key={p.product.id} className="flex items-center gap-3 px-5 py-3">
          <ProductThumb src={p.product.image_url} merchant={p.product.merchant} size="sm" />
          <div className="min-w-0 flex-1">
            <Link href={`/app/produits/${p.product.id}`} className="line-clamp-2 text-sm font-medium hover:underline">
              {p.product.title}
            </Link>
            <p className="mt-0.5 text-xs text-muted">
              {[
                p.product.merchant,
                p.product.category,
                priceOrNull(p.product.price, p.product.currency),
                `${p.videos} vidéo${p.videos > 1 ? 's' : ''}`,
                p.lastPublishedAt ? `dernière ${formatAgo(p.lastPublishedAt)}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <Rating value={p.product.rating} count={p.product.reviews_count} />
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-semibold tabular-nums">{formatCompact(p.views)}</p>
            <p className="text-xs text-muted">vues</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function CompetitorPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const viewer = await requireSubscriber(`/app/concurrents/${params.id}`);
  const repo = getRepo();
  const channel = await repo.getChannel(id);
  if (!channel) {
    const renamed = id.startsWith('@') ? await repo.findChannelByHandle(id) : null;
    if (renamed) redirect(`/app/concurrents/${encodeURIComponent(renamed.id)}`);
    notFound();
  }
  const [profile, watchedList] = await Promise.all([repo.getCompetitorProfile(viewer.user.id), repo.listWatchedCompetitors(viewer.user.id)]);
  const niche = isNiche(profile?.niche) ? profile.niche : null;
  const myChannelId = profile?.channel_id ?? null;
  const catalog = await repo.loadCatalog({ channelIds: myChannelId && myChannelId !== channel.id ? [channel.id, myChannelId] : [channel.id] });
  const detail = competitorDetail(catalog, channel.id, { niche, myChannelId: myChannelId === channel.id ? null : myChannelId });
  const watched = watchedList.some((w) => w.channel_id === channel.id);
  // Nouveautés de ce concurrent vues en ouvrant sa fiche.
  if (watched) await repo.markCompetitorsSeen(viewer.user.id, new Date().toISOString(), channel.id);
  const nicheCount = detail.products.filter((p) => p.inNiche).length;

  return (
    <>
      <Link href="/app/concurrents" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Mes concurrents
      </Link>
      <header className="card mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <ChannelAvatar src={channel.thumbnail_url} title={channel.title} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-1">{niche ? `Concurrent · ${niche}` : 'Concurrent'}</p>
          <h1 className="truncate text-2xl font-bold">{channel.title}</h1>
          <p className="mt-0.5 text-sm text-muted">
            {[channel.handle, channel.subscribers !== null ? `${formatNumber(channel.subscribers)} abonnés` : null].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <WatchButton channelId={channel.id} watched={watched} />
          <a href={channel.url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            YouTube
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </header>

      {watched && !channel.watched && (
        <div className="mb-5">
          <Notice tone="info">
            Tagtout ne relève pas encore cette chaîne chaque jour : ta demande a été transmise. Les alertes arrivent dès qu’elle est relevée, ou quand
            quelqu’un l’analyse avec l’espion.
          </Notice>
        </div>
      )}

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Vues sur 30 jours" value={formatCompact(detail.views30)} hint="vidéos avec produits" />
        <Stat label="Progression" value={detail.progression === null ? null : <Progression value={detail.progression} />} hint="7 derniers jours" />
        <Stat label="Produits tagués" value={formatNumber(detail.products.length)} hint={niche ? `dont ${nicheCount} ${niche}` : undefined} />
        <Stat label="Vidéos avec produits" value={formatNumber(catalog.videos.filter((v) => v.channel_id === channel.id && catalog.tags.some((t) => t.video_id === v.id)).length)} />
      </section>

      {detail.products.length === 0 ? (
        <EmptyState icon={PackageSearch} title="Aucun produit tagué dans la base">
          Cette chaîne n’a pas encore de vidéo avec produits relevée par Tagtout.
        </EmptyState>
      ) : (
        <>
          <section className="card mb-5 overflow-hidden border-accent/30" aria-labelledby="manquants">
            <div className="border-b border-line bg-accent-soft/40 px-5 py-4">
              <h2 id="manquants" className="flex items-center gap-2 text-base font-semibold">
                <PackagePlus className="h-5 w-5 text-accent" aria-hidden="true" />
                Produits qu’il tague et que tu ne tagues pas encore
              </h2>
              {detail.missing === null && (
                <p className="mt-1 text-sm text-muted">
                  {myChannelId ? (
                    <>
                      Ta chaîne n’est pas encore dans la base : analyse-la avec l’
                      <Link href="/app/espion" className="underline">
                        espion de chaînes
                      </Link>{' '}
                      pour retirer de cette liste les produits que tu tagues déjà.
                    </>
                  ) : (
                    <>
                      <Link href="/app/concurrents?modifier=1" className="underline">
                        Renseigne ta chaîne
                      </Link>{' '}
                      pour retirer de cette liste les produits que tu tagues déjà.
                    </>
                  )}
                </p>
              )}
            </div>
            {(detail.missing ?? detail.products).length ? (
              <ProductList items={detail.missing ?? detail.products} />
            ) : (
              <p className="px-5 py-4 text-sm text-muted">Tu tagues déjà tous ses produits.</p>
            )}
          </section>

          <section className="card mb-5 overflow-hidden" aria-labelledby="top-videos">
            <h2 id="top-videos" className="flex items-center gap-2 border-b border-line px-5 py-4 text-base font-semibold">
              <PlaySquare className="h-5 w-5 text-muted" aria-hidden="true" />
              Ses meilleures vidéos avec produits
            </h2>
            <ul className="divide-y divide-line">
              {detail.topVideos.map(({ video, products }) => (
                <li key={video.id} className="flex items-start gap-3 px-5 py-3">
                  <VideoThumb videoId={video.id} isShort={video.is_short} />
                  <div className="min-w-0 flex-1">
                    <a href={video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-medium hover:underline">
                      {video.title}
                    </a>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                      {video.published_at && <span>{formatDay(video.published_at)}</span>}
                      {video.views !== null && <span>{formatCompact(video.views)} vues</span>}
                      {(video.views_gain_30d ?? 0) > 0 && <span>+{formatCompact(video.views_gain_30d)} en 30 j</span>}
                      <FormatBadge isShort={video.is_short} />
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
            <section className="card overflow-hidden" aria-labelledby="tous">
              <h2 id="tous" className="border-b border-line px-5 py-4 text-base font-semibold">
                Tous ses produits tagués ({detail.products.length})
              </h2>
              <ProductList items={detail.products} />
            </section>
          )}
        </>
      )}
    </>
  );
}

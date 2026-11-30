import { ArrowLeft, ExternalLink, LoaderCircle, PackageSearch } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ScanPoller } from '@/components/spy/scan-poller';
import { SpyForm } from '@/components/spy/spy-form';
import { EmptyState } from '@/components/ui/empty-state';
import { FormatBadge } from '@/components/ui/format-badge';
import { Notice } from '@/components/ui/notice';
import { Stat } from '@/components/ui/stat';
import { ChannelAvatar, ProductThumb, VideoThumb } from '@/components/ui/thumb';
import { Rating } from '@/components/ui/rating';
import { requireSubscriber } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { formatAgo, formatCompact, formatDay, formatNumber, priceOrNull } from '@/lib/format';
import { channelSummary } from '@/lib/ranking';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const channel = await getRepo().getChannel(decodeURIComponent(params.id));
  return { title: channel ? `Espion · ${channel.title}` : 'Espion de chaînes' };
}

export default async function ChannelSpyPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  await requireSubscriber(`/app/espion/${params.id}`);
  const repo = getRepo();
  const channel = await repo.getChannel(id);
  if (!channel) {
    // Ancien lien en @pseudo : la chaîne a pris son identifiant UC… depuis.
    const renamed = id.startsWith('@') ? await repo.findChannelByHandle(id) : null;
    if (renamed) redirect(`/app/espion/${encodeURIComponent(renamed.id)}`);
    notFound();
  }
  const catalog = await repo.loadCatalog({ channelIds: [channel.id] });
  const summary = channelSummary(catalog, channel.id);
  const running = channel.last_run_status === 'en_cours';
  const failed = channel.last_run_status === 'echec';

  return (
    <>
      <Link href="/app/espion" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Espion de chaînes
      </Link>
      <header className="card mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <ChannelAvatar src={channel.thumbnail_url} title={channel.title} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-1">{channel.watched ? 'Chaîne surveillée chaque jour' : 'Chaîne espionnée'}</p>
          <h1 className="truncate text-2xl font-bold">{channel.title}</h1>
          <p className="mt-0.5 text-sm text-muted">
            {[channel.handle, channel.subscribers !== null ? `${formatNumber(channel.subscribers)} abonnés` : null, channel.last_scraped_at ? `analysée ${formatAgo(channel.last_scraped_at)}` : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <a href={channel.url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
          Ouvrir sur YouTube
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </header>

      {running && (
        <div className="mb-5">
          <ScanPoller channelId={channel.id} />
          <div className="card flex items-center gap-3 p-5" role="status">
            <LoaderCircle className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
            <div>
              <p className="font-medium">Analyse des vidéos en cours…</p>
              <p className="text-sm text-muted">Tagtout lit les produits tagués sur les nouvelles vidéos parmi les 10 dernières. Ça prend en général une à trois minutes ; la page se met à jour toute seule.</p>
            </div>
          </div>
        </div>
      )}
      {failed && (
        <div className="mb-5 space-y-3">
          <Notice tone="error">La dernière analyse de cette chaîne a échoué. Relance-la :</Notice>
          <SpyForm defaultUrl={channel.url} label="Relancer l’analyse" />
        </div>
      )}

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Vidéos avec produits" value={formatNumber(summary.videos.length)} />
        <Stat label="Produits tagués" value={formatNumber(summary.products.length)} />
        <Stat label="Vues de ces vidéos" value={formatCompact(summary.totalViews)} />
        <Stat label="Shorts" value={formatNumber(summary.videos.filter((v) => v.video.is_short).length)} hint={`sur ${summary.videos.length} vidéos`} />
      </section>

      {summary.products.length === 0 ? (
        !running && (
          <EmptyState icon={PackageSearch} title="Aucun produit tagué trouvé">
            Cette chaîne ne tague pas de produits YouTube Shopping sur ses dernières vidéos, ou elle n’est pas encore dans le programme.
          </EmptyState>
        )
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <section className="card overflow-hidden">
            <h2 className="border-b border-line px-5 py-4 text-base font-semibold">Produits tagués</h2>
            <ul className="divide-y divide-line">
              {summary.products.map((p) => (
                <li key={p.product.id} className="flex items-center gap-3 px-5 py-3">
                  <ProductThumb src={p.product.image_url} merchant={p.product.merchant} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/produits/${p.product.id}`} className="line-clamp-2 text-sm font-medium hover:underline">
                      {p.product.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      {[
                        p.product.merchant,
                        priceOrNull(p.product.price, p.product.currency),
                        `${p.videos.length} vidéo${p.videos.length > 1 ? 's' : ''}`,
                        p.lastPublishedAt ? `dernière ${formatAgo(p.lastPublishedAt)}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <Rating value={p.product.rating} count={p.product.reviews_count} />
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold">{formatCompact(p.totalViews)}</p>
                    <p className="text-xs text-muted">vues</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="card overflow-hidden">
            <h2 className="border-b border-line px-5 py-4 text-base font-semibold">Vidéos et leurs produits</h2>
            <ul className="divide-y divide-line">
              {summary.videos.map(({ video, products }) => (
                <li key={video.id} className="px-5 py-3">
                  <div className="flex items-start gap-3">
                    <VideoThumb videoId={video.id} isShort={video.is_short} />
                    <div className="min-w-0 flex-1">
                      <a href={video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-medium hover:underline">
                        {video.title}
                      </a>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {video.published_at && <span>{formatDay(video.published_at)}</span>}
                        {video.views !== null && <span>{formatCompact(video.views)} vues</span>}
                        <FormatBadge isShort={video.is_short} />
                      </p>
                      <p className="mt-1.5 flex flex-wrap gap-1.5">
                        {products.map((p) => (
                          <Link key={p.id} href={`/app/produits/${p.id}`} className="chip max-w-full truncate hover:border-line-strong hover:text-fg">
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

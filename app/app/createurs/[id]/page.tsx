import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddToList } from '@/components/brand/add-to-list';
import { Progression } from '@/components/competitors/progression';
import { FormatBadge } from '@/components/ui/format-badge';
import { LockedFeature } from '@/components/ui/locked-feature';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { CardTitle } from '@/components/ui/surface';
import { ChannelAvatar, ProductThumb, VideoThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { buildCreatorRows } from '@/lib/creators';
import { getRepo } from '@/lib/db';
import { channelSummary } from '@/lib/ranking';
import { viewerContext } from '@/lib/viewer-i18n';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const channel = await getRepo().getChannel(decodeURIComponent(params.id));
  return { title: channel?.title ?? 'Tagtout' };
}

/** Fiche créateur (offre Marque) : statistiques publiques, marchands, produits, vidéos ; lien public de la chaîne seulement. */
export default async function CreatorPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const viewer = await requireSubscriber(`/app/createurs/${params.id}`);
  const { m, f, locale } = viewerContext(viewer);
  const t = m.creators;
  const p = t.profile;
  if (!viewer.limits.creatorSearch) {
    return (
      <>
        <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />
        <LockedFeature text={t.locked} cta={m.pricing.upgrade(m.pricing.plans.marque.name)} />
      </>
    );
  }
  const repo = getRepo();
  const [catalog, lists] = await Promise.all([getCatalog(viewer.market), repo.listCreatorLists(viewer.user.id)]);
  const row = buildCreatorRows(catalog).find((r) => r.channel.id === id);
  if (!row) notFound();
  const summary = channelSummary(catalog, id);
  const fmt = { short: m.common.short, long: m.common.long };
  const inLists = lists.filter((l) => l.items.some((i) => i.channel_id === id)).map((l) => l.name);

  return (
    <>
      <Link href="/app/createurs" className="-ml-2 mb-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-muted transition-colors hover:bg-fg/5 hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {p.back}
      </Link>
      <header className="mb-6 flex flex-col gap-5 rounded-2xl border border-line bg-bg p-6 sm:flex-row sm:items-center">
        <ChannelAvatar src={row.channel.thumbnail_url} title={row.channel.title} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-2">{[row.niche ? (m.categories[row.niche] ?? row.niche) : null, row.channel.country].filter(Boolean).join(' · ') || t.eyebrow}</p>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{row.channel.title}</h1>
          {row.channel.handle && <p className="text-sm text-muted">{row.channel.handle}</p>}
          {inLists.length > 0 && <p className="mt-1 text-xs text-muted">{inLists.join(' · ')}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <a href={row.channel.url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            {p.youtube}
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
          <AddToList channelId={row.channel.id} lists={lists.map((l) => ({ id: l.id, name: l.name }))} back={`/app/createurs/${encodeURIComponent(id)}`} labels={{ addToList: t.addToList, add: t.add, noList: t.noList }} />
        </div>
      </header>
      <p className="mb-6 text-xs text-muted">{p.publicOnly}</p>

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label={p.stats.subscribers} value={row.channel.subscribers !== null ? f.compact(row.channel.subscribers) : null} />
        <Stat label={p.stats.videos} value={f.number(row.videos)} />
        <Stat label={p.stats.avgViews} value={row.avgViews !== null ? f.compact(row.avgViews) : null} />
        <Stat label={p.stats.products} value={f.number(row.products)} />
        <Stat label={p.stats.views30} value={f.compact(row.views30)} />
        <Stat label={p.stats.progression} value={row.progression !== null ? <Progression value={row.progression} locale={locale} newLabel={m.progression.nouveau} /> : null} />
      </section>

      {row.merchants.length > 0 && (
        <p className="mb-6 text-sm">
          <span className="font-semibold">{p.merchants} : </span>
          <span className="text-muted">{row.merchants.join(', ')}</span>
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-line bg-bg">
          <CardTitle>{p.topProducts}</CardTitle>
          <ul className="divide-y divide-line">
            {summary.products.slice(0, 12).map((x) => (
              <li key={x.product.id} className="flex items-center gap-3 px-5 py-3">
                <ProductThumb src={x.product.image_url} merchant={x.product.merchant} size="sm" />
                <Link href={`/app/produits/${x.product.id}`} className="line-clamp-2 flex-1 text-sm font-semibold hover:underline">
                  {x.product.title}
                </Link>
                <span className="shrink-0 text-sm font-bold">{f.compact(x.totalViews)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="overflow-hidden rounded-2xl border border-line bg-bg">
          <CardTitle>{p.videos}</CardTitle>
          <ul className="divide-y divide-line">
            {summary.videos.slice(0, 12).map(({ video }) => (
              <li key={video.id} className="flex items-center gap-3 px-5 py-3">
                <VideoThumb videoId={video.id} isShort={video.is_short} />
                <div className="min-w-0 flex-1">
                  <a href={video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-semibold hover:underline">
                    {video.title}
                  </a>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {video.published_at && <span>{f.day(video.published_at)}</span>}
                    <FormatBadge isShort={video.is_short} labels={fmt} />
                  </p>
                </div>
                {video.views !== null && <span className="shrink-0 text-sm font-bold">{f.compact(video.views)}</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

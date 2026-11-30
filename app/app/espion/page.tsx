import { ChevronRight, Radar } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SpyForm } from '@/components/spy/spy-form';
import { PageHeader } from '@/components/ui/page-header';
import { CardTitle } from '@/components/ui/surface';
import { ChannelAvatar } from '@/components/ui/thumb';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import type { Catalog, Channel } from '@/lib/db/types';
import type { Formatters } from '@/lib/format';
import { messages, type Messages } from '@/lib/i18n';
import { SPY_DAILY_LIMIT } from '@/lib/jobs/spy';
import { viewerContext } from '@/lib/viewer-i18n';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').nav.spy };
}

function productCounts(catalog: Catalog): Map<string, number> {
  const channelOf = new Map(catalog.videos.map((v) => [v.id, v.channel_id]));
  const sets = new Map<string, Set<string>>();
  for (const t of catalog.tags) {
    const c = channelOf.get(t.video_id);
    if (!c) continue;
    const s = sets.get(c) ?? new Set<string>();
    s.add(t.product_id);
    sets.set(c, s);
  }
  return new Map([...sets.entries()].map(([k, v]) => [k, v.size]));
}

function ChannelRow({ channel, products, m, f }: { channel: Channel; products: number; m: Messages; f: Formatters }) {
  return (
    <li>
      <Link href={`/app/espion/${encodeURIComponent(channel.id)}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface">
        <ChannelAvatar src={channel.thumbnail_url} title={channel.title} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{channel.title}</span>
          <span className="block truncate text-xs text-muted">
            {[channel.handle, channel.subscribers !== null ? m.common.subscribers(f.compact(channel.subscribers)) : null, m.spy.rowProducts(products)].filter(Boolean).join(' · ')}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
      </Link>
    </li>
  );
}

export default async function SpyPage() {
  const viewer = await requireSubscriber('/app/espion');
  const { m, f, market } = viewerContext(viewer);
  const t = m.spy;
  const repo = getRepo();
  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const [catalog, recentScans, allScans, spiedChannels] = await Promise.all([
    getCatalog(market),
    repo.listChannelScans(viewer.user.id, since),
    repo.listChannelScans(viewer.user.id, '1970-01-01'),
    repo.listChannels(),
  ]);
  const counts = productCounts(catalog);
  const byId = new Map(spiedChannels.map((c) => [c.id, c]));
  const mine = [...new Set([...allScans].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((s) => s.channel_id))]
    .map((id) => byId.get(id))
    .filter((c): c is Channel => Boolean(c))
    .slice(0, 12);
  const watched = catalog.channels.filter((c) => c.watched).sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  const left = Math.max(0, SPY_DAILY_LIMIT - recentScans.length);

  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />
      <section className="mb-6 rounded-2xl border border-line bg-bg p-6">
        <SpyForm labels={{ label: t.label, placeholder: t.placeholder, submit: t.submit, analysing: t.analysing }} />
        <p className="mt-3 text-xs text-muted">{t.help(left, SPY_DAILY_LIMIT)}</p>
      </section>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-line bg-bg">
          <CardTitle>{t.mine}</CardTitle>
          {mine.length ? (
            <ul className="divide-y divide-line">
              {mine.map((c) => (
                <ChannelRow key={c.id} channel={c} products={counts.get(c.id) ?? 0} m={m} f={f} />
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-muted">{t.mineEmpty}</p>
          )}
        </section>
        <section className="overflow-hidden rounded-2xl border border-line bg-bg">
          <CardTitle icon={<Radar className="h-4 w-4 text-accent" aria-hidden="true" />} action={<span className="text-xs font-normal text-muted">{t.watchedCount(watched.length)}</span>}>
            {t.watched}
          </CardTitle>
          {watched.length ? (
            <ul className="max-h-[480px] divide-y divide-line overflow-y-auto">
              {watched.map((c) => (
                <ChannelRow key={c.id} channel={c} products={counts.get(c.id) ?? 0} m={m} f={f} />
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-muted">{t.watchedEmpty}</p>
          )}
          {watched.length > 0 && (
            <p className="border-t border-line bg-surface px-5 py-2.5 text-xs text-muted">
              {t.dailyRefresh}
              {watched[0].last_scraped_at ? t.lastRefresh(f.ago(watched[0].last_scraped_at)) : ''}
            </p>
          )}
        </section>
      </div>
    </>
  );
}

import { ChevronRight, Radar } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SpyForm } from '@/components/spy/spy-form';
import { PageHeader } from '@/components/ui/page-header';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import type { Catalog, Channel } from '@/lib/db/types';
import { formatAgo, formatCompact } from '@/lib/format';
import { SPY_DAILY_LIMIT } from '@/lib/jobs/spy';

export const metadata: Metadata = { title: 'Espion de chaînes' };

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

function ChannelRow({ channel, products }: { channel: Channel; products: number }) {
  return (
    <li>
      <Link href={`/app/espion/${encodeURIComponent(channel.id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface">
        <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-surface text-sm font-semibold text-muted">
          {channel.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={channel.thumbnail_url} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            channel.title.charAt(0).toUpperCase()
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{channel.title}</span>
          <span className="block truncate text-xs text-muted">
            {[channel.handle, channel.subscribers !== null ? `${formatCompact(channel.subscribers)} abonnés` : null, `${products} produit${products > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
      </Link>
    </li>
  );
}

export default async function SpyPage() {
  const viewer = await requireSubscriber('/app/espion');
  const repo = getRepo();
  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const [catalog, recentScans, allScans] = await Promise.all([getCatalog(), repo.listChannelScans(viewer.user.id, since), repo.listChannelScans(viewer.user.id, '1970-01-01')]);
  const counts = productCounts(catalog);
  const byId = new Map(catalog.channels.map((c) => [c.id, c]));
  const mine = [...new Set([...allScans].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((s) => s.channel_id))]
    .map((id) => byId.get(id))
    .filter((c): c is Channel => Boolean(c))
    .slice(0, 12);
  const watched = catalog.channels.filter((c) => c.watched).sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  const left = Math.max(0, SPY_DAILY_LIMIT - recentScans.length);

  return (
    <>
      <PageHeader
        eyebrow="Espion de chaînes"
        title="Ce que taguent tes concurrents"
        description="Colle le lien d’une chaîne YouTube : tu vois tous les produits qu’elle tague, avec les vues de chaque vidéo."
      />
      <section className="card mb-6 p-5">
        <SpyForm />
        <p className="mt-3 text-xs text-muted">
          Formats acceptés : youtube.com/@pseudo, youtube.com/channel/UC…, @pseudo. Une chaîne déjà analysée dans les 24 dernières heures s’affiche tout de
          suite. Nouvelles analyses restantes aujourd’hui : {left} sur {SPY_DAILY_LIMIT}.
        </p>
      </section>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Tes dernières chaînes espionnées</h2>
          {mine.length ? (
            <ul className="divide-y divide-line">
              {mine.map((c) => (
                <ChannelRow key={c.id} channel={c} products={counts.get(c.id) ?? 0} />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-muted">Aucune pour l’instant. Colle le lien d’une chaîne concurrente ci-dessus.</p>
          )}
        </section>
        <section className="card overflow-hidden">
          <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-semibold">
            <Radar className="h-4 w-4 text-accent" aria-hidden="true" />
            Chaînes surveillées par Tagtout
            <span className="ml-auto text-xs font-normal text-muted">{watched.length} chaînes</span>
          </h2>
          {watched.length ? (
            <ul className="max-h-[480px] divide-y divide-line overflow-y-auto">
              {watched.map((c) => (
                <ChannelRow key={c.id} channel={c} products={counts.get(c.id) ?? 0} />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-muted">La liste des chaînes surveillées est en cours de constitution.</p>
          )}
          {watched.length > 0 && <p className="border-t border-line px-4 py-2 text-xs text-muted">Relevées chaque jour · dernier relevé {formatAgo(watched[0].last_scraped_at)}</p>}
        </section>
      </div>
    </>
  );
}

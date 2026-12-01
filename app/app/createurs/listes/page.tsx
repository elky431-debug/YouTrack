import { ListChecks, Trash2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ExportButton } from '@/components/products/export-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LockedFeature } from '@/components/ui/locked-feature';
import { PageHeader } from '@/components/ui/page-header';
import { CardTitle } from '@/components/ui/surface';
import { ChannelAvatar } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import { viewerContext } from '@/lib/viewer-i18n';
import { createList, deleteList, setInList } from '../actions';

export const metadata: Metadata = { title: 'Listes' };

/** Listes de créateurs (offre Marque) : création, membres, export CSV. Chaînes publiques seulement. */
export default async function CreatorListsPage() {
  const viewer = await requireSubscriber('/app/createurs/listes');
  const { m, f } = viewerContext(viewer);
  const t = m.creators.listsPage;
  const header = <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />;
  if (!viewer.limits.creatorSearch) {
    return (
      <>
        {header}
        <LockedFeature text={m.creators.locked} cta={m.pricing.upgrade(m.pricing.plans.marque.name)} />
      </>
    );
  }
  const [lists, catalog] = await Promise.all([getRepo().listCreatorLists(viewer.user.id), getCatalog(viewer.market)]);
  const channelById = new Map(catalog.channels.map((c) => [c.id, c]));
  return (
    <>
      {header}
      <form action={createList} className="mb-6 flex flex-col gap-3 rounded-2xl border border-line bg-bg p-5 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="name" className="label">
            {t.name}
          </label>
          <input id="name" name="name" required maxLength={80} placeholder={t.namePlaceholder} className="field" />
        </div>
        <button className="btn-primary">{t.create}</button>
      </form>
      {lists.length === 0 ? (
        <EmptyState icon={ListChecks} title={t.empty}>
          <Link href="/app/createurs" className="underline">
            {m.creators.eyebrow}
          </Link>
        </EmptyState>
      ) : (
        lists.map((list) => (
          <section key={list.id} className="mb-6 overflow-hidden rounded-2xl border border-line bg-bg">
            <CardTitle
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {list.items.length > 0 && (
                    <ExportButton href={`/api/export/liste?id=${encodeURIComponent(list.id)}`} allowed={viewer.limits.csvExport} label={m.exports.button} locked={m.exports.locked} />
                  )}
                  <form action={deleteList}>
                    <input type="hidden" name="id" value={list.id} />
                    <button className="btn-ghost btn-sm" aria-label={`${t.delete} ${list.name}`}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t.delete}
                    </button>
                  </form>
                </div>
              }
            >
              {list.name}
              <span className="text-sm font-normal text-muted">{t.members(list.items.length)}</span>
            </CardTitle>
            {list.items.length === 0 ? (
              <p className="px-5 py-5 text-sm text-muted">{t.emptyList}</p>
            ) : (
              <ul className="divide-y divide-line">
                {list.items.map((item) => {
                  const channel = channelById.get(item.channel_id);
                  return (
                    <li key={item.channel_id} className="flex items-center gap-3 px-5 py-3">
                      <ChannelAvatar src={channel?.thumbnail_url ?? null} title={channel?.title ?? item.channel_id} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/app/createurs/${encodeURIComponent(item.channel_id)}`} className="line-clamp-1 text-sm font-semibold hover:underline">
                          {channel?.title ?? item.channel_id}
                        </Link>
                        <p className="text-xs text-muted">
                          {[channel?.subscribers != null ? `${f.compact(channel.subscribers)} ${m.creators.col.subscribers.toLowerCase()}` : null, f.day(item.added_at)].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <form action={setInList}>
                        <input type="hidden" name="list" value={list.id} />
                        <input type="hidden" name="channel" value={item.channel_id} />
                        <input type="hidden" name="remove" value="1" />
                        <input type="hidden" name="back" value="/app/createurs/listes" />
                        <button className="btn-ghost btn-sm">{t.remove}</button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))
      )}
    </>
  );
}

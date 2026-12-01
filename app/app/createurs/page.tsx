import { ListChecks, UsersRound } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AddToList } from '@/components/brand/add-to-list';
import { Progression } from '@/components/competitors/progression';
import { ExportButton } from '@/components/products/export-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LockedFeature } from '@/components/ui/locked-feature';
import { Missing } from '@/components/ui/missing';
import { PageHeader } from '@/components/ui/page-header';
import { ChannelAvatar } from '@/components/ui/thumb';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { readCreatorFilters } from '@/lib/creator-filters';
import { buildCreatorRows, creatorFacets, searchCreators } from '@/lib/creators';
import { getRepo } from '@/lib/db';
import type { SearchParams } from '@/lib/filters';
import { messages } from '@/lib/i18n';
import { viewerContext } from '@/lib/viewer-i18n';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').nav.creators };
}

/** Recherche de créateurs (offre Marque) : base existante, liens publics des chaînes, aucune adresse e-mail. */
export default async function CreatorSearchPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireSubscriber('/app/createurs');
  const { m, f, locale } = viewerContext(viewer);
  const t = m.creators;
  if (!viewer.limits.creatorSearch) {
    return (
      <>
        <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />
        <LockedFeature text={t.locked} cta={m.pricing.upgrade(m.pricing.plans.marque.name)} />
      </>
    );
  }
  const [catalog, lists] = await Promise.all([getCatalog(viewer.market), getRepo().listCreatorLists(viewer.user.id)]);
  const all = buildCreatorRows(catalog);
  const filters = readCreatorFilters(searchParams);
  const rows = searchCreators(all, filters);
  const { niches, countries, merchants } = creatorFacets(all);
  const qs = new URLSearchParams(Object.entries(searchParams).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))).toString();
  const back = `/app/createurs${qs ? `?${qs}` : ''}`;
  const listOptions = lists.map((l) => ({ id: l.id, name: l.name }));
  const nc = (label: string) => <Missing label={label} text={m.common.nc} />;
  const fl = t.filters;

  return (
    <>
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={t.description}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/app/createurs/listes" className="btn-secondary btn-sm">
              <ListChecks className="h-4 w-4" aria-hidden="true" />
              {t.lists}
            </Link>
            <ExportButton href={`/api/export/createurs${qs ? `?${qs}` : ''}`} allowed={viewer.limits.csvExport} label={m.exports.button} locked={m.exports.locked} />
          </div>
        }
      />
      <form method="get" className="mb-6 grid gap-3 rounded-2xl border border-line bg-bg p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="q" className="label">
            {fl.q}
          </label>
          <input id="q" name="q" defaultValue={filters.q ?? ''} className="field" />
        </div>
        <div>
          <label htmlFor="niche" className="label">
            {fl.niche}
          </label>
          <select id="niche" name="niche" defaultValue={filters.niche ?? ''} className="field">
            <option value="">{fl.all}</option>
            {niches.map((n) => (
              <option key={n} value={n}>
                {m.categories[n] ?? n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pays" className="label">
            {fl.country}
          </label>
          <select id="pays" name="pays" defaultValue={filters.country ?? ''} className="field">
            <option value="">{fl.allM}</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="marchand" className="label">
            {fl.merchant}
          </label>
          <select id="marchand" name="marchand" defaultValue={filters.merchant ?? ''} className="field">
            <option value="">{fl.allM}</option>
            {merchants.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="vues_min" className="label">
            {fl.minViews}
          </label>
          <input id="vues_min" name="vues_min" inputMode="numeric" defaultValue={filters.minAvgViews ?? ''} className="field" />
        </div>
        <div>
          <label htmlFor="vues_max" className="label">
            {fl.maxViews}
          </label>
          <input id="vues_max" name="vues_max" inputMode="numeric" defaultValue={filters.maxAvgViews ?? ''} className="field" />
        </div>
        <div>
          <label htmlFor="produits_min" className="label">
            {fl.minProducts}
          </label>
          <input id="produits_min" name="produits_min" inputMode="numeric" defaultValue={filters.minProducts ?? ''} className="field" />
        </div>
        <div>
          <label htmlFor="progression" className="label">
            {fl.progression}
          </label>
          <select id="progression" name="progression" defaultValue={filters.progression ?? ''} className="field">
            <option value="">{fl.allM}</option>
            {(['hausse', 'baisse', 'nouveau'] as const).map((p) => (
              <option key={p} value={p}>
                {fl.progressions[p]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tri" className="label">
            {fl.sort}
          </label>
          <select id="tri" name="tri" defaultValue={filters.sort ?? 'vues'} className="field">
            {(['vues', 'moyenne', 'produits', 'progression'] as const).map((s) => (
              <option key={s} value={s}>
                {fl.sorts[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
          <button className="btn-primary">{fl.apply}</button>
          <Link href="/app/createurs" className="btn-ghost">
            {fl.reset}
          </Link>
        </div>
      </form>

      {rows.length === 0 ? (
        <EmptyState icon={UsersRound} title={t.empty}>
          {t.description}
        </EmptyState>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">{t.count(f.number(rows.length), rows.length)}</p>
          <div className="overflow-x-auto rounded-2xl border border-line bg-bg">
            <table className="w-full min-w-[980px]">
              <thead className="border-b border-line bg-surface">
                <tr>
                  <th className="table-head">{t.col.channel}</th>
                  <th className="table-head">{t.col.niche}</th>
                  <th className="table-head text-right">{t.col.subscribers}</th>
                  <th className="table-head text-right">{t.col.avgViews}</th>
                  <th className="table-head text-right">{t.col.products}</th>
                  <th className="table-head">{t.col.merchants}</th>
                  <th className="table-head text-right">{t.col.views30}</th>
                  <th className="table-head text-right">{t.col.progression}</th>
                  <th className="table-head">{t.col.list}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.slice(0, 200).map((r) => (
                  <tr key={r.channel.id}>
                    <td className="table-cell">
                      <Link href={`/app/createurs/${encodeURIComponent(r.channel.id)}`} className="flex items-center gap-2.5 hover:underline">
                        <ChannelAvatar src={r.channel.thumbnail_url} title={r.channel.title} />
                        <span className="line-clamp-1 font-semibold">{r.channel.title}</span>
                      </Link>
                    </td>
                    <td className="table-cell text-muted">{r.niche ? (m.categories[r.niche] ?? r.niche) : nc(t.col.niche)}</td>
                    <td className="table-cell text-right">{r.channel.subscribers !== null ? f.compact(r.channel.subscribers) : nc(t.col.subscribers)}</td>
                    <td className="table-cell text-right font-semibold">{r.avgViews !== null ? f.compact(r.avgViews) : nc(t.col.avgViews)}</td>
                    <td className="table-cell text-right">{r.products}</td>
                    <td className="table-cell max-w-[180px] truncate text-muted" title={r.merchants.join(', ')}>
                      {r.merchants.length ? r.merchants.join(', ') : nc(t.col.merchants)}
                    </td>
                    <td className="table-cell text-right">{f.compact(r.views30)}</td>
                    <td className="table-cell text-right">{r.progression !== null ? <Progression value={r.progression} locale={locale} newLabel={m.progression.nouveau} /> : nc(t.col.progression)}</td>
                    <td className="table-cell">
                      <AddToList channelId={r.channel.id} lists={listOptions} back={back} labels={{ addToList: t.addToList, add: t.add, noList: t.noList }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

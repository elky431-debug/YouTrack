import { ExternalLink, Trash2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { TrackerForm, type TrackerFormLabels } from '@/components/brand/tracker-form';
import { ExportButton } from '@/components/products/export-button';
import { LockedFeature } from '@/components/ui/locked-feature';
import { Missing } from '@/components/ui/missing';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { Badge, CardTitle } from '@/components/ui/surface';
import { ChannelAvatar, ProductThumb } from '@/components/ui/thumb';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { MAX_COMPETITORS, radarGroup, type RadarGroup } from '@/lib/brand-radar';
import { getCatalog } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import { messages } from '@/lib/i18n';
import { viewerContext } from '@/lib/viewer-i18n';
import { deleteTracker } from './actions';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').nav.brand };
}

/** Radar marque (offre Marque) : la marque et jusqu'à 5 concurrents, les créateurs qui taguent leurs produits. */
export default async function BrandRadarPage() {
  const viewer = await requireSubscriber('/app/marque');
  const { m, f } = viewerContext(viewer);
  const t = m.brand;
  const header = <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />;
  if (!viewer.limits.brandRadar) {
    return (
      <>
        {header}
        <LockedFeature text={t.locked} cta={m.pricing.upgrade(m.pricing.plans.marque.name)} />
      </>
    );
  }
  const repo = getRepo();
  const [trackers, catalog] = await Promise.all([repo.listBrandTrackers(viewer.user.id), getCatalog(viewer.market)]);
  const mine = trackers.filter((x) => x.market === viewer.market);
  const brand = mine.find((x) => x.kind === 'marque') ?? null;
  const competitors = mine.filter((x) => x.kind === 'concurrent');
  const now = new Date();
  const groups = [...(brand ? [brand] : []), ...competitors].map((tracker) => radarGroup(catalog, tracker, now));
  const since30 = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const labels = (kind: 'marque' | 'concurrent', submit: string): TrackerFormLabels => ({
    name: t.name,
    namePlaceholder: kind === 'marque' ? t.namePlaceholderBrand : t.namePlaceholderCompetitor,
    identifiers: t.identifiers,
    identifiersHelp: t.identifiersHelp,
    submit,
    saving: t.saving,
  });
  const idsText = (x: { asins: string[]; keywords: string[] }) => [...x.asins, ...x.keywords].join(', ');

  const Group = ({ group }: { group: RadarGroup }) => (
    <section className="mb-6 overflow-hidden rounded-2xl border border-line bg-bg">
      <CardTitle
        action={
          group.tracker.kind === 'concurrent' ? (
            <form action={deleteTracker}>
              <input type="hidden" name="id" value={group.tracker.id} />
              <button className="btn-ghost btn-sm" aria-label={`${t.remove} ${group.tracker.name}`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t.remove}
              </button>
            </form>
          ) : undefined
        }
      >
        {group.tracker.name}
        <Badge tone={group.tracker.kind === 'marque' ? 'ink' : 'neutral'}>{group.tracker.kind === 'marque' ? t.myBrand : t.competitorBadge}</Badge>
      </CardTitle>
      <div className="p-5">
        <p className="mb-4 text-xs text-muted">{t.identifiersOf(group.tracker.asins.length, group.tracker.keywords.length)} · {idsText(group.tracker)}</p>
        {group.products.length === 0 ? (
          <p className="text-sm text-muted">{t.empty}</p>
        ) : (
          <>
            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <Stat label={t.stats.products} value={f.number(group.totals.products)} />
              <Stat label={t.stats.creators} value={f.number(group.totals.creators)} />
              <Stat label={t.stats.videos} value={f.number(group.totals.videos)} />
              <Stat label={t.stats.views30} value={f.compact(group.totals.views30)} />
              <Stat label={t.stats.views7} value={f.compact(group.totals.views7)} />
              <Stat label={t.stats.newCreators} value={f.number(group.totals.newCreators30)} />
            </div>
            <div className="grid gap-5 xl:grid-cols-2">
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[440px]">
                  <thead className="bg-surface">
                    <tr>
                      <th className="table-head">{t.productsTitle}</th>
                      <th className="table-head text-right">{t.col.creators}</th>
                      <th className="table-head text-right">{t.col.videos}</th>
                      <th className="table-head text-right">{t.col.views30}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {group.products.slice(0, 15).map((p) => (
                      <tr key={p.product.id}>
                        <td className="table-cell">
                          <Link href={`/app/produits/${p.product.id}`} className="flex items-center gap-2.5 hover:underline">
                            <ProductThumb src={p.product.image_url} merchant={p.product.merchant} size="sm" />
                            <span className="line-clamp-2 text-sm font-semibold">{p.product.title}</span>
                          </Link>
                        </td>
                        <td className="table-cell text-right">{p.creators}</td>
                        <td className="table-cell text-right">{p.videos}</td>
                        <td className="table-cell text-right font-semibold">{f.compact(p.views30)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[440px]">
                  <thead className="bg-surface">
                    <tr>
                      <th className="table-head">{t.creatorsTitle}</th>
                      <th className="table-head text-right">{t.col.videos}</th>
                      <th className="table-head text-right">{t.col.views}</th>
                      <th className="table-head">{t.col.firstTag}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {group.creators.slice(0, 20).map((c) => (
                      <tr key={c.channel.id}>
                        <td className="table-cell">
                          <span className="flex items-center gap-2.5">
                            <ChannelAvatar src={c.channel.thumbnail_url} title={c.channel.title} />
                            <span className="min-w-0">
                              <Link href={`/app/createurs/${encodeURIComponent(c.channel.id)}`} className="line-clamp-1 text-sm font-semibold hover:underline">
                                {c.channel.title}
                              </Link>
                              <a href={c.channel.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
                                {t.youtube}
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            </span>
                            {c.firstTagAt >= since30 && <Badge tone="accent">{t.newBadge}</Badge>}
                          </span>
                        </td>
                        <td className="table-cell text-right">{c.videos}</td>
                        <td className="table-cell text-right font-semibold">{f.compact(c.views)}</td>
                        <td className="table-cell whitespace-nowrap text-muted">{c.firstTagAt ? f.day(c.firstTagAt) : <Missing label={t.col.firstTag} text={m.common.nc} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );

  return (
    <>
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={t.description}
        actions={groups.some((g) => g.creators.length) ? <ExportButton href="/api/export/radar" allowed={viewer.limits.csvExport} label={m.exports.button} locked={m.exports.locked} /> : undefined}
      />
      <p className="mb-6 text-sm text-muted">{t.alertNote}</p>
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-bg p-6">
          <h2 className="mb-4 text-lg font-bold">{t.myBrand}</h2>
          <TrackerForm
            kind="marque"
            id={brand?.id}
            defaults={brand ? { name: brand.name, identifiers: idsText(brand) } : undefined}
            labels={labels('marque', t.save)}
            formId="marque"
          />
        </section>
        <section className="rounded-2xl border border-line bg-bg p-6">
          <h2 className="mb-4 text-lg font-bold">{t.competitors(competitors.length, MAX_COMPETITORS)}</h2>
          {competitors.length < MAX_COMPETITORS ? (
            <TrackerForm kind="concurrent" labels={labels('concurrent', t.add)} formId="concurrent" />
          ) : (
            <p className="text-sm text-muted">{t.errors.max(MAX_COMPETITORS)}</p>
          )}
        </section>
      </div>
      {groups.map((g) => (
        <Group key={g.tracker.id} group={g} />
      ))}
    </>
  );
}

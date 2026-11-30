import { Trash2, Wallet } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AddEarningForm, ImportEarningsForm, type EarningFormLabels } from '@/components/earnings/earning-forms';
import { EmptyState } from '@/components/ui/empty-state';
import { Missing } from '@/components/ui/missing';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { Badge, CardTitle } from '@/components/ui/surface';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import { summarizeEarnings, type EarningGroup } from '@/lib/earnings';
import { CSV_TEMPLATE, CSV_TEMPLATE_EN } from '@/lib/earnings-input';
import { messages } from '@/lib/i18n';
import { viewerContext } from '@/lib/viewer-i18n';
import { deleteAllEarnings, deleteEarning } from './actions';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').nav.earnings };
}

export default async function EarningsPage() {
  const viewer = await requireSubscriber('/app/gains');
  const { m, f, locale, market, currency, currencySymbol } = viewerContext(viewer);
  const t = m.earnings;
  const money = (n: number | null | undefined) => f.price(n, currency);
  const nc = (label: string) => <Missing label={label} text={m.common.nc} />;
  const repo = getRepo();
  const today = parisDay();
  const [earnings, catalog, saved] = await Promise.all([repo.listEarnings(viewer.user.id), getCatalog(market), repo.listSavedProducts(viewer.user.id)]);
  const summary = summarizeEarnings(earnings, today);
  const productById = new Map(catalog.products.map((p) => [p.id, p]));
  const suggestions = [...new Set([...saved.map((s) => productById.get(s.product_id)?.title), ...earnings.map((e) => e.product_label)].filter((x): x is string => Boolean(x)))].slice(0, 200);
  const videoUrl = new Map(catalog.videos.map((v) => [v.id, v.url]));
  const overallRate = (() => {
    const withSales = earnings.filter((e) => e.sales_amount !== null && e.sales_amount > 0);
    const sales = withSales.reduce((s, e) => s + (e.sales_amount ?? 0), 0);
    return sales > 0 ? withSales.reduce((s, e) => s + e.commission, 0) / sales : null;
  })();
  const maxMonth = Math.max(1, ...summary.byMonth.map((x) => x.commission));
  const template = locale === 'en' ? CSV_TEMPLATE_EN : CSV_TEMPLATE;
  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${template}`)}`;
  const labels: EarningFormLabels = {
    ...t.form,
    commission: t.form.commission(currencySymbol),
    sales: t.form.sales(currencySymbol),
    amountPlaceholder: locale === 'en' ? '4.20' : '4,20',
    salesPlaceholder: locale === 'en' ? '139.98' : '139,98',
  };

  const GroupTable = ({ title, groups, empty, link }: { title: string; groups: EarningGroup[]; empty: string | null; link?: (g: EarningGroup) => string | null }) => (
    <section className="overflow-hidden rounded-2xl border border-line bg-bg">
      <CardTitle>{title}</CardTitle>
      {groups.length === 0 ? (
        empty && <p className="px-5 py-6 text-sm text-muted">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead className="bg-surface">
              <tr>
                <th className="table-head">{t.col.name}</th>
                <th className="table-head text-right">{t.col.commissions}</th>
                <th className="table-head text-right">{t.col.sales}</th>
                <th className="table-head text-right">{t.col.rate}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {groups.slice(0, 20).map((g) => {
                const href = link?.(g) ?? null;
                return (
                  <tr key={g.key}>
                    <td className="table-cell max-w-[280px]">
                      {href ? (
                        <Link href={href} className="line-clamp-2 font-semibold hover:underline">
                          {g.label}
                        </Link>
                      ) : (
                        <span className="line-clamp-2 font-semibold">{g.label}</span>
                      )}
                      <span className="text-xs text-muted">
                        {t.linesCount(g.count)}
                        {g.quantity !== null ? ` · ${t.sold(f.number(g.quantity), g.quantity)}` : ''}
                      </span>
                    </td>
                    <td className="table-cell text-right font-bold">{money(g.commission)}</td>
                    <td className="table-cell text-right text-muted">{g.sales !== null ? money(g.sales) : nc(t.missingSales)}</td>
                    <td className="table-cell text-right">{g.rate !== null ? f.percent(g.rate) : nc(t.missingRate)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />
      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={t.total} value={money(summary.total)} hint={t.linesCount(summary.count)} />
        <Stat label={t.direct} value={money(summary.direct)} hint={t.directHint} />
        <Stat label={t.indirect} value={money(summary.indirect)} hint={t.indirectHint} />
        <Stat label={t.last30} value={money(summary.last30)} />
        <Stat label={t.rate} value={overallRate !== null ? f.percent(overallRate) : null} hint={t.rateHint} />
      </section>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-bg p-6">
          <h2 className="mb-5 text-lg font-bold">{t.addTitle}</h2>
          <AddEarningForm today={today} products={suggestions} labels={labels} />
        </section>
        <div className="space-y-6">
          <section className="rounded-2xl border border-line bg-bg p-6">
            <h2 className="mb-5 text-lg font-bold">{t.importTitle}</h2>
            <ImportEarningsForm templateHref={templateHref} labels={labels} />
          </section>
          {summary.byMonth.length > 0 && (
            <section className="rounded-2xl border border-line bg-bg p-6">
              <h2 className="mb-4 text-lg font-bold">{t.byMonth}</h2>
              <ul className="space-y-2.5">
                {summary.byMonth.slice(-6).map((x) => (
                  <li key={x.month} className="flex items-center gap-3 text-sm">
                    <span className="w-16 shrink-0 text-muted">{f.month(x.month)}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-fg/10">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (x.commission / maxMonth) * 100)}%` }} />
                    </span>
                    <span className="w-24 shrink-0 text-right font-semibold">{money(x.commission)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {earnings.length === 0 ? (
        <EmptyState icon={Wallet} title={t.emptyTitle}>
          {t.emptyText}
        </EmptyState>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
            <GroupTable title={t.byProduct} groups={summary.byProduct} empty={null} link={(g) => (g.productId ? `/app/produits/${g.productId}` : null)} />
            <GroupTable title={t.byVideo} groups={summary.byVideo} empty={t.byVideoEmpty} link={(g) => (g.videoId ? (videoUrl.get(g.videoId) ?? null) : null)} />
          </div>
          <section className="overflow-hidden rounded-2xl border border-line bg-bg">
            <CardTitle
              action={
                <details className="relative">
                  <summary className="btn-ghost btn-sm cursor-pointer list-none">{t.deleteAll}</summary>
                  <form action={deleteAllEarnings} className="absolute right-0 z-10 mt-2 w-64 rounded-2xl border border-line bg-bg p-3 shadow-[0_18px_40px_-16px_rgb(0_0_0/0.25)]">
                    <p className="mb-2 text-xs text-muted">{t.deleteAllConfirm(earnings.length)}</p>
                    <button className="btn-primary btn-sm w-full">{t.deleteAllButton(earnings.length)}</button>
                  </form>
                </details>
              }
            >
              {t.all}
            </CardTitle>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead className="bg-surface">
                  <tr>
                    <th className="table-head">{t.col.date}</th>
                    <th className="table-head">{t.col.product}</th>
                    <th className="table-head">{t.col.video}</th>
                    <th className="table-head">{t.col.kind}</th>
                    <th className="table-head text-right">{t.col.commission}</th>
                    <th className="table-head text-right">{t.col.sales}</th>
                    <th className="table-head w-12">
                      <span className="sr-only">{t.col.remove}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...earnings]
                    .sort((a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at))
                    .slice(0, 200)
                    .map((e) => (
                      <tr key={e.id}>
                        <td className="table-cell whitespace-nowrap text-muted">{f.day(e.day)}</td>
                        <td className="table-cell max-w-[260px]">
                          <span className="line-clamp-1 font-semibold">{e.product_label}</span>
                          {e.merchant && <span className="text-xs text-muted">{e.merchant}</span>}
                        </td>
                        <td className="table-cell max-w-[220px] text-muted">{e.video_label ? <span className="line-clamp-1">{e.video_label}</span> : nc(t.missingVideo)}</td>
                        <td className="table-cell">
                          <Badge tone={e.kind === 'indirect' ? 'neutral' : 'ink'}>{t.kind[e.kind]}</Badge>
                        </td>
                        <td className="table-cell text-right font-bold">{money(e.commission)}</td>
                        <td className="table-cell text-right text-muted">{e.sales_amount !== null ? money(e.sales_amount) : nc(t.missingSales)}</td>
                        <td className="table-cell">
                          <form action={deleteEarning}>
                            <input type="hidden" name="id" value={e.id} />
                            <button type="submit" className="btn-ghost btn-sm px-2" aria-label={t.deleteLine(f.day(e.day), e.product_label)}>
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}

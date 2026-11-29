import { Trash2, Wallet } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AddEarningForm, ImportEarningsForm } from '@/components/earnings/earning-forms';
import { EmptyState } from '@/components/ui/empty-state';
import { Missing } from '@/components/ui/missing';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import { summarizeEarnings, type EarningGroup } from '@/lib/earnings';
import { CSV_TEMPLATE } from '@/lib/earnings-input';
import { formatDay, formatEuros, formatNumber, formatPercent } from '@/lib/format';
import { deleteAllEarnings, deleteEarning } from './actions';

export const metadata: Metadata = { title: 'Mes gains' };

const MONTHS = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit', timeZone: 'UTC' });

function GroupTable({ title, groups, empty, link }: { title: string; groups: EarningGroup[]; empty: string; link?: (g: EarningGroup) => string | null }) {
  return (
    <section className="card overflow-hidden">
      <h2 className="border-b border-line px-5 py-4 text-base font-semibold">{title}</h2>
      {groups.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead className="bg-surface">
              <tr>
                <th className="table-head">Nom</th>
                <th className="table-head text-right">Commissions</th>
                <th className="table-head text-right">Ventes</th>
                <th className="table-head text-right">Taux constaté</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {groups.slice(0, 20).map((g) => {
                const href = link?.(g) ?? null;
                return (
                  <tr key={g.key}>
                    <td className="table-cell max-w-[280px]">
                      {href ? (
                        <Link href={href} className="line-clamp-2 font-medium hover:underline">
                          {g.label}
                        </Link>
                      ) : (
                        <span className="line-clamp-2 font-medium">{g.label}</span>
                      )}
                      <span className="text-xs text-muted">
                        {g.count} ligne{g.count > 1 ? 's' : ''}
                        {g.quantity !== null ? ` · ${formatNumber(g.quantity)} vendu${g.quantity > 1 ? 's' : ''}` : ''}
                      </span>
                    </td>
                    <td className="table-cell text-right font-semibold">{formatEuros(g.commission)}</td>
                    <td className="table-cell text-right text-muted">{g.sales !== null ? formatEuros(g.sales) : <Missing label="Ventes non saisies" />}</td>
                    <td className="table-cell text-right">{g.rate !== null ? formatPercent(g.rate) : <Missing label="Saisis les ventes pour le calculer" />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default async function EarningsPage() {
  const viewer = await requireSubscriber('/app/gains');
  const repo = getRepo();
  const today = parisDay();
  const [earnings, catalog, saved] = await Promise.all([repo.listEarnings(viewer.user.id), getCatalog(), repo.listSavedProducts(viewer.user.id)]);
  const summary = summarizeEarnings(earnings, today);
  const productById = new Map(catalog.products.map((p) => [p.id, p]));
  const suggestions = [...new Set([...saved.map((s) => productById.get(s.product_id)?.title), ...earnings.map((e) => e.product_label)].filter((x): x is string => Boolean(x)))].slice(0, 200);
  const videoUrl = new Map(catalog.videos.map((v) => [v.id, v.url]));
  const overallRate = (() => {
    const withSales = earnings.filter((e) => e.sales_amount !== null && e.sales_amount > 0);
    const sales = withSales.reduce((s, e) => s + (e.sales_amount ?? 0), 0);
    return sales > 0 ? withSales.reduce((s, e) => s + e.commission, 0) / sales : null;
  })();
  const maxMonth = Math.max(1, ...summary.byMonth.map((m) => m.commission));
  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${CSV_TEMPLATE}`)}`;

  return (
    <>
      <PageHeader
        eyebrow="Mes gains"
        title="Ce que te rapportent tes vidéos"
        description="YouTube ne donne pas d’API aux créateurs : saisis tes commissions ou importe-les en CSV depuis ton tableau de bord YouTube Studio, et vois ce que rapporte chaque produit et chaque vidéo."
      />
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total des commissions" value={formatEuros(summary.total)} />
        <Stat label="30 derniers jours" value={formatEuros(summary.last30)} />
        <Stat label="Taux de commission constaté" value={overallRate !== null ? formatPercent(overallRate) : null} hint="commissions ÷ ventes saisies" />
        <Stat label="Lignes saisies" value={formatNumber(summary.count)} />
      </section>

      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-4 text-base font-semibold">Ajouter une commission</h2>
          <AddEarningForm today={today} products={suggestions} />
        </section>
        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-4 text-base font-semibold">Importer un fichier CSV</h2>
            <ImportEarningsForm templateHref={templateHref} />
          </section>
          {summary.byMonth.length > 0 && (
            <section className="card p-5">
              <h2 className="mb-4 text-base font-semibold">Par mois</h2>
              <ul className="space-y-2">
                {summary.byMonth.slice(-6).map((m) => (
                  <li key={m.month} className="flex items-center gap-3 text-sm">
                    <span className="w-14 shrink-0 text-muted">{MONTHS.format(new Date(`${m.month}-15T12:00:00Z`))}</span>
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (m.commission / maxMonth) * 100)}%` }} />
                    </span>
                    <span className="w-20 shrink-0 text-right font-medium">{formatEuros(m.commission)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {earnings.length === 0 ? (
        <EmptyState icon={Wallet} title="Aucune commission pour l’instant">
          Ajoute ta première commission ou importe un fichier : tes totaux par produit et par vidéo apparaîtront ici.
        </EmptyState>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
            <GroupTable title="Par produit" groups={summary.byProduct} empty="—" link={(g) => (g.productId ? `/app/produits/${g.productId}` : null)} />
            <GroupTable title="Par vidéo" groups={summary.byVideo} empty="Indique la vidéo de chaque commission pour voir ce que rapporte chacune." link={(g) => (g.videoId ? (videoUrl.get(g.videoId) ?? null) : null)} />
          </div>
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="text-base font-semibold">Toutes les lignes</h2>
              <details className="relative">
                <summary className="btn-ghost btn-sm cursor-pointer list-none text-muted">Tout supprimer</summary>
                <form action={deleteAllEarnings} className="absolute right-0 z-10 mt-2 w-64 rounded-xl border border-line bg-raised p-3 shadow-lg">
                  <p className="mb-2 text-xs text-muted">Supprimer les {earnings.length} lignes ? C’est définitif.</p>
                  <button className="btn-primary btn-sm w-full">Supprimer les {earnings.length} lignes</button>
                </form>
              </details>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-surface">
                  <tr>
                    <th className="table-head">Date</th>
                    <th className="table-head">Produit</th>
                    <th className="table-head">Vidéo</th>
                    <th className="table-head text-right">Commission</th>
                    <th className="table-head text-right">Ventes</th>
                    <th className="table-head w-12">
                      <span className="sr-only">Supprimer</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...earnings]
                    .sort((a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at))
                    .slice(0, 200)
                    .map((e) => (
                      <tr key={e.id}>
                        <td className="table-cell whitespace-nowrap text-muted">{formatDay(e.day)}</td>
                        <td className="table-cell max-w-[260px]">
                          <span className="line-clamp-1">{e.product_label}</span>
                          {e.merchant && <span className="text-xs text-muted">{e.merchant}</span>}
                        </td>
                        <td className="table-cell max-w-[220px] text-muted">
                          {e.video_label ? <span className="line-clamp-1">{e.video_label}</span> : <Missing label="Vidéo non indiquée" />}
                        </td>
                        <td className="table-cell text-right font-semibold">{formatEuros(e.commission)}</td>
                        <td className="table-cell text-right text-muted">{e.sales_amount !== null ? formatEuros(e.sales_amount) : <Missing label="Ventes non saisies" />}</td>
                        <td className="table-cell">
                          <form action={deleteEarning}>
                            <input type="hidden" name="id" value={e.id} />
                            <button type="submit" className="btn-ghost btn-sm px-2 text-muted" aria-label={`Supprimer la ligne du ${formatDay(e.day)} (${e.product_label})`}>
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

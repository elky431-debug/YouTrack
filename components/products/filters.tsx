import { RotateCcw, Search } from 'lucide-react';
import Link from 'next/link';
import { hrefWith, type SearchParams } from '@/lib/filters';
import type { Messages } from '@/lib/i18n';
import type { RankingFilters } from '@/lib/ranking';

const BASE = '/app/produits';

/** Choix segmenté (Tracktout) : l'option active sur fond noir. */
function Segmented({ label, options, current, params, param }: { label: string; options: Array<[string, string]>; current: string; params: SearchParams; param: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-xl border border-line-strong bg-bg p-1">
      {options.map(([value, text]) => {
        const active = value === current;
        return (
          <Link
            key={value}
            href={hrefWith(BASE, params, { [param]: value, limite: null })}
            aria-current={active ? 'true' : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${active ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`}
          >
            {text}
          </Link>
        );
      })}
    </div>
  );
}

export function RankingFiltersBar({
  filters,
  params,
  merchants,
  categories,
  m,
  currencySymbol,
}: {
  filters: RankingFilters;
  params: SearchParams;
  merchants: string[];
  categories: string[];
  m: Messages;
  currencySymbol: string;
}) {
  const t = m.products.filters;
  return (
    <div className="mb-6 space-y-4 rounded-2xl border border-line bg-bg p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label={t.period} param="periode" current={String(filters.period)} params={params} options={[['7', t.days(7)], ['30', t.days(30)]]} />
        <Segmented label={t.format} param="format" current={filters.format} params={params} options={[['tous', t.all], ['short', t.shorts], ['long', t.long]]} />
      </div>
      <form method="get" action={BASE} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_minmax(0,0.7fr)_minmax(0,0.7fr)_auto]">
        <input type="hidden" name="periode" value={filters.period} />
        <input type="hidden" name="format" value={filters.format} />
        <div>
          <label htmlFor="q" className="label">
            {t.search}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input id="q" name="q" defaultValue={filters.q ?? ''} placeholder={t.searchPlaceholder} className="field pl-10" />
          </div>
        </div>
        <div>
          <label htmlFor="marchand" className="label">
            {t.merchant}
          </label>
          <select id="marchand" name="marchand" defaultValue={filters.merchant ?? ''} className="field">
            <option value="">{t.all}</option>
            {merchants.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="categorie" className="label">
            {t.category}
          </label>
          <select id="categorie" name="categorie" defaultValue={filters.category ?? ''} className="field">
            <option value="">{t.allF}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {m.categories[c] ?? c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tri" className="label">
            {t.sort}
          </label>
          <select id="tri" name="tri" defaultValue={filters.sort ?? 'vues'} className="field">
            {(Object.keys(t.sorts) as Array<keyof typeof t.sorts>).map((k) => (
              <option key={k} value={k}>
                {t.sorts[k]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="prixmin" className="label">
            {t.priceMin(currencySymbol)}
          </label>
          <input id="prixmin" name="prixmin" inputMode="decimal" defaultValue={filters.priceMin ?? ''} placeholder="0" className="field" />
        </div>
        <div>
          <label htmlFor="prixmax" className="label">
            {t.priceMax(currencySymbol)}
          </label>
          <input id="prixmax" name="prixmax" inputMode="decimal" defaultValue={filters.priceMax ?? ''} placeholder="∞" className="field" />
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="btn-primary flex-1 lg:flex-none">
            {t.apply}
          </button>
          <Link href={hrefWith(BASE, {}, { periode: String(filters.period), format: filters.format })} className="btn-ghost" aria-label={t.reset} title={t.reset}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </form>
    </div>
  );
}

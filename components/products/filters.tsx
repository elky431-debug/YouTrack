import { RotateCcw, Search } from 'lucide-react';
import Link from 'next/link';
import { hrefWith, type SearchParams } from '@/lib/filters';
import type { RankingFilters } from '@/lib/ranking';

const BASE = '/app/produits';

function Segmented({ label, options, current, params, param }: { label: string; options: Array<[string, string]>; current: string; params: SearchParams; param: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-xl border border-line bg-surface p-1">
      {options.map(([value, text]) => {
        const active = value === current;
        return (
          <Link
            key={value}
            href={hrefWith(BASE, params, { [param]: value, limite: null })}
            aria-current={active ? 'true' : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${active ? 'bg-raised text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg'}`}
          >
            {text}
          </Link>
        );
      })}
    </div>
  );
}

export function RankingFiltersBar({ filters, params, merchants, categories }: { filters: RankingFilters; params: SearchParams; merchants: string[]; categories: string[] }) {
  return (
    <div className="card mb-5 space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Période" param="periode" current={String(filters.period)} params={params} options={[['7', '7 jours'], ['30', '30 jours']]} />
        <Segmented label="Format" param="format" current={filters.format} params={params} options={[['tous', 'Tous'], ['short', 'Shorts'], ['long', 'Vidéos longues']]} />
      </div>
      <form method="get" action={BASE} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_minmax(0,0.7fr)_minmax(0,0.7fr)_auto]">
        <input type="hidden" name="periode" value={filters.period} />
        <input type="hidden" name="format" value={filters.format} />
        <div>
          <label htmlFor="q" className="label">
            Recherche
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input id="q" name="q" defaultValue={filters.q ?? ''} placeholder="friteuse, perceuse…" className="field pl-9" />
          </div>
        </div>
        <div>
          <label htmlFor="marchand" className="label">
            Marchand
          </label>
          <select id="marchand" name="marchand" defaultValue={filters.merchant ?? ''} className="field">
            <option value="">Tous</option>
            {merchants.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="categorie" className="label">
            Catégorie
          </label>
          <select id="categorie" name="categorie" defaultValue={filters.category ?? ''} className="field">
            <option value="">Toutes</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tri" className="label">
            Trier par
          </label>
          <select id="tri" name="tri" defaultValue={filters.sort ?? 'vues'} className="field">
            <option value="vues">Vues sur la période</option>
            <option value="videos">Nombre de vidéos</option>
            <option value="recent">Vidéo la plus récente</option>
            <option value="classement">Classement des ventes Amazon</option>
          </select>
        </div>
        <div>
          <label htmlFor="prixmin" className="label">
            Prix min (€)
          </label>
          <input id="prixmin" name="prixmin" inputMode="decimal" defaultValue={filters.priceMin ?? ''} placeholder="0" className="field" />
        </div>
        <div>
          <label htmlFor="prixmax" className="label">
            Prix max (€)
          </label>
          <input id="prixmax" name="prixmax" inputMode="decimal" defaultValue={filters.priceMax ?? ''} placeholder="∞" className="field" />
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="btn-primary flex-1 lg:flex-none">
            Filtrer
          </button>
          <Link href={hrefWith(BASE, {}, { periode: String(filters.period), format: filters.format })} className="btn-ghost px-3" aria-label="Réinitialiser les filtres" title="Réinitialiser">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </form>
    </div>
  );
}

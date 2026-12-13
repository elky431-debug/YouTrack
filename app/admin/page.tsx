import { RefreshCw } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AddChannelsForm } from '@/components/admin-forms';
import { Missing } from '@/components/ui/missing';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { SubmitButton } from '@/components/ui/submit-button';
import { Badge, CardTitle } from '@/components/ui/surface';
import { ChannelAvatar } from '@/components/ui/thumb';
import { NICHES } from '@/lib/competitors';
import { costSummary, openaiCosts } from '@/lib/costs';
import { isAiConfigured } from '@/lib/ai/scripts';
import { getRepo } from '@/lib/db';
import type { Channel } from '@/lib/db/types';
import { AMAZON_BATCH, isNexscopeConfigured, readNexscopeBalance } from '@/lib/data/nexscope';
import { getProvider } from '@/lib/data/provider';
import { isYoutubeConfigured } from '@/lib/data/youtube';
import { env, hasFreeAccess, isAdminEmail, isResendConfigured, isSupabaseConfigured, isWhopConfigured } from '@/lib/env';
import { formatAgo, formatCompact, formatNumber, formatPrice } from '@/lib/format';
import { IMPORT_JOB, type ImportResult } from '@/lib/jobs/import';
import { searchesLeft, US_CANDIDATES_MAX } from '@/lib/jobs/discover';
import { DAILY_JOB, type DailyDetails } from '@/lib/jobs/refresh';
import { getCostPerVideo } from '@/lib/jobs/video-scan';
import { isMarket, MARKETS, type Market } from '@/lib/markets';
import { affordableCalls, getCreditsPerCall, getDailyCap, getSpentToday } from '@/lib/nexscope-budget';
import { CATEGORIES } from '@/lib/categories';
import { getCommissionRates, SPECIAL_RATES, type RateKey } from '@/lib/commission';
import { formatSensitiveRules, getProhibitedRules, getSensitiveRules } from '@/lib/sensitive';
import { databaseStatus, LAST_PRUNE_KEY, type PruneResult } from '@/lib/jobs/maintenance';
import { hasAccess } from '@/lib/plans';
import { decideCandidate, pollRefresh, runDiscovery, runEnrichment, runRefresh, saveCommissionRates, saveNexscopeCap, saveSensitiveRules, setWatched } from './actions';

export const metadata: Metadata = { title: 'Admin' };

const RUN_STATUS = { en_cours: 'En cours', ok: 'Terminé', echec: 'Échec' } as const;
const MARKET_NAME: Record<Market, string> = { FR: 'France', US: 'États-Unis' };
const usd = (n: number) => formatPrice(n, 'USD');
const card = 'mb-6 rounded-2xl border border-line bg-bg';

function ChannelTable({ channels, counts, watched }: { channels: Channel[]; counts: Map<string, { videos: number; products: number }>; watched: boolean }) {
  if (!channels.length) return <p className="px-5 py-6 text-sm text-muted">{watched ? 'Aucune chaîne surveillée dans ce marché : ajoute-les ci-dessus.' : 'Aucune chaîne espionnée par les abonnés dans ce marché.'}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px]">
        <thead className="bg-surface">
          <tr>
            <th className="table-head">Chaîne</th>
            <th className="table-head text-right">Abonnés</th>
            <th className="table-head text-right">Vidéos avec produits</th>
            <th className="table-head text-right">Produits</th>
            <th className="table-head">Dernier relevé</th>
            <th className="table-head" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {channels.map((c) => {
            const n = counts.get(c.id) ?? { videos: 0, products: 0 };
            return (
              <tr key={c.id}>
                <td className="table-cell">
                  <Link href={`/app/espion/${encodeURIComponent(c.id)}`} className="font-semibold hover:underline">
                    {c.title}
                  </Link>
                  <span className="block text-xs text-muted">{c.handle ?? c.id}</span>
                </td>
                <td className="table-cell text-right">{c.subscribers !== null ? formatCompact(c.subscribers) : <Missing label="Abonnés masqués ou inconnus" />}</td>
                <td className="table-cell text-right">{n.videos}</td>
                <td className="table-cell text-right">{n.products}</td>
                <td className="table-cell text-muted">
                  {c.last_scraped_at ? formatAgo(c.last_scraped_at) : 'Pas encore'}
                  {c.last_run_status === 'echec' && <span className="ml-1 font-semibold text-accent-dark">(échec)</span>}
                </td>
                <td className="table-cell text-right">
                  <form action={setWatched}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="watched" value={watched ? '0' : '1'} />
                    <button className="btn-ghost btn-sm">{watched ? 'Ne plus surveiller' : 'Surveiller'}</button>
                  </form>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: { pays?: string } }) {
  const asked = searchParams.pays?.toUpperCase();
  const market: Market = isMarket(asked) ? asked : 'FR';
  const repo = getRepo();
  const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [catalog, runs, profiles, subscriptions, costs, queue, costPerVideo, searches, digests, balance] = await Promise.all([
    repo.loadCatalog({ market }),
    repo.listCronRuns(15),
    repo.listProfiles(),
    repo.listAllSubscriptions(),
    costSummary(repo),
    repo.countQueue(),
    getCostPerVideo(repo),
    searchesLeft(repo),
    repo.listDigests({ sinceDay: new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10) }),
    isNexscopeConfigured() ? readNexscopeBalance().catch(() => null) : Promise.resolve(null),
  ]);
  const [cap, spent, perCall, candidates, allCandidates, channelsByMarket, rates, sensitiveRules, prohibitedRules, dbSize, lastPrune] = await Promise.all([
    getDailyCap(repo, market),
    getSpentToday(repo, new Date(), market),
    getCreditsPerCall(repo),
    repo.listCandidates({ status: 'nouvelle', limit: 100, market }),
    repo.listCandidates({ market, limit: 1000 }),
    Promise.all(MARKETS.map(async (mk) => [mk, await repo.listChannels({ watched: true, market: mk })] as const)),
    getCommissionRates(repo, market),
    getSensitiveRules(repo),
    getProhibitedRules(repo),
    repo.getDatabaseSize().catch(() => null),
    repo.getSetting(LAST_PRUNE_KEY) as Promise<PruneResult | null>,
  ]);
  const db = dbSize ? databaseStatus(dbSize) : null;
  const mo = (n: number) => (n < 1 ? `${formatNumber(Math.max(1, Math.round(n * 1024)))} Ko` : `${formatNumber(Math.round(n * 10) / 10)} Mo`);
  const rateField = (key: RateKey, i: number) => (
    <div key={key}>
      <label htmlFor={`taux-${i}`} className="label">
        {key} (%)
      </label>
      <input id={`taux-${i}`} name={`taux:${key}`} inputMode="decimal" defaultValue={String(rates[key]).replace('.', ',')} className="field" />
    </div>
  );

  const ai = await openaiCosts(repo);
  // Comparaison France / États-Unis : inscriptions, abonnés, coûts, chaînes.
  const LIVE = ['active', 'trialing', 'past_due'];
  const profileMarket = (p: { market?: string | null; locale?: string | null }): Market => (isMarket(p.market) ? p.market : p.locale === 'en' ? 'US' : 'FR');
  const compare = MARKETS.map((mk) => {
    const ps = profiles.filter((p) => profileMarket(p) === mk);
    const live = subscriptions.filter((s) => (s.market ?? 'FR') === mk && LIVE.includes(s.status) && s.provider !== 'admin');
    const paying = new Set(live.map((s) => s.user_id));
    const free = ps.filter((p) => !hasAccess(p.plan) && (hasFreeAccess(p.email) || isAdminEmail(p.email))).length;
    return {
      market: mk,
      signups30: ps.filter((p) => p.created_at >= since30).length,
      signups: ps.length,
      subscribers: paying.size,
      founders: live.filter((s) => s.plan === 'fondateur').length,
      pro: live.filter((s) => s.plan === 'pro').length,
      brand: live.filter((s) => s.plan === 'marque').length,
      free,
      watched: channelsByMarket.find(([k]) => k === mk)?.[1].length ?? 0,
      cost: costs.byMarket[mk],
    };
  });

  const daily = runs.filter((r) => r.job === DAILY_JOB);
  const history = runs.filter((r) => r.job === DAILY_JOB || r.job === IMPORT_JOB);
  const counts = new Map<string, { videos: number; products: Set<string> }>();
  const channelOf = new Map(catalog.videos.map((v) => [v.id, v.channel_id]));
  for (const v of catalog.videos) {
    const c = counts.get(v.channel_id) ?? { videos: 0, products: new Set<string>() };
    c.videos += 1;
    counts.set(v.channel_id, c);
  }
  for (const t of catalog.tags) counts.get(channelOf.get(t.video_id) ?? '')?.products.add(t.product_id);
  const flat = new Map([...counts.entries()].map(([k, v]) => [k, { videos: v.videos, products: v.products.size }]));
  const watched = catalog.channels.filter((c) => c.watched).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  const spied = catalog.channels.filter((c) => !c.watched).sort((a, b) => (b.last_scraped_at ?? '').localeCompare(a.last_scraped_at ?? ''));
  const running = daily.find((r) => r.status === 'en_cours');
  const provider = getProvider().name;
  const amazonProducts = catalog.products.filter((p) => p.merchant === 'Amazon');
  const amazon = { total: amazonProducts.length, enriched: amazonProducts.filter((p) => p.enriched_at).length };
  const lastDaily = (daily[0]?.details ?? {}) as Partial<DailyDetails>;
  const lastMarket = lastDaily.markets?.[market];
  const digestCount = (status: string) => digests.filter((d) => d.status === status).length;

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Pilotage France / États-Unis"
        description="Inscriptions, abonnés et coûts par pays, puis les chaînes, relevés et candidates du pays choisi. Le relevé part chaque jour à 5 h (Paris), un passage Apify par pays."
        actions={
          <>
            {running && (
              <form action={pollRefresh}>
                <SubmitButton className="btn-secondary" pendingLabel="Suivi…">
                  Suivre le relevé en cours
                </SubmitButton>
              </form>
            )}
            <form action={runRefresh}>
              <SubmitButton pendingLabel="Relevé…">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Lancer le relevé maintenant
              </SubmitButton>
            </form>
          </>
        }
      />

      {/* Base de données : forfait gratuit de Supabase (500 Mo) */}
      <section className={`${card} p-6 ${db?.alert ? 'border-accent ring-1 ring-accent' : ''}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Base de données</h2>
          <span className="text-xs text-muted">forfait gratuit Supabase : {mo(env.dbSizeLimitMb)} · alerte au-delà de {mo(env.dbSizeAlertMb)}</span>
        </div>
        {db ? (
          <>
            {db.alert && (
              <div className="mt-3">
                <Notice tone="error">
                  La base pèse {mo(db.mb)}, au-delà de {mo(db.alertMb)} sur les {mo(db.limitMb)} du forfait gratuit. Réduis l’historique
                  (DAILY_VIEWS_RETENTION_DAYS), retire des chaînes inactives ou passe au forfait Pro de Supabase.
                </Notice>
              </div>
            )}
            <p className="mt-3 text-sm">
              <strong className={`text-2xl tracking-tight ${db.alert ? 'text-accent-dark' : ''}`}>{mo(db.mb)}</strong>{' '}
              <span className="text-muted">sur {mo(db.limitMb)} ({formatNumber(Math.round(db.ratio * 100))} %)</span>
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-fg/10" role="img" aria-label={`Base utilisée à ${Math.round(db.ratio * 100)} %`}>
              <span className={`block h-full rounded-full ${db.alert ? 'bg-accent' : 'bg-fg'}`} style={{ width: `${Math.min(100, Math.max(1, db.ratio * 100))}%` }} />
            </div>
            {db.tables.length > 0 && (
              <p className="mt-3 text-xs text-muted">
                Tables les plus lourdes : {db.tables.slice(0, 5).map((t) => `${t.name} ${mo(t.mb)}`).join(' · ')}
              </p>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">Taille pas encore lisible : lance la migration 0009 dans Supabase (SQL Editor).</p>
        )}
        <p className="mt-2 text-xs text-muted">
          Historique de vues quotidien gardé {env.dailyViewsRetentionDays} jours (le total des vues de chaque vidéo reste),
          nettoyé une fois par jour
          {lastPrune ? ` · dernier nettoyage ${formatAgo(lastPrune.at)} : ${formatNumber(lastPrune.deleted)} ligne${lastPrune.deleted > 1 ? 's' : ''} supprimée${lastPrune.deleted > 1 ? 's' : ''}` : ' · pas encore de nettoyage'}.
        </p>
      </section>

      {/* Comparaison des deux marchés */}
      <section className={`${card} overflow-hidden ${costs.alert ? 'border-accent ring-1 ring-accent' : ''}`}>
        <CardTitle action={<span className="text-xs text-muted">plafond commun : {usd(costs.limit)} par mois</span>}>Comparaison des marchés</CardTitle>
        {(costs.blocked || costs.alert) && (
          <div className="px-5 pt-4">
            <Notice tone="error">
              {costs.blocked
                ? `Plafond du mois atteint (${usd(costs.limit)}) : plus aucun appel Apify ni Nexscope jusqu’au mois prochain.`
                : `Alerte : la projection de fin de mois (${usd(costs.projectedMonth)}, FR + US) dépasse ${usd(costs.limit)}.`}
            </Notice>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="bg-surface">
              <tr>
                <th className="table-head" />
                {compare.map((c) => (
                  <th key={c.market} className="table-head text-right">
                    {MARKET_NAME[c.market]}
                  </th>
                ))}
                <th className="table-head text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(
                [
                  ['Inscriptions (30 jours)', (c: (typeof compare)[number]) => c.signups30, (n: number) => formatNumber(n)],
                  ['Inscriptions (total)', (c: (typeof compare)[number]) => c.signups, (n: number) => formatNumber(n)],
                  ['Abonnés payants', (c: (typeof compare)[number]) => c.subscribers, (n: number) => formatNumber(n)],
                  ['dont fondateurs', (c: (typeof compare)[number]) => c.founders, (n: number) => formatNumber(n)],
                  ['dont Pro', (c: (typeof compare)[number]) => c.pro, (n: number) => formatNumber(n)],
                  ['dont Marque', (c: (typeof compare)[number]) => c.brand, (n: number) => formatNumber(n)],
                  ['Chaînes surveillées', (c: (typeof compare)[number]) => c.watched, (n: number) => formatNumber(n)],
                  ['Apify aujourd’hui', (c: (typeof compare)[number]) => c.cost.apifyToday, usd],
                  ['Apify ce mois-ci', (c: (typeof compare)[number]) => c.cost.apifyMonth, usd],
                  ['Nexscope aujourd’hui (crédits)', (c: (typeof compare)[number]) => c.cost.nexscopeCreditsToday, (n: number) => formatNumber(Math.round(n))],
                  ['Nexscope ce mois-ci', (c: (typeof compare)[number]) => c.cost.nexscopeUsdMonth, usd],
                  ['Total ce mois-ci', (c: (typeof compare)[number]) => c.cost.totalMonth, usd],
                ] as const
              ).map(([label, get, fmt]) => {
                const values = compare.map(get);
                return (
                  <tr key={label} className={label.startsWith('Total') ? 'font-bold' : ''}>
                    <td className="table-cell">{label}</td>
                    {values.map((v, i) => (
                      <td key={i} className="table-cell text-right tabular-nums">
                        {fmt(v)}
                      </td>
                    ))}
                    <td className="table-cell text-right font-semibold tabular-nums">{fmt(values.reduce((s, v) => s + v, 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="grid gap-1.5 border-t border-line px-5 py-4 text-sm sm:grid-cols-2">
          <li>
            Estimation de fin de mois (FR + US) : <strong className={costs.alert ? 'text-accent-dark' : ''}>{usd(costs.projectedMonth)}</strong> (plafond {usd(costs.limit)})
          </li>
          <li>
            Budget Apify par jour : France {usd(env.apifyDailyBudgetUsdFor('FR'))}, États-Unis {usd(env.apifyDailyBudgetUsdFor('US'))} (dont {usd(env.apifySpyReserveUsd)} par pays pour l’espion)
          </li>
          <li>
            Vidéos en attente de scan : {formatNumber(queue.todo)} · déjà scannées : {formatNumber(queue.done)} · coût estimé par vidéo : {usd(costPerVideo)}
          </li>
          <li>
            Nexscope converti au tarif de {usd(env.nexscopeUsdPerCredit * 1000)} pour 1 000 crédits{balance !== null ? ` · solde : ${formatNumber(balance)} crédits` : ''}
          </li>
        </ul>
      </section>

      {/* Scripts Short par IA (OpenAI) : plafond à part, coupure automatique. */}
      <section className={`${card} overflow-hidden ${ai.blocked || ai.alert ? 'border-accent ring-1 ring-accent' : ''}`}>
        <CardTitle action={<span className="text-xs text-muted">plafond : {usd(ai.budget)} par mois</span>}>Scripts IA (OpenAI)</CardTitle>
        {(ai.blocked || ai.alert) && (
          <div className="px-5 pt-4">
            <Notice tone="error">
              {ai.blocked
                ? `Plafond OpenAI du mois atteint (${usd(ai.budget)}) : plus aucun script jusqu’au 1er du mois.`
                : `Alerte : la projection de fin de mois (${usd(ai.projectedMonth)}) dépasse le plafond OpenAI (${usd(ai.budget)}).`}
            </Notice>
          </div>
        )}
        <ul className="grid gap-1.5 px-5 py-4 text-sm sm:grid-cols-2">
          <li>
            Aujourd’hui : <strong>{usd(ai.today)}</strong> · ce mois-ci : <strong>{usd(ai.month)}</strong>
          </li>
          <li>
            Estimation de fin de mois : <strong className={ai.alert ? 'text-accent-dark' : ''}>{usd(ai.projectedMonth)}</strong> (plafond {usd(ai.budget)}, OPENAI_MONTHLY_BUDGET_USD)
          </li>
          <li>
            Modèle : <strong>{env.openaiModel}</strong> (OPENAI_MODEL) · état :{' '}
            <strong>{!isAiConfigured() ? 'clé OPENAI_API_KEY absente' : ai.blocked ? 'coupé jusqu’au 1er' : 'actif'}</strong>
          </li>
          <li>Coût réel de chaque script : jetons facturés × prix du modèle (≈ 0,002 $ avec gpt-6-luna).</li>
        </ul>
      </section>

      {/* Onglets du marché */}
      <nav aria-label="Marché" className="mb-6 flex gap-1 border-b border-line">
        {MARKETS.map((mk) => (
          <Link
            key={mk}
            href={`/admin?pays=${mk}`}
            aria-current={mk === market ? 'page' : undefined}
            className={`relative inline-flex h-11 items-center px-3 text-sm font-semibold transition-colors ${mk === market ? 'text-fg after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent' : 'text-muted hover:text-fg'}`}
          >
            {MARKET_NAME[mk]}
          </Link>
        ))}
      </nav>

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Chaînes surveillées', formatNumber(watched.length), `${spied.length} espionnées par les abonnés`],
          ['Vidéos avec produits', formatNumber(catalog.videos.length), null],
          ['Produits', formatNumber(catalog.products.length), null],
          ['Dernier relevé', daily[0] ? RUN_STATUS[daily[0].status] : 'Jamais', lastMarket ? `${lastMarket.detected} nouvelle(s) vidéo(s) · ${lastMarket.activeChannels} chaîne(s) active(s)` : daily[0] ? formatAgo(daily[0].started_at) : null],
        ].map(([label, value, hint]) => (
          <div key={label} className="rounded-2xl border border-line bg-bg p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
            <p className="mt-2 text-[1.75rem] font-bold leading-none tracking-tight">{value}</p>
            {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
          </div>
        ))}
      </section>

      <section className={`${card} p-6 text-sm`}>
        <h2 className="mb-3 text-lg font-bold">Branchements</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          <li>Données : {provider === 'apify' ? `Apify (${env.apifyActorId}, geo ${market})` : 'données d’exemple (APIFY_TOKEN absent)'}</li>
          <li>API YouTube Data : {isYoutubeConfigured() ? 'branchée' : 'absente (YOUTUBE_API_KEY)'}</li>
          <li>Base : {isSupabaseConfigured() ? 'Supabase' : 'fichier local'}</li>
          <li>Paiement : {isWhopConfigured() ? 'Whop (euros et dollars)' : 'simulé (WHOP_API_KEY absent)'}</li>
          <li>
            Amazon (Nexscope, {market === 'US' ? 'amazon.com' : 'amazon.fr'}) : {isNexscopeConfigured() ? 'branché' : 'absent (NEXSCOPE_API_KEY)'} · {amazon.enriched} produits enrichis sur {amazon.total}
          </li>
          <li>
            Alertes e-mail (Resend) : {isResendConfigured() ? 'branchées' : 'absentes (RESEND_API_KEY, EMAIL_FROM)'} · 7 derniers jours : {digestCount('envoye')} envoyée(s)
            {digestCount('simule') ? `, ${digestCount('simule')} simulée(s)` : ''}
            {digestCount('echec') ? `, ${digestCount('echec')} en échec` : ''}
          </li>
        </ul>
      </section>

      <section className={`${card} p-6`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Nexscope : enrichissement Amazon ({MARKET_NAME[market]})</h2>
          {isNexscopeConfigured() && (
            <form action={runEnrichment}>
              <SubmitButton className="btn-secondary btn-sm" pendingLabel="Enrichissement…">
                Enrichir maintenant (FR + US)
              </SubmitButton>
            </form>
          )}
        </div>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          <li>
            Aujourd’hui : <strong>{formatNumber(Math.round(spent))}</strong> crédits sur un plafond de {formatNumber(cap)}
          </li>
          <li>
            Coût mesuré : ≈ {formatNumber(Math.round(perCall))} crédits par appel de 1 à {AMAZON_BATCH} produits
          </li>
          <li>
            Produits Amazon enrichis : {amazon.enriched} sur {amazon.total} · appels encore possibles aujourd’hui : {affordableCalls(cap, spent, perCall)}
          </li>
        </ul>
        <form action={saveNexscopeCap} className="mt-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="pays" value={market} />
          <div>
            <label htmlFor="cap" className="label">
              Plafond de crédits par jour ({market})
            </label>
            <input id="cap" name="cap" inputMode="numeric" defaultValue={cap} className="field w-40" />
          </div>
          <SubmitButton className="btn-secondary">Enregistrer le plafond</SubmitButton>
        </form>
        <p className="mt-2 text-xs text-muted">
          Enrichis : les produits ouverts ou enregistrés par un abonné et le top 50 des produits gagnants du marché, une seule fois chacun ; mise à jour une fois par
          mois pour le top 30. Les autres attendent.
        </p>
      </section>

      <section className={`${card} p-6`}>
        <h2 className="text-lg font-bold">
          Taux de commission par catégorie ({MARKET_NAME[market]} · {market === 'US' ? 'Amazon.com' : 'Amazon.fr'})
        </h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          Servent au « gain estimé par vente » (prix × taux) dans les produits gagnants et les fiches, présenté comme une estimation (le taux réel
          s’affiche dans YouTube Studio).{' '}
          {market === 'US' ? 'Taux de départ : barème standard Amazon Associates.' : 'Taux de départ : barème officiel de Partenaires Amazon (Amazon.fr).'} Un
          rayon particulier reconnu dans le rayon Amazon ou le titre (cartes cadeaux, consoles, livres…) l’emporte sur la catégorie.
        </p>
        <form action={saveCommissionRates}>
          <input type="hidden" name="pays" value={market} />
          <h3 className="mb-2 text-sm font-semibold">Par catégorie Tagtout</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">{CATEGORIES.map((c, i) => rateField(c, i))}</div>
          <h3 className="mb-2 mt-5 text-sm font-semibold">Rayons particuliers du barème</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{SPECIAL_RATES.map((k, i) => rateField(k, CATEGORIES.length + i))}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            <SubmitButton className="btn-secondary">Enregistrer les taux</SubmitButton>
            <SubmitButton className="btn-ghost" name="reset" value="1">
              Revenir aux taux de départ
            </SubmitButton>
          </div>
        </form>
      </section>

      <section className={`${card} p-6`}>
        <h2 className="text-lg font-bold">Catégories sensibles (France et États-Unis)</h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          Badge « Catégorie sensible » et rappel de la mention publicité / collaboration commerciale (loi du 9 juin 2023 ; règles de la FTC aux
          États-Unis). Une ligne par catégorie : <code>Nom : mot, mot, …</code>. Le nom compte aussi comme mot-clé ; s’il est celui d’une catégorie
          Tagtout (Santé…), tous ses produits sont signalés. Recherche dans le titre et le rayon Amazon, en français et en anglais.
        </p>
        <form action={saveSensitiveRules}>
          <input type="hidden" name="liste" value="sensibles" />
          <label htmlFor="regles" className="sr-only">
            Catégories sensibles
          </label>
          <textarea id="regles" name="regles" rows={7} defaultValue={formatSensitiveRules(sensitiveRules)} className="field min-h-40 font-mono text-xs leading-relaxed" />
          <div className="mt-3 flex flex-wrap gap-2">
            <SubmitButton className="btn-secondary">Enregistrer la liste</SubmitButton>
            <SubmitButton className="btn-ghost" name="reset" value="1">
              Revenir à la liste de départ
            </SubmitButton>
          </div>
        </form>
      </section>

      <section className={`${card} p-6`}>
        <h2 className="text-lg font-bold">Promotion interdite en France</h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          Badge rouge « Promotion interdite en France » et texte « La loi du 9 juin 2023 interdit aux influenceurs de promouvoir ces produits. ». Ces
          produits restent visibles (fiche, espion, concurrents, enregistrés) mais sortent des produits gagnants français et de leur tri par gain
          estimé. Aux États-Unis : seulement le rappel FTC. Même format : <code>Nom : mot, mot, …</code>. Évite les mots trop courts
          (« cigarette » seul toucherait les chargeurs allume-cigarette).
        </p>
        <form action={saveSensitiveRules}>
          <input type="hidden" name="liste" value="interdits" />
          <label htmlFor="interdits" className="sr-only">
            Promotion interdite en France
          </label>
          <textarea id="interdits" name="regles" rows={4} defaultValue={formatSensitiveRules(prohibitedRules)} className="field min-h-28 font-mono text-xs leading-relaxed" />
          <div className="mt-3 flex flex-wrap gap-2">
            <SubmitButton className="btn-secondary">Enregistrer la liste</SubmitButton>
            <SubmitButton className="btn-ghost" name="reset" value="1">
              Revenir à la liste de départ
            </SubmitButton>
          </div>
        </form>
      </section>

      <section className={`${card} p-6`}>
        <h2 className="mb-3 text-lg font-bold">Ajouter des chaînes à surveiller ({MARKET_NAME[market]})</h2>
        <AddChannelsForm market={market} />
      </section>

      <section className={`${card} overflow-hidden`}>
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">
              Chaînes candidates ({candidates.length}){market === 'US' && <span className="ml-2 text-xs font-normal text-muted">{allCandidates.length} / {US_CANDIDATES_MAX} au plus pour la liste de départ US</span>}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Trouvées par recherche YouTube (gratuite{market === 'US' ? ', en anglais' : ''}) ou demandées par un abonné. Elles n’entrent dans le relevé payant que si tu les ajoutes.
              Recherches encore possibles aujourd’hui (FR + US) : {searches}.
            </p>
          </div>
          {isYoutubeConfigured() && (
            <form action={runDiscovery} className="flex gap-2">
              <input type="hidden" name="pays" value={market} />
              <label htmlFor="niche-decouverte" className="sr-only">
                Niche
              </label>
              <select id="niche-decouverte" name="niche" className="field h-9 py-1 text-sm" defaultValue="">
                <option value="">{market === 'US' ? 'Recherches de départ et niches' : 'Niches des abonnés'}</option>
                {NICHES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <SubmitButton className="btn-secondary btn-sm" pendingLabel="Recherche…">
                Chercher des chaînes
              </SubmitButton>
            </form>
          )}
        </div>
        {candidates.length ? (
          <ul className="divide-y divide-line">
            {candidates.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-3">
                  <ChannelAvatar src={c.thumbnail_url} title={c.title} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{c.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {[c.handle, c.subscribers !== null ? `${formatCompact(c.subscribers)} abonnés` : null, c.niche, c.origin === 'abonne' ? 'surveillée par un abonné' : c.keyword ? `« ${c.keyword} »` : null, formatAgo(c.found_at)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </a>
                <div className="flex gap-2">
                  {c.origin === 'abonne' && <Badge tone="accent">abonné</Badge>}
                  <form action={decideCandidate}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="decision" value="ajouter" />
                    <SubmitButton className="btn-secondary btn-sm" pendingLabel="Ajout…">
                      Surveiller
                    </SubmitButton>
                  </form>
                  <form action={decideCandidate}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="decision" value="ignorer" />
                    <SubmitButton className="btn-ghost btn-sm" pendingLabel="…">
                      Ignorer
                    </SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-4 text-sm text-muted">
            {isYoutubeConfigured() ? 'Aucune chaîne candidate en attente. La recherche tourne chaque jour à 7 h (Paris).' : 'Ajoute YOUTUBE_API_KEY pour chercher des chaînes.'}
          </p>
        )}
      </section>

      <section className={`${card} overflow-hidden`}>
        <CardTitle>Chaînes surveillées ({watched.length})</CardTitle>
        <ChannelTable channels={watched} counts={flat} watched />
      </section>
      <section className={`${card} overflow-hidden`}>
        <CardTitle>Chaînes espionnées par les abonnés ({spied.length})</CardTitle>
        <ChannelTable channels={spied.slice(0, 100)} counts={flat} watched={false} />
      </section>
      <section className={`${card} overflow-hidden`}>
        <CardTitle>Derniers relevés et imports</CardTitle>
        {history.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Aucun relevé pour l’instant.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="bg-surface">
                <tr>
                  <th className="table-head">Début</th>
                  <th className="table-head">Statut</th>
                  <th className="table-head">Source</th>
                  <th className="table-head text-right">Passages</th>
                  <th className="table-head text-right">Tags lus</th>
                  <th className="table-head text-right">Coût</th>
                  <th className="table-head">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {history.map((r) => {
                  if (r.job === IMPORT_JOB) {
                    const d = r.details as Partial<ImportResult> & { source?: string | null };
                    return (
                      <tr key={r.id}>
                        <td className="table-cell whitespace-nowrap">{new Date(r.started_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })}</td>
                        <td className="table-cell">{RUN_STATUS[r.status]}</td>
                        <td className="table-cell text-muted">import</td>
                        <td className="table-cell text-right">1 fichier</td>
                        <td className="table-cell text-right">{formatNumber(d.tags ?? 0)}</td>
                        <td className="table-cell text-right">payé chez Apify</td>
                        <td className="table-cell max-w-[280px] truncate text-xs text-muted" title={d.source ?? ''}>
                          {d.source ?? 'fichier'} · {d.products ?? 0} produits, {d.channels?.total ?? 0} chaînes
                        </td>
                      </tr>
                    );
                  }
                  const d = r.details as Partial<DailyDetails>;
                  const entries = d.runs ?? [];
                  const tags = entries.reduce((s, e) => s + (e.stats?.tags ?? 0), 0);
                  const cost = entries.reduce((s, e) => s + (e.costUsd ?? 0), 0);
                  const message = d.message ?? entries.find((e) => e.message)?.message ?? '';
                  const marketsOf = [...new Set(entries.map((e) => e.market ?? 'FR'))].join(' + ');
                  return (
                    <tr key={r.id}>
                      <td className="table-cell whitespace-nowrap">{new Date(r.started_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td className="table-cell">{RUN_STATUS[r.status]}</td>
                      <td className="table-cell text-muted">
                        {d.provider ?? <Missing />}
                        {marketsOf ? ` · ${marketsOf}` : ''}
                      </td>
                      <td className="table-cell text-right">
                        {entries.filter((e) => e.status === 'termine').length}/{entries.length}
                      </td>
                      <td className="table-cell text-right">{formatNumber(tags)}</td>
                      <td className="table-cell text-right">{cost ? usd(cost) : d.provider === 'exemple' ? 'gratuit' : <Missing label="Coût non renvoyé par Apify" />}</td>
                      <td className="table-cell max-w-[280px] truncate text-xs text-muted" title={message}>
                        {message || (r.status === 'ok' ? 'RAS' : r.status === 'en_cours' ? 'En cours…' : 'Échec sans message')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

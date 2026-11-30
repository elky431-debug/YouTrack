import { RefreshCw } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AddChannelsForm } from '@/components/admin-forms';
import { PageHeader } from '@/components/ui/page-header';
import { Missing } from '@/components/ui/missing';
import { Stat } from '@/components/ui/stat';
import { SubmitButton } from '@/components/ui/submit-button';
import { getRepo } from '@/lib/db';
import type { Channel } from '@/lib/db/types';
import { getProvider } from '@/lib/data/provider';
import { isNexscopeConfigured } from '@/lib/data/nexscope';
import { isYoutubeConfigured } from '@/lib/data/youtube';
import { env, isResendConfigured, isWhopConfigured, isSupabaseConfigured } from '@/lib/env';
import { formatAgo, formatCompact, formatNumber } from '@/lib/format';
import { IMPORT_JOB, type ImportResult } from '@/lib/jobs/import';
import { DAILY_JOB, type DailyDetails } from '@/lib/jobs/refresh';
import { decideCandidate, pollRefresh, runDiscovery, runEnrichment, runRefresh, saveNexscopeCap, setWatched } from './actions';
import { NICHES } from '@/lib/competitors';
import { searchesLeft } from '@/lib/jobs/discover';
import { ChannelAvatar } from '@/components/ui/thumb';
import { affordableCalls, getCreditsPerCall, getDailyCap, getSpentToday } from '@/lib/nexscope-budget';
import { costSummary } from '@/lib/costs';
import { AMAZON_BATCH } from '@/lib/data/nexscope';
import { getCostPerVideo } from '@/lib/jobs/video-scan';
import { formatPrice } from '@/lib/format';
import { readNexscopeBalance } from '@/lib/data/nexscope';

export const metadata: Metadata = { title: 'Admin' };

const RUN_STATUS = { en_cours: 'En cours', ok: 'Terminé', echec: 'Échec' } as const;

function ChannelTable({ channels, counts, watched }: { channels: Channel[]; counts: Map<string, { videos: number; products: number }>; watched: boolean }) {
  if (!channels.length) return <p className="px-5 py-6 text-sm text-muted">{watched ? 'Aucune chaîne surveillée : ajoute-les ci-dessus.' : 'Aucune chaîne espionnée par les abonnés.'}</p>;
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
                  <Link href={`/app/espion/${encodeURIComponent(c.id)}`} className="font-medium hover:underline">
                    {c.title}
                  </Link>
                  <span className="block text-xs text-muted">{c.handle ?? c.id}</span>
                </td>
                <td className="table-cell text-right">{c.subscribers !== null ? formatCompact(c.subscribers) : <Missing label="Abonnés masqués ou inconnus" />}</td>
                <td className="table-cell text-right">{n.videos}</td>
                <td className="table-cell text-right">{n.products}</td>
                <td className="table-cell text-muted">
                  {c.last_scraped_at ? formatAgo(c.last_scraped_at) : 'Pas encore'}
                  {c.last_run_status === 'echec' && <span className="ml-1 text-accent-ink">(échec)</span>}
                </td>
                <td className="table-cell text-right">
                  <form action={setWatched}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="watched" value={watched ? '0' : '1'} />
                    <button className="btn-ghost btn-sm text-muted">{watched ? 'Ne plus surveiller' : 'Surveiller'}</button>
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

export default async function AdminPage() {
  const repo = getRepo();
  const [catalog, runs] = await Promise.all([repo.loadCatalog(), repo.listCronRuns(15)]);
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
  const [cap, spent, perCall, balance, costs, queue, costPerVideo, candidates, searches, digests] = await Promise.all([
    getDailyCap(repo),
    getSpentToday(repo),
    getCreditsPerCall(repo),
    isNexscopeConfigured() ? readNexscopeBalance().catch(() => null) : Promise.resolve(null),
    costSummary(repo),
    repo.countQueue(),
    getCostPerVideo(repo),
    repo.listCandidates({ status: 'nouvelle', limit: 100 }),
    searchesLeft(repo),
    repo.listDigests({ sinceDay: new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10) }),
  ]);
  const digestCount = (status: string) => digests.filter((d) => d.status === status).length;
  const usd = (n: number) => formatPrice(n, 'USD');
  const lastDaily = (daily[0]?.details ?? {}) as Partial<DailyDetails>;

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Chaînes surveillées et relevés"
        description="Le relevé part chaque jour à 5 h (Paris) sur les chaînes surveillées. Les chaînes espionnées par les abonnés ne comptent pas dans les produits gagnants tant que tu ne les surveilles pas."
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
      <section className={`card mb-5 p-5 ${costs.alert ? 'border-accent ring-1 ring-accent' : ''}`}>
        <h2 className="mb-3 text-base font-semibold">Coûts des services payants</h2>
        {costs.blocked ? (
          <p role="alert" className="mb-3 rounded-xl border border-accent/25 bg-accent-soft px-3.5 py-2.5 text-sm font-medium text-accent-ink">
            Plafond du mois atteint ({usd(costs.limit)}) : plus aucun appel Apify ni Nexscope jusqu’au mois prochain.
          </p>
        ) : costs.alert ? (
          <p role="alert" className="mb-3 rounded-xl border border-accent/25 bg-accent-soft px-3.5 py-2.5 text-sm font-medium text-accent-ink">
            Alerte : la projection de fin de mois ({usd(costs.projectedMonth)}) dépasse {usd(costs.limit)}.
          </p>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-surface">
              <tr>
                <th className="table-head" />
                <th className="table-head text-right">Aujourd’hui</th>
                <th className="table-head text-right">Ce mois-ci</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr>
                <td className="table-cell">Apify</td>
                <td className="table-cell text-right">{usd(costs.apifyToday)}</td>
                <td className="table-cell text-right">{usd(costs.apifyMonth)}</td>
              </tr>
              <tr>
                <td className="table-cell">Nexscope</td>
                <td className="table-cell text-right">
                  {formatNumber(Math.round(costs.nexscopeCreditsToday))} crédits · {usd(costs.nexscopeUsdToday)}
                </td>
                <td className="table-cell text-right">
                  {formatNumber(Math.round(costs.nexscopeCreditsMonth))} crédits · {usd(costs.nexscopeUsdMonth)}
                </td>
              </tr>
              <tr className="font-semibold">
                <td className="table-cell">Total</td>
                <td className="table-cell text-right">{usd(costs.totalToday)}</td>
                <td className="table-cell text-right">{usd(costs.totalMonth)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
          <li>
            Estimation de fin de mois : <strong className={costs.alert ? 'text-accent-ink' : ''}>{usd(costs.projectedMonth)}</strong> (plafond {usd(costs.limit)})
          </li>
          <li>Budget Apify par jour : {usd(env.apifyDailyBudgetUsd)} (dont {usd(env.apifySpyReserveUsd)} gardés pour l’espion)</li>
          <li>
            Vidéos en attente de scan : {formatNumber(queue.todo)} · déjà scannées : {formatNumber(queue.done)} · coût estimé par vidéo : {usd(costPerVideo)}
          </li>
          {lastDaily.activeChannels !== undefined && (
            <li>
              Dernier relevé : {lastDaily.detected ?? 0} nouvelle(s) vidéo(s) sur {lastDaily.activeChannels} chaîne(s) active(s) · {lastDaily.inactiveChannels ?? 0} inactive(s) depuis 60 jours
            </li>
          )}
        </ul>
        <p className="mt-2 text-xs text-muted">
          Nexscope converti au tarif de {usd(env.nexscopeUsdPerCredit * 1000)} pour 1 000 crédits (NEXSCOPE_USD_PER_CREDIT). Apify : coût réel de chaque passage.
        </p>
      </section>
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Chaînes surveillées" value={formatNumber(watched.length)} hint={`${spied.length} espionnées par les abonnés`} />
        <Stat label="Vidéos avec produits" value={formatNumber(catalog.videos.length)} />
        <Stat label="Produits" value={formatNumber(catalog.products.length)} />
        <Stat label="Dernier relevé" value={daily[0] ? RUN_STATUS[daily[0].status] : 'Jamais'} hint={daily[0] ? formatAgo(daily[0].started_at) : undefined} />
      </section>
      <section className="card mb-5 p-5 text-sm">
        <h2 className="mb-3 text-base font-semibold">Branchements</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          <li>Données : {provider === 'apify' ? `Apify (${env.apifyActorId}, pays ${env.apifyCountry})` : 'données d’exemple (APIFY_TOKEN absent)'}</li>
          <li>API YouTube Data : {isYoutubeConfigured() ? 'branchée' : 'absente (YOUTUBE_API_KEY)'}</li>
          <li>Base : {isSupabaseConfigured() ? 'Supabase' : 'fichier local'}</li>
          <li>Paiement : {isWhopConfigured() ? 'Whop' : 'simulé (WHOP_API_KEY absent)'}</li>
          <li>
            Amazon (Nexscope) : {isNexscopeConfigured() ? 'branché' : 'absent (NEXSCOPE_API_KEY)'} · {amazon.enriched} produits enrichis sur {amazon.total}
          </li>
          <li>
            Alertes e-mail (Resend) : {isResendConfigured() ? 'branchées' : 'absentes (RESEND_API_KEY, EMAIL_FROM)'} · 7 derniers jours : {digestCount('envoye')} envoyée
            {digestCount('envoye') > 1 ? 's' : ''}
            {digestCount('simule') ? `, ${digestCount('simule')} simulée${digestCount('simule') > 1 ? 's' : ''}` : ''}
            {digestCount('echec') ? `, ${digestCount('echec')} en échec` : ''}
          </li>
        </ul>
      </section>
      <section className="card mb-5 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Nexscope : enrichissement Amazon</h2>
          {isNexscopeConfigured() && (
            <form action={runEnrichment}>
              <SubmitButton className="btn-secondary btn-sm" pendingLabel="Enrichissement…">
                Enrichir maintenant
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
          {balance !== null && <li>Solde Nexscope : {formatNumber(balance)} crédits</li>}
        </ul>
        <form action={saveNexscopeCap} className="mt-4 flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="cap" className="label">
              Plafond de crédits par jour
            </label>
            <input id="cap" name="cap" inputMode="numeric" defaultValue={cap} className="field w-40" />
          </div>
          <SubmitButton className="btn-secondary">Enregistrer le plafond</SubmitButton>
        </form>
        <p className="mt-2 text-xs text-muted">
          Enrichis : les produits ouverts ou enregistrés par un abonné et le top 50 des produits gagnants, une seule fois chacun ; mise à jour une fois
          par mois pour le top 30. Les autres attendent.
        </p>
      </section>
      <section className="card mb-5 p-5">
        <h2 className="mb-3 text-base font-semibold">Ajouter des chaînes à surveiller</h2>
        <AddChannelsForm />
      </section>
      <section className="card mb-5 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Chaînes candidates ({candidates.length})</h2>
            <p className="mt-0.5 text-xs text-muted">
              Trouvées par recherche YouTube (gratuite) ou demandées par un abonné qui les surveille. Elles n’entrent dans le relevé payant que si tu les
              ajoutes. Recherches encore possibles aujourd’hui : {searches}.
            </p>
          </div>
          {isYoutubeConfigured() && (
            <form action={runDiscovery} className="flex gap-2">
              <label htmlFor="niche-decouverte" className="sr-only">
                Niche
              </label>
              <select id="niche-decouverte" name="niche" className="field h-9 min-h-0 py-1 text-sm" defaultValue="">
                <option value="">Niches des abonnés</option>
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
                    <span className="block truncate text-sm font-medium">{c.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {[
                        c.handle,
                        c.subscribers !== null ? `${formatCompact(c.subscribers)} abonnés` : null,
                        c.niche,
                        c.origin === 'abonne' ? 'surveillée par un abonné' : c.keyword ? `« ${c.keyword} »` : null,
                        formatAgo(c.found_at),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </a>
                <div className="flex gap-2">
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
                    <SubmitButton className="btn-ghost btn-sm text-muted" pendingLabel="…">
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
      <section className="card mb-5 overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 text-base font-semibold">Chaînes surveillées ({watched.length})</h2>
        <ChannelTable channels={watched} counts={flat} watched />
      </section>
      <section className="card mb-5 overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 text-base font-semibold">Chaînes espionnées par les abonnés ({spied.length})</h2>
        <ChannelTable channels={spied.slice(0, 100)} counts={flat} watched={false} />
      </section>
      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 text-base font-semibold">Derniers relevés et imports</h2>
        {history.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Aucun relevé ni import pour l’instant.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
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
                        <td className="table-cell text-right text-muted">payé chez Apify</td>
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
                  return (
                    <tr key={r.id}>
                      <td className="table-cell whitespace-nowrap">{new Date(r.started_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td className="table-cell">{RUN_STATUS[r.status]}</td>
                      <td className="table-cell text-muted">{d.provider ?? <Missing />}</td>
                      <td className="table-cell text-right">
                        {entries.filter((e) => e.status === 'termine').length}/{entries.length}
                      </td>
                      <td className="table-cell text-right">{formatNumber(tags)}</td>
                      <td className="table-cell text-right">{cost ? `${cost.toFixed(2)} $` : d.provider === 'exemple' ? 'gratuit' : <Missing label="Coût non renvoyé par Apify" />}</td>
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

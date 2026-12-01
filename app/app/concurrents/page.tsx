import { Bell, ChevronRight, Swords, Target } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { MyChannelForm } from '@/components/competitors/channel-form';
import { Progression } from '@/components/competitors/progression';
import { WatchButton } from '@/components/competitors/watch-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { ExportButton } from '@/components/products/export-button';
import { SubmitButton } from '@/components/ui/submit-button';
import { CardTitle, IconChip } from '@/components/ui/surface';
import { ChannelAvatar, VideoThumb } from '@/components/ui/thumb';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { competitorNews, isNiche, NICHES, rankCompetitors, type CompetitorSort, type Niche } from '@/lib/competitors';
import { getRepo } from '@/lib/db';
import type { CompetitorProfile } from '@/lib/db/types';
import { messages, type Messages } from '@/lib/i18n';
import { viewerContext } from '@/lib/viewer-i18n';
import { forgetMyChannel, markNewsSeen, saveMyNiche } from './actions';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').nav.competitors };
}

function NicheForm({ current, m }: { current: string | null; m: Messages }) {
  const t = m.competitors;
  return (
    <form action={saveMyNiche} className="space-y-3">
      <label htmlFor="niche" className="label">
        {t.niche}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select id="niche" name="niche" defaultValue={current ?? ''} className="field flex-1" required>
          <option value="" disabled>
            {t.chooseNiche}
          </option>
          {NICHES.map((n) => (
            <option key={n} value={n}>
              {m.categories[n] ?? n}
            </option>
          ))}
        </select>
        <SubmitButton pendingLabel="…" className="btn-secondary">
          {t.seeCompetitors}
        </SubmitButton>
      </div>
    </form>
  );
}

function Setup({ profile, unknownNiche, m }: { profile: CompetitorProfile | null; unknownNiche: boolean; m: Messages }) {
  const t = m.competitors;
  return (
    <>
      {unknownNiche && (
        <div className="mb-5">
          <Notice tone="warn">{t.unknownNiche}</Notice>
        </div>
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-accent bg-bg p-6 ring-1 ring-accent">
          <IconChip size="lg" className="mb-4">
            <Target className="h-5 w-5" />
          </IconChip>
          <h2 className="text-lg font-bold">{t.myChannel}</h2>
          <p className="mb-5 mt-1 text-sm leading-relaxed text-muted">{t.myChannelText}</p>
          <MyChannelForm defaultUrl={profile?.channel_url ?? ''} labels={{ channelLink: t.channelLink, placeholder: t.channelPlaceholder, submit: t.findNiche, reading: t.reading }} />
        </section>
        <section className="rounded-2xl border border-line bg-bg p-6">
          <IconChip size="lg" tone="neutral" className="mb-4">
            <Swords className="h-5 w-5" />
          </IconChip>
          <h2 className="text-lg font-bold">{t.orNiche}</h2>
          <p className="mb-5 mt-1 text-sm leading-relaxed text-muted">{t.orNicheText}</p>
          <NicheForm current={profile?.niche ?? null} m={m} />
        </section>
      </div>
    </>
  );
}

export default async function CompetitorsPage({ searchParams }: { searchParams: { tri?: string; modifier?: string; niche?: string } }) {
  const viewer = await requireSubscriber('/app/concurrents');
  const { m, f, locale, market } = viewerContext(viewer);
  const t = m.competitors;
  const repo = getRepo();
  const [profile, watched, catalog] = await Promise.all([repo.getCompetitorProfile(viewer.user.id), repo.listWatchedCompetitors(viewer.user.id), getCatalog(market)]);
  const niche: Niche | null = isNiche(profile?.niche) ? profile.niche : null;
  const nicheLabel = niche ? (m.categories[niche] ?? niche) : '';
  const editing = searchParams.modifier === '1' || !niche;
  const watchLabels = { watch: t.watch, watchShort: t.watchShort, unwatch: t.unwatch, adding: t.adding, stopping: t.stopping };

  const header = <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />;

  if (editing) {
    return (
      <>
        {header}
        <Setup profile={profile} unknownNiche={searchParams.niche === 'inconnue'} m={m} />
        {niche && (
          <p className="mt-5 text-sm">
            <Link href="/app/concurrents" className="text-muted underline hover:text-fg">
              {t.backTo(nicheLabel)}
            </Link>
          </p>
        )}
      </>
    );
  }

  const sort: CompetitorSort = searchParams.tri === 'progression' ? 'progression' : 'vues';
  const rows = rankCompetitors(catalog, niche, { exclude: profile?.channel_id, sort });
  const watchedIds = new Set(watched.map((w) => w.channel_id));
  const news = competitorNews(catalog, watched, 8);
  const unseen = news.filter((n) => n.unseen).length;
  const scores = profile?.niche_scores ?? {};
  const details = [scores._produits ? t.taggedProducts(scores._produits) : null, scores._titres ? t.titles(scores._titres) : null].filter(Boolean).join(', ');

  return (
    <>
      {header}

      <section className="mb-6 flex flex-col gap-4 rounded-2xl border border-line bg-bg p-5 sm:flex-row sm:items-center">
        <IconChip size="lg">
          <Target className="h-5 w-5" />
        </IconChip>
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            {t.yourNiche} <strong className="text-base">{nicheLabel}</strong>
          </p>
          <p className="text-xs text-muted">
            {profile?.niche_source === 'chaine' && profile.channel_title
              ? t.fromChannel(profile.channel_title, details)
              : profile?.channel_title
                ? t.chosenWithChannel(profile.channel_title)
                : t.chosenNoChannel}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/app/concurrents?modifier=1" className="btn-secondary btn-sm">
            {t.change}
          </Link>
          {profile?.channel_id && (
            <form action={forgetMyChannel}>
              <button type="submit" className="btn-ghost btn-sm">
                {t.forget}
              </button>
            </form>
          )}
        </div>
      </section>

      {watched.length > 0 && (
        <section className="mb-6 overflow-hidden rounded-2xl border border-line bg-bg" aria-labelledby="nouveautes">
          <CardTitle
            id="nouveautes"
            icon={<Bell className="h-4 w-4 text-accent" aria-hidden="true" />}
            action={
              unseen > 0 ? (
                <form action={markNewsSeen}>
                  <button type="submit" className="btn-ghost btn-sm">
                    {t.markSeen}
                  </button>
                </form>
              ) : undefined
            }
          >
            {t.newsTitle}
            {unseen > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-on-accent">{unseen}</span>}
          </CardTitle>
          {news.length ? (
            <ul className="divide-y divide-line">
              {news.map((n) => (
                <li key={`${n.channel.id}-${n.video.id}`} className="flex items-start gap-3 px-5 py-3">
                  <VideoThumb videoId={n.video.id} isShort={n.video.is_short} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">
                      {n.unseen && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" aria-label={t.newDot} />}
                      <Link href={`/app/concurrents/${encodeURIComponent(n.channel.id)}`} className="font-semibold text-fg hover:underline">
                        {n.channel.title}
                      </Link>{' '}
                      · {f.ago(n.video.published_at ?? n.foundAt)}
                    </p>
                    <a href={n.video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-1 text-sm font-semibold hover:underline">
                      {n.video.title}
                    </a>
                    <p className="mt-1 flex flex-wrap gap-1.5">
                      {n.products.slice(0, 4).map((p) => (
                        <Link key={p.id} href={`/app/produits/${p.id}`} className="chip max-w-full truncate hover:text-fg">
                          {p.title}
                        </Link>
                      ))}
                      {n.products.length > 4 && <span className="chip">+{n.products.length - 4}</span>}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-sm text-muted">{t.noNews}</p>
          )}
          <p className="border-t border-line bg-surface px-5 py-2.5 text-xs text-muted">
            {t.emailNote}{' '}
            <Link href="/app/compte" className="font-semibold text-fg underline">
              {t.emailSettings}
            </Link>
          </p>
        </section>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{rows.length ? t.countInNiche(f.number(rows.length), rows.length) : t.nicheChannels}</h2>
        <div className="flex flex-wrap items-center gap-2">
        {rows.length > 0 && (
          <ExportButton href={`/api/export/concurrents${sort === 'progression' ? '?tri=progression' : ''}`} allowed={viewer.limits.csvExport} label={m.exports.button} locked={m.exports.locked} />
        )}
        <nav aria-label={t.sort} className="inline-flex rounded-xl border border-line-strong p-1">
          {(['vues', 'progression'] as const).map((id) => (
            <Link
              key={id}
              href={id === 'vues' ? '/app/concurrents' : `/app/concurrents?tri=${id}`}
              aria-current={sort === id ? 'page' : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${sort === id ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`}
            >
              {t.sorts[id]}
            </Link>
          ))}
        </nav>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Swords} title={t.emptyTitle(nicheLabel)}>
          {t.emptyText}
          <Link href="/app/espion" className="underline">
            {t.spyLink}
          </Link>
          .
        </EmptyState>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-line bg-bg">
          <ol className="divide-y divide-line">
            {rows.map((r, i) => (
              <li key={r.channel.id} className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-surface/60 sm:flex-row sm:items-center sm:px-5">
                <Link href={`/app/concurrents/${encodeURIComponent(r.channel.id)}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold ${i < 3 ? 'bg-fg text-bg' : 'bg-surface text-muted'}`}>{i + 1}</span>
                  <ChannelAvatar src={r.channel.thumbnail_url} title={r.channel.title} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{r.channel.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {[
                        r.channel.subscribers !== null ? m.common.subscribers(f.compact(r.channel.subscribers)) : r.channel.handle,
                        t.rowNiche(r.nicheProducts, nicheLabel),
                        t.rowVideos(r.videos),
                        r.lastTaggedAt ? t.last(f.ago(r.lastTaggedAt)) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </Link>
                <div className="flex items-center justify-between gap-4 pl-10 sm:justify-end sm:pl-0">
                  <div className="text-right">
                    <p className="text-sm font-bold tabular-nums">{f.compact(r.views30)}</p>
                    <p className="text-[11px] text-muted">{t.views30}</p>
                  </div>
                  <div className="w-20 text-right">
                    <Progression value={r.progression} locale={locale} newLabel={t.nouveau} />
                  </div>
                  <WatchButton channelId={r.channel.id} watched={watchedIds.has(r.channel.id)} compact labels={watchLabels} />
                  <Link href={`/app/concurrents/${encodeURIComponent(r.channel.id)}`} className="hidden text-muted hover:text-fg sm:block" aria-label={t.see(r.channel.title)}>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="mt-3 text-xs text-muted">{t.legend}</p>
    </>
  );
}

import { ExternalLink, Info, PackageSearch } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { OldVideosForm } from '@/components/old-videos/old-videos-form';
import { EmptyState } from '@/components/ui/empty-state';
import { LockedFeature } from '@/components/ui/locked-feature';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { ChannelAvatar, ProductThumb, VideoThumb } from '@/components/ui/thumb';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getCommissionRates } from '@/lib/commission';
import { cx } from '@/lib/cx';
import { parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import { messages } from '@/lib/i18n';
import { cacheSince, OLD_VIDEOS_CACHE_DAYS } from '@/lib/jobs/old-videos';
import { suggestProducts } from '@/lib/old-videos';
import { getFlagRules, isPromotionBanned } from '@/lib/sensitive';
import { viewerContext } from '@/lib/viewer-i18n';
import { videoUrl } from '@/lib/youtube-urls';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').oldVideos.title };
}

/**
 * « Monétise tes anciennes vidéos » (offre Pro) : les 50 dernières vidéos de la chaîne de l'abonné (API YouTube Data,
 * gratuite) et, pour chacune, 3 produits de la base qui collent à son sujet, triés par vues chez les autres créateurs,
 * avec le gain estimé par vente. 1 nouvelle chaîne par jour, résultats gardés 7 jours.
 */
export default async function OldVideosPage({ searchParams }: { searchParams: { analyse?: string; filtre?: string } }) {
  const viewer = await requireSubscriber('/app/anciennes-videos');
  const { m, f, market } = viewerContext(viewer);
  const t = m.oldVideos;
  const header = <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />;
  if (!viewer.limits.oldVideosPerDay) {
    return (
      <>
        {header}
        <LockedFeature text={t.locked} cta={m.pricing.upgrade(m.pricing.plans.pro.name)} />
      </>
    );
  }

  const repo = getRepo();
  const now = new Date();
  // Table absente en ligne tant que la migration 0011 n'est pas passée : page affichée, analyse indisponible.
  let unavailable = false;
  const recent = await repo.listVideoAnalyses(viewer.user.id, cacheSince(now)).catch((error) => {
    console.error('[anciennes vidéos]', error instanceof Error ? error.message : error);
    unavailable = true;
    return [];
  });
  const usedToday = recent.filter((a) => parisDay(new Date(a.created_at)) === parisDay(now)).length;
  const left = Math.max(0, viewer.limits.oldVideosPerDay - usedToday);
  const selectedId = searchParams.analyse && recent.some((a) => a.id === searchParams.analyse) ? searchParams.analyse : recent[0]?.id;
  const analysis = selectedId ? await repo.getVideoAnalysis(selectedId) : null;
  const onlyMatched = searchParams.filtre === 'produits';

  let rows: ReturnType<typeof suggestProducts> = [];
  if (analysis) {
    const [catalog, rates, flags] = await Promise.all([getCatalog(market), getCommissionRates(repo, market), getFlagRules(repo)]);
    rows = suggestProducts(analysis.videos, catalog, {
      channelId: analysis.channel_id,
      rates,
      exclude: (p) => isPromotionBanned(p, market, flags),
    });
  }
  const matchedCount = rows.filter((r) => r.suggestions.length).length;
  const shown = onlyMatched ? rows.filter((r) => r.suggestions.length) : rows;
  const href = (filtre: string | null) => `/app/anciennes-videos?analyse=${encodeURIComponent(analysis?.id ?? '')}${filtre ? `&filtre=${filtre}` : ''}`;

  return (
    <>
      {header}
      <section className="mb-6 rounded-2xl border border-line bg-bg p-5">
        <OldVideosForm labels={{ label: t.label, placeholder: t.placeholder, submit: t.submit, analysing: t.analysing }} />
        <p className="mt-3 text-xs text-muted">
          {t.rules} · <span className={cx('font-semibold', left ? 'text-gain' : 'text-warn')}>{t.leftToday(left)}</span>
        </p>
      </section>

      {unavailable && (
        <div className="mb-6">
          <Notice tone="warn">{t.errors.indisponible}</Notice>
        </div>
      )}

      {recent.length > 0 && (
        <nav aria-label={t.recent} className="mb-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t.recent}</p>
          <ul className="flex flex-wrap gap-2">
            {recent.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/app/anciennes-videos?analyse=${encodeURIComponent(a.id)}`}
                  aria-current={a.id === analysis?.id ? 'page' : undefined}
                  className={cx(
                    'inline-flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-semibold transition-colors',
                    a.id === analysis?.id ? 'border-accent/40 bg-accent-light text-accent-dark' : 'border-line hover:bg-surface',
                  )}
                >
                  <ChannelAvatar src={a.channel_thumbnail} title={a.channel_title} />
                  {a.channel_title}
                  <span className="text-xs font-normal text-muted">{f.day(a.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {!analysis ? (
        <EmptyState icon={PackageSearch} title={t.emptyTitle}>
          {t.emptyText}
        </EmptyState>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-line bg-bg">
          <div className="flex flex-wrap items-center gap-4 border-b border-line p-5">
            <ChannelAvatar src={analysis.channel_thumbnail} title={analysis.channel_title} size="lg" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-bold">{analysis.channel_title}</h2>
              <p className="text-sm text-muted">
                {t.analysedOn(f.day(analysis.created_at))} · {t.keptUntil(f.day(new Date(new Date(analysis.created_at).getTime() + OLD_VIDEOS_CACHE_DAYS * 86_400_000).toISOString()))}
              </p>
              {!analysis.sample && (
                <a href={analysis.channel_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
                  {t.seeChannel}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold">{t.summary(matchedCount, rows.length)}</p>
              <div className="mt-2 inline-flex rounded-xl border border-line-strong p-1 text-xs font-semibold">
                <Link href={href(null)} aria-current={!onlyMatched ? 'true' : undefined} className={cx('rounded-lg px-3 py-1.5', !onlyMatched ? 'bg-fg text-bg' : 'text-muted hover:text-fg')}>
                  {t.filterAll}
                </Link>
                <Link href={href('produits')} aria-current={onlyMatched ? 'true' : undefined} className={cx('rounded-lg px-3 py-1.5', onlyMatched ? 'bg-fg text-bg' : 'text-muted hover:text-fg')}>
                  {t.filterMatched}
                </Link>
              </div>
            </div>
          </div>
          {analysis.sample && (
            <div className="border-b border-line p-4">
              <Notice tone="warn">{t.sample}</Notice>
            </div>
          )}
          <ol className="divide-y divide-line">
            {shown.map(({ video, suggestions }) => {
              const meta = [video.views !== null ? t.views(f.compact(video.views)) : null, video.published_at ? f.day(video.published_at) : null, video.is_short === null ? null : video.is_short ? m.common.short : m.common.long]
                .filter(Boolean)
                .join(' · ');
              return (
                <li key={video.id} className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
                  <div className="flex min-w-0 gap-3">
                    <VideoThumb videoId={video.id} isShort={video.is_short} />
                    <div className="min-w-0">
                      {analysis.sample ? (
                        <p className="line-clamp-2 text-sm font-semibold">{video.title}</p>
                      ) : (
                        <a href={videoUrl(video.id, video.is_short)} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-semibold hover:underline">
                          {video.title}
                        </a>
                      )}
                      {meta && <p className="mt-1 text-xs text-muted">{meta}</p>}
                    </div>
                  </div>
                  {suggestions.length === 0 ? (
                    <p className="self-center text-sm text-muted">{t.noMatch}</p>
                  ) : (
                    <ul className="grid gap-2 sm:grid-cols-3">
                      {suggestions.map((s) => (
                        <li key={s.product.id} className="rounded-xl border border-line p-2.5">
                          <Link href={`/app/produits/${s.product.id}`} className="flex gap-2.5 hover:underline">
                            <ProductThumb src={s.product.image_url} merchant={s.product.merchant} size="sm" />
                            <span className="line-clamp-2 text-xs font-semibold">{s.product.title}</span>
                          </Link>
                          <p className="mt-2 text-[11px] text-muted">{t.others(f.compact(s.othersViews), s.othersCreators)}</p>
                          {s.gain && (
                            <p className="text-xs font-semibold text-gain">
                              ≈ {f.price(s.gain.amount, s.product.currency)} {t.perSale}
                            </p>
                          )}
                          <p className="mt-1 line-clamp-1 text-[11px] text-subtle">{t.matched(s.matched.join(', '))}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="space-y-1.5 border-t border-line bg-surface/60 p-5 text-xs text-muted">
            <p className="flex gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t.howTo}
            </p>
            <p className="pl-5">{t.estimate}</p>
          </div>
        </section>
      )}
    </>
  );
}

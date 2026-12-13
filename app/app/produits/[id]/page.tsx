import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppearanceChart } from '@/components/charts/appearance-chart';
import { SaveButton } from '@/components/products/save-button';
import { ProductFlagBadge, ProductFlagNotice } from '@/components/products/product-flags';
import { ScriptCard, ScriptGenerator, type ScriptLabels } from '@/components/products/script-generator';
import { LinkButton } from '@/components/ui/button';
import { FormatBadge } from '@/components/ui/format-badge';
import { Rating } from '@/components/ui/rating';
import { Stat } from '@/components/ui/stat';
import { CardTitle } from '@/components/ui/surface';
import { ProductThumb, VideoThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { estimateGainPerSale, getCommissionRates } from '@/lib/commission';
import { addDays, dayOf, monthStartIso, parisDay } from '@/lib/dates';
import { getRepo } from '@/lib/db';
import { toMarket } from '@/lib/markets';
import { appearanceCurve, productVideos, productViewsPerDay, snapshotDays, viewsPerDay } from '@/lib/ranking';
import { isCategory } from '@/lib/categories';
import { getFlagRules, productFlags } from '@/lib/sensitive';
import { viewerContext } from '@/lib/viewer-i18n';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const product = await getRepo().getProduct(params.id);
  return { title: product?.title ?? 'Tagtout' };
}

export default async function ProductPage({ params, searchParams }: { params: { id: string }; searchParams: { periode?: string } }) {
  const viewer = await requireSubscriber(`/app/produits/${params.id}`);
  const { m, f, locale } = viewerContext(viewer);
  const t = m.product;
  const repo = getRepo();
  const product = await repo.getProduct(params.id);
  if (!product) notFound();
  // Fiche ouverte par un abonné : le produit Amazon passe dans la file d'enrichissement (une seule fois par produit).
  const awaitingAmazon = product.merchant === 'Amazon' && !product.enriched_at;
  if (awaitingAmazon && !product.enrich_requested_at) await repo.requestEnrichment(product.id, new Date().toISOString());
  const today = parisDay();
  const market = toMarket(product.market ?? viewer.market);
  const [catalog, saved, rates, flagRules] = await Promise.all([getCatalog(market), repo.listSavedProducts(viewer.user.id), getCommissionRates(repo, market), getFlagRules(repo)]);
  const flags = productFlags(product, market, flagRules);
  const scriptLimit = viewer.limits.scriptsPerMonth;
  const [scriptsUsed, previousScripts] =
    scriptLimit > 0
      ? await Promise.all([repo.countAiScripts(viewer.user.id, new Date(monthStartIso()).toISOString()), repo.listAiScripts(viewer.user.id, { productId: product.id, limit: 3 })])
      : [0, []];
  const sc = m.scripts;
  const scriptLabels: ScriptLabels = {
    generate: sc.generate,
    generating: sc.generating,
    hook: sc.hook,
    beats: sc.beats,
    description: sc.description,
    copy: sc.copy,
    copied: sc.copied,
    simulated: sc.simulated,
    previous: sc.previous,
    review: sc.review,
  };
  // Promotion interdite en France : pas de gain estimé (rien qui pousse à le promouvoir).
  const gain = flags.prohibited ? null : estimateGainPerSale(product, rates);
  const flagged = Boolean(flags.prohibited || flags.sensitive);
  const items = productVideos(catalog, product.id);
  const history = await repo.listDailyViews({ videoIds: items.map((i) => i.video.id), sinceDay: addDays(today, -90) });
  const curve = appearanceCurve(items, history, today);
  const gain7 = items.reduce((s, i) => s + (i.video.views_gain_7d ?? 0), 0);
  const gain30 = items.reduce((s, i) => s + (i.video.views_gain_30d ?? 0), 0);
  const totalViews = items.reduce((s, i) => s + (i.video.views ?? 0), 0);
  const channels = new Set(items.map((i) => i.video.channel_id));
  const firstSeen = items.map((i) => dayOf(i.video.published_at) ?? dayOf(i.taggedSince)).filter((d): d is string => Boolean(d)).sort()[0] ?? null;
  const back = searchParams.periode === '30' ? '/app/produits?periode=30' : '/app/produits';
  const now = Date.now();
  const perDay = productViewsPerDay(items.map((i) => i.video), now);
  const showCurve = snapshotDays(history) >= 2;
  const category = product.marketplace_category ?? (product.category ? (m.categories[product.category] ?? product.category) : null);
  const fmt = { short: m.common.short, long: m.common.long };

  return (
    <>
      <Link href={back} className="-ml-2 mb-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-muted transition-colors hover:bg-fg/5 hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t.back}
      </Link>
      <header className="mb-6 flex flex-col gap-5 rounded-2xl border border-line bg-bg p-6 sm:flex-row sm:items-center">
        <ProductThumb src={product.image_url} merchant={product.merchant} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-2">{[product.merchant, category].filter(Boolean).join(' · ') || t.fallbackEyebrow}</p>
          <h1 className="text-xl font-bold leading-snug tracking-tight sm:text-2xl">{product.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            {product.price !== null && <span className="text-lg font-bold">{f.price(product.price, product.currency)}</span>}
            <Rating value={product.rating} count={product.reviews_count} size="md" locale={locale} />
            <ProductFlagBadge flags={flags} market={market} m={m} />
          </div>
          {awaitingAmazon && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-fg">{t.awaiting}</p>}
          <p className="mt-2 text-xs text-muted">
            {product.enriched_at ? t.dataOf(product.merchant ?? t.theMerchant, f.day(product.enriched_at)) : product.price === null ? t.seeMerchantPrice : ''}
            {t.commission}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-col">
          <SaveButton productId={product.id} saved={saved.some((s) => s.product_id === product.id)} labels={{ save: m.save.save, saved: m.save.saved }} />
          {product.url && (
            <a href={product.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary">
              {product.merchant ? t.seeAt(product.merchant) : t.seeAtMerchant}
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      {flagged && (
        <div className="mb-6">
          <ProductFlagNotice flags={flags} market={market} m={m} />
        </div>
      )}

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label={t.stats.views7} value={f.compact(gain7)} />
        <Stat label={t.stats.views30} value={f.compact(gain30)} />
        <Stat label={t.stats.total} value={f.compact(totalViews)} />
        <Stat label={t.stats.videos} value={f.number(items.length)} hint={m.common.channels(channels.size)} />
        <Stat label={t.stats.first} value={firstSeen ? f.day(firstSeen) : null} />
        <Stat label={t.stats.rank} value={product.sales_rank !== null ? m.products.rankValue(f.number(product.sales_rank)) : null} hint={t.stats.rankHint(product.marketplace_category)} />
      </section>

      {/* Calculateur de commission : prix × taux du barème selon la catégorie (caché sans prix ou si la promotion est interdite). */}
      {gain && product.price !== null && (
        <section className="mb-6 rounded-2xl border border-line bg-bg p-5 sm:p-6" aria-labelledby="calculateur">
          <h2 id="calculateur" className="eyebrow">
            {t.calculator.title}
          </h2>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-3 text-sm">
            <span className="rounded-xl border border-line bg-surface px-3 py-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">{t.calculator.price}</span>
              <span className="text-base font-bold tabular-nums">{f.price(product.price, product.currency)}</span>
            </span>
            <span className="text-lg font-semibold text-muted" aria-hidden="true">
              ×
            </span>
            <span className="rounded-xl border border-line bg-surface px-3 py-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">
                {t.calculator.rate(isCategory(gain.basis) ? (m.categories[gain.basis] ?? gain.basis) : t.rateBasis[gain.basis])}
              </span>
              <span className="text-base font-bold tabular-nums">{f.percent(gain.rate / 100)}</span>
            </span>
            <span className="text-lg font-semibold text-muted" aria-hidden="true">
              =
            </span>
            <span className="rounded-xl border border-gain/30 bg-gain-soft px-4 py-2 text-gain">
              <span className="text-2xl font-bold tabular-nums">≈ {f.price(gain.amount, product.currency)}</span> <span className="font-semibold">{t.calculator.result}</span>
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">{t.calculator.note}</p>
        </section>
      )}

      {showCurve ? (
        <section className="mb-6 rounded-2xl border border-line bg-bg p-6">
          <h2 className="text-lg font-bold">{t.curveTitle}</h2>
          <p className="mb-4 mt-1 text-sm text-muted">{t.curveText}</p>
          <AppearanceChart points={curve} locale={locale} labels={t.chart} />
        </section>
      ) : (
        perDay !== null && (
          <section className="mb-6 flex flex-col gap-1 rounded-2xl border border-line bg-bg p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold">{t.perDayTitle}</h2>
              <p className="mt-1 text-sm text-muted">{t.perDayText}</p>
            </div>
            <p className="text-3xl font-bold tracking-tight">
              ≈ {f.compact(Math.round(perDay))}
              <span className="ml-1 text-base font-medium text-muted">{t.perDayUnit}</span>
            </p>
          </section>
        )
      )}

      {/* Offre Pro : script Short par IA (jamais pour un produit à la promotion interdite en France). */}
      {!flags.prohibited && (
        <section className="mb-6 rounded-2xl border border-line bg-bg p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">{sc.title}</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted">{scriptLimit > 0 ? sc.intro : sc.locked}</p>
            </div>
            {scriptLimit > 0 && <span className="rounded-full bg-surface px-3 py-1 text-xs font-semibold tabular-nums text-muted">{sc.quota(scriptsUsed, scriptLimit)}</span>}
          </div>
          <div className="mt-5">
            {scriptLimit > 0 ? (
              <div className="space-y-5">
                <ScriptGenerator productId={product.id} labels={scriptLabels} />
                {previousScripts.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold">{sc.previous}</h3>
                    <div className="grid gap-4 lg:grid-cols-2">
                      {previousScripts.map((s) => (
                        <ScriptCard key={s.id} script={s} labels={scriptLabels} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <LinkButton href="/abonnement" variant="secondary" size="sm" arrow>
                {m.pricing.upgrade(m.pricing.plans.pro.name)}
              </LinkButton>
            )}
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-line bg-bg">
        <CardTitle>{t.videosTitle}</CardTitle>
        <ul className="divide-y divide-line">
          {items.map(({ video, channel }) => (
            <li key={video.id} className="flex items-center gap-3 px-5 py-3">
              <VideoThumb videoId={video.id} isShort={video.is_short} />
              <div className="min-w-0 flex-1">
                <a href={video.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-semibold hover:underline">
                  {video.title}
                </a>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  {channel && (
                    <Link href={`/app/espion/${encodeURIComponent(channel.id)}`} className="font-semibold text-fg hover:underline">
                      {channel.title}
                    </Link>
                  )}
                  {video.published_at && <span>{f.day(video.published_at)}</span>}
                  <FormatBadge isShort={video.is_short} labels={fmt} />
                </p>
              </div>
              {video.views !== null && (
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold">{t.viewsCount(f.compact(video.views))}</p>
                  <p className="text-xs text-muted">
                    {showCurve && video.views_gain_7d ? t.in7(f.compact(video.views_gain_7d)) : viewsPerDay(video, now) !== null ? t.perDay(f.compact(Math.round(viewsPerDay(video, now)!))) : null}
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

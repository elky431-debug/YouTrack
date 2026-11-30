import { Check, Eye, ScanSearch, Swords, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Pricing } from '@/components/public/pricing';
import { SectionHeading } from '@/components/public/section-heading';
import { SiteFooter, SiteHeader } from '@/components/public/site-chrome';
import { AnnouncementPill } from '@/components/ui/announcement-pill';
import { LinkButton } from '@/components/ui/button';
import { getSessionUser, marketForLocale } from '@/lib/auth/session';
import { remainingSeats } from '@/lib/billing';
import type { Messages } from '@/lib/i18n';
import { getI18n } from '@/lib/i18n/server';
import { isMarket, MARKETS, type Market } from '@/lib/markets';

export const dynamic = 'force-dynamic';

const HIGHLIGHT_ICONS: LucideIcon[] = [Swords, ScanSearch];
const MORE_ICONS: LucideIcon[] = [TrendingUp, Wallet];

/** Fenêtre d'appli en maquette (Tracktout) : le classement « Mes concurrents », avec des données d'exemple signalées. */
function DemoWindow({ demo, sample }: { demo: Messages['site']['demo']; sample: string }) {
  return (
    <div className="mx-auto mt-16 max-w-4xl animate-hero-up text-left [animation-delay:900ms]">
      <div className="overflow-hidden rounded-2xl border border-line bg-bg shadow-[0_40px_80px_-40px_rgb(0_0_0/0.35)]">
        <div className="flex items-center gap-2 border-b border-line bg-surface px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-fg/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-fg/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-fg/15" />
          <span className="ml-3 text-xs font-semibold text-fg/70">{demo.window}</span>
          <span className="ml-auto rounded-full border border-line-strong px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">{sample}</span>
        </div>
        <div className="grid gap-0 md:grid-cols-[1.4fr_1fr]">
          <ol className="divide-y divide-line">
            {demo.rows.map((r, i) => (
              <li key={r.name} className="flex items-center gap-3 px-5 py-4">
                <span className="w-5 text-sm font-semibold text-muted">{i + 1}</span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-surface text-sm font-semibold text-muted">{r.name.slice(-1)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{r.name}</span>
                  <span className="block truncate text-xs text-muted">{r.meta}</span>
                </span>
                <span className="text-right">
                  <span className="block text-sm font-bold">{r.views}</span>
                  <span className="block text-[11px] text-muted">{demo.views30}</span>
                </span>
                <span className="w-16 text-right text-xs font-semibold text-gain">{r.trend}</span>
              </li>
            ))}
          </ol>
          <div className="border-t border-line bg-accent-light/50 p-5 md:border-l md:border-t-0">
            <p className="text-sm font-semibold">{demo.missingTitle}</p>
            <ul className="mt-3 space-y-2">
              {demo.missing.map((p) => (
                <li key={p} className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default async function Home({ searchParams }: { searchParams: { pays?: string } }) {
  const { m, locale } = await getI18n();
  const site = m.site;
  const market: Market = isMarket(searchParams.pays?.toUpperCase()) ? (searchParams.pays!.toUpperCase() as Market) : marketForLocale(locale);
  const [user, foundersLeft] = await Promise.all([getSessionUser(), remainingSeats('fondateur', market).catch(() => null)]);
  const cta = user ? '/app/concurrents' : '/connexion?suite=/abonnement';
  return (
    <div className="min-h-dvh">
      <SiteHeader locale={locale} signedIn={Boolean(user)} />

      <main id="contenu">
        {/* Héros (Tracktout) : pastille, titre géant dont la fin est en rouge et en italique, sous-titre, bénéfices, boutons. */}
        <section className="relative overflow-hidden pb-20 pt-32 sm:pt-40">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(230_0_0/0.08),transparent)]" aria-hidden="true" />
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
            <div className="animate-hero-up">
              <AnnouncementPill className="mb-10">{site.pill}</AnnouncementPill>
            </div>
            <h1 className="mb-8 text-[2.5rem]/[1.05] font-bold tracking-tight min-[400px]:text-5xl/[1.05] sm:text-6xl/[1.05] md:text-7xl/[1.05]">
              <span className="inline-block animate-hero-up [animation-delay:150ms]">{site.heroTitle}</span>
              <br />
              <span className="text-accent-title inline-block animate-hero-accent pr-[0.12em] italic [animation-delay:450ms]">{site.heroAccent}</span>
            </h1>
            <p className="mx-auto mb-6 max-w-2xl animate-hero-up text-base leading-relaxed text-muted [animation-delay:700ms] sm:text-lg">{site.heroSubtitle}</p>
            <ul className="mx-auto mb-10 grid max-w-3xl animate-hero-up gap-2 text-left text-sm font-medium text-fg [animation-delay:750ms] sm:grid-cols-3 sm:gap-3">
              {site.benefits.map((b) => (
                <li key={b} className="flex items-start gap-2 rounded-xl border border-line bg-bg px-3 py-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="flex animate-hero-up flex-col items-center justify-center gap-3 [animation-delay:800ms] sm:flex-row">
              <LinkButton href={cta} size="lg" arrow>
                {site.heroCta}
              </LinkButton>
              <LinkButton href="#concurrents" variant="secondary" size="lg">
                {site.heroSecondary}
              </LinkButton>
            </div>
            <p className="mt-6 animate-hero-up text-xs text-subtle [animation-delay:950ms]">{site.heroFootnote}</p>
            <DemoWindow demo={site.demo} sample={m.common.sampleData} />
          </div>
        </section>

        {/* Bandeau de chiffres (faits vrais uniquement) */}
        <section className="border-y border-line bg-fg text-bg">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-3 sm:px-6 lg:px-10">
            {site.facts.map((f) => (
              <div key={f.label}>
                <p className="text-4xl font-bold tracking-tight text-accent">{f.value}</p>
                <p className="mt-2 text-sm text-bg/75">{f.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Mes concurrents et l'espion en avant */}
        <section id="concurrents" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-24 sm:px-6 lg:px-10">
          <SectionHeading eyebrow={site.featuresEyebrow} title={site.featuresTitle} accent={site.featuresAccent} subtitle={site.featuresSubtitle} />
          <div className="grid gap-5 lg:grid-cols-2">
            {site.highlights.map((h, i) => {
              const Icon = HIGHLIGHT_ICONS[i];
              return (
                <article key={h.title} id={i === 1 ? 'espion' : undefined} className={`feature-card scroll-mt-24 p-7 sm:p-8 ${i === 0 ? 'border-accent ring-1 ring-accent' : ''}`}>
                  <div className="flex items-center gap-3">
                    <div className="icon-chip h-11 w-11">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-xl font-bold">{h.title}</h3>
                    {h.tag && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-on-accent">{h.tag}</span>}
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-muted">{h.text}</p>
                  <ul className="mt-5 space-y-2.5 text-sm">
                    {h.points.map((p) => (
                      <li key={p} className="flex gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            {site.more.map((x, i) => {
              const Icon = MORE_ICONS[i];
              return (
                <article key={x.title} className="feature-card flex gap-4 p-6">
                  <div className="icon-chip h-10 w-10 shrink-0">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">{x.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{x.text}</p>
                  </div>
                </article>
              );
            })}
          </div>
          <p className="mx-auto mt-10 flex max-w-2xl items-start justify-center gap-2 text-center text-xs leading-relaxed text-muted">
            <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{site.honesty}</span>
          </p>
        </section>

        {/* Comment ça marche */}
        <section className="border-t border-line bg-surface py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
            <SectionHeading eyebrow={site.stepsEyebrow} title={site.stepsTitle} accent={site.stepsAccent} />
            <ol className="grid gap-5 md:grid-cols-3">
              {site.steps.map((step, i) => (
                <li key={step.title} className="rounded-2xl border border-line bg-bg p-7">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-fg text-sm font-bold text-bg">{i + 1}</span>
                  <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Offres du marché (euros ou dollars) */}
        <section id="offres" className="scroll-mt-24 py-24">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <SectionHeading eyebrow={site.pricingEyebrow} title={site.pricingTitle} accent={site.pricingAccent} subtitle={site.pricingSubtitle} className="mb-8" />
            <nav aria-label={site.pricesFor} className="mb-10 flex items-center justify-center gap-2 text-sm">
              <span className="text-muted">{site.pricesFor}</span>
              <span className="inline-flex rounded-xl border border-line-strong p-1">
                {MARKETS.map((mk) => (
                  <Link
                    key={mk}
                    href={`/?pays=${mk}#offres`}
                    scroll={false}
                    aria-current={mk === market ? 'true' : undefined}
                    className={`rounded-lg px-3 py-1.5 font-semibold transition ${mk === market ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`}
                  >
                    {m.market[mk]}
                  </Link>
                ))}
              </span>
            </nav>
            <Pricing
              locale={locale}
              market={market}
              foundersLeft={foundersLeft}
              action={(plan, disabled) =>
                disabled ? (
                  <span className="btn-secondary w-full opacity-60">{m.pricing.full}</span>
                ) : (
                  <LinkButton href={cta} variant={plan === 'fondateur' ? 'primary' : 'secondary'} className="w-full" arrow={plan === 'fondateur'}>
                    {plan === 'fondateur' ? m.pricing.takeFounder : m.pricing.takeTagtout}
                  </LinkButton>
                )
              }
            />
          </div>
        </section>

        {/* Appel final sur fond noir */}
        <section className="bg-fg py-20 text-center text-bg">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-3xl/tight font-bold sm:text-5xl/tight">
              {site.ctaTitle}
              <br />
              <span className="italic text-accent">{site.ctaAccent}</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-bg/75">{site.ctaText}</p>
            <div className="mt-8 flex justify-center">
              <LinkButton href={cta} size="lg" arrow>
                {site.heroCta}
              </LinkButton>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

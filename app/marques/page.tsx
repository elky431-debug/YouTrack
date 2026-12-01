import { Check, Radar, ShieldCheck, UsersRound } from 'lucide-react';
import type { Metadata } from 'next';
import { AnnouncementPill } from '@/components/ui/announcement-pill';
import { LinkButton } from '@/components/ui/button';
import { Pricing } from '@/components/public/pricing';
import { SiteFooter, SiteHeader } from '@/components/public/site-chrome';
import { getRequestLocale, getSessionUser, marketForLocale } from '@/lib/auth/session';
import { getI18n } from '@/lib/i18n/server';
import { messages } from '@/lib/i18n';
import { isMarket, type Market } from '@/lib/markets';

export async function generateMetadata(): Promise<Metadata> {
  const t = messages(getRequestLocale()).brands;
  return { title: t.metaTitle, description: t.metaDescription };
}

const ICONS = [Radar, UsersRound];

/** Page « Pour les marques » : radar marque et recherche de créateurs (offre Marque), données publiques uniquement. */
export default async function BrandsPage({ searchParams }: { searchParams: { pays?: string } }) {
  const { m, locale } = await getI18n();
  const t = m.brands;
  const market: Market = isMarket(searchParams.pays?.toUpperCase()) ? (searchParams.pays!.toUpperCase() as Market) : marketForLocale(locale);
  const user = await getSessionUser();
  const cta = user ? '/abonnement' : '/inscription';
  return (
    <div className="min-h-dvh">
      <SiteHeader locale={locale} signedIn={Boolean(user)} />
      <main id="contenu">
        <section className="relative overflow-hidden pb-16 pt-32 sm:pt-40">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(230_0_0/0.08),transparent)]" aria-hidden="true" />
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
            <AnnouncementPill className="mb-10">{t.pill}</AnnouncementPill>
            <h1 className="mb-8 text-[2.5rem]/[1.05] font-bold tracking-tight min-[400px]:text-5xl/[1.05] sm:text-6xl/[1.05]">
              {t.title}
              <br />
              <span className="text-accent-title pr-[0.12em] italic">{t.accent}</span>
            </h1>
            <p className="mx-auto mb-10 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">{t.subtitle}</p>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
              <LinkButton href={cta} size="lg" arrow>
                {t.cta}
              </LinkButton>
              <LinkButton href="#offre" variant="secondary" size="lg">
                {t.secondary}
              </LinkButton>
            </div>
            <p className="mt-6 text-xs text-subtle">{t.footnote}</p>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-10">
          <div className="grid gap-5 lg:grid-cols-2">
            {t.features.map((feature, i) => {
              const Icon = ICONS[i];
              return (
                <article key={feature.title} className="feature-card p-7 sm:p-8">
                  <div className="flex items-center gap-3">
                    <div className="icon-chip h-11 w-11">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h2 className="text-xl font-bold">{feature.title}</h2>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-muted">{feature.text}</p>
                  <ul className="mt-5 space-y-2.5 text-sm">
                    {feature.points.map((p) => (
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
          <p className="mt-6 text-center text-sm text-muted">{t.includes}</p>
        </section>

        <section className="border-y border-line bg-surface">
          <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
            <h2 className="mb-6 flex items-center gap-3 text-2xl font-bold tracking-tight">
              <ShieldCheck className="h-6 w-6 text-accent" aria-hidden="true" />
              {t.trustTitle}
            </h2>
            <ul className="grid gap-4 md:grid-cols-3">
              {t.trust.map((x) => (
                <li key={x} className="rounded-2xl border border-line bg-bg p-5 text-sm leading-relaxed">
                  {x}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="offre" className="mx-auto max-w-md scroll-mt-24 px-4 py-20 sm:px-6">
          <h2 className="mb-8 text-center text-3xl font-bold tracking-tight">{t.pricingTitle}</h2>
          <Pricing
            locale={locale}
            market={market}
            foundersLeft={0}
            only={['marque']}
            action={(plan) => (
              <LinkButton href={cta} className="w-full" arrow>
                {m.pricing.take[plan]}
              </LinkButton>
            )}
          />
        </section>

        <section className="bg-fg py-20 text-center text-bg">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-3xl/tight font-bold sm:text-5xl/tight">
              {t.finalTitle}
              <br />
              <span className="italic text-accent">{t.finalAccent}</span>
            </h2>
            <div className="mt-8 flex justify-center">
              <LinkButton href={cta} size="lg" arrow>
                {t.cta}
              </LinkButton>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

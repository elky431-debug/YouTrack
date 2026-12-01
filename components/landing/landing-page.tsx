import { Eye } from 'lucide-react';
import Link from 'next/link';
import { CountUp } from '@/components/motion/count-up';
import { Reveal } from '@/components/motion/reveal';
import { Constellation } from '@/components/public/constellation';
import { FaqItem } from '@/components/public/faq-item';
import { HeroIntro } from '@/components/public/hero-intro';
import { Pricing } from '@/components/public/pricing';
import { SectionHeading } from '@/components/public/section-heading';
import { SiteFooter, SiteHeader } from '@/components/public/site-chrome';
import { VslShowcase } from '@/components/public/vsl-showcase';
import { LinkButton } from '@/components/ui/button';
import { getViewer, marketForLocale } from '@/lib/auth/session';
import { remainingSeats } from '@/lib/billing';
import { MAX_COMPETITORS } from '@/lib/brand-radar';
import { LIMITS } from '@/lib/entitlements';
import { getI18n } from '@/lib/i18n/server';
import { getCachedLandingCards } from '@/lib/landing-cards-cache';
import { ILLUSTRATION_CARDS, type LandingCards } from '@/lib/landing-cards';
import type { Parcours } from '@/lib/landing/parcours';
import { isMarket, MARKETS, type Market } from '@/lib/markets';
import { formatPlanPrice } from '@/lib/plans';
import { FeaturesSection } from './features-section';

/** Logo YouTube Shopping du titre de l'accueil (fond retiré) : mesures de l'image pour le caler sur la ligne du texte. */
const YOUTUBE_SHOPPING_LOGO = { src: '/logos/youtube-shopping/youtube-shopping.png', width: 1025, height: 164, baseline: 124 / 164, capHeight: 117 / 164 };

/**
 * Page publique façon Tracktout (`DECISIONS.md` 82-87) : l'accueil `/` est 100 % créateurs, `/marques` est la même
 * structure pour les marques (titre, vidéo, chiffres, vitrine, offre Marque seule, FAQ). Héros, vidéo par-dessus les
 * cartes qui défilent, bandeau de chiffres, vitrine à onglets, offres, FAQ.
 */
export async function LandingPage({ audience, path, pays }: { audience: Parcours; path: '/' | '/marques'; pays?: string }) {
  const [{ m, locale }, viewer] = await Promise.all([getI18n(), getViewer().catch(() => null)]);
  const t = m.landing;
  const brand = audience === 'marque';
  const market: Market = isMarket(pays?.toUpperCase()) ? (pays!.toUpperCase() as Market) : (viewer?.market ?? marketForLocale(locale));
  const [cards, foundersLeft] = await Promise.all([
    getCachedLandingCards(market).catch((): LandingCards => ({ source: 'illustration', cards: ILLUSTRATION_CARDS })),
    remainingSeats('fondateur', market).catch(() => null),
  ]);

  // Visiteur : inscription ; inscrit sans offre : choix de l'abonnement ; abonné : l'appli (son espace).
  const ctaHref = !viewer ? '/inscription' : !viewer.hasAccess ? '/abonnement' : brand && viewer.limits.brandRadar ? '/app/marque' : '/app/concurrents';
  const ctaLabel = !viewer ? t.hero[audience].cta : !viewer.hasAccess ? t.choosePlan : t.open;
  // « Dès … » : l'offre Marque sur sa page ; sinon l'offre fondateur tant qu'il reste des places, puis l'offre Créateur.
  const fromPlan = brand ? 'marque' : foundersLeft !== null && foundersLeft > 0 ? 'fondateur' : 'tagtout';
  const copy = t.hero[audience];

  /** Chiffres vrais sur le produit, tirés du code (aucun chiffre d'usage : pas encore d'utilisateurs à compter). */
  const stats = brand
    ? [
        { value: MAX_COMPETITORS, suffix: '', label: t.stats.marque.competitors },
        { value: 30, suffix: locale === 'en' ? ' d' : ' j', label: t.stats.marque.days },
        { value: 1, suffix: '', label: t.stats.marque.digest },
        { value: 100, suffix: ' %', label: t.stats.marque.public },
      ]
    : [
        { value: MARKETS.length, suffix: '', label: t.stats.createur.markets },
        { value: LIMITS.pro.spyPerDay, suffix: '', label: t.stats.createur.spy },
        { value: LIMITS.pro.scriptsPerMonth, suffix: '', label: t.stats.createur.scripts },
        { value: 100, suffix: ' %', label: t.stats.createur.public },
      ];
  const cta = (
    <LinkButton href={ctaHref} size="lg" arrow className="shadow-lg shadow-accent/15">
      {ctaLabel}
    </LinkButton>
  );

  return (
    <div className="min-h-dvh">
      <SiteHeader locale={locale} signedIn={Boolean(viewer)} />
      <main id="contenu">
        {/* Héros : titre noir (avec le logo YouTube Shopping sur l'accueil), fin en rouge italique dégradé. */}
        <section className="relative overflow-hidden pb-20 pt-32 sm:pt-40">
          <Constellation />
          <HeroIntro
            title={copy.title}
            logo={copy.logoAlt ? { ...YOUTUBE_SHOPPING_LOGO, alt: copy.logoAlt } : undefined}
            accent={copy.accent}
            subtitle={copy.subtitle}
            benefits={copy.benefits}
            actions={
              <>
                <LinkButton href={ctaHref} size="lg" arrow>
                  {ctaLabel}
                </LinkButton>
                <LinkButton href="#comment" variant="secondary" size="lg">
                  {t.secondary}
                </LinkButton>
              </>
            }
            footnote={t.footnote(formatPlanPrice(fromPlan, market, locale))}
          />
        </section>

        {/* Vidéo par-dessus des rangées de cartes produits (vrais produits, sinon photos d'illustration). */}
        <VslShowcase
          cards={cards.cards}
          locale={locale}
          label={t.vsl.label}
          notice={cards.source === 'catalogue' ? t.cards.noticeCatalogue : t.cards.noticeIllustration}
          vsl={{ title: t.vsl.title, play: t.vsl.play, soon: t.vsl.soon }}
          espace={audience}
          cardLabels={{ perSale: t.cards.perSale, views7: t.cards.views7, category: (key) => m.categories[key] ?? key }}
        />

        {/* Bandeau de chiffres */}
        <section className="border-y border-line bg-surface/60" aria-label={t.statsLabel}>
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <dl className="grid grid-cols-2 gap-8 md:grid-cols-4">
              {stats.map((s, i) => (
                <Reveal key={s.label} delay={i * 0.08} className="flex flex-col text-center">
                  <dt className="order-2 mt-1 text-xs text-muted sm:text-sm">{s.label}</dt>
                  <dd className="order-1 text-3xl font-bold sm:text-4xl">
                    <CountUp value={s.value} suffix={s.suffix} className="tabular-nums text-accent" />
                  </dd>
                </Reveal>
              ))}
            </dl>
          </div>
        </section>

        {/* Vitrine des fonctionnalités (ancre #comment). */}
        <section id="comment" className="relative scroll-mt-16 overflow-hidden py-20 sm:py-28" aria-labelledby="vitrine-titre">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-accent/[0.025] to-transparent" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
            <FeaturesSection
              audience={audience}
              copy={t.showcase[audience]}
              features={t.features[audience]}
              screens={t.screens}
              locale={locale}
              sample={t.showcase.sample}
              headingId="vitrine-titre"
            />
            <div className="mt-12 flex justify-center">{cta}</div>
            <p className="mx-auto mt-10 flex max-w-2xl items-start justify-center gap-2 text-center text-xs leading-relaxed text-muted">
              <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{m.site.honesty}</span>
            </p>
          </div>
        </section>

        {/* Offres du marché (euros ou dollars) : Créateur et Pro sur l'accueil, Marque seule sur /marques. */}
        <section id="offres" className="scroll-mt-24 border-t border-line py-20 sm:py-28">
          <div className={`mx-auto px-4 sm:px-6 ${brand ? 'max-w-md' : 'max-w-4xl'}`}>
            <SectionHeading
              eyebrow={t.pricing[audience].eyebrow}
              title={t.pricing[audience].title}
              accent={t.pricing[audience].accent}
              subtitle={t.pricing[audience].subtitle}
              className="mb-8"
            />
            <nav aria-label={m.site.pricesFor} className="mb-10 flex items-center justify-center gap-2 text-sm">
              <span className="text-muted">{m.site.pricesFor}</span>
              <span className="inline-flex rounded-xl border border-line-strong p-1">
                {MARKETS.map((mk) => (
                  <Link
                    key={mk}
                    href={`${path}?pays=${mk}#offres`}
                    scroll={false}
                    aria-current={mk === market ? 'true' : undefined}
                    className={`rounded-lg px-3 py-1.5 font-semibold transition ${mk === market ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`}
                  >
                    {m.market[mk]}
                  </Link>
                ))}
              </span>
            </nav>
            <Reveal>
              <Pricing
                locale={locale}
                market={market}
                foundersLeft={foundersLeft}
                only={brand ? ['marque'] : ['tagtout', 'pro']}
                action={(plan, { featured }) => (
                  <LinkButton href={viewer ? '/abonnement' : '/inscription'} variant={featured || brand ? 'primary' : 'secondary'} className="w-full" arrow={featured || brand}>
                    {m.pricing.take[plan]}
                  </LinkButton>
                )}
              />
            </Reveal>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-20 sm:py-28" aria-labelledby="faq">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <Reveal className="mb-8 text-center">
              <h2 id="faq" className="mb-2 text-3xl font-bold text-fg sm:text-4xl">
                {t.faqTitle}
              </h2>
              <p className="text-sm text-muted">{t.faqSubtitle}</p>
            </Reveal>
            <div className="space-y-3">
              {t.faq[audience].map((item) => (
                <FaqItem key={item.q} question={item.q} answer={item.a} />
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { GatedSubmit, WaiverGate } from '@/components/billing/checkout-offers';
import { Pricing } from '@/components/public/pricing';
import { Notice } from '@/components/ui/notice';
import { requireViewer } from '@/lib/auth/session';
import { remainingSeats } from '@/lib/billing';
import { isWhopConfigured } from '@/lib/env';
import { messages } from '@/lib/i18n';
import { isMarket, MARKETS, type Market } from '@/lib/markets';
import { isPaidPlan } from '@/lib/plans';
import { WAIVER_TEXTS } from '@/lib/withdrawal';
import { choosePlan } from './actions';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await requireViewer('/abonnement');
  return { title: messages(viewer.locale).subscribe.title };
}
export const dynamic = 'force-dynamic';

export default async function SubscribePage({ searchParams }: { searchParams: { erreur?: string; pays?: string } }) {
  const viewer = await requireViewer('/abonnement');
  // Déjà au plus haut niveau : rien à choisir. Sinon, un abonné voit seulement les offres supérieures à la sienne.
  if (viewer.tier === 'marque') redirect('/app');
  const { locale } = viewer;
  const m = messages(locale);
  const t = m.subscribe;
  const asked = searchParams.pays?.toUpperCase();
  const market: Market = isMarket(asked) ? asked : viewer.market;
  const foundersLeft = await remainingSeats('fondateur', market);
  const only: Array<'tagtout' | 'pro' | 'marque'> | undefined = viewer.tier === 'pro' ? ['marque'] : viewer.tier === 'createur' ? ['pro', 'marque'] : undefined;
  const currentName = viewer.tier ? (isPaidPlan(viewer.profile.plan) ? m.pricing.plans[viewer.profile.plan].name : m.nav.plan.free) : null;
  const error = searchParams.erreur && searchParams.erreur in t.errors ? t.errors[searchParams.erreur as keyof typeof t.errors] : null;
  return (
    <main id="contenu" className="min-h-dvh bg-surface px-4 py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex items-center justify-between">
          <Logo />
          <form action="/auth/deconnexion" method="post">
            <button className="btn-ghost btn-sm">{m.common.logout}</button>
          </form>
        </div>
        <p className="eyebrow mb-2">Tagtout</p>
        <h1 className="text-[2rem] font-bold leading-tight tracking-tight">{t.title}</h1>
        <p className="mb-8 mt-2 max-w-2xl text-[15px] text-muted">
          {t.intro} {!isWhopConfigured() && t.simulated}
        </p>
        {error && (
          <div className="mb-6">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        {currentName && (
          <div className="mb-6">
            <Notice tone="info">
              {t.current(currentName)} {t.upgradeNote}
            </Notice>
          </div>
        )}
        <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-line bg-bg p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">{t.country}</p>
            <p className="text-xs text-muted">{t.countryHelp}</p>
          </div>
          <nav aria-label={t.country} className="inline-flex shrink-0 rounded-xl border border-line-strong p-1 text-sm">
            {MARKETS.map((mk) => (
              <Link
                key={mk}
                href={`/abonnement?pays=${mk}`}
                aria-current={mk === market ? 'true' : undefined}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${mk === market ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`}
              >
                {m.market[mk]}
              </Link>
            ))}
          </nav>
        </section>
        <WaiverGate text={WAIVER_TEXTS[locale]} help={t.waiverHelp} reminder={t.checkFirst}>
          <Pricing
            locale={locale}
            market={market}
            foundersLeft={foundersLeft}
            only={only}
            action={(plan, { disabled, featured }) => (
              <form action={choosePlan}>
                <input type="hidden" name="plan" value={plan} />
                <input type="hidden" name="pays" value={market} />
                {disabled ? (
                  <button type="button" className="btn-secondary w-full" disabled>
                    {m.pricing.full}
                  </button>
                ) : (
                  <GatedSubmit featured={featured} label={m.pricing.take[plan]} pending={t.opening} hint={t.checkFirst} />
                )}
              </form>
            )}
          />
        </WaiverGate>
        <p className="mt-6 text-center text-xs text-muted">
          {t.accept}{' '}
          <Link href="/cgv" className="underline">
            {t.terms}
          </Link>{' '}
          {t.and}{' '}
          <Link href="/confidentialite" className="underline">
            {t.privacy}
          </Link>
          .
        </p>
        <p className="mt-2 text-center text-xs text-muted">
          {t.loggedAs(viewer.user.email)}{' '}
          <Link href="/" className="underline">
            {t.backHome}
          </Link>
        </p>
      </div>
    </main>
  );
}

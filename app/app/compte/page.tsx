import { Bell, BellOff, ExternalLink, LogOut } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NewPasswordForm } from '@/components/auth/auth-forms';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { SubmitButton } from '@/components/ui/submit-button';
import { Badge } from '@/components/ui/surface';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { messages } from '@/lib/i18n';
import { MARKETS } from '@/lib/markets';
import { formatOfferPrice, isPaidPlan, offerFor } from '@/lib/plans';
import { viewerContext } from '@/lib/viewer-i18n';
import { cancelLocal, openManage, savePreferences, setCompetitorAlerts } from './actions';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').nav.account };
}

export default async function AccountPage({ searchParams }: { searchParams: { gestion?: string; enregistre?: string } }) {
  const viewer = await requireSubscriber('/app/compte');
  const { m, f, locale, market } = viewerContext(viewer);
  const t = m.account;
  const repo = getRepo();
  const [allSubs, prefs, watched] = await Promise.all([repo.listSubscriptions(viewer.user.id), repo.getEmailPreferences(viewer.user.id), repo.listWatchedCompetitors(viewer.user.id)]);
  const subs = allSubs.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const current = subs.find((s) => ['active', 'trialing', 'past_due'].includes(s.status)) ?? null;
  const plan = viewer.profile.plan;
  const alertsOn = prefs?.competitor_alerts !== false && !prefs?.unsubscribed_at;
  const card = 'rounded-2xl border border-line bg-bg p-6';
  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} />
      <div className="grid max-w-3xl grid-cols-1 gap-6">
        {searchParams.enregistre && <Notice tone="success">{m.save.saved}</Notice>}
        <section className={card}>
          <h2 className="text-lg font-bold">{t.login}</h2>
          <p className="mt-1 text-sm text-muted">{viewer.user.email}</p>
          <form action="/auth/deconnexion" method="post" className="mt-4">
            <button className="btn-secondary">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {m.common.logout}
            </button>
          </form>
        </section>

        <section id="mot-de-passe" className={`${card} scroll-mt-24`}>
          <h2 className="text-lg font-bold">{t.passwordTitle}</h2>
          <p className="mb-4 mt-1 text-sm text-muted">{t.passwordText}</p>
          <div className="max-w-sm">
            <NewPasswordForm
              className="btn-secondary"
              labels={{
                password: m.auth.reset.password,
                passwordHint: m.auth.signup.passwordHint,
                confirm: m.auth.signup.confirm,
                submit: m.auth.reset.submit,
                submitting: m.auth.reset.submitting,
              }}
            />
          </div>
        </section>

        <section id="pays" className={`${card} scroll-mt-24`}>
          <h2 className="text-lg font-bold">{t.preferences}</h2>
          <p className="mt-1 text-sm text-muted">{t.preferencesText}</p>
          <form action={savePreferences} className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <label htmlFor="pays-choix" className="label">
                {t.country}
              </label>
              <select id="pays-choix" name="pays" defaultValue={market} className="field">
                {MARKETS.map((mk) => (
                  <option key={mk} value={mk}>
                    {m.market[mk]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="langue-choix" className="label">
                {t.language}
              </label>
              <select id="langue-choix" name="langue" defaultValue={locale} className="field">
                <option value="fr">{m.lang.fr}</option>
                <option value="en">{m.lang.en}</option>
              </select>
            </div>
            <SubmitButton pendingLabel="…" className="btn-primary">
              {t.savePrefs}
            </SubmitButton>
          </form>
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold">{t.subscription}</h2>
          {searchParams.gestion === 'aucune' && (
            <div className="mt-3">
              <Notice tone="info">{t.noWhop}</Notice>
            </div>
          )}
          {isPaidPlan(plan) ? (
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t.offer}</dt>
                <dd className="mt-1 font-semibold">
                  {m.pricing.plans[plan].name} · {formatOfferPrice(offerFor(plan, current?.market ?? market), locale)} {m.pricing.perMonth}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t.status}</dt>
                <dd className="mt-1 font-semibold">
                  {current ? (t.statuses[current.status] ?? current.status) : t.statuses.active}
                  {current?.cancel_at_period_end ? t.endsAtTerm : ''}
                </dd>
              </div>
              {current?.current_period_end && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">{current.cancel_at_period_end ? t.end : t.next}</dt>
                  <dd className="mt-1 font-semibold">{f.day(current.current_period_end)}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted">{viewer.isAdmin ? t.admin : viewer.freeAccess ? t.free : t.none}</p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {current?.provider === 'whop' && (
              <form action={openManage}>
                <SubmitButton className="btn-secondary" pendingLabel={t.opening}>
                  {t.manage}
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </SubmitButton>
              </form>
            )}
            {current?.provider === 'simule' && (
              <form action={cancelLocal}>
                <SubmitButton className="btn-secondary">{t.cancelLocal}</SubmitButton>
              </form>
            )}
            {viewer.tier !== 'marque' && (
              <Link href="/abonnement" className="btn-ghost">
                {t.changePlan}
              </Link>
            )}
          </div>
          {plan === 'fondateur' && <p className="mt-4 text-xs text-muted">{t.founder}</p>}
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold">{t.alertsTitle}</h2>
          <p className="mt-1 text-sm text-muted">
            {t.alertsText(viewer.user.email)}{' '}
            {watched.length ? (
              t.watching(watched.length)
            ) : (
              <>
                {t.watchingNone}
                <Link href="/app/concurrents" className="underline">
                  {t.chooseThem}
                </Link>
                .
              </>
            )}
          </p>
          {prefs?.bounced_at && (
            <div className="mt-3">
              <Notice tone="warn">{t.bounced}</Notice>
            </div>
          )}
          <form action={setCompetitorAlerts} className="mt-5 flex flex-wrap items-center gap-3">
            <input type="hidden" name="alertes" value={alertsOn ? '0' : '1'} />
            <Badge tone={alertsOn ? 'gain' : 'neutral'}>{alertsOn ? t.on : t.off}</Badge>
            <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
              {alertsOn ? <BellOff className="h-4 w-4" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
              {alertsOn ? t.turnOff : t.turnOn}
            </SubmitButton>
          </form>
        </section>
      </div>
    </>
  );
}

import { Bell, BellOff, ExternalLink, LogOut } from 'lucide-react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { SubmitButton } from '@/components/ui/submit-button';
import { requireSubscriber } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { formatDay } from '@/lib/format';
import { formatPlanPrice, isPaidPlan, PLANS } from '@/lib/plans';
import { cancelLocal, openManage, setCompetitorAlerts } from './actions';

export const metadata: Metadata = { title: 'Compte' };

const STATUS: Record<string, string> = { active: 'Actif', trialing: 'Essai', past_due: 'Paiement en retard', canceled: 'Résilié' };

export default async function AccountPage({ searchParams }: { searchParams: { gestion?: string } }) {
  const viewer = await requireSubscriber('/app/compte');
  const repo = getRepo();
  const [allSubs, prefs, watched] = await Promise.all([repo.listSubscriptions(viewer.user.id), repo.getEmailPreferences(viewer.user.id), repo.listWatchedCompetitors(viewer.user.id)]);
  const subs = allSubs.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const alertsOn = prefs?.competitor_alerts !== false && !prefs?.unsubscribed_at;
  const current = subs.find((s) => ['active', 'trialing', 'past_due'].includes(s.status)) ?? null;
  const plan = viewer.profile.plan;
  return (
    <>
      <PageHeader eyebrow="Compte" title="Ton compte" />
      <div className="grid max-w-3xl grid-cols-1 gap-5">
        <section className="card p-5">
          <h2 className="text-base font-semibold">Connexion</h2>
          <p className="mt-1 text-sm text-muted">{viewer.user.email}</p>
          <form action="/auth/deconnexion" method="post" className="mt-4">
            <button className="btn-secondary">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Me déconnecter
            </button>
          </form>
        </section>
        <section className="card p-5">
          <h2 className="text-base font-semibold">Abonnement</h2>
          {searchParams.gestion === 'aucune' && (
            <div className="mt-3">
              <Notice tone="info">Aucun abonnement Whop à gérer sur ce compte.</Notice>
            </div>
          )}
          {isPaidPlan(plan) ? (
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted">Offre</dt>
                <dd className="font-medium">
                  {PLANS[plan].name} · {formatPlanPrice(plan)} / mois
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Statut</dt>
                <dd className="font-medium">
                  {current ? (STATUS[current.status] ?? current.status) : 'Actif'}
                  {current?.cancel_at_period_end ? ' · se termine à l’échéance' : ''}
                </dd>
              </div>
              {current?.current_period_end && (
                <div>
                  <dt className="text-xs text-muted">{current.cancel_at_period_end ? 'Fin' : 'Prochaine échéance'}</dt>
                  <dd className="font-medium">{formatDay(current.current_period_end)}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted">
              {viewer.isAdmin ? 'Compte admin : accès complet sans abonnement.' : viewer.freeAccess ? 'Accès offert : toutes les fonctionnalités, sans abonnement.' : 'Aucun abonnement.'}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {current?.provider === 'whop' && (
              <form action={openManage}>
                <SubmitButton className="btn-secondary" pendingLabel="Ouverture…">
                  Gérer mon abonnement (carte, factures, résiliation)
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </SubmitButton>
              </form>
            )}
            {current?.provider === 'simule' && (
              <form action={cancelLocal}>
                <SubmitButton className="btn-secondary">Résilier l’abonnement simulé</SubmitButton>
              </form>
            )}
          </div>
          {plan === 'fondateur' && <p className="mt-4 text-xs text-muted">Offre fondateur : ton prix reste le même tant que ton abonnement est actif.</p>}
        </section>
        <section className="card p-5">
          <h2 className="text-base font-semibold">Alertes e-mail de tes concurrents</h2>
          <p className="mt-1 text-sm text-muted">
            Un e-mail par jour au plus, envoyé à {viewer.user.email}, quand les concurrents que tu surveilles publient des vidéos avec produits tagués.{' '}
            {watched.length ? `Tu en surveilles ${watched.length}.` : <>Tu n’en surveilles aucun pour l’instant : <Link href="/app/concurrents" className="underline">choisis-les dans Mes concurrents</Link>.</>}
          </p>
          {prefs?.bounced_at && (
            <div className="mt-3">
              <Notice tone="warn">Les derniers e-mails n’ont pas pu être remis à ton adresse : les alertes sont en pause. Écris-nous pour les relancer.</Notice>
            </div>
          )}
          <form action={setCompetitorAlerts} className="mt-4 flex flex-wrap items-center gap-3">
            <input type="hidden" name="alertes" value={alertsOn ? '0' : '1'} />
            <span className={`chip ${alertsOn ? 'border-gain/30 bg-gain-soft text-gain' : ''}`}>{alertsOn ? 'Activées' : 'Coupées'}</span>
            <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
              {alertsOn ? <BellOff className="h-4 w-4" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
              {alertsOn ? 'Couper les alertes e-mail' : 'Activer les alertes e-mail'}
            </SubmitButton>
          </form>
        </section>
      </div>
    </>
  );
}

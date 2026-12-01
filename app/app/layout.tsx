import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/shell';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { unseenNewsCount } from '@/lib/competitors';
import { hasSampleData } from '@/lib/data/sample';
import { getRepo } from '@/lib/db';
import { messages } from '@/lib/i18n';
import { isPaidPlan } from '@/lib/plans';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireSubscriber();
  const [catalog, watched] = await Promise.all([getCatalog(viewer.market), getRepo().listWatchedCompetitors(viewer.user.id)]);
  // Pastille « Mes concurrents » : nouvelles vidéos avec produits de ses concurrents surveillés, pas encore vues.
  const news = unseenNewsCount(catalog, watched);
  const plans = messages(viewer.locale).nav.plan;
  const own = viewer.profile.plan;
  const plan = viewer.isAdmin ? plans.admin : viewer.freeAccess && !isPaidPlan(own) ? plans.free : isPaidPlan(own) ? plans[own] : plans.tagtout;
  return (
    <AppShell
      user={{ email: viewer.user.email, initial: (viewer.user.email[0] ?? '?').toUpperCase(), plan }}
      isAdmin={viewer.isAdmin}
      sample={hasSampleData(catalog)}
      badges={{ '/app/concurrents': news }}
      locale={viewer.locale}
      market={viewer.market}
      brandTools={viewer.limits.brandRadar}
    >
      {children}
    </AppShell>
  );
}

import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/shell';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { unseenNewsCount } from '@/lib/competitors';
import { getRepo } from '@/lib/db';
import { hasSampleData } from '@/lib/data/sample';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireSubscriber();
  const [catalog, watched] = await Promise.all([getCatalog(), getRepo().listWatchedCompetitors(viewer.user.id)]);
  // Pastille « Mes concurrents » : nouvelles vidéos avec produits de ses concurrents surveillés, pas encore vues.
  const news = unseenNewsCount(catalog, watched);
  return (
    <AppShell email={viewer.user.email} isAdmin={viewer.isAdmin} sample={hasSampleData(catalog)} badges={{ '/app/concurrents': news }}>
      {children}
    </AppShell>
  );
}

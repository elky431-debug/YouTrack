import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/shell';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { hasSampleData } from '@/lib/data/sample';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireSubscriber();
  return (
    <AppShell email={viewer.user.email} isAdmin={viewer.isAdmin} sample={hasSampleData(await getCatalog())}>
      {children}
    </AppShell>
  );
}

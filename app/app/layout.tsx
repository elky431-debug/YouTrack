import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/shell';
import { requireSubscriber } from '@/lib/auth/session';
import { isSampleData } from '@/lib/data/provider';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireSubscriber();
  return (
    <AppShell email={viewer.user.email} isAdmin={viewer.isAdmin} sample={isSampleData()}>
      {children}
    </AppShell>
  );
}

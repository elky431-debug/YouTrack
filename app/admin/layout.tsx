import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/shell';
import { requireAdmin } from '@/lib/auth/session';
import { isSampleData } from '@/lib/data/provider';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const viewer = await requireAdmin();
  return (
    <AppShell email={viewer.user.email} isAdmin sample={isSampleData()}>
      {children}
    </AppShell>
  );
}

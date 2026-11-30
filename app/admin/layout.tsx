import type { ReactNode } from 'react';
import { AppShell } from '@/components/app/shell';
import { requireAdmin } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { hasSampleData } from '@/lib/data/sample';
import { messages } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const viewer = await requireAdmin();
  return (
    <AppShell
      user={{ email: viewer.user.email, initial: (viewer.user.email[0] ?? '?').toUpperCase(), plan: messages(viewer.locale).nav.plan.admin }}
      isAdmin
      sample={hasSampleData(await getCatalog('FR'))}
      locale={viewer.locale}
      market={viewer.market}
    >
      {children}
    </AppShell>
  );
}

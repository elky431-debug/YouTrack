import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconChip } from './surface';

/** État vide de Tracktout : pastille d'icône, titre, une phrase utile, une action. */
export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="animate-fade-up rounded-2xl border border-line bg-bg px-6 py-12 text-center">
      <IconChip size="lg" className="mx-auto mb-4">
        <Icon className="h-5 w-5" />
      </IconChip>
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

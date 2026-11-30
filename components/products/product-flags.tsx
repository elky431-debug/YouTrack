import { Ban } from 'lucide-react';
import { SensitiveBadge } from '@/components/products/sensitive-badge';
import { Notice } from '@/components/ui/notice';
import { Badge } from '@/components/ui/surface';
import type { Messages } from '@/lib/i18n/messages/fr';
import type { Market } from '@/lib/markets';
import type { ProductFlags } from '@/lib/sensitive';

/** Badge rouge « Promotion interdite en France » ; le texte de la loi est dans l'infobulle et lu par les lecteurs d'écran. */
export function ProhibitedBadge({ label, title, text }: { label: string; title: string; text: string }) {
  return (
    <Badge tone="danger" title={`${title}. ${text}`}>
      <Ban className="h-3 w-3" aria-hidden="true" />
      {label}
      <span className="sr-only">
        {' '}
        ({title}. {text})
      </span>
    </Badge>
  );
}

/** Badge d'un produit : promotion interdite (France) ou catégorie sensible, rien sinon. */
export function ProductFlagBadge({ flags, market, m }: { flags: ProductFlags; market: Market; m: Messages }) {
  const t = m.product;
  if (flags.prohibited) return <ProhibitedBadge label={t.prohibited.badge} title={t.prohibited.title(flags.prohibited)} text={t.prohibited.text} />;
  if (flags.sensitive) return <SensitiveBadge label={t.sensitive.badge} title={t.sensitive.title(flags.sensitive)} reminder={t.sensitive.reminder[market]} />;
  return null;
}

/** Encadré de la fiche produit. */
export function ProductFlagNotice({ flags, market, m }: { flags: ProductFlags; market: Market; m: Messages }) {
  const t = m.product;
  if (flags.prohibited)
    return (
      <Notice tone="error">
        <strong>{t.prohibited.title(flags.prohibited)}.</strong> {t.prohibited.text}
      </Notice>
    );
  if (flags.sensitive)
    return (
      <Notice tone="warn">
        <strong>{t.sensitive.title(flags.sensitive)}.</strong> {t.sensitive.reminder[market]}
      </Notice>
    );
  return null;
}

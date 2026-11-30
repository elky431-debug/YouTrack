import { Bookmark } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SaveButton } from '@/components/products/save-button';
import { SensitiveBadge } from '@/components/products/sensitive-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Rating } from '@/components/ui/rating';
import { ProductThumb } from '@/components/ui/thumb';
import { getViewer, requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import { messages } from '@/lib/i18n';
import { productVideos } from '@/lib/ranking';
import { compileSensitiveRules, getSensitiveRules, sensitiveCategory } from '@/lib/sensitive';
import { viewerContext } from '@/lib/viewer-i18n';

export async function generateMetadata(): Promise<Metadata> {
  const viewer = await getViewer();
  return { title: messages(viewer?.locale ?? 'fr').nav.saved };
}

export default async function SavedPage() {
  const viewer = await requireSubscriber('/app/enregistres');
  const { m, f, locale, market } = viewerContext(viewer);
  const t = m.saved;
  const repo = getRepo();
  const [saved, catalog, sensitiveRules] = await Promise.all([repo.listSavedProducts(viewer.user.id), getCatalog(market), getSensitiveRules(repo)]);
  const rules = compileSensitiveRules(sensitiveRules);
  const sens = m.product.sensitive;
  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  const items = [...saved]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((s) => {
      const product = byId.get(s.product_id);
      if (!product) return null;
      const videos = productVideos(catalog, product.id);
      return { product, savedAt: s.created_at, videos: videos.length, gain7: videos.reduce((sum, v) => sum + (v.video.views_gain_7d ?? 0), 0) };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.description} />
      {items.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title={t.emptyTitle}
          action={
            <Link href="/app/produits" className="group/btn btn-primary">
              {t.emptyAction}
            </Link>
          }
        >
          {t.emptyText}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {items.map(({ product, savedAt, videos, gain7 }) => (
            <li key={product.id} className="feature-card flex gap-3 p-5">
              <ProductThumb src={product.image_url} merchant={product.merchant} />
              <div className="min-w-0 flex-1">
                <Link href={`/app/produits/${product.id}`} className="line-clamp-2 font-semibold hover:underline">
                  {product.title}
                </Link>
                <p className="mt-0.5 text-xs text-muted">
                  {[product.merchant, product.marketplace_category ?? (product.category ? (m.categories[product.category] ?? product.category) : null), f.priceOrNull(product.price, product.currency)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Rating value={product.rating} count={product.reviews_count} locale={locale} />
                  {(() => {
                    const label = sensitiveCategory(product, rules);
                    return label ? <SensitiveBadge label={sens.badge} title={sens.title(label)} reminder={sens.reminder[market]} /> : null;
                  })()}
                </div>
                <p className="mt-2 text-xs">
                  <span className="font-bold">{f.compact(gain7)}</span> <span className="text-muted">{t.line(f.compact(gain7), videos, f.ago(savedAt))}</span>
                </p>
              </div>
              <SaveButton productId={product.id} saved compact labels={{ save: m.save.save, saved: m.save.saved }} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

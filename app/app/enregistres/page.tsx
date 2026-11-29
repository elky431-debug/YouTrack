import { Bookmark } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SaveButton } from '@/components/products/save-button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Rating } from '@/components/ui/rating';
import { ProductThumb } from '@/components/ui/thumb';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { getRepo } from '@/lib/db';
import { formatAgo, formatCompact, priceOrNull } from '@/lib/format';
import { productVideos } from '@/lib/ranking';

export const metadata: Metadata = { title: 'Produits enregistrés' };

export default async function SavedPage() {
  const viewer = await requireSubscriber('/app/enregistres');
  const [saved, catalog] = await Promise.all([getRepo().listSavedProducts(viewer.user.id), getCatalog()]);
  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  const items = [...saved]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((s) => {
      const product = byId.get(s.product_id);
      if (!product) return null;
      const videos = productVideos(catalog, product.id);
      return { product, savedAt: s.created_at, videos: videos.length, gain7: videos.reduce((t, v) => t + (v.video.views_gain_7d ?? 0), 0) };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <>
      <PageHeader eyebrow="Enregistrés" title="Ta liste de produits" description="Les produits gardés depuis les produits gagnants, l’espion ou les fiches, avec leurs vues de la semaine." />
      {items.length === 0 ? (
        <EmptyState icon={Bookmark} title="Aucun produit enregistré" action={<Link href="/app/produits" className="btn-primary">Voir les produits gagnants</Link>}>
          Clique sur « Enregistrer » sur un produit pour le retrouver ici.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {items.map(({ product, savedAt, videos, gain7 }) => (
            <li key={product.id} className="card flex gap-3 p-4">
              <ProductThumb src={product.image_url} merchant={product.merchant} />
              <div className="min-w-0 flex-1">
                <Link href={`/app/produits/${product.id}`} className="line-clamp-2 font-medium hover:underline">
                  {product.title}
                </Link>
                <p className="mt-0.5 text-xs text-muted">{[product.merchant, product.marketplace_category ?? product.category, priceOrNull(product.price, product.currency)].filter(Boolean).join(' · ')}</p>
                <Rating value={product.rating} count={product.reviews_count} />
                <p className="mt-2 text-xs">
                  <span className="font-semibold">{formatCompact(gain7)}</span> <span className="text-muted">vues en 7 j · {videos} vidéo{videos > 1 ? 's' : ''} · enregistré {formatAgo(savedAt)}</span>
                </p>
              </div>
              <SaveButton productId={product.id} saved compact />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

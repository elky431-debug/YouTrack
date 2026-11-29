import { Package, Play } from 'lucide-react';

/** Photo d'un produit, ou pictogramme si le scraper n'en a pas donné. */
export function ProductThumb({ src, alt, size = 'md' }: { src: string | null; alt: string; size?: 'sm' | 'md' | 'lg' }) {
  const box = { sm: 'h-10 w-10', md: 'h-14 w-14', lg: 'h-28 w-28' }[size];
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" className={`${box} shrink-0 rounded-xl border border-line bg-white object-contain`} />;
  }
  return (
    <span className={`${box} grid shrink-0 place-items-center rounded-xl border border-line bg-surface text-muted`} aria-hidden="true">
      <Package className={size === 'lg' ? 'h-10 w-10' : 'h-5 w-5'} />
    </span>
  );
}

/** Vignette d'une vidéo (format Short en portrait), ou pictogramme. */
export function VideoThumb({ src, alt, isShort }: { src: string | null; alt: string; isShort: boolean | null }) {
  const box = isShort ? 'h-16 w-9' : 'h-12 w-20';
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" className={`${box} shrink-0 rounded-lg bg-surface object-cover`} />;
  }
  return (
    <span className={`${box} grid shrink-0 place-items-center rounded-lg bg-fg/90 text-white`} aria-hidden="true">
      <Play className="h-4 w-4" />
    </span>
  );
}

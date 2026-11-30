'use client';

import { Film } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { isAllowedImageHost } from '@/config/image-hosts.mjs';
import { cx } from '@/lib/cx';
import { videoThumbnail } from '@/lib/youtube-urls';

/** Domaine autorisé dans next.config : image redimensionnée par le site. Sinon, affichée telle quelle. */
function optimizable(src: string): boolean {
  try {
    const u = new URL(src);
    return u.protocol === 'https:' && isAllowedImageHost(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Image distante qui ne s'affiche jamais cassée : en cas d'échec (même avant que la page soit interactive), le repli
 * prend sa place.
 */
function SafeImage({ src, alt, sizes, className, fallback }: { src: string | null | undefined; alt: string; sizes: string; className: string; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(!src);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    setFailed(!src);
  }, [src]);
  useEffect(() => {
    // Erreur survenue avant l'hydratation : React n'a pas vu l'événement, on la détecte ici.
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);
  if (failed || !src) return <>{fallback}</>;
  return <Image ref={ref} src={src} alt={alt} fill sizes={sizes} className={className} unoptimized={!optimizable(src)} referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

function initialOf(text: string | null | undefined): string {
  const t = (text ?? '').trim();
  return t ? t.charAt(0).toUpperCase() : '?';
}

const PRODUCT_SIZES = { sm: 'h-10 w-10 text-sm', md: 'h-14 w-14 text-lg', lg: 'h-28 w-28 text-4xl' } as const;
const PRODUCT_PX = { sm: '40px', md: '56px', lg: '112px' } as const;

/** Photo d'un produit ; à défaut, l'initiale du marchand sur une pastille propre. */
export function ProductThumb({ src, merchant, size = 'md' }: { src: string | null; merchant: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const box = PRODUCT_SIZES[size];
  const fallback = (
    <span className={cx(box, 'grid shrink-0 place-items-center rounded-xl border border-line bg-surface font-bold text-muted')} aria-hidden="true" title={merchant ?? undefined}>
      {initialOf(merchant)}
    </span>
  );
  if (!src) return fallback;
  return (
    <span className={cx(box, 'relative block shrink-0 overflow-hidden rounded-xl border border-line bg-white')}>
      <SafeImage src={src} alt="" sizes={PRODUCT_PX[size]} className="object-contain p-0.5" fallback={<span className="absolute inset-0">{fallback}</span>} />
    </span>
  );
}

/** Miniature d'une vidéo (portrait pour un Short), toujours tirée de son identifiant : i.ytimg.com/vi/<id>/hqdefault.jpg. */
export function VideoThumb({ videoId, isShort }: { videoId: string; isShort: boolean | null }) {
  const box = isShort ? 'h-16 w-9' : 'h-12 w-20';
  const fallback = (
    <span className={cx(box, 'grid shrink-0 place-items-center rounded-lg border border-line bg-surface text-subtle')} aria-hidden="true">
      <Film className="h-4 w-4" />
    </span>
  );
  return (
    <span className={cx(box, 'relative block shrink-0 overflow-hidden rounded-lg bg-surface')}>
      <SafeImage src={videoThumbnail(videoId)} alt="" sizes={isShort ? '36px' : '80px'} className="object-cover" fallback={<span className="absolute inset-0">{fallback}</span>} />
    </span>
  );
}

/** Avatar d'une chaîne ; à défaut, son initiale. */
export function ChannelAvatar({ src, title, size = 'sm' }: { src: string | null; title: string; size?: 'sm' | 'lg' }) {
  const box = size === 'lg' ? 'h-16 w-16 text-2xl' : 'h-9 w-9 text-sm';
  const fallback = (
    <span className={cx(box, 'grid shrink-0 place-items-center rounded-full bg-surface font-semibold text-muted')} aria-hidden="true">
      {initialOf(title)}
    </span>
  );
  if (!src) return fallback;
  return (
    <span className={cx(box, 'relative block shrink-0 overflow-hidden rounded-full bg-surface')}>
      <SafeImage src={src} alt="" sizes={size === 'lg' ? '64px' : '36px'} className="object-cover" fallback={<span className="absolute inset-0">{fallback}</span>} />
    </span>
  );
}

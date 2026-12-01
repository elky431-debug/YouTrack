import { getImageProps } from 'next/image';
import type { LandingCard } from '@/lib/landing-cards';
import type { Locale } from '@/lib/db/types';
import { formatCompact, formatPrice } from '@/lib/format';

/**
 * Carte produit compacte du décor de la vidéo (même gabarit que Tracktout : 240 × 90 px, 300 × 110 px dès 768 px).
 * Rendue côté serveur (getImageProps, même chaîne d'optimisation que next/image) : pas de composant client par carte.
 * Vrai produit : prix, gain estimé « ≈ » et vues sur 7 jours. Carte d'illustration : photo, nom et catégorie, aucun chiffre.
 */
export function ProductCardCompact({
  card,
  locale,
  labels,
}: {
  card: LandingCard;
  locale: Locale;
  labels: { perSale: string; views7: (views: string) => string; category: (key: string) => string };
}) {
  const { props } = getImageProps({ src: card.image, alt: '', width: 88, height: 88, sizes: '(min-width: 768px) 88px, 68px' });
  const price = card.price !== null ? formatPrice(card.price, card.currency, locale) : null;
  const gain = card.gain !== null ? `≈ ${formatPrice(card.gain, card.currency, locale)} ${labels.perSale}` : null;
  return (
    <div className="flex h-[90px] w-[240px] shrink-0 items-center gap-2.5 rounded-2xl border border-line bg-raised p-2.5 shadow-[0_6px_20px_-12px_rgb(15_15_15/0.25)] md:h-[110px] md:w-[300px]">
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- props complètes de getImageProps, décor */}
      <img {...props} className="aspect-square h-auto w-[68px] shrink-0 self-center rounded-xl bg-surface object-cover md:w-[88px]" />
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-semibold leading-snug md:text-sm ${price ? 'truncate' : 'line-clamp-2'}`}>{card.name[locale]}</p>
        {price ? (
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] tabular-nums md:text-xs">
            <span className="font-semibold">{price}</span>
            {gain && <span className="font-semibold text-gain">{gain}</span>}
          </p>
        ) : null}
        {card.views7 !== null ? (
          <span className="mt-1 inline-flex rounded-full bg-gain-soft px-1.5 py-0.5 text-[10px] font-semibold text-gain md:text-[11px]">
            {labels.views7(formatCompact(card.views7, locale))}
          </span>
        ) : card.category ? (
          <span className="mt-1 inline-flex rounded-full bg-accent-light px-1.5 py-0.5 text-[10px] font-semibold text-accent-dark md:text-[11px]">{labels.category(card.category)}</span>
        ) : null}
      </div>
    </div>
  );
}

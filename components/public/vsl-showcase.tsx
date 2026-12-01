import { ProductCardCompact } from '@/components/landing/product-card-compact';
import type { Locale } from '@/lib/db/types';
import type { Parcours } from '@/lib/landing/parcours';
import type { LandingCard } from '@/lib/landing-cards';
import { cardRows, DURATIONS } from '@/lib/landing/rows';
import { VslPlayer, type VslTexts } from './vsl-player';

/**
 * Section vidéo de l'accueil (reprise de Tracktout) : la vidéo par-dessus, centrée, et derrière elle des rangées collées
 * de cartes produits (décor : pas de lien, aucun clic, cachées aux lecteurs d'écran), qui défilent chacune en sens
 * opposé de la précédente (CSS seulement, arrêt si « réduire les animations »). Voile blanc sur les bords.
 */
export function VslShowcase({
  cards,
  locale,
  label,
  notice,
  vsl,
  espace,
  cardLabels,
}: {
  espace: Parcours;
  cards: LandingCard[];
  locale: Locale;
  label: string;
  notice: string;
  vsl: VslTexts;
  cardLabels: Parameters<typeof ProductCardCompact>[0]['labels'];
}) {
  const rows = cardRows(cards);
  return (
    <section className="overflow-hidden py-10" aria-label={label}>
      <div className="vsl-stage relative">
        <div className="vsl-rows pointer-events-none select-none" aria-hidden="true" data-testid="vsl-cartes">
          {rows.map((row, i) => (
            <div key={i} className="marquee-row vsl-row">
              <div className={`marquee-track marquee-${i % 2 === 0 ? 'left' : 'right'}`} style={{ animationDuration: `${DURATIONS[i]}s` }}>
                {[0, 1].map((dup) => (
                  // Deuxième copie pour une boucle sans couture (translation de −50 %).
                  <div key={dup} className="marquee-group flex gap-2.5 pr-2.5" aria-hidden={dup === 1 || undefined}>
                    {row.map((card, k) => (
                      <ProductCardCompact key={`${card.id}-${k}`} card={card} locale={locale} labels={cardLabels} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {/* Voile blanc dégradé à gauche et à droite : adoucit l'entrée et la sortie des cartes (sous la vidéo). */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-[5] w-[12%] bg-gradient-to-r from-bg via-bg/70 to-transparent" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-[5] w-[12%] bg-gradient-to-l from-bg via-bg/70 to-transparent" />
        {/* Vidéo centrée sur la pile de cartes ; seule elle reçoit les clics dans sa zone. */}
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="vsl-frame pointer-events-auto">
            <VslPlayer texts={vsl} espace={espace} />
          </div>
        </div>
      </div>
      <p className="mx-auto mt-6 max-w-3xl px-4 text-center text-xs text-muted">{notice}</p>
    </section>
  );
}

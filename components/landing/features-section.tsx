'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SectionHeading } from '@/components/public/section-heading';
import type { Locale } from '@/lib/db/types';
import type { Parcours } from '@/lib/landing/parcours';
import type { ScreenTexts } from './demo-screens';
import { Showcase, type FeatureText } from './features-showcase';
import { ParcoursToggle, useParcours } from './parcours';

export interface ShowcaseCopy {
  eyebrow: string;
  title: string;
  accent: string;
  subtitle: string;
  tabs: string;
}

/**
 * Vitrine des fonctionnalités en deux versions (reprise de Tracktout) : la bascule « Je suis créateur · Je suis une
 * marque » de la page, puis le titre, la liste et l'aperçu de la version choisie, en fondu (aucun si « réduire les
 * animations »). Changer de version remet la liste sur son premier onglet.
 */
export function FeaturesSection({
  copy,
  features,
  screens,
  locale,
  sample,
  toggle,
  parcoursLabels,
  headingId,
}: {
  copy: Record<Parcours, ShowcaseCopy>;
  features: Record<Parcours, FeatureText[]>;
  screens: ScreenTexts;
  locale: Locale;
  sample: string;
  toggle: string;
  parcoursLabels: Record<Parcours, string>;
  headingId: string;
}) {
  const reduce = useReducedMotion();
  const { espace } = useParcours();
  const c = copy[espace];
  return (
    <div>
      <ParcoursToggle labels={parcoursLabels} label={toggle} size="md" className="mb-10" />
      {/* Même arbre avec ou sans animations (pas d'écart à l'hydratation) : le fondu dure 0 si « réduire les animations ». */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={espace} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.22, ease: 'easeOut' }}>
          <SectionHeading id={headingId} eyebrow={c.eyebrow} title={c.title} accent={c.accent} subtitle={c.subtitle} className="mb-12" />
          <Showcase
            key={espace}
            features={features[espace]}
            screens={screens}
            locale={locale}
            label={c.tabs}
            idPrefix={espace}
            sample={sample}
            brandTools={espace === 'marque'}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

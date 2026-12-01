'use client';

import { SectionHeading } from '@/components/public/section-heading';
import type { Locale } from '@/lib/db/types';
import type { Parcours } from '@/lib/landing/parcours';
import type { ScreenTexts } from './demo-screens';
import { Showcase, type FeatureText } from './features-showcase';

export interface ShowcaseCopy {
  eyebrow: string;
  title: string;
  accent: string;
  subtitle: string;
  tabs: string;
}

/**
 * Vitrine des fonctionnalités (reprise de Tracktout) : titre, liste d'onglets et aperçu de l'appli. Version créateur sur
 * l'accueil, version marque sur `/marques` (menu de l'appli avec les outils de l'offre Marque).
 */
export function FeaturesSection({
  audience,
  copy,
  features,
  screens,
  locale,
  sample,
  headingId,
}: {
  audience: Parcours;
  copy: ShowcaseCopy;
  features: FeatureText[];
  screens: ScreenTexts;
  locale: Locale;
  sample: string;
  headingId: string;
}) {
  return (
    <div>
      <SectionHeading id={headingId} eyebrow={copy.eyebrow} title={copy.title} accent={copy.accent} subtitle={copy.subtitle} className="mb-12" />
      <Showcase features={features} screens={screens} locale={locale} label={copy.tabs} idPrefix={audience} sample={sample} brandTools={audience === 'marque'} />
    </div>
  );
}

'use client';

import { Check } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { EASE } from '@/components/motion/reveal';
import { AnnouncementPill } from '@/components/ui/announcement-pill';

/**
 * Chargement du héros, en séquence (moins de 1,4 s, courbe [0.22, 1, 0.36, 1]) :
 * pastille → titre mot par mot (puis le logo éventuel, posé sur la ligne du texte) → partie en dégradé qui glisse depuis
 * la gauche en se défloutant → sous-titre → boutons → mention. Sans mouvement si « réduire les animations ».
 */
export function HeroIntro({
  pill,
  title,
  accent,
  subtitle,
  actions,
  footnote,
  benefits,
  headingLevel = 1,
  logo,
  children,
}: {
  /**
   * Logo à la fin de la ligne noire, à la hauteur du texte : `baseline` = part de l'image au-dessus de sa ligne de base
   * (le reste descend sous la ligne, comme les jambages), `capHeight` = hauteur des capitales du logo en part de l'image.
   */
  logo?: { src: string; alt: string; width: number; height: number; baseline: number; capHeight: number };
  /** Trois bénéfices sous le sous-titre (landing en deux parcours, décision 329). */
  benefits?: string[];
  /** 2 pour la version cachée d'un héros doublé (un seul titre de niveau 1 par page). */
  headingLevel?: 1 | 2;
  /** Pastille d'annonce au-dessus du titre (facultative : retirée de l'accueil). */
  pill?: string;
  title: string;
  accent: string;
  subtitle: string;
  actions: ReactNode;
  footnote: string;
  children?: ReactNode;
}) {
  const reduced = useReducedMotion();
  const words = title.split(' ');
  const wordsStart = 0.15;
  const step = 0.06;
  const accentStart = wordsStart + (words.length + (logo ? 1 : 0)) * step + 0.04;
  // Capitales du logo à la hauteur des capitales de Sora (≈ 0,7 em) ; ligne de base du logo sur celle du texte.
  const logoHeight = logo ? 0.7 / logo.capHeight : 0;

  const fade = (delay: number, y = 20, duration = 0.5) =>
    reduced
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.25 } }
      : { initial: { opacity: 0, y }, animate: { opacity: 1, y: 0 }, transition: { duration, delay, ease: EASE } };

  return (
    <div className="relative z-10 mx-auto max-w-5xl px-4 text-center sm:px-6">
      {pill ? (
        <motion.div {...fade(0, 8, 0.4)}>
          <AnnouncementPill className="mb-10">{pill}</AnnouncementPill>
        </motion.div>
      ) : null}

      <Heading level={headingLevel} className="mb-8 text-[2.6rem]/[1.05] font-bold tracking-tight min-[400px]:text-5xl/[1.05] sm:text-6xl/[1.05] md:text-7xl/[1.05]">
        <span className="sr-only">
          {title} {logo ? `${logo.alt} ` : ''}
          {accent}
        </span>
        <span aria-hidden="true">
          {words.map((word, i) => (
            <span key={`${word}-${i}`}>
              <motion.span
                className="inline-block text-fg"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduced ? { duration: 0.25 } : { duration: 0.5, delay: wordsStart + i * step, ease: EASE }}
              >
                {word}
              </motion.span>{' '}
            </span>
          ))}
          {logo ? (
            <motion.span
              className="inline-block max-w-full"
              style={{ verticalAlign: `-${((1 - logo.baseline) * logoHeight).toFixed(3)}em` }}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduced ? { duration: 0.25 } : { duration: 0.5, delay: wordsStart + words.length * step, ease: EASE }}
            >
              <Image
                src={logo.src}
                alt={logo.alt}
                width={logo.width}
                height={logo.height}
                priority
                sizes="(min-width: 768px) 460px, 300px"
                className="block w-auto max-w-full"
                style={{ height: `${logoHeight.toFixed(3)}em` }}
              />
            </motion.span>
          ) : null}
          <br />
          <motion.span
            className="text-gradient-live inline-block pr-[0.12em] italic"
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: -32, filter: 'blur(8px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            transition={reduced ? { duration: 0.25 } : { duration: 0.55, delay: accentStart, ease: EASE }}
          >
            {accent}
          </motion.span>
        </span>
      </Heading>

      <motion.p className={`mx-auto max-w-xl text-base leading-relaxed text-muted sm:text-lg ${benefits?.length ? 'mb-6' : 'mb-10'}`} {...fade(0.7)}>
        {subtitle}
      </motion.p>

      {benefits?.length ? (
        <motion.ul className="mx-auto mb-10 grid max-w-3xl gap-2 text-left text-sm font-medium text-fg sm:grid-cols-3 sm:gap-3" {...fade(0.75)}>
          {benefits.map((b) => (
            <li key={b} className="flex items-start gap-2 rounded-xl border border-line bg-raised/80 px-3 py-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>{b}</span>
            </li>
          ))}
        </motion.ul>
      ) : null}

      <motion.div className="flex flex-col items-center justify-center gap-3 sm:flex-row" {...fade(0.8)}>
        {actions}
      </motion.div>

      <motion.p
        className="mt-6 text-xs text-subtle"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0.25 : 0.4, delay: reduced ? 0 : 0.95 }}
      >
        {footnote}
      </motion.p>

      {children ? <motion.div {...fade(1, 24, 0.45)}>{children}</motion.div> : null}
    </div>
  );
}

function Heading({ level, className, children }: { level: 1 | 2; className: string; children: ReactNode }) {
  return level === 1 ? <h1 className={className}>{children}</h1> : <h2 className={className}>{children}</h2>;
}

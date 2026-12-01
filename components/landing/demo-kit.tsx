'use client';

import { animate, useReducedMotion, type Variants } from 'motion/react';
import { useEffect, useState } from 'react';

/**
 * Petits outils d'animation des maquettes de l'accueil (repris de Tracktout) : un chiffre qui compte, un texte qui s'écrit, des étapes qui se
 * cochent. Tous montrent tout de suite l'état final si le visiteur a demandé moins d'animations, et attendent `play`
 * (section visible, onglet ouvert) pour démarrer.
 */
export function useCount(value: number, play: boolean, duration = 1.1, delay = 0): number {
  const reduce = useReducedMotion();
  // Même rendu côté serveur et navigateur (0), puis la valeur finale ou le comptage après l'hydratation.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduce) {
      setShown(value);
      return;
    }
    if (!play) return;
    const controls = animate(0, value, { duration, delay, ease: [0.16, 1, 0.3, 1], onUpdate: setShown });
    return () => controls.stop();
  }, [play, reduce, value, duration, delay]);
  return shown;
}

/** Texte qui s'écrit, lettre par lettre (environ `cps` caractères par seconde), après `delay` millisecondes. */
export function useTyped(text: string, play: boolean, cps = 55, delay = 0): string {
  const reduce = useReducedMotion();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (reduce) {
      setCount(text.length);
      return;
    }
    if (!play) return;
    setCount(0);
    let n = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = setTimeout(() => {
      timer = setInterval(() => {
        n += 1;
        setCount(n);
        if (n >= text.length && timer) clearInterval(timer);
      }, 1000 / cps);
    }, delay);
    return () => {
      clearTimeout(start);
      if (timer) clearInterval(timer);
    };
  }, [play, reduce, text, cps, delay]);
  return text.slice(0, count);
}

/** De 0 à `max`, une unité toutes les `every` millisecondes, après `delay`. */
export function useTicker(max: number, play: boolean, every = 900, delay = 300): number {
  const reduce = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (reduce) {
      setN(max);
      return;
    }
    if (!play) return;
    setN(0);
    let i = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = setTimeout(() => {
      timer = setInterval(() => {
        i += 1;
        setN(i);
        if (i >= max && timer) clearInterval(timer);
      }, every);
    }, delay);
    return () => {
      clearTimeout(start);
      if (timer) clearInterval(timer);
    };
  }, [play, reduce, max, every, delay]);
  return n;
}

/** Apparitions en cascade (comme les cartes de l'appli). */
export const cascade = (stagger = 0.08, delay = 0.1): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
});
export const rise: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } },
};
export const pop: Variants = {
  hidden: { opacity: 0, scale: 0.92 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } },
};

/** État d'animation Motion : rien ne bouge si le visiteur a demandé moins d'animations. */
export function useMotionState(play: boolean): { initial: 'hidden' | false; animate: 'show' | 'hidden' } {
  const reduce = useReducedMotion();
  if (reduce) return { initial: false, animate: 'show' };
  return { initial: 'hidden', animate: play ? 'show' : 'hidden' };
}

/** Nombres et montants des maquettes, au format de la langue (euros en français, dollars en anglais). */
export function demoFormat(locale: 'fr' | 'en') {
  const tag = locale === 'en' ? 'en-US' : 'fr-FR';
  const compact = new Intl.NumberFormat(tag, { notation: 'compact', maximumFractionDigits: 1 });
  const int = new Intl.NumberFormat(tag);
  const money = new Intl.NumberFormat(tag, { style: 'currency', currency: locale === 'en' ? 'USD' : 'EUR' });
  const clean = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');
  return {
    compact: (n: number) => clean(compact.format(n)),
    int: (n: number) => clean(int.format(Math.round(n))),
    money: (n: number) => clean(money.format(n)),
  };
}

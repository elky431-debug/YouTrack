import type { Locale } from '@/lib/db/types';

/** Langues de l'interface : français (défaut) et anglais. Choix gardé dans un cookie, sinon langue du navigateur. */
export const LOCALES: Locale[] = ['fr', 'en'];
export const DEFAULT_LOCALE: Locale = 'fr';
export const LOCALE_COOKIE = 'tagtout_lang';

export function isLocale(value: unknown): value is Locale {
  return value === 'fr' || value === 'en';
}

/**
 * Langue préférée d'après l'en-tête Accept-Language : la première de la liste qui est le français ou l'anglais ;
 * une autre langue (espagnol, allemand…) donne l'anglais ; rien du tout, le français. Pur : testé.
 */
export function pickLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const tags = acceptLanguage
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      const q = Number(params.find((p) => p.trim().startsWith('q='))?.split('=')[1] ?? 1);
      return { tag: tag.toLowerCase(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((t) => t.tag && t.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const t of tags) {
    if (t.tag.startsWith('fr')) return 'fr';
    if (t.tag.startsWith('en')) return 'en';
  }
  return tags.length ? 'en' : DEFAULT_LOCALE;
}

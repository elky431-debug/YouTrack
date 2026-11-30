import type { Locale } from '@/lib/db/types';
import { formatters } from '@/lib/format';
import { en } from './messages/en';
import { fr, type Messages } from './messages/fr';

export type { Messages };
export { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, LOCALES, pickLocale } from './config';

export const MESSAGES: Record<Locale, Messages> = { fr, en };

export function messages(locale: Locale): Messages {
  return MESSAGES[locale] ?? fr;
}

/** Textes et formats d'une langue. */
export function i18n(locale: Locale) {
  return { locale, m: messages(locale), f: formatters(locale) };
}
export type I18n = ReturnType<typeof i18n>;

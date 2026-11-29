import type { CookieOptionsWithName } from '@supabase/ssr';

/**
 * Cookies de session : persistants (400 jours, le maximum des navigateurs, renouvelés à chaque rafraîchissement du
 * jeton), HttpOnly (la session n'est lue que par le serveur : aucun client Supabase dans le navigateur), Secure en
 * production, SameSite=Lax (le retour du lien de connexion et de Google reste possible). La doc Supabase (Auth ›
 * Sessions) recommande une durée très longue et de laisser Supabase décider de la validité de la session.
 */
export const SESSION_MAX_AGE = 400 * 24 * 60 * 60;

export const SESSION_COOKIE_OPTIONS: CookieOptionsWithName = {
  path: '/',
  sameSite: 'lax',
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  maxAge: SESSION_MAX_AGE,
};

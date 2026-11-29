import { headers } from 'next/headers';
import { env } from '@/lib/env';

/** Redirection relative (303) : le navigateur garde l'adresse par laquelle il est arrivé (local, Netlify, domaine). */
export function relativeRedirect(path: string): Response {
  return new Response(null, { status: 303, headers: { Location: path } });
}

/** Adresse publique de la requête en cours (derrière le proxy de Netlify), sinon NEXT_PUBLIC_SITE_URL. */
export function requestOrigin(): string {
  try {
    const h = headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    if (host) {
      const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
      return `${proto}://${host}`;
    }
  } catch {
    // hors requête (script)
  }
  return env.siteUrl;
}

/** Chemin de retour sûr : interne au site uniquement (jamais « //autre-site » ni une adresse complète). */
export function safeNextPath(value: string | null | undefined, fallback = '/app'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}

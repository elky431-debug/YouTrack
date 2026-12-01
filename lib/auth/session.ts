import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getRepo } from '@/lib/db';
import type { Locale, Profile } from '@/lib/db/types';
import { hasFreeAccess, isAdminEmail, isLocalMode } from '@/lib/env';
import { hasAccess } from '@/lib/plans';
import { accountTier, limitsOf, type Limits, type Tier } from '@/lib/entitlements';
import { isLocale, LOCALE_COOKIE, pickLocale } from '@/lib/i18n/config';
import { isMarket, type Market } from '@/lib/markets';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { LOCAL_SESSION_COOKIE } from './constants';
import { verifyLocalSessionToken } from './local-session';

export interface SessionUser {
  id: string;
  email: string;
  /** `app_metadata.role` (modifiable seulement avec la clé service_role). */
  role?: string | null;
}

export interface Viewer {
  user: SessionUser;
  profile: Profile;
  isAdmin: boolean;
  /** Abonnement actif, accès offert (FREE_ACCESS_EMAILS) ou compte admin. */
  hasAccess: boolean;
  /** Accès offert sans abonnement. */
  freeAccess: boolean;
  /** Langue de l'interface (cookie du sélecteur, sinon profil, sinon navigateur). */
  locale: Locale;
  /** Marché affiché : celui du profil, sinon déduit de la langue (anglais : États-Unis). */
  market: Market;
  /** Niveau d'offre (Créateur, Pro, Marque) et ce qu'il débloque (`lib/entitlements.ts`). */
  tier: Tier | null;
  limits: Limits;
}

/** Langue de la requête en cours : cookie du sélecteur, sinon langue du navigateur. */
export const getRequestLocale = cache((): Locale => {
  const chosen = cookies().get(LOCALE_COOKIE)?.value;
  if (isLocale(chosen)) return chosen;
  return pickLocale(headers().get('accept-language'));
});

/** Marché par défaut d'une langue : anglais = États-Unis, français = France. */
export function marketForLocale(locale: Locale): Market {
  return locale === 'en' ? 'US' : 'FR';
}

/**
 * Admin : adresse dans ADMIN_EMAILS ET rôle « admin » posé côté serveur (app_metadata) en production. Une adresse
 * seule ne suffit pas : n'importe qui pourrait créer un compte avec une adresse admin encore libre. En local, l'adresse
 * suffit (admin@tagtout.local).
 */
export function isAdminUser(user: Pick<SessionUser, 'email' | 'role'>): boolean {
  if (!isAdminEmail(user.email)) return false;
  return isLocalMode() || user.role === 'admin';
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (isLocalMode()) {
    const payload = verifyLocalSessionToken(cookies().get(LOCAL_SESSION_COOKIE)?.value);
    return payload ? { id: payload.uid, email: payload.email } : null;
  }
  const { data, error } = await createSupabaseServerClient().auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  const meta = (claims.app_metadata ?? {}) as { role?: unknown };
  return { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : '', role: typeof meta.role === 'string' ? meta.role : null };
});

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const profile = await getRepo().ensureProfile({ id: user.id, email: user.email });
  const isAdmin = isAdminUser(user);
  const freeAccess = hasFreeAccess(user.email);
  const chosen = cookies().get(LOCALE_COOKIE)?.value;
  const locale: Locale = isLocale(chosen) ? chosen : isLocale(profile.locale) ? profile.locale : getRequestLocale();
  const market: Market = isMarket(profile.market) ? profile.market : marketForLocale(locale);
  const tier = accountTier({ plan: profile.plan, isAdmin, freeAccess });
  return { user, profile, isAdmin, freeAccess, hasAccess: isAdmin || freeAccess || hasAccess(profile.plan), locale, market, tier, limits: limitsOf(tier) };
});

export async function requireViewer(next = '/app'): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/connexion?suite=${encodeURIComponent(next)}`);
  return viewer;
}

/** Pages de l'appli : connecté ET abonné (ou admin). Sinon, choix de l'offre. */
export async function requireSubscriber(next = '/app'): Promise<Viewer> {
  const viewer = await requireViewer(next);
  if (!viewer.hasAccess) redirect('/abonnement');
  return viewer;
}

export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer('/admin');
  if (!viewer.isAdmin) redirect('/app');
  return viewer;
}

/** Routes d'API : 401 sans session, 402 sans abonnement. */
export async function subscribedApiViewer(): Promise<{ viewer: Viewer; response: null } | { viewer: null; response: Response }> {
  const viewer = await getViewer();
  if (!viewer) return { viewer: null, response: Response.json({ ok: false, message: 'Connecte-toi.' }, { status: 401 }) };
  if (!viewer.hasAccess) return { viewer: null, response: Response.json({ ok: false, message: 'Abonnement nécessaire.', redirect: '/abonnement' }, { status: 402 }) };
  return { viewer, response: null };
}

import { NextResponse, type NextRequest } from 'next/server';
import { getSessionUser } from '@/lib/auth/session';
import { getRepo } from '@/lib/db';
import { safeNextPath } from '@/lib/http';
import { isLocale, LOCALE_COOKIE } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

/** Sélecteur de langue : garde le choix un an (cookie) et dans le profil (langue des e-mails), puis revient à la page. */
export async function GET(request: NextRequest) {
  const locale = request.nextUrl.searchParams.get('l');
  const next = safeNextPath(request.nextUrl.searchParams.get('suite'), '/');
  const response = NextResponse.redirect(new URL(next, request.url));
  if (!isLocale(locale)) return response;
  response.cookies.set(LOCALE_COOKIE, locale, { path: '/', maxAge: 365 * 86_400, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' });
  const user = await getSessionUser().catch(() => null);
  if (user) await getRepo().setProfileSettings(user.id, { locale }).catch(() => undefined);
  return response;
}

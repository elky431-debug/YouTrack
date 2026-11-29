import type { EmailOtpType } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { LOCAL_SESSION_COOKIE, NEXT_PATH_COOKIE } from '@/lib/auth/constants';
import { createLocalSessionToken } from '@/lib/auth/local-session';
import { getLocalRepo, getRepo } from '@/lib/db';
import { isLocalLoginAllowed, isLocalMode } from '@/lib/env';
import { relativeRedirect, safeNextPath } from '@/lib/http';
import { SESSION_MAX_AGE } from '@/lib/supabase/cookies';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const fail = (reason: string) => relativeRedirect(`/connexion?erreur=${reason}`);

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNextPath(params.get('suite') ?? cookies().get(NEXT_PATH_COOKIE)?.value, '/app');
  cookies().delete(NEXT_PATH_COOKIE);

  if (isLocalMode()) {
    if (!isLocalLoginAllowed()) return fail('session');
    const token = params.get('token');
    if (!token) return fail('lien');
    const user = await getLocalRepo().consumeMagicToken(token);
    if (!user) return fail('lien-expire');
    cookies().set(LOCAL_SESSION_COOKIE, createLocalSessionToken(user), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' && request.nextUrl.protocol === 'https:',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    });
    await getRepo().ensureProfile(user);
    return relativeRedirect(next);
  }

  const supabase = createSupabaseServerClient();
  const code = params.get('code');
  const tokenHash = params.get('token_hash');
  const type = params.get('type') as EmailOtpType | null;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail('lien-expire');
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail('lien-expire');
  } else return fail('lien');

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('session');
  await getRepo().ensureProfile({ id: user.id, email: user.email ?? '' });
  return relativeRedirect(next);
}

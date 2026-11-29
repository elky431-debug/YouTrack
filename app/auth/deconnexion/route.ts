import { cookies } from 'next/headers';
import { LOCAL_SESSION_COOKIE } from '@/lib/auth/constants';
import { isLocalMode } from '@/lib/env';
import { relativeRedirect } from '@/lib/http';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST() {
  if (isLocalMode()) cookies().delete(LOCAL_SESSION_COOKIE);
  else await createSupabaseServerClient().auth.signOut({ scope: 'local' });
  return relativeRedirect('/');
}

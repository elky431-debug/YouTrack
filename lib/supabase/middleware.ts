import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_OPTIONS } from './cookies';

/** Rafraîchit la session Supabase et renvoie l'utilisateur (ou null), et si Supabase était injoignable. */
export async function updateSupabaseSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', publicKey, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });
  // Jeton vérifié sur place (clés publiques du projet) : pas d'appel à Supabase Auth à chaque navigation.
  const { data, error } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? { id: data.claims.sub } : null;
  // Supabase injoignable : on ne conclut pas à « déconnecté » (chaque page revérifie côté serveur).
  const unreachable = error?.name === 'AuthRetryableFetchError';
  return { response, user, unreachable };
}

'use server';

import { cookies } from 'next/headers';
import { z } from 'zod';
import { NEXT_PATH_COOKIE } from '@/lib/auth/constants';
import { getLocalRepo } from '@/lib/db';
import { isLocalLoginAllowed, isLocalMode } from '@/lib/env';
import { requestOrigin, safeNextPath } from '@/lib/http';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getRequestLocale } from '@/lib/auth/session';
import { messages } from '@/lib/i18n';

export interface LoginState {
  status: 'idle' | 'sent' | 'error';
  message?: string;
  email?: string;
  /** Mode local uniquement : le lien est affiché au lieu d'être envoyé. */
  localLink?: string;
  localMessage?: string;
}

const emailSchema = z.email();

/** Lien de connexion par e-mail (Supabase), ou affiché à l'écran en local. Aucun mot de passe. */
export async function sendLoginLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();
  const suite = safeNextPath(String(formData.get('suite') ?? ''), '/app');
  const t = messages(getRequestLocale()).auth;
  if (!email) return { status: 'error', message: t.errors.emailRequired };
  if (!emailSchema.safeParse(email).success) return { status: 'error', email, message: t.errors.emailInvalid };

  if (isLocalMode()) {
    if (!isLocalLoginAllowed()) return { status: 'error', email, message: t.errors.notConfigured };
    const token = await getLocalRepo().createMagicToken(email);
    return { status: 'sent', email, localMessage: t.local(email), localLink: `/auth/callback?token=${encodeURIComponent(token)}&suite=${encodeURIComponent(suite)}` };
  }

  cookies().set(NEXT_PATH_COOKIE, suite, { httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: 60 * 60 });
  const { error } = await createSupabaseServerClient().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${requestOrigin()}/auth/callback`, shouldCreateUser: true },
  });
  if (error) {
    const tooMany = error.status === 429 || /rate/i.test(error.code ?? '');
    return { status: 'error', email, message: tooMany ? t.errors.rateLimited : t.errors.sendFailed };
  }
  return { status: 'sent', email };
}

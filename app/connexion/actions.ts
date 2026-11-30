'use server';

import type { AuthError } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { LOCAL_SESSION_COOKIE } from '@/lib/auth/constants';
import { createLocalSessionToken } from '@/lib/auth/local-session';
import { checkPassword } from '@/lib/auth/password';
import { getRequestLocale, getSessionUser } from '@/lib/auth/session';
import { getLocalRepo, getRepo } from '@/lib/db';
import { env, isLocalLoginAllowed, isLocalMode } from '@/lib/env';
import { requestOrigin, safeNextPath } from '@/lib/http';
import { messages } from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/messages/fr';
import { SESSION_MAX_AGE } from '@/lib/supabase/cookies';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * Connexion par e-mail et mot de passe (Supabase Auth, confirmation d'e-mail désactivée : le compte est actif tout de
 * suite). En mode local (sans Supabase), comptes et empreintes scrypt dans la base JSON.
 */

export interface AuthFormState {
  status: 'idle' | 'error' | 'sent' | 'ok';
  message?: string;
  email?: string;
  /** Mode local uniquement : lien de réinitialisation affiché au lieu d'être envoyé. */
  localLink?: string;
}

type AuthErrors = Messages['auth']['errors'];
const emailSchema = z.email();

function readEmail(formData: FormData): string {
  return String(formData.get('email') ?? '')
    .trim()
    .toLowerCase()
    .slice(0, 254);
}

function emailProblem(email: string, t: AuthErrors): string | null {
  if (!email) return t.emailRequired;
  if (!emailSchema.safeParse(email).success) return t.emailInvalid;
  return null;
}

/** Message d'erreur Supabase Auth → texte pour l'utilisateur (jamais le message brut en anglais). */
function authMessage(error: AuthError, t: AuthErrors): string {
  const code = error.code ?? '';
  if (code === 'invalid_credentials') return t.invalidCredentials;
  if (code === 'user_already_exists' || code === 'email_exists') return t.exists;
  if (code === 'same_password') return t.samePassword;
  if (code === 'weak_password') return t.weakPassword;
  if (code === 'email_not_confirmed') return t.notConfirmed;
  if (code === 'email_address_invalid' || code === 'validation_failed') return t.emailInvalid;
  if (error.status === 429 || /rate_limit/.test(code)) return t.rateLimited;
  return t.session;
}

function setLocalSession(user: { id: string; email: string }) {
  cookies().set(LOCAL_SESSION_COOKIE, createLocalSessionToken(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.siteUrl.startsWith('https://'),
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
}

/** Connexion : e-mail + mot de passe, puis la page demandée (`suite`), sinon l'appli. */
export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const t = messages(getRequestLocale()).auth.errors;
  const email = readEmail(formData);
  const password = String(formData.get('password') ?? '');
  const suite = safeNextPath(String(formData.get('suite') ?? ''), '/app');
  const bad = emailProblem(email, t) ?? (password ? null : t.passwordRequired);
  if (bad) return { status: 'error', email, message: bad };

  if (isLocalMode()) {
    if (!isLocalLoginAllowed()) return { status: 'error', email, message: t.notConfigured };
    const r = await getLocalRepo().localSignIn(email, password);
    if (!r.ok) return { status: 'error', email, message: t.invalidCredentials };
    setLocalSession(r.user);
    await getRepo().ensureProfile(r.user);
  } else {
    const { data, error } = await createSupabaseServerClient().auth.signInWithPassword({ email, password });
    if (error || !data.user) return { status: 'error', email, message: error ? authMessage(error, t) : t.session };
    await getRepo().ensureProfile({ id: data.user.id, email: data.user.email ?? email });
  }
  redirect(suite);
}

/** Inscription : compte actif tout de suite (aucun e-mail à confirmer), connecté, puis le choix de l'abonnement. */
export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const t = messages(getRequestLocale()).auth.errors;
  const email = readEmail(formData);
  const password = String(formData.get('password') ?? '');
  const bad = emailProblem(email, t);
  if (bad) return { status: 'error', email, message: bad };
  const problem = checkPassword(password, String(formData.get('confirm') ?? ''));
  if (problem) return { status: 'error', email, message: t[problem] };

  if (isLocalMode()) {
    if (!isLocalLoginAllowed()) return { status: 'error', email, message: t.notConfigured };
    const r = await getLocalRepo().localSignUp(email, password);
    if (!r.ok) return { status: 'error', email, message: t.exists };
    setLocalSession(r.user);
    await getRepo().ensureProfile(r.user);
  } else {
    const { data, error } = await createSupabaseServerClient().auth.signUp({ email, password });
    if (error) return { status: 'error', email, message: authMessage(error, t) };
    // Adresse déjà inscrite : Supabase répond sans erreur mais sans identité (pour ne pas révéler le compte).
    if (!data.user || (data.user.identities && data.user.identities.length === 0)) return { status: 'error', email, message: t.exists };
    // Confirmation d'e-mail encore active chez Supabase : pas de session tout de suite.
    if (!data.session) return { status: 'error', email, message: t.notConfirmed };
    await getRepo().ensureProfile({ id: data.user.id, email: data.user.email ?? email });
  }
  redirect('/abonnement');
}

/**
 * Mot de passe oublié : e-mail de réinitialisation (modèle Supabase qui pointe vers l'adresse du site, réglée dans
 * Supabase). Même réponse que le compte existe ou non. En local : lien affiché à l'écran.
 */
export async function requestPasswordReset(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const t = messages(getRequestLocale()).auth.errors;
  const email = readEmail(formData);
  const bad = emailProblem(email, t);
  if (bad) return { status: 'error', email, message: bad };
  const suite = '/nouveau-mot-de-passe';

  if (isLocalMode()) {
    if (!isLocalLoginAllowed()) return { status: 'error', email, message: t.notConfigured };
    const repo = getLocalRepo();
    if (!(await repo.localUserExists(email))) return { status: 'sent', email };
    const token = await repo.createMagicToken(email);
    return { status: 'sent', email, localLink: `/auth/callback?token=${encodeURIComponent(token)}&suite=${encodeURIComponent(suite)}` };
  }

  // Adresse publique du site (NEXT_PUBLIC_SITE_URL, sinon URL fournie par Netlify), jamais localhost en ligne : à défaut,
  // l'adresse de la requête. Supabase n'accepte que les adresses de sa liste « Redirect URLs ».
  const configured = env.siteUrl;
  const base = /^https:\/\//.test(configured) && !/^https:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(configured) ? configured : requestOrigin();
  const { error } = await createSupabaseServerClient().auth.resetPasswordForEmail(email, { redirectTo: `${base}/auth/callback?suite=${encodeURIComponent(suite)}` });
  if (error && (error.status === 429 || /rate_limit/.test(error.code ?? ''))) return { status: 'error', email, message: t.rateLimited };
  // Autre erreur (adresse inconnue…) : même réponse, pour ne pas révéler qui a un compte.
  return { status: 'sent', email };
}

/** Nouveau mot de passe (lien de réinitialisation ou page Compte) : il faut être connecté. */
export async function updatePassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const m = messages(getRequestLocale()).auth;
  const t = m.errors;
  const user = await getSessionUser();
  if (!user) return { status: 'error', message: t.needSession };
  const password = String(formData.get('password') ?? '');
  const problem = checkPassword(password, String(formData.get('confirm') ?? ''));
  if (problem) return { status: 'error', message: t[problem] };

  if (isLocalMode()) {
    if (!(await getLocalRepo().localSetPassword(user.id, password))) return { status: 'error', message: t.session };
  } else {
    const { error } = await createSupabaseServerClient().auth.updateUser({ password });
    if (error) return { status: 'error', message: authMessage(error, t) };
  }
  const suite = String(formData.get('suite') ?? '');
  if (suite) redirect(safeNextPath(suite, '/app'));
  return { status: 'ok', message: m.reset.done };
}

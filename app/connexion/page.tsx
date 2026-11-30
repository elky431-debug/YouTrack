import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SignInForm } from '@/components/auth/auth-forms';
import { AuthShell } from '@/components/auth/auth-shell';
import { LOCAL_DEMO_PASSWORD } from '@/lib/auth/password';
import { getRequestLocale, getSessionUser } from '@/lib/auth/session';
import { isLocalLoginAllowed, isLocalMode } from '@/lib/env';
import { safeNextPath } from '@/lib/http';
import { messages } from '@/lib/i18n';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages(getRequestLocale()).auth.title };
}
export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: { suite?: string; erreur?: string } }) {
  const suite = safeNextPath(searchParams.suite, '/app');
  if (await getSessionUser()) redirect(suite);
  const m = messages(getRequestLocale());
  const t = m.auth;
  const key = searchParams.erreur as 'lien' | 'lien-expire' | 'session' | undefined;
  const error = key && key in t.errors ? t.errors[key] : null;
  const signupHref = suite === '/app' ? '/inscription' : `/inscription?suite=${encodeURIComponent(suite)}`;
  return (
    <AuthShell
      m={m}
      title={t.title}
      intro={t.intro}
      error={error}
      footer={
        <>
          <span className="text-muted">{t.noAccount}</span>{' '}
          <Link href={signupHref} className="font-semibold text-accent-dark underline-offset-2 hover:underline">
            {t.createAccount}
          </Link>
        </>
      }
    >
      <SignInForm suite={suite} labels={{ email: t.email, placeholder: t.placeholder, password: t.password, submit: t.submit, submitting: t.submitting }} />
      <p className="mt-4 text-center text-sm">
        <Link href="/mot-de-passe-oublie" className="font-medium text-muted underline-offset-2 hover:text-fg hover:underline">
          {t.forgot}
        </Link>
      </p>
      {isLocalMode() && isLocalLoginAllowed() && <p className="mt-4 rounded-xl bg-surface px-3 py-2 text-xs text-muted">{t.localDemo(LOCAL_DEMO_PASSWORD)}</p>}
    </AuthShell>
  );
}

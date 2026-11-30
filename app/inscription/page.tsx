import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SignUpForm } from '@/components/auth/auth-forms';
import { AuthShell } from '@/components/auth/auth-shell';
import { getRequestLocale, getSessionUser } from '@/lib/auth/session';
import { messages } from '@/lib/i18n';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages(getRequestLocale()).auth.signup.title };
}
export const dynamic = 'force-dynamic';

/** Créer un compte : e-mail, mot de passe et confirmation ; compte actif tout de suite, puis le choix de l'abonnement. */
export default async function SignUpPage() {
  if (await getSessionUser()) redirect('/abonnement');
  const m = messages(getRequestLocale());
  const t = m.auth;
  return (
    <AuthShell
      m={m}
      title={t.signup.title}
      intro={t.signup.intro}
      footer={
        <>
          <span className="text-muted">{t.signup.haveAccount}</span>{' '}
          <Link href="/connexion" className="font-semibold text-accent-dark underline-offset-2 hover:underline">
            {t.signup.login}
          </Link>
        </>
      }
    >
      <SignUpForm
        labels={{
          email: t.email,
          placeholder: t.placeholder,
          password: t.password,
          passwordHint: t.signup.passwordHint,
          confirm: t.signup.confirm,
          submit: t.signup.submit,
          submitting: t.signup.submitting,
        }}
      />
    </AuthShell>
  );
}

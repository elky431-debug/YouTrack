import type { Metadata } from 'next';
import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/auth/auth-forms';
import { AuthShell } from '@/components/auth/auth-shell';
import { getRequestLocale } from '@/lib/auth/session';
import { messages } from '@/lib/i18n';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages(getRequestLocale()).auth.forgotPage.title, robots: { index: false } };
}
export const dynamic = 'force-dynamic';

/** Mot de passe oublié : e-mail de réinitialisation (lien vers /nouveau-mot-de-passe, à l'adresse du site). */
export default async function ForgotPasswordPage({ searchParams }: { searchParams: { erreur?: string } }) {
  const m = messages(getRequestLocale());
  const t = m.auth;
  const key = searchParams.erreur as 'lien' | 'lien-expire' | 'needSession' | undefined;
  const error = key && key in t.errors ? t.errors[key] : null;
  return (
    <AuthShell
      m={m}
      title={t.forgotPage.title}
      intro={t.forgotPage.intro}
      error={error}
      footer={
        <Link href="/connexion" className="font-semibold text-accent-dark underline-offset-2 hover:underline">
          {t.forgotPage.back}
        </Link>
      }
    >
      <ForgotPasswordForm
        labels={{
          email: t.email,
          placeholder: t.placeholder,
          submit: t.forgotPage.submit,
          submitting: t.forgotPage.submitting,
          sent: t.forgotPage.sent,
          local: t.forgotPage.local,
          open: t.forgotPage.open,
        }}
      />
    </AuthShell>
  );
}

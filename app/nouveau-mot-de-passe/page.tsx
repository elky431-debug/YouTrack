import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { NewPasswordForm } from '@/components/auth/auth-forms';
import { AuthShell } from '@/components/auth/auth-shell';
import { getRequestLocale, getSessionUser } from '@/lib/auth/session';
import { messages } from '@/lib/i18n';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages(getRequestLocale()).auth.reset.title, robots: { index: false } };
}
export const dynamic = 'force-dynamic';

/** Après le lien de réinitialisation (session ouverte par /auth/callback) : choix du nouveau mot de passe. */
export default async function NewPasswordPage() {
  const user = await getSessionUser();
  if (!user) redirect('/mot-de-passe-oublie?erreur=needSession');
  const m = messages(getRequestLocale());
  const t = m.auth;
  return (
    <AuthShell m={m} title={t.reset.title} intro={`${t.reset.intro} ${user.email}`.trim()}>
      <NewPasswordForm
        suite="/app"
        labels={{ password: t.reset.password, passwordHint: t.signup.passwordHint, confirm: t.signup.confirm, submit: t.reset.submit, submitting: t.reset.submitting }}
      />
    </AuthShell>
  );
}

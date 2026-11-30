import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { Notice } from '@/components/ui/notice';
import { getRequestLocale, getSessionUser } from '@/lib/auth/session';
import { safeNextPath } from '@/lib/http';
import { messages } from '@/lib/i18n';
import { LoginForm } from './login-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages(getRequestLocale()).auth.title };
}
export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: { suite?: string; erreur?: string } }) {
  const suite = safeNextPath(searchParams.suite, '/app');
  if (await getSessionUser()) redirect(suite);
  const locale = getRequestLocale();
  const m = messages(locale);
  const t = m.auth;
  const key = searchParams.erreur as 'lien' | 'lien-expire' | 'session' | undefined;
  const error = key && key in t.errors ? t.errors[key] : null;
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center bg-surface px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-2xl border border-line bg-bg p-7">
          <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
          <p className="mb-6 mt-1.5 text-sm text-muted">{t.intro}</p>
          {error && (
            <div className="mb-4">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          <LoginForm
            suite={suite}
            labels={{ email: t.email, placeholder: t.placeholder, send: t.send, sending: t.sending, sent: t.sent, sentTo: t.sentTo, connect: t.connect }}
          />
        </div>
        <p className="mt-4 text-center text-xs text-muted">
          <Link href="/mentions-legales" className="hover:underline">
            {m.site.footer.legal}
          </Link>
          {' · '}
          <Link href="/cgv" className="hover:underline">
            {m.site.footer.terms}
          </Link>
          {' · '}
          <Link href="/confidentialite" className="hover:underline">
            {m.site.footer.privacy}
          </Link>
        </p>
      </div>
    </main>
  );
}

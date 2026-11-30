import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';
import { getRequestLocale } from '@/lib/auth/session';
import { messages } from '@/lib/i18n';
import { isUnsubscribeList, verifyUnsubscribeToken } from '@/lib/unsubscribe';
import { confirmUnsubscribe } from './actions';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages(getRequestLocale()).unsubscribe.title, robots: { index: false } };
}
export const dynamic = 'force-dynamic';

export default function UnsubscribePage({ searchParams }: { searchParams: { u?: string; l?: string; t?: string; fait?: string; erreur?: string } }) {
  const m = messages(getRequestLocale()).unsubscribe;
  const { u = '', l = '', t = '' } = searchParams;
  const valid = isUnsubscribeList(l) && verifyUnsubscribeToken(u, t, l);
  const hidden = (
    <>
      <input type="hidden" name="u" value={u} />
      <input type="hidden" name="l" value={l} />
      <input type="hidden" name="t" value={t} />
    </>
  );
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center bg-surface px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-line bg-bg p-7">
        <div className="mb-6">
          <Logo />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">{m.title}</h1>
        {!valid || searchParams.erreur ? (
          <div className="mt-4 space-y-3">
            <Notice tone="error">{m.invalid}</Notice>
            <Link href="/app/compte" className="btn-secondary w-full">
              {m.openAccount}
            </Link>
          </div>
        ) : searchParams.fait === 'desinscrit' ? (
          <div className="mt-4 space-y-4">
            <Notice tone="success">{m.done}</Notice>
            <form action={confirmUnsubscribe}>
              {hidden}
              <input type="hidden" name="action" value="reinscrire" />
              <SubmitButton className="btn-ghost w-full" pendingLabel="…">
                {m.undo}
              </SubmitButton>
            </form>
          </div>
        ) : searchParams.fait === 'reinscrit' ? (
          <div className="mt-4">
            <Notice tone="success">{m.resubscribed}</Notice>
          </div>
        ) : (
          <form action={confirmUnsubscribe} className="mt-4 space-y-4">
            <p className="text-sm text-muted">{m.intro}</p>
            {hidden}
            <SubmitButton className="btn-primary w-full" pendingLabel={m.confirming}>
              {m.confirm}
            </SubmitButton>
          </form>
        )}
      </div>
    </main>
  );
}

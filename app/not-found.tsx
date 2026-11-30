import Link from 'next/link';
import { getRequestLocale } from '@/lib/auth/session';
import { messages } from '@/lib/i18n';

export default function NotFound() {
  const m = messages(getRequestLocale()).errors;
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="eyebrow">{m.notFoundEyebrow}</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">{m.notFound}</h1>
        <p className="mt-3 text-muted">{m.notFoundText}</p>
        <Link href="/app" className="btn-primary mt-8">
          {m.backApp}
        </Link>
      </div>
    </main>
  );
}

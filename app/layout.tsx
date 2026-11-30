import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { getRequestLocale } from '@/lib/auth/session';
import { BRAND } from '@/lib/brand';
import { env } from '@/lib/env';
import { messages } from '@/lib/i18n';
import './globals.css';

// Sora, la police de Tracktout (licence OFL), auto-hébergée : aucun appel à Google.
const sans = localFont({
  src: './fonts/Sora-latin-wght.woff2',
  variable: '--font-sans',
  weight: '100 800',
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Arial'],
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = getRequestLocale();
  const m = messages(locale).meta;
  return {
    metadataBase: new URL(env.siteUrl),
    title: { default: `${BRAND} · ${m.tagline}`, template: `%s · ${BRAND}` },
    description: m.description,
    applicationName: BRAND,
    openGraph: { locale: locale === 'en' ? 'en_US' : 'fr_FR', siteName: BRAND, type: 'website' },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const locale = getRequestLocale();
  return (
    <html lang={locale} className={sans.variable}>
      <body className="min-h-dvh font-sans">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-fg focus:px-4 focus:py-2 focus:text-bg"
        >
          {messages(locale).common.skip}
        </a>
        {children}
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { BRAND, BRAND_DESCRIPTION, BRAND_TAGLINE } from '@/lib/brand';
import { env } from '@/lib/env';
import './globals.css';

// Sora, la police de Tracktout (licence OFL), auto-hébergée : aucun appel à Google.
const sans = localFont({
  src: './fonts/Sora-latin-wght.woff2',
  variable: '--font-sans',
  weight: '100 800',
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Arial'],
});

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: { default: `${BRAND} · ${BRAND_TAGLINE}`, template: `%s · ${BRAND}` },
  description: BRAND_DESCRIPTION,
  applicationName: BRAND,
  openGraph: { locale: 'fr_FR', siteName: BRAND, type: 'website' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={sans.variable}>
      <body className="min-h-dvh font-sans">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-fg focus:px-4 focus:py-2 focus:text-bg"
        >
          Aller au contenu
        </a>
        {children}
      </body>
    </html>
  );
}

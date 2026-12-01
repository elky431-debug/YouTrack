import type { Metadata } from 'next';
import { LandingPage } from '@/components/landing/landing-page';
import { getRequestLocale } from '@/lib/auth/session';
import { messages } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = messages(getRequestLocale()).brands;
  return { title: t.metaTitle, description: t.metaDescription };
}

/** « Pour les marques » : page séparée, même style que l'accueil, offre Marque seule. */
export default function BrandsPage({ searchParams }: { searchParams: { pays?: string } }) {
  return <LandingPage audience="marque" path="/marques" pays={searchParams.pays} />;
}

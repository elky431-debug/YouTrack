import type { Metadata } from 'next';
import { LandingPage } from '@/components/landing/landing-page';
import { getRequestLocale } from '@/lib/auth/session';
import { messages } from '@/lib/i18n';
import { parseParcours } from '@/lib/landing/parcours';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = messages(getRequestLocale()).brands;
  return { title: t.metaTitle, description: t.metaDescription };
}

/** « Pour les marques » : le même accueil, ouvert sur le parcours Marque (la bascule reste là). */
export default function BrandsPage({ searchParams }: { searchParams: { pays?: string; espace?: string | string[] } }) {
  return <LandingPage initial={parseParcours(searchParams.espace) ?? 'marque'} fromUrl path="/marques" pays={searchParams.pays} />;
}

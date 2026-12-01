import { LandingPage } from '@/components/landing/landing-page';
import { parseParcours } from '@/lib/landing/parcours';

export const dynamic = 'force-dynamic';

/** Accueil : parcours créateur ou marque (`?espace=`), sinon le choix de l'appareil, sinon créateur. */
export default function Home({ searchParams }: { searchParams: { pays?: string; espace?: string | string[] } }) {
  const fromUrl = parseParcours(searchParams.espace);
  return <LandingPage initial={fromUrl ?? 'createur'} fromUrl={Boolean(fromUrl)} path="/" pays={searchParams.pays} />;
}

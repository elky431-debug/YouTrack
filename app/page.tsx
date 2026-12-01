import { redirect } from 'next/navigation';
import { LandingPage } from '@/components/landing/landing-page';
import { parseParcours } from '@/lib/landing/parcours';

export const dynamic = 'force-dynamic';

/** Accueil : 100 % créateurs. Les anciens liens vers le parcours marque (`?espace=marque`) mènent à `/marques`. */
export default function Home({ searchParams }: { searchParams: { pays?: string; espace?: string | string[] } }) {
  if (parseParcours(searchParams.espace) === 'marque') redirect(searchParams.pays ? `/marques?pays=${encodeURIComponent(searchParams.pays)}` : '/marques');
  return <LandingPage audience="createur" path="/" pays={searchParams.pays} />;
}

import { redirect } from 'next/navigation';

export default function AppHome({ searchParams }: { searchParams: { paiement?: string } }) {
  redirect(searchParams.paiement ? `/app/produits?paiement=${encodeURIComponent(searchParams.paiement)}` : '/app/produits');
}

import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="eyebrow">Erreur 404</p>
        <h1 className="mt-2 text-3xl font-bold">Page introuvable</h1>
        <p className="mt-2 text-muted">Cette page n’existe pas ou plus.</p>
        <Link href="/app" className="btn-primary mt-6">
          Retour à l’appli
        </Link>
      </div>
    </main>
  );
}

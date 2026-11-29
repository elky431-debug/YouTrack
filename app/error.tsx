'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="eyebrow">Erreur</p>
        <h1 className="mt-2 text-3xl font-bold">Quelque chose s’est mal passé</h1>
        <p className="mt-2 text-muted">Réessaie dans un instant. Si ça continue, écris-nous.</p>
        <button onClick={reset} className="btn-primary mt-6">
          Réessayer
        </button>
      </div>
    </main>
  );
}

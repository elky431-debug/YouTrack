'use client';

import { useEffect, useState } from 'react';
import { en } from '@/lib/i18n/messages/en';
import { fr } from '@/lib/i18n/messages/fr';

/** Erreur inattendue : textes dans la langue de la page (attribut lang de <html>). */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const [english, setEnglish] = useState(false);
  useEffect(() => setEnglish(document.documentElement.lang === 'en'), []);
  const m = (english ? en : fr).errors;
  const retry = (english ? en : fr).common.retry;
  return (
    <main id="contenu" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="eyebrow">{m.eyebrow}</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">{m.title}</h1>
        <p className="mt-3 text-muted">{m.text}</p>
        <button onClick={reset} className="btn-primary mt-8">
          {retry}
        </button>
      </div>
    </main>
  );
}

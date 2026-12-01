'use client';

import { Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { LogoMark } from '@/components/brand/logo';
import { useParcoursOptional } from '@/components/landing/parcours';
import type { Parcours } from '@/lib/landing/parcours';

/**
 * Vidéo de présentation de l'accueil (repris de Tracktout) : une vidéo par parcours (créateur, marque), qui suit le
 * choix de la page.
 * - Lecteur propre : la miniature et un gros bouton de lecture ; rien n'est lu tout seul.
 * - Au clic : lecture du début avec le son et les contrôles natifs. `preload="metadata"` : seule la durée est lue avant.
 * - Tant qu'une vidéo n'est pas fournie (`video: null`), le cadre est réservé : logo, titre et « Vidéo bientôt
 *   disponible », sans bouton de lecture.
 * Pour ajouter une vidéo : poser `public/videos/tagtout-<parcours>.mp4` (et sa miniature en .jpg), renseigner les
 * chemins ci-dessous et changer VSL_VERSION (cache d'un an côté navigateur).
 */
const VSL_VERSION = '2026-12-01';
/** Chemin d'un fichier de `public/videos/`, par exemple `vslFile('tagtout-createur.mp4')`. */
export const vslFile = (name: string) => `/videos/${name}?v=${VSL_VERSION}`;
export const VSL_FILES: Record<Parcours, { video: string | null; poster: string | null }> = {
  createur: { video: null, poster: null },
  marque: { video: null, poster: null },
};

export interface VslTexts {
  /** Titre de la vidéo de chaque parcours (lecteurs d'écran, cadre réservé). */
  title: Record<Parcours, string>;
  play: string;
  soon: string;
}

export function VslPlayer({ texts, espace: forced }: { texts: VslTexts; espace?: Parcours }) {
  const parcours = useParcoursOptional();
  const espace = forced ?? parcours?.espace ?? 'createur';
  return <Player key={espace} espace={espace} texts={texts} />;
}

const FRAME =
  'relative aspect-video w-full overflow-hidden rounded-2xl border border-accent/60 bg-ink shadow-[0_40px_80px_-24px_rgb(15_15_15/0.55),0_18px_40px_-18px_rgb(230_0_0/0.4)]';

function Player({ espace, texts }: { espace: Parcours; texts: VslTexts }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const files = VSL_FILES[espace];
  const title = texts.title[espace];

  if (!files.video) {
    // Cadre réservé à la vidéo : même taille et même ombre, en attendant le fichier.
    return (
      <div className={FRAME} data-testid="vsl" data-parcours={espace} role="img" aria-label={`${title} · ${texts.soon}`}>
        <div className="absolute inset-0 bg-[radial-gradient(60%_70%_at_50%_45%,rgb(230_0_0/0.28),transparent_70%)]" aria-hidden="true" />
        <div className="relative flex h-full flex-col items-center justify-center gap-3 px-6 text-center sm:gap-5">
          <LogoMark className="h-12 w-12 sm:h-20 sm:w-20" />
          <p className="text-lg font-bold text-white sm:text-3xl">{title}</p>
          <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 sm:text-sm">{texts.soon}</span>
        </div>
      </div>
    );
  }

  const play = () => {
    const el = video.current;
    if (!el) return;
    setPlaying(true);
    el.muted = false;
    el.controls = true;
    el.currentTime = 0;
    el.play().catch(() => {
      // Lecture refusée par le navigateur : les contrôles natifs restent pour relancer.
    });
    el.focus({ preventScroll: true });
  };

  return (
    <div className={FRAME}>
      <video
        ref={video}
        className="h-full w-full object-cover focus-visible:outline-none"
        poster={files.poster ?? undefined}
        preload="metadata"
        playsInline
        aria-label={title}
        title={title}
        data-testid="vsl"
        data-parcours={espace}
        onEnded={() => setPlaying(false)}
      >
        <source src={files.video} type="video/mp4" />
      </video>
      {playing ? null : (
        <button
          type="button"
          onClick={play}
          aria-label={`${texts.play} : ${title}`}
          className="group absolute inset-0 flex items-center justify-center bg-gradient-to-t from-ink/30 via-transparent to-transparent focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_12px_32px_-8px_rgb(var(--accent)/0.8)] transition-transform duration-200 group-hover:scale-105 sm:h-24 sm:w-24">
            <Play className="ml-1 h-7 w-7 fill-current sm:h-10 sm:w-10" aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  );
}

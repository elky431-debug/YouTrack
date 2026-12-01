'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { PARCOURS, parseParcours, type Parcours } from '@/lib/landing/parcours';

/**
 * Parcours de l'accueil (repris de Tracktout, `DECISIONS.md` 84) : créateur ou marque. Toute la page suit le même
 * choix : héros, vidéo, chiffres, vitrine, offres, FAQ, boutons. Ordre : `?espace=` dans l'adresse (rendu serveur, aucun
 * saut), sinon le choix déjà fait sur cet appareil (localStorage), sinon créateur. Un changement met l'adresse à jour
 * (`?espace=`) et la mémoire de l'appareil ; toute erreur de stockage est ignorée.
 */
export const PARCOURS_STORAGE_KEY = 'tagtout_parcours';

interface ParcoursContextValue {
  espace: Parcours;
  setEspace: (next: Parcours) => void;
}

const ParcoursContext = createContext<ParcoursContextValue | null>(null);

/** Le parcours de la page, ou null hors de l'accueil. */
export const useParcoursOptional = () => useContext(ParcoursContext);

export function useParcours(): ParcoursContextValue {
  const value = useContext(ParcoursContext);
  if (!value) throw new Error('useParcours hors de ParcoursProvider');
  return value;
}

function readStored(): Parcours | null {
  try {
    return parseParcours(window.localStorage.getItem(PARCOURS_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function ParcoursProvider({ initial, fromUrl, children }: { initial: Parcours; fromUrl: boolean; children: ReactNode }) {
  const [espace, setState] = useState<Parcours>(initial);

  // Navigation vers la même page avec un autre `?espace=` (liens du menu) : la page suit.
  useEffect(() => {
    if (fromUrl) setState(initial);
  }, [initial, fromUrl]);

  // Sans `?espace=` : le choix déjà fait sur cet appareil.
  useEffect(() => {
    if (fromUrl) {
      try {
        window.localStorage.setItem(PARCOURS_STORAGE_KEY, initial);
      } catch {
        // Stockage bloqué : sans conséquence.
      }
      return;
    }
    const stored = readStored();
    if (stored) setState(stored);
  }, [fromUrl, initial]);

  const setEspace = useCallback((next: Parcours) => {
    setState(next);
    try {
      window.localStorage.setItem(PARCOURS_STORAGE_KEY, next);
    } catch {
      // Stockage bloqué : le choix vaut pour la page.
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('espace', next);
      window.history.replaceState(window.history.state, '', url);
    } catch {
      // Adresse non modifiable : sans conséquence.
    }
  }, []);

  const value = useMemo(() => ({ espace, setEspace }), [espace, setEspace]);
  return <ParcoursContext.Provider value={value}>{children}</ParcoursContext.Provider>;
}

/** Grand sélecteur du parcours, en haut du héros (pleine largeur sur téléphone). */
export function ParcoursToggle({ labels, label, className, size = 'lg' }: { labels: Record<Parcours, string>; label: string; className?: string; size?: 'lg' | 'md' }) {
  const { espace, setEspace } = useParcours();
  return (
    <div className={cx('flex justify-center', className)}>
      <div role="radiogroup" aria-label={label} className="grid w-full max-w-md grid-cols-2 gap-1 rounded-full border border-line-strong bg-surface p-1 shadow-sm">
        {PARCOURS.map((id) => {
          const active = espace === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setEspace(id)}
              className={cx(
                'whitespace-nowrap rounded-full px-2 font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg sm:px-4',
                size === 'lg' ? 'h-12 text-sm min-[400px]:text-[15px] sm:text-base' : 'h-10 text-sm',
                active ? 'bg-accent text-on-accent shadow-[0_6px_18px_-8px_rgb(var(--accent)/0.7)]' : 'text-fg/75 hover:bg-bg hover:text-fg',
              )}
            >
              {labels[id]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Les deux versions d'un bloc, rendues côté serveur et posées l'une sur l'autre (même case de grille) : la hauteur est
 * celle de la plus haute, donc aucun saut de mise en page au changement. La version cachée est invisible, hors de
 * l'ordre de tabulation et des lecteurs d'écran (`inert`). Fondu de 200 ms (aucun si « réduire les animations »).
 */
export function ParcoursView({ createur, marque, className }: { createur: ReactNode; marque: ReactNode; className?: string }) {
  const { espace } = useParcours();
  const layer = (id: Parcours) => {
    const shown = espace === id;
    return (
      <div
        key={id}
        data-parcours={id}
        aria-hidden={!shown || undefined}
        // `inert` posé à la main (React 18 ne connaît pas l'attribut) ; `visibility: hidden` couvre le rendu serveur.
        ref={(el) => {
          if (!el) return;
          if (shown) el.removeAttribute('inert');
          else el.setAttribute('inert', '');
        }}
        className={cx('[grid-area:1/1] transition-opacity duration-200 motion-reduce:transition-none', shown ? 'visible opacity-100' : 'invisible opacity-0')}
      >
        {id === 'createur' ? createur : marque}
      </div>
    );
  };
  return <div className={cx('grid', className)}>{[layer('createur'), layer('marque')]}</div>;
}

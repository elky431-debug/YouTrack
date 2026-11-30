'use client';

import { useEffect, useState, type ReactNode } from 'react';

/** Cadre de l'en-tête fixe : fond blanc opaque, fine bordure et ombre dès que la page défile (Tracktout). */
export function HeaderFrame({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 4);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return (
    <header className={`fixed inset-x-0 top-0 z-50 border-b bg-bg transition-[border-color,box-shadow] duration-200 ${scrolled ? 'border-line shadow-[0_6px_20px_-18px_rgb(0_0_0/0.45)]' : 'border-transparent'}`}>
      {children}
    </header>
  );
}

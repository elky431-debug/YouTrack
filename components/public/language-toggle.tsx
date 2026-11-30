'use client';

import { Check, ChevronDown, Globe } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/lib/db/types';

/** Sélecteur de langue en pastille (Tracktout) : français ou anglais, choix gardé dans un cookie. */
export function LanguageToggle({ locale, labels }: { locale: Locale; labels: { label: string; fr: string; en: string } }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const params = useSearchParams();
  const here = `${pathname}${params.toString() ? `?${params.toString()}` : ''}`;

  useEffect(() => {
    const close = (event: MouseEvent) => ref.current && !ref.current.contains(event.target as Node) && setOpen(false);
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  const options: Array<[Locale, string]> = [
    ['fr', labels.fr],
    ['en', labels.en],
  ];
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-1.5 rounded-lg border border-line-strong bg-fg/[0.03] px-2.5 py-1.5 text-xs text-fg/80 transition-all hover:border-accent/30 hover:bg-fg/[0.06] hover:text-fg"
      >
        <Globe size={14} className="text-accent-dark" aria-hidden="true" />
        <span className="font-semibold uppercase">{locale}</span>
        <span className="sr-only"> ({labels.label})</span>
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1.5 min-w-[160px] overflow-hidden rounded-xl border border-line bg-bg py-1 shadow-[0_18px_40px_-16px_rgb(0_0_0/0.25)]">
          {options.map(([code, name]) => (
            <a
              key={code}
              role="menuitem"
              href={`/langue?l=${code}&suite=${encodeURIComponent(here)}`}
              aria-current={code === locale ? 'true' : undefined}
              className={`flex items-center justify-between px-3 py-2 text-xs ${code === locale ? 'bg-accent/10 font-semibold text-accent-dark' : 'text-fg hover:bg-surface'}`}
            >
              <span className="flex items-center gap-2">
                <span className="w-5 font-bold uppercase">{code}</span>
                <span className="font-normal text-muted">{name}</span>
              </span>
              {code === locale && <Check size={13} aria-hidden="true" />}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

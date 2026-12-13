'use client';

import { Check, History, Radar, ScanSearch, Sparkles, Swords, TrendingUp, UsersRound, Wallet, ListChecks, Rocket, PackageSearch, type LucideIcon } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { NavIcon } from '@/components/app/nav';
import { cx } from '@/lib/cx';
import type { Locale } from '@/lib/db/types';
import {
  BrandRadarScreen,
  CompetitorsScreen,
  CreatorSearchScreen,
  EarningsScreen,
  OldVideosScreen,
  ListsScreen,
  ProductScreen,
  ProductsScreen,
  RivalsScreen,
  ScriptScreen,
  SpyScreen,
  TakingOffScreen,
  type ScreenProps,
  type ScreenTexts,
} from './demo-screens';
import { DemoWindow } from './demo-window';

/** Un onglet : textes du dictionnaire (`landing.features`), le reste vient d'ici. */
export interface FeatureText {
  id: string;
  name: string;
  line: string;
  text: string;
  points: string[];
  /** Offre affichée dans la fenêtre (« Pro », « Marque ») ; vide = offre Créateur. */
  plan: string;
}

const SCREENS: Record<string, { icon: LucideIcon; url: string; nav: NavIcon; Screen: (props: ScreenProps) => JSX.Element }> = {
  concurrents: { icon: Swords, url: '/app/concurrents', nav: 'competitors', Screen: CompetitorsScreen },
  produits: { icon: TrendingUp, url: '/app/produits', nav: 'products', Screen: ProductsScreen },
  fiche: { icon: PackageSearch, url: '/app/produits/etendoir-vertical', nav: 'products', Screen: ProductScreen },
  espion: { icon: ScanSearch, url: '/app/espion', nav: 'spy', Screen: SpyScreen },
  script: { icon: Sparkles, url: '/app/produits/etendoir-vertical#script', nav: 'products', Screen: ScriptScreen },
  anciennes: { icon: History, url: '/app/anciennes-videos', nav: 'oldVideos', Screen: OldVideosScreen },
  decolle: { icon: Rocket, url: '/app/produits', nav: 'products', Screen: TakingOffScreen },
  gains: { icon: Wallet, url: '/app/gains', nav: 'earnings', Screen: EarningsScreen },
  radar: { icon: Radar, url: '/app/marque', nav: 'brand', Screen: BrandRadarScreen },
  rivaux: { icon: Swords, url: '/app/marque#concurrents', nav: 'brand', Screen: RivalsScreen },
  createurs: { icon: UsersRound, url: '/app/createurs', nav: 'creators', Screen: CreatorSearchScreen },
  listes: { icon: ListChecks, url: '/app/createurs/listes', nav: 'creators', Screen: ListsScreen },
};

/** Durée d'un onglet en avance automatique (la barre de progression de l'onglet actif dure autant). */
export const AUTOPLAY_MS = 7000;

/**
 * Vitrine des fonctionnalités (reprise de Tracktout) : onglets (liste à gauche sur ordinateur, puces qui défilent sur
 * téléphone), fenêtre d'appli animée, explication. Avance seule toutes les 7 secondes quand la section est visible ;
 * s'arrête pour de bon au premier clic sur un onglet, au clavier ou au survol de la fenêtre ; jamais si « réduire les
 * animations ».
 */
export function Showcase({
  features,
  screens,
  locale,
  label,
  idPrefix,
  sample,
  brandTools,
}: {
  features: FeatureText[];
  screens: ScreenTexts;
  locale: Locale;
  label: string;
  idPrefix: string;
  sample: string;
  brandTools: boolean;
}) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [visible, setVisible] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const autoplay = auto && !reduce && visible;
  const count = features.length;

  // Visible à l'écran (et onglet du navigateur au premier plan) : les écrans s'animent et l'avance automatique tourne.
  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    let inView = false;
    const update = () => setVisible(inView && document.visibilityState === 'visible');
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        update();
      },
      { threshold: 0, rootMargin: '-20% 0px -20% 0px' },
    );
    observer.observe(node);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (!autoplay) return;
    const timer = setTimeout(() => setActive((a) => (a + 1) % count), AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [autoplay, active, count]);

  // Puces sur téléphone : l'onglet actif reste visible dans la rangée qui défile (sans faire défiler la page).
  useEffect(() => {
    const list = listRef.current;
    const tab = tabRefs.current[active];
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: tab.offsetLeft - list.clientWidth / 2 + tab.clientWidth / 2, behavior: reduce ? 'auto' : 'smooth' });
  }, [active, reduce]);

  const choose = useCallback((index: number, focus = false) => {
    setAuto(false);
    setActive(index);
    if (focus) tabRefs.current[index]?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = count - 1;
    const keys: Record<string, number> = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowDown: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      ArrowUp: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    choose(keys[event.key], true);
  }

  return (
    <div ref={rootRef} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-10">
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:px-0 lg:pb-0"
      >
        {features.map((f, i) => {
          const selected = i === active;
          const Icon = SCREENS[f.id]?.icon ?? Check;
          return (
            <button
              key={f.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${idPrefix}-tab-${f.id}`}
              aria-selected={selected}
              aria-controls={`${idPrefix}-panel-${f.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => choose(i)}
              className={cx(
                'group relative flex shrink-0 items-center gap-2.5 overflow-hidden rounded-full border px-3.5 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg lg:w-full lg:items-start lg:gap-3 lg:rounded-2xl lg:px-4 lg:py-3',
                selected ? 'border-line-strong bg-raised shadow-[0_8px_24px_-16px_rgba(15,15,15,0.35)]' : 'border-transparent bg-surface/60 hover:bg-surface lg:bg-transparent',
              )}
            >
              <span
                className={cx(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors lg:mt-0.5 lg:h-9 lg:w-9 lg:rounded-xl',
                  selected ? 'bg-accent text-on-accent' : 'bg-bg text-accent lg:border lg:border-line',
                )}
              >
                <Icon className="h-4 w-4 lg:h-[18px] lg:w-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className={cx('flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold', selected ? 'text-fg' : 'text-fg/80')}>
                  {f.name}
                  {f.plan ? <span className="rounded-full bg-fg px-1.5 py-px text-[10px] font-bold text-bg">{f.plan}</span> : null}
                </span>
                <span className="mt-0.5 hidden text-[13px] leading-snug text-muted lg:block">{f.line}</span>
              </span>
              {selected && autoplay ? (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-fg/10" aria-hidden="true">
                  <span key={active} className="tab-progress block h-full bg-accent" style={{ animationDuration: `${AUTOPLAY_MS}ms` }} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="min-w-0">
        {features.map((f, i) => {
          const selected = i === active;
          const screen = SCREENS[f.id];
          return (
            <div
              key={f.id}
              role="tabpanel"
              id={`${idPrefix}-panel-${f.id}`}
              aria-labelledby={`${idPrefix}-tab-${f.id}`}
              hidden={!selected}
              tabIndex={selected ? 0 : -1}
              className="rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fg"
            >
              {selected && screen ? (
                <>
                  <div onMouseEnter={() => setAuto(false)}>
                    <DemoWindow url={screen.url} nav={screen.nav} plan={f.plan} sample={sample} brandTools={brandTools}>
                      <screen.Screen play={visible} t={screens} locale={locale} />
                    </DemoWindow>
                  </div>
                  <div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-8">
                    <p className="text-base leading-relaxed text-fg/90">
                      <span className="font-semibold text-fg">{f.name}. </span>
                      {f.text}
                    </p>
                    <ul className="space-y-2">
                      {f.points.map((point) => (
                        <li key={point} className="flex items-start gap-2.5 text-sm">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-light text-accent">
                            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                          </span>
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

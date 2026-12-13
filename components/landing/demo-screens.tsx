'use client';

import { Bell, Check, Copy, Download, ExternalLink, Mail, Play, Plus, Search, Sparkles, TrendingUp } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { BRAND } from '@/lib/brand';
import type { Locale } from '@/lib/db/types';
import type { fr } from '@/lib/i18n/messages/fr';
import { cx } from '@/lib/cx';
import illustrations from '@/lib/landing-cards-illustrations.json';
import { cascade, demoFormat, pop, rise, useCount, useMotionState, useTicker, useTyped } from './demo-kit';
import { DemoHeader } from './demo-window';

/**
 * Écrans animés de la vitrine (repris de Tracktout) : de fausses pages de l'appli, avec des données d'exemple signalées
 * sur la fenêtre. Photos : celles des cartes d'illustration ; chaînes et chiffres inventés, jamais présentés comme réels.
 * Textes : `landing.screens` des dictionnaires (props), nombres au format de la langue.
 */
export type ScreenTexts = (typeof fr)['landing']['screens'];
export interface ScreenProps {
  play: boolean;
  t: ScreenTexts;
  locale: Locale;
}

const PRODUCTS = illustrations as Array<{ id: string; image: string; category: string; name: Record<Locale, string> }>;
/** Produit d'illustration n° `n` (1 à 36). */
const P = (n: number) => PRODUCTS[n - 1];

const card = 'rounded-2xl border border-line bg-raised';
const btnPrimary = 'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-3 text-xs font-semibold text-on-accent';
const btnOutline = 'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong px-3 text-xs font-semibold text-fg';

function Thumb({ n, size = 40, className }: { n: number; size?: number; className?: string }) {
  return <Image src={P(n).image} alt="" width={size} height={size} className={cx('shrink-0 rounded-lg bg-surface object-cover', className)} style={{ width: size, height: size }} />;
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fg/[0.07] text-xs font-bold text-fg/70', className)}>{name.charAt(0)}</span>;
}

function Pill({ tone, children, className }: { tone: 'gain' | 'accent' | 'ink' | 'muted' | 'warn'; children: ReactNode; className?: string }) {
  const tones = {
    gain: 'bg-gain-soft text-gain',
    accent: 'bg-accent-light text-accent-dark',
    ink: 'bg-fg text-bg',
    muted: 'bg-surface text-muted',
    warn: 'bg-warn-soft text-warn',
  };
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold', tones[tone], className)}>{children}</span>;
}

function Chip({ active, children }: { active?: boolean; children: ReactNode }) {
  return <span className={cx('whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold', active ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-muted')}>{children}</span>;
}

/** Nombre qui compte jusqu'à sa valeur, au format choisi. */
function Count({ value, play, format, delay = 0, className }: { value: number; play: boolean; format: (n: number) => string; delay?: number; className?: string }) {
  const n = useCount(value, play, 1.2, delay);
  return <span className={cx('tabular-nums', className)}>{format(n)}</span>;
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={cx(card, 'p-3')}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-lg font-bold">{children}</p>
    </div>
  );
}

function Progress({ value, t }: { value: number | null; t: ScreenTexts }) {
  if (value === null) return <Pill tone="accent">{t.common.isNew}</Pill>;
  return <span className={cx('text-xs font-semibold tabular-nums', value >= 0 ? 'text-gain' : 'text-warn')}>{`${value >= 0 ? '+' : '−'}${Math.abs(value)} %`}</span>;
}

/** Miniature de vidéo (pas d'image YouTube dans les maquettes) : fond sombre, bouton lecture, durée. */
function VideoBox({ label, short, className }: { label: string; short?: boolean; className?: string }) {
  return (
    <span className={cx('relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-fg/85 to-fg', short ? 'h-14 w-10' : 'h-12 w-20', className)}>
      <Play className="h-4 w-4 fill-white text-white" />
      <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 text-[8px] font-semibold text-white">{label}</span>
    </span>
  );
}

function handle(name: string): string {
  return `@${name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]/g, '')}`;
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Créateur                                                                                                            */
/* ------------------------------------------------------------------------------------------------------------------ */

const COMPETITORS = [
  { views: 184_000, progress: 42, products: 12, videos: 8 },
  { views: 96_000, progress: 18, products: 9, videos: 5 },
  { views: 51_000, progress: null, products: 6, videos: 4 },
  { views: 38_000, progress: 9, products: 5, videos: 4 },
  { views: 22_000, progress: -4, products: 4, videos: 3 },
];

export function CompetitorsScreen({ play, t, locale }: ScreenProps) {
  const m = useMotionState(play);
  const f = demoFormat(locale);
  const s = t.concurrents;
  return (
    <div>
      <DemoHeader
        eyebrow={s.eyebrow}
        title={s.title}
        aside={
          <span className="hidden gap-1 rounded-full border border-line bg-surface p-0.5 text-[11px] font-semibold sm:inline-flex">
            <span className="rounded-full bg-fg px-2.5 py-1 text-bg">{s.sort30}</span>
            <span className="px-2.5 py-1 text-muted">{s.sortProgress}</span>
          </span>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <motion.ol variants={cascade(0.08)} {...m} className={cx(card, 'divide-y divide-line')}>
          {COMPETITORS.map((c, i) => (
            <motion.li key={s.channels[i]} variants={rise} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-4 text-xs font-semibold text-muted">{i + 1}</span>
              <Avatar name={s.channels[i]} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{s.channels[i]}</span>
                <span className="block truncate text-[11px] text-muted">
                  {c.products} {s.productsWord} · {c.videos} {s.videosWord}
                </span>
              </span>
              <span className="text-right">
                <Count value={c.views} play={play} format={f.compact} delay={0.2 + i * 0.08} className="block text-sm font-bold" />
                <span className="block text-[10px] text-muted">{t.common.views30}</span>
              </span>
              <span className="hidden w-14 text-right sm:block">
                <Progress value={c.progress} t={t} />
              </span>
            </motion.li>
          ))}
        </motion.ol>
        <motion.div variants={cascade(0.1, 0.5)} {...m} className={cx(card, 'bg-accent-light/40 p-3.5')}>
          <p className="mb-2.5 text-sm font-semibold">{s.missingTitle}</p>
          {[19, 26, 33].map((n, i) => (
            <motion.div key={n} variants={rise} className="mb-2 flex items-center gap-2.5 rounded-xl border border-line bg-bg p-2">
              <Thumb n={n} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">{P(n).name[locale]}</span>
                <span className="block text-[10px] text-muted">
                  {f.compact([64_000, 41_000, 27_000][i])} · {t.common.views7}
                </span>
              </span>
              <span className={cx(btnOutline, 'hidden sm:inline-flex')}>{s.add}</span>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </div>
  );
}

const WINNERS = [
  { n: 5, views: 128_000, videos: 14, creators: 6, gain: 1.4 },
  { n: 9, views: 94_000, videos: 9, creators: 4, gain: 1.2 },
  { n: 27, views: 71_000, videos: 11, creators: 5, gain: 0.9 },
  { n: 14, views: 52_000, videos: 6, creators: 3, gain: 0.6 },
  { n: 22, views: 38_000, videos: 5, creators: 2, gain: 2.5 },
];

export function ProductsScreen({ play, t, locale }: ScreenProps) {
  const m = useMotionState(play);
  const f = demoFormat(locale);
  const s = t.produits;
  return (
    <div>
      <DemoHeader eyebrow={s.eyebrow} title={s.title} />
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Chip active>{s.period}</Chip>
        <Chip>{s.merchant}</Chip>
        <Chip>{s.all}</Chip>
      </div>
      <div className={cx(card, 'overflow-hidden')}>
        <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_4.5rem] gap-2 border-b border-line bg-surface px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted sm:grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_3.5rem_5rem]">
          <span>{s.product}</span>
          <span className="text-right">{t.common.views7}</span>
          <span className="text-right">{t.common.videos}</span>
          <span className="hidden text-right sm:block">{t.common.creators}</span>
          <span className="text-right">{s.gain}</span>
        </div>
        <motion.ol variants={cascade(0.07)} {...m} className="divide-y divide-line">
          {WINNERS.map((w, i) => (
            <motion.li
              key={w.n}
              variants={rise}
              className="grid grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_4.5rem] items-center gap-2 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_3.5rem_5rem]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="w-3 text-[11px] font-semibold text-muted">{i + 1}</span>
                <Thumb n={w.n} size={36} />
                <span className="truncate text-xs font-semibold sm:text-sm">{P(w.n).name[locale]}</span>
              </span>
              <Count value={w.views} play={play} format={f.compact} delay={0.15 + i * 0.07} className="text-right text-sm font-bold" />
              <span className="text-right text-xs tabular-nums">{w.videos}</span>
              <span className="hidden text-right text-xs tabular-nums sm:block">{w.creators}</span>
              <span className="text-right text-xs font-semibold text-gain">≈ {f.money(w.gain)}</span>
            </motion.li>
          ))}
        </motion.ol>
      </div>
    </div>
  );
}

const CURVE = [3.1, 4.2, 3.8, 5.6, 6.1, 7.9, 7.2, 9.4, 11.8, 10.6, 13.9, 15.2, 17.8, 19.4];

export function ProductScreen({ play, t, locale }: ScreenProps) {
  const reduce = useReducedMotion();
  const f = demoFormat(locale);
  const s = t.fiche;
  const max = Math.max(...CURVE);
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <Thumb n={5} size={64} className="rounded-xl" />
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-accent">{s.eyebrow}</p>
          <p className="truncate text-lg font-bold leading-tight sm:text-xl">{P(5).name[locale]}</p>
          <p className="text-sm font-semibold">{f.money(34.99)}</p>
        </div>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t.common.views7}>
          <Count value={128_000} play={play} format={f.compact} />
        </Stat>
        <Stat label={t.common.views30}>
          <Count value={412_000} play={play} format={f.compact} delay={0.1} />
        </Stat>
        <Stat label={t.common.videos}>
          <Count value={14} play={play} format={f.int} delay={0.2} />
        </Stat>
        <Stat label={s.gain}>
          <span className="text-gain">≈ {f.money(1.4)}</span>
          <span className="block text-[10px] font-medium text-muted">{s.estimate}</span>
        </Stat>
      </div>
      <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
        <div className={cx(card, 'p-3')}>
          <p className="mb-2 text-sm font-semibold">{s.curve}</p>
          <div className="flex h-28 items-end gap-1">
            {CURVE.map((v, i) => (
              <motion.span
                key={i}
                className="flex-1 rounded-t bg-accent/80"
                initial={reduce ? false : { height: 0 }}
                animate={{ height: play || reduce ? `${(v / max) * 100}%` : 0 }}
                transition={{ duration: 0.5, delay: reduce ? 0 : 0.2 + i * 0.04, ease: [0.16, 1, 0.3, 1] }}
              />
            ))}
          </div>
        </div>
        <div className={cx(card, 'p-3')}>
          <p className="mb-2 text-sm font-semibold">{s.videosTitle}</p>
          {[0, 2].map((k, i) => (
            <div key={k} className="mb-2 flex items-center gap-2.5">
              <VideoBox label={i === 0 ? t.common.short : '8:41'} short={i === 0} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-xs font-semibold">{t.espion.videoTitles[k]}</span>
                <span className="block text-[10px] text-muted">
                  {f.compact([86_000, 42_000][i])} · {t.concurrents.channels[i]}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const SPY = [
  { views: 212_000, short: true, products: [5, 19, 33] },
  { views: 64_000, short: false, products: [26, 9] },
  { views: 31_000, short: true, products: [5] },
];

export function SpyScreen({ play, t, locale }: ScreenProps) {
  const f = demoFormat(locale);
  const s = t.espion;
  const typed = useTyped(s.url, play, 40, 200);
  const done = typed.length === s.url.length;
  const m = useMotionState(play && done);
  return (
    <div>
      <DemoHeader eyebrow={s.eyebrow} title={s.title} aside={<Pill tone="muted">{s.quota}</Pill>} />
      <div className="mb-4 flex gap-2">
        <span className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line-strong bg-bg px-3 text-sm">
          <Search className="h-4 w-4 shrink-0 text-muted" />
          <span className="truncate">{typed}</span>
          {!done && <span className="h-4 w-px animate-pulse bg-fg" />}
        </span>
        <span className={cx(btnPrimary, 'h-9')}>{s.analyse}</span>
      </div>
      <motion.ol variants={cascade(0.12)} {...m} className="space-y-2">
        {SPY.map((v, i) => (
          <motion.li key={i} variants={rise} className={cx(card, 'flex items-center gap-3 p-2.5')}>
            <VideoBox label={v.short ? t.common.short : '12:05'} short={v.short} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{s.videoTitles[i]}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                <Pill tone={v.short ? 'ink' : 'muted'}>{v.short ? t.common.short : t.common.long}</Pill>
                <span className="tabular-nums">{f.compact(v.views)}</span>
                <span>· {v.products.length} {v.products.length === 1 ? s.productOne : s.products}</span>
              </span>
            </span>
            <span className="hidden -space-x-2 sm:flex">
              {v.products.map((n) => (
                <Thumb key={n} n={n} size={30} className="rounded-full border-2 border-bg" />
              ))}
            </span>
          </motion.li>
        ))}
      </motion.ol>
    </div>
  );
}

export function ScriptScreen({ play, t, locale }: ScreenProps) {
  const s = t.script;
  const hook = useTyped(s.hookText, play, 45, 300);
  const beats = useTicker(s.beatTexts.length, play, 450, 300 + (s.hookText.length / 45) * 1000);
  return (
    <div>
      <DemoHeader
        eyebrow={s.eyebrow}
        title={s.title}
        aside={
          <Pill tone="muted" className="hidden sm:inline-flex">
            {s.counter}
          </Pill>
        }
      />
      <div className="mb-3 flex items-center gap-2.5">
        <Thumb n={5} size={34} />
        <span className="truncate text-sm font-semibold">{P(5).name[locale]}</span>
        <span className={cx(btnPrimary, 'ml-auto hidden sm:inline-flex')}>
          <Sparkles className="h-3.5 w-3.5" />
          {s.title}
        </span>
      </div>
      <div className={cx(card, 'space-y-3 p-3.5')}>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{s.hook}</p>
          <p className="mt-1 min-h-[1.25rem] text-sm font-bold">{hook}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{s.beats}</p>
          <ol className="mt-1 space-y-1">
            {s.beatTexts.map((b, i) => (
              <li key={b} className={cx('flex gap-3 text-xs transition-opacity duration-300', i < beats ? 'opacity-100' : 'opacity-0')}>
                <span className="w-12 shrink-0 tabular-nums text-muted">{['0-3 s', '3-12 s', '12-25 s', '25-35 s', '35-40 s'][i]}</span>
                <span>{b}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className={cx('transition-opacity duration-300', beats >= s.beatTexts.length ? 'opacity-100' : 'opacity-0')}>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{s.description}</p>
          <p className="mt-1 text-xs font-bold">{s.disclosure}</p>
          <p className="text-xs">{s.descriptionText}</p>
          <p className="text-xs text-muted">{s.hashtags}</p>
          <span className={cx(btnOutline, 'mt-2')}>
            <Copy className="h-3.5 w-3.5" />
            {s.copy}
          </span>
        </div>
      </div>
    </div>
  );
}

const OLD_VIDEOS = [
  { views: 212_000, short: true, products: [{ n: 5, gain: 1.4 }, { n: 33, gain: 0.5 }, { n: 19, gain: 0.3 }] },
  { views: 64_000, short: false, products: [{ n: 9, gain: 1.2 }, { n: 28, gain: 0.9 }, { n: 26, gain: 0.4 }] },
  { views: 31_000, short: true, products: [{ n: 27, gain: 0.9 }, { n: 13, gain: 0.6 }] },
];

export function OldVideosScreen({ play, t, locale }: ScreenProps) {
  const m = useMotionState(play);
  const f = demoFormat(locale);
  const s = t.anciennes;
  return (
    <div>
      <DemoHeader eyebrow={s.eyebrow} title={s.title} aside={<Pill tone="gain">{s.summary}</Pill>} />
      <motion.ol variants={cascade(0.14)} {...m} className="space-y-2.5">
        {OLD_VIDEOS.map((v, i) => (
          <motion.li key={i} variants={rise} className={cx(card, 'flex flex-col gap-2.5 p-2.5 sm:flex-row sm:items-center')}>
            <span className="flex min-w-0 items-center gap-2.5 sm:w-[42%]">
              <VideoBox label={v.short ? t.common.short : '12:05'} short={v.short} />
              <span className="min-w-0">
                <span className="line-clamp-2 text-xs font-semibold sm:text-sm">{t.espion.videoTitles[i]}</span>
                <span className="block text-[11px] text-muted tabular-nums">{f.compact(v.views)}</span>
              </span>
            </span>
            <motion.span variants={cascade(0.08, 0.25)} className="grid flex-1 grid-cols-3 gap-1.5">
              {v.products.map((p) => (
                <motion.span key={p.n} variants={pop} className="flex min-w-0 items-center gap-1.5 rounded-lg border border-line p-1.5">
                  <Thumb n={p.n} size={28} />
                  <span className="min-w-0">
                    <span className="block truncate text-[10px] font-semibold">{P(p.n).name[locale]}</span>
                    <span className="block text-[10px] font-semibold text-gain">
                      ≈ {f.money(p.gain)} {t.common.perSale}
                    </span>
                  </span>
                </motion.span>
              ))}
            </motion.span>
          </motion.li>
        ))}
      </motion.ol>
    </div>
  );
}

const TAKING_OFF = [
  { n: 12, from: 1, to: 4, factor: null },
  { n: 34, from: null, to: null, factor: 2.3 },
  { n: 28, from: 2, to: 3, factor: null },
];

export function TakingOffScreen({ play, t, locale }: ScreenProps) {
  const m = useMotionState(play);
  const s = t.decolle;
  const factor = (x: number) => `× ${x.toLocaleString(locale === 'en' ? 'en-US' : 'fr-FR')}`;
  return (
    <div>
      <DemoHeader eyebrow={s.eyebrow} title={s.subject} />
      <motion.div variants={cascade(0.12, 0.15)} {...m} className={cx(card, 'p-4')}>
        <motion.div variants={rise} className="mb-3 flex items-center gap-2 border-b border-line pb-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-on-accent">
            <Mail className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{BRAND}</span>
            <span className="block truncate text-xs text-muted">{s.subject}</span>
          </span>
        </motion.div>
        <motion.p variants={rise} className="mb-3 text-sm">
          {s.intro}
        </motion.p>
        {TAKING_OFF.map((row) => (
          <motion.div key={row.n} variants={rise} className="mb-2 flex items-center gap-3 rounded-xl border border-line p-2">
            <Thumb n={row.n} size={40} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{P(row.n).name[locale]}</span>
            {row.factor !== null ? (
              <Pill tone="gain">
                <TrendingUp className="h-3 w-3" />
                {factor(row.factor)} {s.viewsUp}
              </Pill>
            ) : (
              <Pill tone="accent">
                {row.from} → {row.to} {s.creators}
              </Pill>
            )}
          </motion.div>
        ))}
        <motion.p variants={rise} className="mt-3 text-[11px] text-muted underline">
          {s.unsubscribe}
        </motion.p>
      </motion.div>
    </div>
  );
}

const MONTHS = [
  { direct: 214.3, indirect: 62.1 },
  { direct: 318.7, indirect: 104.5 },
  { direct: 399.4, indirect: 149.6 },
];

export function EarningsScreen({ play, t, locale }: ScreenProps) {
  const reduce = useReducedMotion();
  const f = demoFormat(locale);
  const s = t.gains;
  const direct = MONTHS.reduce((a, x) => a + x.direct, 0);
  const indirect = MONTHS.reduce((a, x) => a + x.indirect, 0);
  const max = Math.max(...MONTHS.map((x) => x.direct + x.indirect));
  return (
    <div>
      <DemoHeader eyebrow={s.eyebrow} title={s.title} aside={<Pill tone="muted">{s.imported}</Pill>} />
      <div className="mb-3 grid grid-cols-3 gap-2">
        <Stat label={s.total}>
          <Count value={direct + indirect} play={play} format={f.money} />
        </Stat>
        <Stat label={s.direct}>
          <Count value={direct} play={play} format={f.money} delay={0.1} />
        </Stat>
        <Stat label={s.indirect}>
          <Count value={indirect} play={play} format={f.money} delay={0.2} />
        </Stat>
      </div>
      <div className="grid gap-3 lg:grid-cols-[1fr_1.1fr]">
        <div className={cx(card, 'flex h-44 items-end justify-around gap-4 p-3')}>
          {MONTHS.map((x, i) => (
            <div key={s.months[i]} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <motion.div
                className="flex w-full max-w-[3rem] flex-col justify-end overflow-hidden rounded-t-lg"
                initial={reduce ? false : { height: 0 }}
                animate={{ height: play || reduce ? `${((x.direct + x.indirect) / max) * 85}%` : 0 }}
                transition={{ duration: 0.6, delay: reduce ? 0 : 0.2 + i * 0.1, ease: [0.16, 1, 0.3, 1] }}
              >
                <span className="block bg-fg/25" style={{ height: `${(x.indirect / (x.direct + x.indirect)) * 100}%` }} />
                <span className="block flex-1 bg-accent" />
              </motion.div>
              <span className="text-[10px] font-semibold text-muted">{s.months[i]}</span>
            </div>
          ))}
        </div>
        <div className={cx(card, 'p-3')}>
          <p className="mb-2 text-sm font-semibold">{s.byProduct}</p>
          {[
            { n: 5, v: 412.8 },
            { n: 27, v: 236.4 },
            { n: 9, v: 171.2 },
          ].map((row) => (
            <div key={row.n} className="mb-2 flex items-center gap-2.5">
              <Thumb n={row.n} size={30} />
              <span className="min-w-0 flex-1 truncate text-xs font-semibold">{P(row.n).name[locale]}</span>
              <span className="text-xs font-bold tabular-nums">{f.money(row.v)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Marque                                                                                                              */
/* ------------------------------------------------------------------------------------------------------------------ */

const RADAR = [
  { videos: 4, views: 142_000, day: '2026-10-21', isNew: false },
  { videos: 2, views: 61_000, day: '2026-11-27', isNew: true },
  { videos: 2, views: 48_000, day: '2026-11-08', isNew: false },
  { videos: 1, views: 35_000, day: '2026-11-29', isNew: true },
];

export function BrandRadarScreen({ play, t, locale }: ScreenProps) {
  const m = useMotionState(play);
  const reduce = useReducedMotion();
  const f = demoFormat(locale);
  const s = t.radar;
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short' });
  return (
    <div>
      <DemoHeader eyebrow={s.eyebrow} title={s.title} aside={<Pill tone="ink">{s.brand}</Pill>} />
      <p className="-mt-2 mb-3 text-[11px] text-muted">{s.ids}</p>
      <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
        <Stat label={s.products}>
          <Count value={3} play={play} format={f.int} />
        </Stat>
        <Stat label={t.common.creators}>
          <Count value={4} play={play} format={f.int} delay={0.1} />
        </Stat>
        <Stat label={t.common.videos}>
          <Count value={9} play={play} format={f.int} delay={0.15} />
        </Stat>
        <div className="hidden sm:block">
          <Stat label={t.common.views30}>
            <Count value={286_000} play={play} format={f.compact} delay={0.2} />
          </Stat>
        </div>
        <div className="hidden sm:block">
          <Stat label={s.newCreators}>
            <Count value={2} play={play} format={f.int} delay={0.25} />
          </Stat>
        </div>
      </div>
      <div className={cx(card, 'overflow-hidden')}>
        <p className="border-b border-line bg-surface px-3 py-2 text-xs font-semibold">{s.creatorsTitle}</p>
        <motion.ol variants={cascade(0.08, 0.2)} {...m} className="divide-y divide-line">
          {RADAR.map((r, i) => (
            <motion.li key={s.channels[i]} variants={rise} className="flex items-center gap-3 px-3 py-2">
              <Avatar name={s.channels[i]} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold">{s.channels[i]}</span>
                  {r.isNew && <Pill tone="accent">{t.common.isNew}</Pill>}
                </span>
                <span className="block text-[11px] text-muted">
                  {r.videos} {r.videos === 1 ? t.common.videoOne : t.common.videos.toLowerCase()} · {s.firstTag} {day(r.day)}
                </span>
              </span>
              <span className="text-sm font-bold tabular-nums">{f.compact(r.views)}</span>
            </motion.li>
          ))}
        </motion.ol>
      </div>
      <motion.div
        className="mt-3 inline-flex items-center gap-2 rounded-full bg-fg px-3 py-1.5 text-xs font-semibold text-bg"
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={play || reduce ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
        transition={{ delay: reduce ? 0 : 1.2, duration: 0.4 }}
      >
        <Bell className="h-3.5 w-3.5" />
        {s.alert}
      </motion.div>
    </div>
  );
}

const RIVALS = [
  { creators: 4, views: 286_000 },
  { creators: 9, views: 612_000 },
  { creators: 6, views: 344_000 },
  { creators: 2, views: 97_000 },
];

export function RivalsScreen({ play, t, locale }: ScreenProps) {
  const reduce = useReducedMotion();
  const m = useMotionState(play);
  const f = demoFormat(locale);
  const s = t.rivaux;
  const names = [s.you, ...s.rivals];
  const maxC = Math.max(...RIVALS.map((r) => r.creators));
  const maxV = Math.max(...RIVALS.map((r) => r.views));
  const bar = (ratio: number, i: number, tone: string) => (
    <span className="block h-2 overflow-hidden rounded-full bg-surface">
      <motion.span
        className={cx('block h-full rounded-full', tone)}
        initial={reduce ? false : { width: 0 }}
        animate={{ width: play || reduce ? `${ratio * 100}%` : 0 }}
        transition={{ duration: 0.7, delay: reduce ? 0 : 0.2 + i * 0.1, ease: [0.16, 1, 0.3, 1] }}
      />
    </span>
  );
  return (
    <div>
      <DemoHeader eyebrow={s.eyebrow} title={s.title} />
      <div className={cx(card, 'mb-3 p-3')}>
        <div className="mb-2 grid grid-cols-[6.5rem_1fr_1fr] gap-3 text-[10px] font-semibold uppercase tracking-wide text-muted sm:grid-cols-[8rem_1fr_1fr]">
          <span />
          <span>{s.creators}</span>
          <span>{s.views}</span>
        </div>
        {RIVALS.map((r, i) => (
          <div key={names[i]} className="mb-2.5 grid grid-cols-[6.5rem_1fr_1fr] items-center gap-3 sm:grid-cols-[8rem_1fr_1fr]">
            <span className={cx('truncate text-xs font-semibold', i === 0 && 'text-accent')}>{names[i]}</span>
            <span className="flex items-center gap-2">
              <span className="flex-1">{bar(r.creators / maxC, i, i === 0 ? 'bg-accent' : 'bg-fg/60')}</span>
              <span className="w-5 text-right text-[11px] font-semibold tabular-nums">{r.creators}</span>
            </span>
            <span className="flex items-center gap-2">
              <span className="flex-1">{bar(r.views / maxV, i, i === 0 ? 'bg-accent' : 'bg-fg/60')}</span>
              <span className="w-10 text-right text-[11px] font-semibold tabular-nums">{f.compact(r.views)}</span>
            </span>
          </div>
        ))}
      </div>
      <motion.div variants={cascade(0.08, 0.6)} {...m} className={cx(card, 'p-3')}>
        <p className="mb-2 text-sm font-semibold">{s.notYou}</p>
        <div className="flex flex-wrap gap-2">
          {t.createurs.channels.slice(0, 4).map((name) => (
            <motion.span key={name} variants={pop} className="inline-flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-xs font-semibold">
              <Avatar name={name} className="h-6 w-6 text-[10px]" />
              {name}
            </motion.span>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

const CREATORS = [
  { subs: 48_000, avg: 38_000, products: 12, progress: 42 },
  { subs: 21_000, avg: 24_000, products: 9, progress: 18 },
  { subs: 9_800, avg: 17_000, products: 6, progress: null },
  { subs: 33_000, avg: 15_000, products: 7, progress: 9 },
  { subs: 12_000, avg: 11_000, products: 4, progress: 3 },
];

export function CreatorSearchScreen({ play, t, locale }: ScreenProps) {
  const m = useMotionState(play);
  const f = demoFormat(locale);
  const s = t.createurs;
  const cols = 'grid-cols-[minmax(0,1fr)_4rem_4rem_3.5rem] sm:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_3.5rem_4rem_4.5rem]';
  return (
    <div>
      <DemoHeader eyebrow={s.eyebrow} title={s.title} />
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Chip active>{s.niche}</Chip>
        <Chip active>{s.country}</Chip>
        <Chip>{s.minViews}</Chip>
      </div>
      <div className={cx(card, 'overflow-hidden')}>
        <div className={cx('grid gap-2 border-b border-line bg-surface px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted', cols)}>
          <span>{s.channel}</span>
          <span className="text-right">{s.subscribers}</span>
          <span className="text-right">{s.avgViews}</span>
          <span className="text-right">{s.tagged}</span>
          <span className="hidden text-right sm:block">{s.progress}</span>
          <span className="hidden sm:block" />
        </div>
        <motion.ol variants={cascade(0.07)} {...m} className="divide-y divide-line">
          {CREATORS.map((c, i) => (
            <motion.li key={s.channels[i]} variants={rise} className={cx('grid items-center gap-2 px-3 py-2', cols)}>
              <span className="flex min-w-0 items-center gap-2">
                <Avatar name={s.channels[i]} />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold sm:text-sm">{s.channels[i]}</span>
                  <span className="flex items-center gap-1 text-[10px] text-muted">
                    {handle(s.channels[i])}
                    <ExternalLink className="h-2.5 w-2.5" />
                  </span>
                </span>
              </span>
              <span className="text-right text-xs tabular-nums">{f.compact(c.subs)}</span>
              <Count value={c.avg} play={play} format={f.compact} delay={0.15 + i * 0.07} className="text-right text-xs font-bold" />
              <span className="text-right text-xs tabular-nums">{c.products}</span>
              <span className="hidden text-right sm:block">
                <Progress value={c.progress} t={t} />
              </span>
              <span className="hidden justify-end sm:flex">
                <span className={cx(btnOutline, 'h-7 px-2')}>
                  <Plus className="h-3 w-3" />
                  {s.add}
                </span>
              </span>
            </motion.li>
          ))}
        </motion.ol>
      </div>
    </div>
  );
}

const LIST_ROWS = [
  { subs: 48_000, avg: 38_000, products: 12 },
  { subs: 9_800, avg: 17_000, products: 6 },
  { subs: 21_000, avg: 24_000, products: 9 },
];

export function ListsScreen({ play, t, locale }: ScreenProps) {
  const m = useMotionState(play);
  const f = demoFormat(locale);
  const s = t.listes;
  const sep = s.csvHeader.includes(';') ? ';' : ',';
  const csv = LIST_ROWS.map((r, i) => [s.channels[i], `youtube.com/${handle(s.channels[i])}`, r.subs, r.avg, r.products].join(sep)).join('\n');
  const typed = useTyped(csv, play, 90, 700);
  return (
    <div>
      <DemoHeader
        eyebrow={s.eyebrow}
        title={s.title}
        aside={
          <span className={btnPrimary}>
            <Download className="h-3.5 w-3.5" />
            {s.export}
          </span>
        }
      />
      <div className="grid gap-3 lg:grid-cols-[1fr_1.15fr]">
        <motion.div variants={cascade(0.08)} {...m} className="space-y-2">
          {s.lists.map((name, i) => (
            <motion.div key={name} variants={rise} className={cx(card, 'p-3', i === 0 && 'border-accent/40')}>
              <p className="flex items-center justify-between text-sm font-semibold">
                {name}
                <span className="text-xs font-medium text-muted">
                  {[12, 5][i]} {s.members}
                </span>
              </p>
              {i === 0 && (
                <ul className="mt-2 space-y-1.5">
                  {LIST_ROWS.map((r, k) => (
                    <li key={s.channels[k]} className="flex items-center gap-2 text-xs">
                      <Avatar name={s.channels[k]} className="h-6 w-6 text-[10px]" />
                      <span className="flex-1 truncate font-semibold">{s.channels[k]}</span>
                      <span className="text-muted tabular-nums">{f.compact(r.subs)}</span>
                      <Check className="h-3.5 w-3.5 text-gain" />
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          ))}
        </motion.div>
        <div className="overflow-hidden rounded-2xl border border-line bg-fg p-3 font-mono text-[10px] leading-relaxed text-bg/90 sm:text-[11px]">
          <p className="mb-1 text-bg/50">{s.csvHeader}</p>
          <pre className="whitespace-pre-wrap break-all">{typed}</pre>
        </div>
      </div>
    </div>
  );
}

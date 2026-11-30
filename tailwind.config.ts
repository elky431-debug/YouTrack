import type { Config } from 'tailwindcss';

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

/**
 * Système de design repris de Tracktout (structure, espacements, typographie, cartes, tableaux, boutons, menu) ;
 * seules les couleurs changent : rouge (principal), blanc (fonds et cartes), noir (textes, titres, éléments forts),
 * gris neutres, vert et orange discrets pour les statuts.
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    screens: { sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1536px' },
    extend: {
      colors: {
        bg: token('bg'),
        fg: token('fg'),
        surface: token('surface'),
        raised: token('raised'),
        line: 'var(--border)',
        'line-strong': 'var(--border-strong)',
        muted: token('muted'),
        subtle: token('subtle'),
        accent: {
          DEFAULT: token('accent'),
          light: token('accent-light'),
          dark: token('accent-dark'),
          // Anciens noms (pages d'avant la refonte) : mêmes couleurs.
          soft: token('accent-light'),
          ink: token('accent-dark'),
        },
        'on-accent': token('on-accent'),
        gain: { DEFAULT: token('gain'), soft: token('gain-soft') },
        warn: { DEFAULT: token('warn'), soft: token('warn-soft') },
        // Plus de bleu : l'information est neutre (gris), son icône la signale.
        info: { DEFAULT: token('fg'), soft: token('surface') },
        ink: '#0F0F0F',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      maxWidth: { prose: '68ch' },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'hero-up': { from: { opacity: '0', transform: 'translateY(20px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'hero-accent': { from: { opacity: '0', transform: 'translateX(-32px)', filter: 'blur(8px)' }, to: { opacity: '1', transform: 'translateX(0)', filter: 'blur(0)' } },
        skeleton: { '0%, 100%': { opacity: '0.5' }, '50%': { opacity: '1' } },
        'grow-x': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
      },
      animation: {
        'fade-up': 'fade-up 420ms cubic-bezier(.2,.7,.2,1) backwards',
        'hero-up': 'hero-up 500ms cubic-bezier(.22,1,.36,1) backwards',
        'hero-accent': 'hero-accent 550ms cubic-bezier(.22,1,.36,1) backwards',
        skeleton: 'skeleton 1.5s ease-in-out infinite',
        'grow-x': 'grow-x 600ms cubic-bezier(.2,.7,.2,1) both',
      },
    },
  },
  plugins: [],
};

export default config;

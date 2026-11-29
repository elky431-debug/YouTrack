import type { Config } from 'tailwindcss';

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        fg: token('fg'),
        surface: token('surface'),
        raised: token('raised'),
        line: 'var(--border)',
        'line-strong': 'var(--border-strong)',
        muted: token('muted'),
        accent: {
          DEFAULT: token('accent'),
          ink: token('accent-ink'),
          soft: token('accent-soft'),
        },
        'on-accent': token('on-accent'),
        gain: { DEFAULT: token('gain'), soft: token('gain-soft') },
        warn: { DEFAULT: token('warn'), soft: token('warn-soft') },
        info: { DEFAULT: token('info'), soft: token('info-soft') },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        pulse: { '0%, 100%': { opacity: '0.5' }, '50%': { opacity: '1' } },
      },
      animation: {
        'fade-up': 'fade-up 360ms cubic-bezier(.2,.7,.2,1) backwards',
        skeleton: 'pulse 1.5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;

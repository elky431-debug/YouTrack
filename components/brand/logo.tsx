import Link from 'next/link';
import { BRAND, BRAND_SPLIT } from '@/lib/brand';

/**
 * Logo Tagtout : une étiquette de prix rouge (le « tag ») percée d'un œillet blanc, et le nom en deux tons, « Tag » noir
 * et « tout » rouge. Création propre : ni le logo YouTube ni son bouton de lecture.
 */
export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M6 34.6 31.4 9.2A6 6 0 0 1 35.6 7.5H52a4.5 4.5 0 0 1 4.5 4.5v16.4a6 6 0 0 1-1.8 4.2L29.4 58a4.5 4.5 0 0 1-6.4 0L6 41a4.5 4.5 0 0 1 0-6.4Z" fill="#E60000" />
      <circle cx="44.5" cy="19.5" r="5" fill="#fff" />
      <path d="M22.5 35.5 33 25" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ href = '/', compact = false, className = '' }: { href?: string; compact?: boolean; className?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2 rounded-lg ${className}`} aria-label={BRAND}>
      <LogoMark className="h-8 w-8 shrink-0" />
      {!compact && (
        <span className="text-lg font-bold tracking-tight text-fg">
          {BRAND_SPLIT[0]}
          <span className="text-accent">{BRAND_SPLIT[1]}</span>
        </span>
      )}
    </Link>
  );
}

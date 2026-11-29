import Link from 'next/link';
import { BRAND, BRAND_SPLIT } from '@/lib/brand';

/** Logo provisoire (le logo définitif n'est pas encore fait) : pastille rouge + nom en deux tons. */
export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#CC0000" />
      <path d="M18 22h28v6H35v20h-6V28H18z" fill="#fff" />
      <circle cx="46" cy="44" r="5" fill="#fff" />
    </svg>
  );
}

export function Logo({ href = '/', compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-lg" aria-label={`${BRAND}, accueil`}>
      <LogoMark />
      {!compact && (
        <span className="text-lg font-bold tracking-tight">
          {BRAND_SPLIT[0]}
          <span className="text-accent">{BRAND_SPLIT[1]}</span>
        </span>
      )}
    </Link>
  );
}

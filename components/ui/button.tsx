import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from '@/lib/cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'ink';
export type ButtonSize = 'sm' | 'md' | 'lg';

/** Boutons de Tracktout : principal rouge arrondi 12 px qui monte de 2 px avec un halo au survol, flèche qui glisse. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cx(`group/btn btn-${variant}`, size === 'sm' && 'btn-sm', size === 'lg' && 'btn-lg', className);
}

export function ButtonArrow() {
  return <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/btn:translate-x-1" aria-hidden="true" />;
}

export function LinkButton({
  variant = 'primary',
  size = 'md',
  className,
  arrow,
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize; arrow?: boolean; children: ReactNode }) {
  return (
    <Link className={buttonClasses(variant, size, className)} {...props}>
      {children}
      {arrow ? <ButtonArrow /> : null}
    </Link>
  );
}

import type { ReactNode } from 'react';

/** En-tête de section (Tracktout) : étiquette rouge, titre sur deux lignes (la seconde en rouge), sous-titre. */
export function SectionHeading({ eyebrow, title, accent, subtitle, id, className = '' }: { eyebrow?: string; title: ReactNode; accent?: ReactNode; subtitle?: ReactNode; id?: string; className?: string }) {
  return (
    <div className={`mb-14 text-center ${className}`}>
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h2 id={id} className="text-3xl/tight font-bold text-fg sm:text-4xl/tight md:text-5xl/tight">
        {title}
        {accent && (
          <>
            <br />
            <span className="text-accent-title">{accent}</span>
          </>
        )}
      </h2>
      {subtitle && <p className="mx-auto mt-4 max-w-xl text-base text-muted">{subtitle}</p>}
    </div>
  );
}

/** Valeur absente dans un tableau : discrète et explicite, jamais « null » ni une case vide. */
export function Missing({ label = 'Non communiqué' }: { label?: string }) {
  return (
    <span className="text-muted/60" title={label}>
      n.c.
      <span className="sr-only"> ({label})</span>
    </span>
  );
}

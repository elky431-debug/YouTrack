/** Valeur absente dans un tableau : discrète et explicite, jamais « null » ni une case vide. */
export function Missing({ label = 'Non communiqué', text = 'n.c.' }: { label?: string; text?: string }) {
  return (
    <span className="text-subtle" title={label}>
      {text}
      <span className="sr-only"> ({label})</span>
    </span>
  );
}

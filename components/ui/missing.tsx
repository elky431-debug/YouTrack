/** Valeur absente dans un tableau : discrète et explicite, jamais « null » ni une case vide. `relative` garde le libellé
 * masqué dans le tableau qui défile (sinon il élargit la page sur téléphone). */
export function Missing({ label = 'Non communiqué', text = 'n.c.' }: { label?: string; text?: string }) {
  return (
    <span className="relative text-subtle" title={label}>
      {text}
      <span className="sr-only"> ({label})</span>
    </span>
  );
}

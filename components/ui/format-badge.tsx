/** Short ou vidéo longue ; rien si le format est inconnu. */
export function FormatBadge({ isShort }: { isShort: boolean | null }) {
  if (isShort === null) return null;
  return isShort ? <span className="chip border-accent/20 bg-accent-soft text-accent-ink">Short</span> : <span className="chip">Vidéo</span>;
}

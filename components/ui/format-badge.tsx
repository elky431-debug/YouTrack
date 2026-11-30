/** Short ou vidéo longue ; rien si le format est inconnu. */
export function FormatBadge({ isShort, labels = { short: 'Short', long: 'Vidéo' } }: { isShort: boolean | null; labels?: { short: string; long: string } }) {
  if (isShort === null) return null;
  return isShort ? <span className="chip border-accent/25 bg-accent/10 text-accent-dark">{labels.short}</span> : <span className="chip">{labels.long}</span>;
}

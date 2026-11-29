export function FormatBadge({ isShort }: { isShort: boolean | null }) {
  if (isShort === null) return <span className="chip">Format inconnu</span>;
  return isShort ? <span className="chip border-accent/20 bg-accent-soft text-accent-ink">Short</span> : <span className="chip">Vidéo</span>;
}

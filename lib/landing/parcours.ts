/** Parcours de l'accueil : un créateur (affilié YouTube Shopping) ou une marque. */
export const PARCOURS = ['createur', 'marque'] as const;
export type Parcours = (typeof PARCOURS)[number];

/** `?espace=` de l'adresse (ou valeur mémorisée) : seulement une valeur connue, sinon null. */
export function parseParcours(value: unknown): Parcours | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' && (PARCOURS as readonly string[]).includes(raw) ? (raw as Parcours) : null;
}

/** Assemble des classes CSS en ignorant les valeurs vides (utilisable côté client, sans dépendance serveur). */
export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

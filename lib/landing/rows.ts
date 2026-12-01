/** 6 rangées au plus, affichées selon la largeur (globals.css, `.vsl-row`) ; 8 cartes par rangée (plus large que l'écran). */
export const ROWS = 6;
export const PER_ROW = 8;
/** Vitesses légèrement différentes d'une rangée à l'autre (secondes pour un tour). */
export const DURATIONS = [74, 86, 68, 92, 78, 82];

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Plus petit pas ≥ 7 premier avec n (parcourt tous les produits avant de se répéter). */
function stride(n: number): number {
  let step = 7;
  while (n > 1 && gcd(step, n) !== 1) step++;
  return step;
}

/** Les rangées de cartes : tous les produits avant d'en réutiliser un, et chaque tour décalé (jamais deux suites alignées). */
export function cardRows<T>(items: T[], rows = ROWS, perRow = PER_ROW): T[][] {
  const n = items.length;
  if (!n) return [];
  const step = stride(n);
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: perRow }, (_, k) => {
      const i = row * perRow + k;
      return items[(i * step + Math.floor(i / n) * 5) % n];
    }),
  );
}

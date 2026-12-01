/**
 * Export CSV des listes (offres Pro et Marque) : séparateur point-virgule en français (Excel français), virgule en
 * anglais, BOM UTF-8. Les cellules qui commencent par = + - @ sont neutralisées (injection de formules dans Excel).
 * Pur : testé.
 */
export type Cell = string | number | null | undefined;

export function csvCell(value: Cell, delimiter: string): string {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'number' ? (Number.isFinite(value) ? String(value) : '') : value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /["\n\r]/.test(text) || text.includes(delimiter) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: Cell[][], locale: 'fr' | 'en'): string {
  const d = locale === 'en' ? ',' : ';';
  const lines = [headers, ...rows].map((r) => r.map((c) => csvCell(c, d)).join(d));
  return `﻿${lines.join('\r\n')}\r\n`;
}

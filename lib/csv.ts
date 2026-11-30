import type { EarningKind } from '@/lib/db/types';

/**
 * Import CSV des commissions (pas d'API créateur YouTube Shopping : saisie ou import). Accepte la virgule, le
 * point-virgule (Excel en français) ou la tabulation, les guillemets, les montants « 12,50 € » et les dates
 * « 2026-11-12 », « 12/11/2026 » ou « 12/11/26 ». Les colonnes sont reconnues par leur nom.
 */

export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const [best, hits] = [';', '\t', ','].map((d) => [d, countOutsideQuotes(firstLine, d)] as const).sort((a, b) => b[1] - a[1])[0];
  const delimiter = hits > 0 ? best : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
      continue;
    }
    if (ch === '"' && field === '') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

function countOutsideQuotes(line: string, d: string): number {
  let n = 0;
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (!q && ch === d) n++;
  }
  return n;
}

/** « 1 234,56 € », « 1,234.56 », « 12.5 » → nombre ; null si illisible. */
export function parseAmount(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  let s = raw.replace(/[€$£\s  ]|EUR/gi, '').trim();
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s) || s.startsWith('-');
  s = s.replace(/[()\-+]/g, '');
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round((negative ? -n : n) * 100) / 100;
}

/** Date en AAAA-MM-JJ ; null si illisible. Les dates à barres sont lues jour/mois/année (usage français). */
export function parseDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/);
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return iso(year, +m[2], +m[1]);
  }
  return null;
}

function iso(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1) return null;
  return date.toISOString().slice(0, 10);
}

export type EarningColumn = 'day' | 'product' | 'video' | 'commission' | 'sales' | 'quantity' | 'merchant' | 'kind';

const HEADERS: Record<EarningColumn, RegExp> = {
  day: /^(date|jour|day|date de (la )?(vente|commande|transaction))/,
  product: /^(produit|product|article|nom( du)? produit|titre( du produit)?|item)/,
  video: /^(video|lien( de la)? video|url( de la)? video|contenu|content)/,
  commission: /^(commission|commissions|gains?|revenus?|earnings?|revenue|montant( de la)? commission|remuneration)/,
  sales: /^(ventes?|montant( des)? ventes?|chiffre d.affaires|ca|sales|montant de la commande|total ventes?)/,
  quantity: /^(quantite|quantity|qte|articles vendus|commandes|nombre de ventes|unites)/,
  merchant: /^(marchand|merchant|boutique|retailer|vendeur|enseigne)/,
  kind: /^(type|nature|origine|direct|indirect|kind|sale type|type de (vente|revenu|commission))/,
};

/** « direct », « indirect », « autre produit », « other »… → type de revenu ; vide ou inconnu : direct. Pur : testé. */
export function parseEarningKind(raw: string | null | undefined): EarningKind {
  const s = (raw ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return /^(ind|autre|other|halo|non tag)/.test(s) ? 'indirect' : 'direct';
}

export function detectColumns(header: string[]): Partial<Record<EarningColumn, number>> {
  const out: Partial<Record<EarningColumn, number>> = {};
  header.forEach((h, i) => {
    const name = h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
    for (const [column, rule] of Object.entries(HEADERS) as Array<[EarningColumn, RegExp]>) {
      if (out[column] === undefined && rule.test(name)) {
        out[column] = i;
        break;
      }
    }
  });
  return out;
}

export interface ParsedEarningRow {
  line: number;
  day: string;
  product: string;
  video: string | null;
  commission: number;
  sales: number | null;
  quantity: number | null;
  merchant: string | null;
  kind: EarningKind;
}

export interface CsvImportResult {
  rows: ParsedEarningRow[];
  errors: Array<{ line: number; message: string }>;
  missingColumns: EarningColumn[];
}

/** Lit un CSV de commissions. Colonnes obligatoires : date, produit, commission. */
export function parseEarningsCsv(text: string, maxRows = 5000): CsvImportResult {
  const table = parseCsv(text);
  if (table.length < 2) return { rows: [], errors: [{ line: 1, message: 'Le fichier est vide ou n’a pas de ligne de données.' }], missingColumns: [] };
  const columns = detectColumns(table[0]);
  const missingColumns = (['day', 'product', 'commission'] as const).filter((c) => columns[c] === undefined);
  if (missingColumns.length) return { rows: [], errors: [], missingColumns: [...missingColumns] };
  const rows: ParsedEarningRow[] = [];
  const errors: Array<{ line: number; message: string }> = [];
  const cell = (r: string[], c: EarningColumn) => (columns[c] === undefined ? '' : (r[columns[c]!] ?? '').trim());
  for (let i = 1; i < table.length && rows.length < maxRows; i++) {
    const r = table[i];
    const line = i + 1;
    const day = parseDate(cell(r, 'day'));
    const product = cell(r, 'product');
    const commission = parseAmount(cell(r, 'commission'));
    if (!day) {
      errors.push({ line, message: `date illisible (« ${cell(r, 'day') || 'vide'} »)` });
      continue;
    }
    if (!product) {
      errors.push({ line, message: 'produit manquant' });
      continue;
    }
    if (commission === null) {
      errors.push({ line, message: `commission illisible (« ${cell(r, 'commission') || 'vide'} »)` });
      continue;
    }
    const quantity = parseAmount(cell(r, 'quantity'));
    rows.push({
      line,
      day,
      product: product.slice(0, 200),
      video: cell(r, 'video') || null,
      commission,
      sales: parseAmount(cell(r, 'sales')),
      quantity: quantity === null ? null : Math.round(quantity),
      merchant: cell(r, 'merchant') || null,
      kind: parseEarningKind(cell(r, 'kind')),
    });
  }
  return { rows, errors, missingColumns: [] };
}

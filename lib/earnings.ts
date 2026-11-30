import type { Earning } from '@/lib/db/types';

export interface EarningGroup {
  key: string;
  label: string;
  productId: string | null;
  videoId: string | null;
  commission: number;
  sales: number | null;
  quantity: number | null;
  count: number;
  /** Taux de commission constaté (commission ÷ ventes), si les ventes sont connues. */
  rate: number | null;
}

export interface EarningsSummary {
  total: number;
  /** Revenus directs (produits tagués) et indirects (autres produits achetés après un clic) ; total = direct + indirect. */
  direct: number;
  indirect: number;
  last30: number;
  count: number;
  byProduct: EarningGroup[];
  byVideo: EarningGroup[];
  byMerchant: EarningGroup[];
  byMonth: Array<{ month: string; commission: number }>;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function group(rows: Earning[], keyOf: (e: Earning) => { key: string; label: string; productId?: string | null; videoId?: string | null } | null): EarningGroup[] {
  const map = new Map<string, EarningGroup & { salesKnown: number; salesCommission: number }>();
  for (const e of rows) {
    const k = keyOf(e);
    if (!k) continue;
    const g =
      map.get(k.key) ??
      ({ key: k.key, label: k.label, productId: k.productId ?? null, videoId: k.videoId ?? null, commission: 0, sales: null, quantity: null, count: 0, rate: null, salesKnown: 0, salesCommission: 0 } as EarningGroup & {
        salesKnown: number;
        salesCommission: number;
      });
    g.commission += e.commission;
    g.count += 1;
    if (e.sales_amount !== null) {
      g.sales = (g.sales ?? 0) + e.sales_amount;
      g.salesKnown += e.sales_amount;
      g.salesCommission += e.commission;
    }
    if (e.quantity !== null) g.quantity = (g.quantity ?? 0) + e.quantity;
    map.set(k.key, g);
  }
  return [...map.values()]
    .map(({ salesKnown, salesCommission, ...g }) => ({
      ...g,
      commission: round(g.commission),
      sales: g.sales === null ? null : round(g.sales),
      rate: salesKnown > 0 ? salesCommission / salesKnown : null,
    }))
    .sort((a, b) => b.commission - a.commission);
}

function normalizeLabel(label: string): string {
  return label.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
}

export function summarizeEarnings(rows: Earning[], today: string): EarningsSummary {
  const since = new Date(`${today}T12:00:00Z`);
  since.setUTCDate(since.getUTCDate() - 30);
  const sinceDay = since.toISOString().slice(0, 10);
  const months = new Map<string, number>();
  for (const e of rows) months.set(e.day.slice(0, 7), (months.get(e.day.slice(0, 7)) ?? 0) + e.commission);
  return {
    total: round(rows.reduce((s, e) => s + e.commission, 0)),
    direct: round(rows.filter((e) => e.kind !== 'indirect').reduce((s, e) => s + e.commission, 0)),
    indirect: round(rows.filter((e) => e.kind === 'indirect').reduce((s, e) => s + e.commission, 0)),
    last30: round(rows.filter((e) => e.day > sinceDay).reduce((s, e) => s + e.commission, 0)),
    count: rows.length,
    byProduct: group(rows, (e) =>
      e.product_id ? { key: `p:${e.product_id}`, label: e.product_label, productId: e.product_id } : { key: `l:${normalizeLabel(e.product_label)}`, label: e.product_label },
    ),
    byVideo: group(rows, (e) =>
      e.video_id ? { key: `v:${e.video_id}`, label: e.video_label ?? e.video_id, videoId: e.video_id } : e.video_label ? { key: `l:${normalizeLabel(e.video_label)}`, label: e.video_label } : null,
    ),
    byMerchant: group(rows, (e) => (e.merchant ? { key: normalizeLabel(e.merchant), label: e.merchant } : null)),
    byMonth: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, commission]) => ({ month, commission: round(commission) })),
  };
}

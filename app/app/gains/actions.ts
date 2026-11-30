'use server';

import { revalidatePath } from 'next/cache';
import { requireSubscriber } from '@/lib/auth/session';
import { getCatalog } from '@/lib/catalog';
import { parseAmount, parseEarningsCsv } from '@/lib/csv';
import { getRepo } from '@/lib/db';
import type { EarningInput } from '@/lib/db/types';
import { linkEarning } from '@/lib/earnings-input';
import { messages } from '@/lib/i18n';

export interface EarningFormState {
  status: 'idle' | 'ok' | 'error';
  message?: string;
  errors?: string[];
}

const MAX_FILE_BYTES = 2 * 1024 * 1024;

function text(formData: FormData, name: string, max = 300): string {
  return String(formData.get(name) ?? '').trim().slice(0, max);
}

export async function addEarning(_prev: EarningFormState, formData: FormData): Promise<EarningFormState> {
  const viewer = await requireSubscriber('/app/gains');
  const t = messages(viewer.locale).earnings.messages;
  const day = text(formData, 'day', 10);
  const product = text(formData, 'product', 200);
  const commission = parseAmount(text(formData, 'commission', 20));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { status: 'error', message: t.day };
  if (!product) return { status: 'error', message: t.product };
  if (commission === null) return { status: 'error', message: t.commission };
  const salesRaw = text(formData, 'sales', 20);
  const sales = salesRaw ? parseAmount(salesRaw) : null;
  if (salesRaw && sales === null) return { status: 'error', message: t.sales };
  const quantityRaw = text(formData, 'quantity', 10);
  const quantity = quantityRaw ? Math.round(Number(quantityRaw)) : null;
  if (quantityRaw && (!Number.isFinite(quantity) || (quantity ?? 0) < 0)) return { status: 'error', message: t.quantity };
  const catalog = await getCatalog(viewer.market);
  const merchant = text(formData, 'merchant', 60) || null;
  const kind = text(formData, 'kind', 10) === 'indirect' ? 'indirect' : 'direct';
  await getRepo().addEarnings([
    { user_id: viewer.user.id, day, merchant, commission, sales_amount: sales, quantity, kind, source: 'manuel', ...linkEarning(catalog, { product, video: text(formData, 'video', 300) || null }) },
  ]);
  revalidatePath('/app/gains');
  return { status: 'ok', message: t.added };
}

export async function importEarnings(_prev: EarningFormState, formData: FormData): Promise<EarningFormState> {
  const viewer = await requireSubscriber('/app/gains');
  const t = messages(viewer.locale).earnings.messages;
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) return { status: 'error', message: t.file };
  if (file.size > MAX_FILE_BYTES) return { status: 'error', message: t.tooBig };
  const result = parseEarningsCsv(await file.text());
  if (result.missingColumns.length) {
    const names = (viewer.locale === 'en' ? { day: 'date', product: 'product', commission: 'commission' } : { day: 'date', product: 'produit', commission: 'commission' }) as Record<string, string>;
    return { status: 'error', message: t.columns(result.missingColumns.map((c) => names[c] ?? c).join(', ')) };
  }
  if (!result.rows.length) return { status: 'error', message: t.noRows, errors: result.errors.slice(0, 10).map((e) => t.line(e.line, e.message)) };
  const catalog = await getCatalog(viewer.market);
  const rows: EarningInput[] = result.rows.map((r) => ({
    user_id: viewer.user.id,
    day: r.day,
    merchant: r.merchant,
    commission: r.commission,
    sales_amount: r.sales,
    quantity: r.quantity,
    kind: r.kind,
    source: 'csv',
    ...linkEarning(catalog, { product: r.product, video: r.video }),
  }));
  const added = await getRepo().addEarnings(rows);
  revalidatePath('/app/gains');
  return {
    status: 'ok',
    message: result.errors.length ? t.importedWithErrors(added, result.errors.length) : t.imported(added),
    errors: result.errors.slice(0, 10).map((e) => t.line(e.line, e.message)),
  };
}

export async function deleteEarning(formData: FormData) {
  const viewer = await requireSubscriber('/app/gains');
  const id = String(formData.get('id') ?? '');
  if (id) await getRepo().deleteEarning(viewer.user.id, id);
  revalidatePath('/app/gains');
}

export async function deleteAllEarnings() {
  const viewer = await requireSubscriber('/app/gains');
  await getRepo().deleteAllEarnings(viewer.user.id);
  revalidatePath('/app/gains');
}

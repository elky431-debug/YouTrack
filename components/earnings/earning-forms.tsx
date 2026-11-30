'use client';

import { FileUp, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useFormState } from 'react-dom';
import { addEarning, importEarnings, type EarningFormState } from '@/app/app/gains/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

const MERCHANTS = ['Amazon', 'Cdiscount', 'Leroy Merlin', 'SharkNinja'];

export interface EarningFormLabels {
  date: string;
  merchant: string;
  unspecified: string;
  other: string;
  product: string;
  productPlaceholder: string;
  video: string;
  commission: string;
  sales: string;
  quantity: string;
  kind: string;
  kindDirect: string;
  kindIndirect: string;
  add: string;
  adding: string;
  file: string;
  csvHelp: string;
  template: string;
  templateFile: string;
  import: string;
  importing: string;
  amountPlaceholder: string;
  salesPlaceholder: string;
}

function Result({ state }: { state: EarningFormState }) {
  if (state.status === 'idle') return null;
  return (
    <div className="space-y-2">
      <Notice tone={state.status === 'ok' ? 'success' : 'error'}>{state.message}</Notice>
      {state.errors && state.errors.length > 0 && (
        <ul className="list-inside list-disc text-xs text-muted">
          {state.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AddEarningForm({ today, products, labels }: { today: string; products: string[]; labels: EarningFormLabels }) {
  const [state, action] = useFormState<EarningFormState, FormData>(addEarning, { status: 'idle' });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === 'ok') ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="day" className="label">
            {labels.date}
          </label>
          <input id="day" name="day" type="date" required defaultValue={today} max={today} className="field" />
        </div>
        <div>
          <label htmlFor="merchant" className="label">
            {labels.merchant}
          </label>
          <select id="merchant" name="merchant" className="field" defaultValue="">
            <option value="">{labels.unspecified}</option>
            {MERCHANTS.map((m) => (
              <option key={m}>{m}</option>
            ))}
            <option value="Autre">{labels.other}</option>
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="product" className="label">
          {labels.product}
        </label>
        <input id="product" name="product" required list="produits-connus" placeholder={labels.productPlaceholder} className="field" autoComplete="off" />
        <datalist id="produits-connus">
          {products.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>
      <div>
        <label htmlFor="video" className="label">
          {labels.video}
        </label>
        <input id="video" name="video" placeholder="https://www.youtube.com/shorts/…" className="field" autoComplete="off" />
      </div>
      <div>
        <label htmlFor="kind" className="label">
          {labels.kind}
        </label>
        <select id="kind" name="kind" className="field" defaultValue="direct">
          <option value="direct">{labels.kindDirect}</option>
          <option value="indirect">{labels.kindIndirect}</option>
        </select>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label htmlFor="commission" className="label">
            {labels.commission}
          </label>
          <input id="commission" name="commission" inputMode="decimal" required placeholder={labels.amountPlaceholder} className="field" />
        </div>
        <div>
          <label htmlFor="sales" className="label">
            {labels.sales}
          </label>
          <input id="sales" name="sales" inputMode="decimal" placeholder={labels.salesPlaceholder} className="field" />
        </div>
        <div>
          <label htmlFor="quantity" className="label">
            {labels.quantity}
          </label>
          <input id="quantity" name="quantity" inputMode="numeric" placeholder="2" className="field" />
        </div>
      </div>
      <Result state={state} />
      <SubmitButton pendingLabel={labels.adding} className="btn-primary w-full sm:w-auto">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {labels.add}
      </SubmitButton>
    </form>
  );
}

export function ImportEarningsForm({ templateHref, labels }: { templateHref: string; labels: EarningFormLabels }) {
  const [state, action] = useFormState<EarningFormState, FormData>(importEarnings, { status: 'idle' });
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="file" className="label">
          {labels.file}
        </label>
        <input id="file" name="file" type="file" accept=".csv,text/csv,text/plain" required className="field h-auto py-2.5 file:mr-3 file:rounded-lg file:border-0 file:bg-surface file:px-3 file:py-1 file:text-sm file:font-semibold" />
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {labels.csvHelp}{' '}
        <a href={templateHref} download={labels.templateFile} className="font-semibold text-accent-dark underline">
          {labels.template}
        </a>
      </p>
      <Result state={state} />
      <SubmitButton pendingLabel={labels.importing} className="btn-secondary w-full sm:w-auto">
        <FileUp className="h-4 w-4" aria-hidden="true" />
        {labels.import}
      </SubmitButton>
    </form>
  );
}

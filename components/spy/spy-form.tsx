'use client';

import { ScanSearch } from 'lucide-react';
import { useFormState } from 'react-dom';
import { spyChannel, type SpyState } from '@/app/app/espion/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

export function SpyForm({ defaultUrl = '', labels }: { defaultUrl?: string; labels: { label: string; placeholder: string; submit: string; analysing: string } }) {
  const [state, action] = useFormState<SpyState, FormData>(spyChannel, {});
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="url" className="sr-only">
          {labels.label}
        </label>
        <input id="url" name="url" defaultValue={state.url ?? defaultUrl} placeholder={labels.placeholder} className="field flex-1" autoComplete="off" />
        <SubmitButton pendingLabel={labels.analysing}>
          <ScanSearch className="h-4 w-4" aria-hidden="true" />
          {labels.submit}
        </SubmitButton>
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
    </form>
  );
}

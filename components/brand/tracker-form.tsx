'use client';

import { useEffect, useRef } from 'react';
import { useFormState } from 'react-dom';
import { saveTracker, type TrackerState } from '@/app/app/marque/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

export interface TrackerFormLabels {
  name: string;
  namePlaceholder: string;
  identifiers: string;
  identifiersHelp: string;
  submit: string;
  saving: string;
}

/** Formulaire du radar marque : la marque (kind « marque ») ou un concurrent, créé ou modifié (`id`). */
export function TrackerForm({
  kind,
  id,
  defaults,
  labels,
  formId,
}: {
  kind: 'marque' | 'concurrent';
  id?: string;
  defaults?: { name: string; identifiers: string };
  labels: TrackerFormLabels;
  formId: string;
}) {
  const [state, action] = useFormState<TrackerState, FormData>(saveTracker, { status: 'idle' });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === 'ok' && !id) ref.current?.reset();
  }, [state, id]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="kind" value={kind} />
      {id && <input type="hidden" name="id" value={id} />}
      <div>
        <label htmlFor={`${formId}-name`} className="label">
          {labels.name}
        </label>
        <input id={`${formId}-name`} name="name" required maxLength={80} defaultValue={defaults?.name} placeholder={labels.namePlaceholder} className="field" />
      </div>
      <div>
        <label htmlFor={`${formId}-ids`} className="label">
          {labels.identifiers}
        </label>
        <textarea
          id={`${formId}-ids`}
          name="identifiers"
          rows={3}
          defaultValue={defaults?.identifiers}
          aria-describedby={`${formId}-aide`}
          placeholder="B0ABCDE123, https://www.amazon.fr/dp/B0FGHIJ456, Moulinex"
          className="field min-h-20"
        />
        <p id={`${formId}-aide`} className="mt-1.5 text-xs text-muted">
          {labels.identifiersHelp}
        </p>
      </div>
      {state.status === 'error' && state.message && <Notice tone="error">{state.message}</Notice>}
      {state.status === 'ok' && state.message && <Notice tone="success">{state.message}</Notice>}
      <SubmitButton pendingLabel={labels.saving} className="btn-secondary btn-sm">
        {labels.submit}
      </SubmitButton>
    </form>
  );
}

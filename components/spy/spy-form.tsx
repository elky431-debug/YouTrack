'use client';

import { ScanSearch } from 'lucide-react';
import { useFormState } from 'react-dom';
import { spyChannel, type SpyState } from '@/app/app/espion/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

export function SpyForm({ defaultUrl = '', label = 'Espionner cette chaîne' }: { defaultUrl?: string; label?: string }) {
  const [state, action] = useFormState<SpyState, FormData>(spyChannel, {});
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="url" className="sr-only">
          Lien de la chaîne YouTube
        </label>
        <input id="url" name="url" defaultValue={state.url ?? defaultUrl} placeholder="https://www.youtube.com/@chaine" className="field flex-1" autoComplete="off" />
        <SubmitButton pendingLabel="Analyse…">
          <ScanSearch className="h-4 w-4" aria-hidden="true" />
          {label}
        </SubmitButton>
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
    </form>
  );
}

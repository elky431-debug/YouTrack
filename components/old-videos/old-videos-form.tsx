'use client';

import { Sparkles } from 'lucide-react';
import { useFormState } from 'react-dom';
import { analyzeChannel, type OldVideosState } from '@/app/app/anciennes-videos/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

/**
 * Adresse de la chaîne à analyser (« Monétise tes anciennes vidéos »). Après la redirection de l'action vers la même page,
 * Next 14 rend un état vide au formulaire : `state` peut être undefined.
 */
export function OldVideosForm({ labels, defaultUrl = '' }: { labels: { label: string; placeholder: string; submit: string; analysing: string }; defaultUrl?: string }) {
  const [state, action] = useFormState<OldVideosState, FormData>(analyzeChannel, {});
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="url" className="sr-only">
          {labels.label}
        </label>
        <input id="url" name="url" defaultValue={state?.url ?? defaultUrl} placeholder={labels.placeholder} className="field flex-1" autoComplete="off" />
        <SubmitButton pendingLabel={labels.analysing}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {labels.submit}
        </SubmitButton>
      </div>
      {state?.error && <Notice tone="error">{state.error}</Notice>}
    </form>
  );
}

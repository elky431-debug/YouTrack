'use client';

import { Sparkles } from 'lucide-react';
import { useFormState } from 'react-dom';
import { saveMyChannel, type ChannelFormState } from '@/app/app/concurrents/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

export function MyChannelForm({ defaultUrl = '' }: { defaultUrl?: string }) {
  const [state, action] = useFormState<ChannelFormState, FormData>(saveMyChannel, {});
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="ma-chaine" className="label">
        Lien de ta chaîne YouTube
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="ma-chaine" name="url" defaultValue={state.url ?? defaultUrl} placeholder="https://www.youtube.com/@ma-chaine" className="field flex-1" autoComplete="off" />
        <SubmitButton pendingLabel="Lecture de ta chaîne…">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Trouver ma niche
        </SubmitButton>
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
    </form>
  );
}

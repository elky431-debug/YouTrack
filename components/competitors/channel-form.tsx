'use client';

import { Sparkles } from 'lucide-react';
import { useFormState } from 'react-dom';
import { saveMyChannel, type ChannelFormState } from '@/app/app/concurrents/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

export function MyChannelForm({ defaultUrl = '', labels }: { defaultUrl?: string; labels: { channelLink: string; placeholder: string; submit: string; reading: string } }) {
  const [state, action] = useFormState<ChannelFormState, FormData>(saveMyChannel, {});
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="ma-chaine" className="label">
        {labels.channelLink}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="ma-chaine" name="url" defaultValue={state?.url ?? defaultUrl} placeholder={labels.placeholder} className="field flex-1" autoComplete="off" />
        <SubmitButton pendingLabel={labels.reading}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {labels.submit}
        </SubmitButton>
      </div>
      {state?.error && <Notice tone="error">{state.error}</Notice>}
    </form>
  );
}

'use client';

import { Plus } from 'lucide-react';
import { useFormState } from 'react-dom';
import { addChannels, type AdminState } from '@/app/admin/actions';
import { Notice } from '@/components/ui/notice';
import { SubmitButton } from '@/components/ui/submit-button';

export function AddChannelsForm({ market }: { market: 'FR' | 'US' }) {
  const [state, action] = useFormState<AdminState, FormData>(addChannels, { status: 'idle' });
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="pays" value={market} />
      <label htmlFor="channels" className="label">
        Une chaîne par ligne (adresse YouTube ou @pseudo), marché {market}
      </label>
      <textarea id="channels" name="channels" rows={6} placeholder={'https://www.youtube.com/@chaine1\n@chaine2'} className="field font-mono text-xs" />
      {state.status !== 'idle' && <Notice tone={state.status === 'ok' ? 'success' : 'error'}>{state.message}</Notice>}
      <SubmitButton pendingLabel="Ajout…">
        <Plus className="h-4 w-4" aria-hidden="true" />
        Surveiller ces chaînes
      </SubmitButton>
    </form>
  );
}
